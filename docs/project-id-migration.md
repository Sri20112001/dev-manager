# Project Identity Refactor — Migration Plan (v1 → v2)

> **Goal:** Make `project.id` the immutable identity used for all keys (IPC, events, runtime records, history, overrides, metrics, logs, routes). `name` becomes display-only; `path` remains the canonical filesystem location and the source from which `id` is derived.
>
> **Context:** Today `project.name` is the global key everywhere (see `CONTEXT.md` §4, §6). Two projects named `app` in different scan dirs collide. This plan migrates to a deterministic, path-derived `id` in four phases, including a one-time data migration with backups.
>
> Status: **PLAN — awaiting approval before implementation.**

---

## 1. Design decisions (fixed, per review)

1. **ID = deterministic hash of the normalized absolute path.** No UUIDs, no registry in v1.
   - Same path → same ID (identity survives disappearing/reappearing from a scan).
   - Different path → different ID.
   - Moving a project dir → new ID. **Accepted** for v1 (identity follows the filesystem location).
2. **Hash algorithm:** FNV-1a 64-bit (zero new dependencies), hex-encoded → 16-char ID. (Optional later: swap to `sha2` truncated to 24 hex chars; the `project_id_from_path` function is the only place that changes.)
   - Normalization before hashing: `fs::canonicalize` the absolute path, on Windows `to_lowercase()`, strip trailing separators, convert to a stable byte form.
   - `C:\Projects\App` and `c:\projects\app\` → same ID on Windows.
3. **Backend owns ID generation.** Rust computes `id` during `scan_projects()`; the frontend only consumes it.
4. **Persistence schema versioning:** `settings.json` gains `schema_version: 2`; `runtime.json`/`history.json` are migrated to id-keys in the same startup step.
5. **Migration safety:** one-time backup of all three files before rewriting; never silently discard data (unresolved/ambiguous name→id mappings are preserved in a `migration-backups/` folder + `unresolved.json`).
6. **Migrated runtime records are TENTATIVE, not trusted.** Because `runtime.json` survives crashes and PIDs are reusable, "PID is alive + port is open" is **not** proof of ownership. A migrated record gets `verified: false` (or `state: "unknown"`) and is **not** surfaced as definitely running unless project ownership is reasonably verified (PID alive *and* port open *and* process command-line/working-dir matches the project — command-line matching lands in the follow-up P0 runtime-validation work). Until then, the UI treats them as `unknown`/stopped.

---

## 2. New identity model

```ts
interface Project {
  id: string;          // canonical identity — key everywhere
  name: string;        // display only
  path: string;        // canonical location (source of id)
  // ...everything else unchanged
}
```

```
id     → identity        settings.overrides[id] · runtime[id] · history[id]
name   → display         UI labels · notifications · log display · search
path   → filesystem      resolved at scan time · id = hash(normalize(path))
```

---

## 3. Phase 1 — Introduce identity (backend + schema type)

### `src-tauri/src/scanner.rs`
- Add:
  ```rust
  pub fn normalize_project_path(path: &std::path::Path) -> std::path::PathBuf { /* canonicalize + lowercase on Windows + trim trailing sep */ }
  pub fn project_id_from_path(path: &std::path::Path) -> String { /* FNV-1a 64 hex over normalized path bytes */ }
  ```
- Add `pub id: String` to `struct Project` (set in all 5 constructors via `project_id_from_path(path)`).
- Add to `AppSettings`:
  ```rust
  #[serde(default)] pub schema_version: u32,   // default 1 on read, written as 2
  ```

### `src-tauri/src/lib.rs`
- `scan_projects`: after constructing each project, `project.id = scanner::project_id_from_path(Path::new(&project.path));`
  - (Or compute directly in the scanner constructors — prefer the scanner owning it, per decision #3.)
- **No persistence changes yet.** Project still serialized to frontend with `id`, `name`, `path`.
- `ProjectOverride` table remains read/write by **name** in this phase.

### Frontend
- `src/types.ts`: add `id: string` to `Project`.

### Verify
- `cargo check`, `cargo test` (extend the serializer test to assert `id` presence), `npx tsc -b`.
- `Project` type carries `id` but nothing keys by it yet.

---

## 4. Phase 2 — Runtime identity moves to `id`

### `src-tauri/src/scanner.rs`
- `RUNNING_RECORDS` / `RUN_HISTORY`: param/key type `name: &str` → `id: &str`. Internal names of functions can stay `…_record` but keys become ids:
  `set_running_record(id, …)`, `remove_running_record(id)`, `record_run(id, ts)` (call sites must pass the project **id**).
- `PROJECT_LOGS` keyed by **id**: `append_log(id, …)`, `get_logs(id)`.
- `LogEntry`:
  ```rust
  pub struct LogEntry {
      pub project_id: String,          // authoritative
      #[serde(skip_serializing_if="Option::is_none")] pub project_name: Option<String>,
      pub stream: String, pub message: String, pub timestamp: f64,
  }
  ```
  (`append_log` receives both id + display name.)

### `src-tauri/src/lib.rs`
- `RUNNING_PROCESSES: Mutex<HashMap<String, RunningProcess>>` → key by **project id**.
- Add a resolver so id→project works for IPC:
  ```rust
  fn find_project_by_id(id: &str) -> Option<Project> { scan_projects().into_iter().find(|p| p.id == id) }
  fn project_id_or_err(projects: &[Project], id: &str) -> Result<Project, String>
  ```
- **Command signatures change** (frontend + docs must follow):
  - `start_project(app, id: String)` → resolves project by id, then proceeds as today.
  - `stop_project(app, id)`, `restart_project(app, id)`, `install_deps(app, id)`, `check_health(id: String)`, `get_project_logs(id: String)`.
- **Event payloads:**
  - `process-log` → `{ project_id, project_name, stream, message, timestamp }`
  - `process-started` → `{ project_id, project_name, pid, port, timestamp }`
  - `process-exited` → `{ project_id, project_name, timestamp }`
  - `install-started` / `install-finished` → `{ project_id, project_name, timestamp }`
- `spawn_output_monitor` / `spawn_process_monitor` / `insert_running` / `remove_running` / `stop_all_internal` all key by id (they already receive the name string — pass the id + keep a display-name clone for notifications/events).
- Notifications still show `name` (display), but the payload carries `id` as the key.

### `get_resource_stats`
- `processes: HashMap<String, ProcessStat>` key → **project id**. Implementation: build `id→pid` from `scan_projects()` (or from `RUNNING_PROCESSES` which is now id-keyed) and aggregate by id.

### Frontend
- `src/types.ts`: `ResourceStats.processes: Record<string, ProcessStat>` (string keys are now ids — no type change, semantic change). `LogEntry.project_id: string; project_name?: string`.
- `Shell.tsx`: health loop iterates running by `project.id`; `health: Record<id, HealthStatus>`.
- `ProjectDetail.tsx`: `/project/:name` reads param as `id`, removes `useParams` name usage, finds `projects.find(p => p.id === id)`, all `invoke(…, { name })` → `{ id }`, `get_project_logs({ id })`.
- `Dashboard.tsx`: `handleSetEntryFile` uses `settings.overrides[project.id]`.
- `ProjectDetail.tsx` `saveOverride`: `overrides[project.id]`.
- `OverridesEditor`: no change (receives object, not key).
- `Logs.tsx`: filter uses `log.project_id`; display name resolves from `log.project_name ?? id` (payload now carries name).
- `useProcessMetrics.ts`: lookup `resourceStats.processes[name]` → `[id]`.
- `Home.tsx`, `RunningProjectsList`, `RecentlyRunList`, `Sidebar`, `ProjectRow`, `ProjectTree`: display via `name`, keys in maps via `id`.

### Verify
- `cargo check`, `tsc -b`. Manual run: start/stop/restart/install/log/health all work through `id`.
- **Not yet migrated on disk** — Phase 3 rewrites the files.

---

## 5. Phase 3 — Persistence migration (schema v1 → v2)

### Startup flow (in `lib.rs` `setup`, before `scanner::load_settings/load_runtime/load_history`)

```
ensure_migration(app_data_dir):
  1. read settings.json (if present)
     schema_version absent or < 2  →  MIGRATE
     schema_version >= 2           →  done (idempotent; migration also runs every boot cheaply)
  2. backup:
     migration-backups/YYYY-MM-DD_HHMMSS/
        settings.json · runtime.json · history.json
     (only if any file actually contains name-keyed entries)
  3. scan projects (from old settings' scan_directories; fall back to default dir)
     build name → [projects] index
  4. classify each name-key
      1 matching project   → migrate automatically (name → id)
      2+ matching projects → AMBIGUOUS → preserve in unresolved.json, do not assign
      0 matching projects  → ORPHANED → preserve in unresolved.json, do not assign
  5. resolve:
     overrides[name]  → overrides[id]        (drop empty overrides as today)
     history[name]    → history[id]
     runtime[name]    → runtime[id] THEN **mark tentative**:
         - keep the record with `verified: false` (default)
         - always re-validate: keep only entries whose PID is alive;
           an entry is only marked `verified: true` when ownership is
           reasonably confirmed (port open AND process cmdline/cwd matches
           project path — the cmdline/cwd check is the follow-up P0 work,
           so in practice migrated entries start `verified: false`)
         - `scan_projects` treats `verified: true` as running;
           `verified: false` → `unknown` (NOT `running`)
  6. write new files atomically (temp file → rename):
     settings.json  { schema_version: 2, … }
     runtime.json   { id: {pid, port, started_at}, … }
     history.json   { id: ts, … }
  7. log a summary + keep unresolved.json next to backups
```

### Files/structures
- `scanner.rs`:
  - `pub fn ensure_schema_migration(app_data: &Path)` called from setup.
  - `pub fn name_to_id_index(projects: &[Project]) -> HashMap<String, Vec<String>>` (name → ids; Vec detects ambiguity).
  - `pub fn write_json_atomic(path: &Path, value: &impl Serialize) -> Result<(), String>` (temp + rename; reuse for all three files).
  - `AppSettings { schema_version: u32 }` — `serde(default)` so old files read fine as v1.
- **No new persisted schema for ProjectOverride itself** (id is derivable; no `project_path` stored inside overrides — matches review §7).
- Idempotency: migration only rewrites when `schema_version < 2` is detected; safe on every boot.

### Validation of runtime after migration
- **Design principle:** a persisted PID is a *hint*, not proof. PID reuse after a crash is expected, so migrated entries default to **tentative**, not running.
- `RunningRecord` gains `#[serde(default)] verified: bool` (or `state`). Old files deserialize with `verified: false`, so all migrated/crashed-state records are automatically tentative.
- `scan_projects` status resolution:
  - from memory (`RUNNING_PROCESSES`, id-keyed) → `running` (we own the child)
  - from records ONLY when `verified == true` → `running`
  - from records with `verified == false` → `unknown` (not `running`, not `stopped`; UI shows it as "unknown" once the state is added)
- Full ownership proof (PID alive + port open + process cmdline/cwd contains the project path) is deliberately deferred to the follow-up P0 runtime-validation work; migration only sets `verified: true` when that proof path is available, so in practice migrated entries begin as `unknown`.

### Edge cases (never silently discard)
| Case | Handling |
|---|---|
| 0 matches (project deleted/moved out of scan) | Preserve in `unresolved.json` + backup; UI can surface later |
| 2+ matches (duplicate names) | Ambiguous → preserve in `unresolved.json`, assign to none |
| migrated PID dead | Drop runtime entry (no zombie records) |
| migrated PID alive, ownership unverified | Keep as `verified: false` → UI shows `unknown`, never `running` |
| schema_version already 2 | No-op |
| no settings.json | Skip (fresh install) |

### Verify
- Seed a v1 `settings.json`/`runtime.json`/`history.json` with name keys including a duplicate-name case → boot → assert backup files, merged ids, unresolved.json contents, and that the app behaves identically in the UI.
- Repeat boot: idempotent (no second backup/rewrite for same schema).

---

## 6. Phase 4 — Log file names + routes

### Log files
- `write_log_to_disk` (scanner.rs ~line 118) currently writes `sanitize_filename("{name}.log")`. Change to `{project_id}.log` (hex → already filesystem-safe; drop `sanitize_filename` for ids).
- On migration, rename existing `{name}.log` → `{id}.log` for the resolved (non-ambiguous) set; leave orphans untouched in backups.

### Routes
- `/project/:name` → `/project/:id`
- `ProjectRow` navigate: `` navigate(`/project/${encodeURIComponent(project.id)}`) ``
- `ProjectDetail`: `const { id } = useParams(); const project = projects.find(p => p.id === id);`
- Backend/health/logs already `id`-based from Phase 2 — no IPC change here.

### Verify
- Rename a project folder name (not path) or a project name change → logs, history, overrides, and URL all stay stable (id-driven). `dist/` rebuild required for tauri.

---

## 7. Test checklist (end of each phase)

- [ ] `cargo check` + `cargo test` (scanner serializer test updated for `id`, `schema_version`)
- [ ] `npx tsc -b`
- [ ] Manual UI: scan → rows show `Custom` pill correctly; start/stop/restart/install/open/log all function
- [ ] Logs page: per-project filter + display name correct
- [ ] Two same-named projects in different dirs → distinct ids, independent overrides/state (Phase 3+)
- [ ] v1 data migration: backups exist; overrides/history preserved; ambiguous/orphan preserved in `unresolved.json`
- [ ] Reboot idempotence (no repeat migration)
- [ ] Global `Ctrl+Shift+S` / tray / autostart still function

---

## 8. Files touched (summary)

### Backend
| File | Changes |
|---|---|
| `src-tauri/src/scanner.rs` | `normalize_project_path` + `project_id_from_path`; `Project.id`; `AppSettings.schema_version`; key `RUNNING_RECORDS`/`RUN_HISTORY`/`PROJECT_LOGS` by id; `LogEntry` → `project_id` + optional `project_name`; `write_json_atomic`; `ensure_schema_migration` + `name_to_id_index`; `{id}.log` naming |
| `src-tauri/src/lib.rs` | `RUNNING_PROCESSES` id-keyed; command args `name`→`id`; event payloads `project_id`/`project_name`; `get_resource_stats` id-keyed; migration call in `setup`; log-file rename at migration |

### Frontend
| File | Changes |
|---|---|
| `src/types.ts` | `Project.id`; `LogEntry.project_id`/`project_name` |
| `src/components/home/Shell.tsx` | health keyed by id |
| `src/pages/Dashboard.tsx` | row-shortcut override save by id |
| `src/pages/ProjectDetail.tsx` | route `:id`, find by id, invoke id, save override by id |
| `src/pages/Logs.tsx` | filter by `project_id`, display name |
| `src/hooks/useProcessMetrics.ts` | lookup by id |
| `src/components/project/ProjectRow.tsx` | navigate by id |
| `src/components/project/ProjectTree.tsx` | pass-through (no key change) |

### Docs
- Update `CONTEXT.md` (§4 data model, §6 command table — `name`→`id` args/events, new `schema_version`), `docs/architecture.md`, `docs/project-detection.md`.

---

## 9. Out of scope (this plan)

- Full PID validation (process-tree ownership/cwd matching) — the follow-up P0 that flips `verified` to `true` only when ownership is confirmed. The `unknown` runtime state it feeds is laid out but not fully wired in this plan.
- `projects.json` registry / surviving directory moves — only when needed.
- Configured-vs-actual port split — separate P0.
- Command-execution refactor (`cmd /c` → program+args) — separate P0.

---

## 10. Rollback

Migration runs only when `schema_version < 2`, writes atomically, and always leaves `migration-backups/<timestamp>/`. To roll back: delete the three rewritten files in app-data, restore the backups, and boot (re-runs migration deterministically to v1 semantics — v1 reads still work transitively via `serde(default)`).

---

*Ready to implement. Next step: Phase 1 (identity) or adjust this plan first.*