# DevDock (dev-manager) — Full Application Context

> Comprehensive technical context for working on this codebase with an AI assistant.
> Product name: **DevDock** · Package/crate name: `dev-manager` · Current version: 1.0.0
> This file complements the user-facing `README.md`. `README.md` is the marketing/overview doc; this file is the engineering context.

---

## 1. What the app is

DevDock is a **Windows-first desktop app** (builds for macOS/Linux, less tested) built with **Tauri 2 + React 19 + TypeScript**. It scans local directories for development projects (Node, Python/FastAPI, Go, Rust), and lets the user launch, stop, restart, monitor, and log their dev servers from one dashboard.

Key behaviors:
- Scans configured directories recursively (one level of subdirectories) for projects.
- Detects project type/framework, picks a "dev script", resolves a port.
- Spawns the dev server as a child process, captures stdout/stderr (ANSI-stripped), persists logs to disk, and emits live events to the UI.
- Manages running processes in-memory AND persists them to `runtime.json` so state survives app restarts.
- Runs a background thread sampling **system CPU/RAM + GPU** (nvidia-smi or Windows performance counters) and merges per-process stats keyed by project name.
- Provides a system tray (start/stop all, show, quit), global shortcuts, native notifications, auto-start on login, and per-project overrides (dev script, port, env vars, **entry file**, **custom run command**).

> Note: a legacy standalone prototype exists at the repo root as `server.js` (old Express/node-only version). It is **not** part of the current Tauri app. The current app ships from a Rust backend plus the Vite frontend.

---

## 2. Tech stack

| Layer | Tech |
|---|---|
| Desktop shell | Tauri 2 (Rust), `tauri-build` = `2`, edition 2021 |
| Frontend | React 19, TypeScript (strict via `tsc -b`), Vite 6 |
| Styling | Tailwind CSS 3.4, Material-3-inspired design tokens, light/dark + 6 accent presets |
| State | Zustand 5 (cross-tab store) + React Router 7 |
| Icons | `lucide-react` via a single barrel file (`src/components/ui/icons.ts`) |
| Rust crates | `sysinfo` (0.30) for process/RAM, `serde`/`serde_json`, `lazy_static`, `regex` |
| Tauri plugins | `shell`, `single-instance`, `global-shortcut`, `notification`, `dialog`, `autostart` |
| JS runtime deps | `@tauri-apps/api` (core IPC/events), `@tauri-apps/plugin-dialog` |

---

## 3. Repository structure

```
dev-manager/
├─ CONTEXT.md                 ← this file
├─ README.md                  ← user-facing overview
├─ package.json               ← frontend scripts/deps (name: dev-manager, version 1.0.0)
├─ vite.config.ts             ← Vite config (dev port 1420, Tauri plugins)
├─ tailwind.config.js         ← design tokens (colors, fonts, spacing, border radius)
├─ index.html                 ← frontend HTML entry
├─ server.js                  ← ⚠️ LEGACY node-only prototype; not part of current app
├─ src/                       ← React frontend
├─ src-tauri/                 ← Rust backend
└─ docs/                      ← deep-dive docs (architecture, detection, process mgmt, logging, ports, config)
```

### Frontend `src/`
```
src/
├─ main.tsx                     ReactDOM root + BrowserRouter + App
├─ index.css                    Tailwind entry + tokens/animations
├─ App.tsx                      <ToastProvider><Shell/></ToastProvider>
├─ types.ts                     ⚠️ ALL shared TS types (Project, ProjectOverride, AppSettings, LogEntry, ResourceStats, GpuStats)
├─ context/
│  ├─ ProjectsContext.tsx       Zustand store: projects, health, resourceStats + actions (load/start/stop/restart/deps/startAll/stopAll)
│  └─ ThemeContext.tsx          Zustand store: theme (dark/light) + accent (teal/sky/blue/violet/rose/slate), persisted via save_settings
├─ hooks/
│  └─ useProcessMetrics.ts      Builds a rolling 240-point CPU/mem/GPU series for one project from resourceStats
├─ pages/
│  ├─ Home.tsx                  Dashboard/summary page (route "/"): stat cards, system resources, framework breakdown, running/recent lists
│  ├─ Dashboard.tsx             Projects browser (route "/project"): search/filter/sort, ProjectTree, start/stop/group actions, "set entry file" handler
│  ├─ ProjectDetail.tsx         Per-project page (route "/project/:name"): header actions, resource chart, DeploymentInfo, OverridesEditor, LogConsole
│  ├─ Logs.tsx                  Global log viewer (route "/logs"): follow/filter/clear + open logs folder
│  └─ Settings.tsx              Settings page (route "/settings"): tabs of setting sections
├─ components/
│  ├─ ui/                       Button, Badge, Toast, TitleBar, Sidebar, SplashScreen, SearchBar,
│  │                            SearchMenu, ConfirmDialog, FrameworkIcon, icons.ts (barrel), searchOptions.ts (SortKey)
│  ├─ home/                     Shell (layout+routes+events), HomeHeader, StatCard, Meter, Panel,
│  │                            SystemResourcesPanel, FrameworkBreakdown, RunningProjectsList, RecentlyRunList, SkeletonCard
│  ├─ project/                  ProjectTree (grouped), ProjectRow (used — memoized), ProjectTable (⚠️ NOT currently used), GroupHeader, StatusBadge
│  ├─ project-detail/           ProjectDetailHeader, DeploymentInfo, OverridesEditor, ResourceChart, LogConsole, LogPanel, InfoTile
│  └─ settings/                 SettingsTabs, ScanningSection, AppearanceSection, PortMappingsSection, AutoStartSection, TextField, ListItem, SettingsSection, SettingsFooter, SettingsButton, EmptyHint
└─ utils/format.ts              formatMemory() etc.
```

### Backend `src-tauri/`
```
src-tauri/
├─ Cargo.toml                   lib name = dev_manager_lib; crate-type [lib, cdylib, staticlib]
├─ tauri.conf.json              productName "DevDock" (note package name mismatch), window 1280×800 decorations:false, dev URL :1420
├─ capabilities/default.json    window "main" permissions for core, shell:allow-open, global-shortcut, notification, autostart, dialog
├─ icons/                       app icons (.ico/.png/.icns)
└─ src/
   ├─ main.rs                   entry: dev_manager_lib::run()
   └─ two files, no modules folder:
      ├─ scanner.rs             ⚠️ biggest file (~1100 lines): project detection, settings, logging, ports, Override struct
      └─ lib.rs                 (~1080 lines): all #[tauri::command]s, process lifecycle, GPU sampler, tray, shortcuts, autostart
```

---

## 4. Data model (frontend `src/types.ts` ⇄ backend serialized structs)

### Project
```
name            string              unique key used everywhere (IPC name param, events)
path            string              absolute directory
group           string              top-level folder name (groups projects in UI)
dev_script      string              detected or overridden dev script (e.g. "dev", "api:app")
run_command     string              resolved launch command shown in UI
available_scripts string[]          from package.json scripts or single default
port            number | null
framework       string              display label (Vite, Next.js, CRA, Express, React, FastAPI, Go, Rust, Rust WASM…)
status          "running"|"stopped"
pid             number | null
uptime_seconds  number | null
runtime         string              "node"|"python"|"go"|"rust"
last_run        number | null       epoch ms from history.json
has_override    boolean             true if settings.overrides has an entry for this project
components      Component[]         Go→WASM child components
```

### ProjectOverride
```
dev_script?     string
port?           number (u16)
env?            Record<string,string>
entry_file?     string   ← project-relative file path (e.g. "web.js", "app/main.py"); run command auto-built via resolve_run_command
start_command?  string   ← free-text full command; takes precedence over entry_file
```

### AppSettings (persisted to `settings.json`)
```
scan_directories   string[]
port_mappings      Record<string /*project name*/, number>
auto_start         string[]            project names started on app launch
overrides          Record<string, ProjectOverride>
theme              "dark"|"light"      (default dark)
accent             string (default "cyan"; frontend supports teal/sky/blue/violet/rose/slate)
exclude_directories string[]
```

### LogEntry
```
id       string               stable per-session unique id (monotonic backend counter)
project  string | stream "stdout"|"stderr" | level "debug"|"info"|"success"|"warn"|"error"
message  string | timestamp number (epoch ms)
```
> `level` is classified by the backend (`scanner::classify_level`) from stream + content, so the frontend colors deterministically instead of heuristically. `id` comes from a global `LOG_SEQ` counter so keys are stable for filtering/virtualization.

### ResourceStats (from get_resource_stats)
```
system_cpu number | total_memory number | used_memory number
processes  Record<projectName, { pid, cpu (%), memory (bytes) }>
gpu?       { available, vendor, utilization, memory_used_bytes, memory_total_bytes,
             processes: [{ pid, name, used_memory_bytes, utilization }] }
```

⚠️ **Naming note:** Tauri commands are invoked from JS in snake_case (e.g. `invoke("scan_projects")`, `invoke("save_settings", { settings })`). Rust function names match the JS invocation names directly (they are the Tauri command names).

---

## 5. Settings / persistence files

All live in Tauri's **app data dir** (`app.path().app_data_dir()`, e.g. `%APPDATA%\com.devmanager.app\`).

| File | Contents | Managed by |
|---|---|---|
| `settings.json` | AppSettings (scan dirs, mappings, auto-start, overrides, theme, accent, excludes) | `get_settings` / `save_settings` |
| `runtime.json` | currently "running" records `{project: {pid, port, started_at}}` — used to rebuild running state after restart | `load_runtime` / `save_runtime` |
| `history.json` | map project → last-run epoch ms | `record_run` / `save_history` / `run_history_map` |
| `logs/` | per-project `.log` files (capped at ~1 MB each rollover), 500-line in-memory buffer | `append_log` / `get_logs` / `get_all_logs` |

The app data dir is created during `setup`; `set_logs_dir` registers it. Settings/state are loaded in `setup`, and on exit all running processes are killed (`stop_all_internal`).

---

## 6. Tauri commands (Rust ⇄ JS IPC surface)

All defined in `src-tauri/src/lib.rs` and registered in `invoke_handler`:

| Command | Args | Returns | Notes |
|---|---|---|---|
| `scan_projects` | — | `Project[]` | Full scan; reapplies overrides, marks running from memory + records, sets `last_run`, sets `has_override` |
| `start_project` | `name` | `Ok/Err` | idempotent (skips if already running/in records and port open) |
| `stop_project` | `name` | `Ok/Err` | kills PID tree via `taskkill /PID x /T /F` |
| `restart_project` | `name` | `Ok/Err` | stop (500ms) then start |
| `install_deps` | `name` | `Ok/Err` | npm install / python venv+pip / cargo build / go mod tidy; emits install-started/finished |
| `start_all` | — | `Ok/Err` | starts every stopped project |
| `stop_all` | — | `Ok/Err` | kills everything + clears records |
| `check_health` | `name` | `"ready"\|"starting"\|"stopped"` | port-open check |
| `get_settings` | — | `AppSettings` | loads (and caches) settings.json |
| `save_settings` | `settings` | `Ok/Err` | writes file, updates in-memory `SETTINGS`, emits `settings-changed` |
| `list_subdirectories` | `path` | `string[]` | dirs, skips dot/node_modules — used by settings scanner UI |
| `open_in_explorer` | `path` | `Ok/Err` | `explorer` |
| `open_in_vscode` | `path` | `Ok/Err` | prefers real `Code.exe`/`Code - Insiders.exe`, else `code` |
| `open_url` | `url` | `Ok/Err` | `cmd /c start <url>` on Windows |
| `get_project_logs` | `name` | `LogEntry[]` | from in-memory buffer |
| `get_all_logs` | — | `LogEntry[]` | merged across projects |
| `get_logs_dir` | — | `string` | resolved logs folder |
| `open_logs_folder` | — | `Ok/Err` | opens logs dir in explorer |
| `set_autostart` | `enabled` | `Ok/Err` | tauri autostart plugin |
| `is_autostart_enabled` | — | `bool` | |
| `get_resource_stats` | — | `ResourceStats` | system CPU/mem + per-project process stats + GPU (cached ~2s) |

### Events the backend emits (frontend `listen()`)
| Event | Payload | Who listens |
|---|---|---|
| `process-log` | `{project, stream, message, timestamp}` | ProjectDetail, Logs |
| `process-started` | `{project, pid, port, timestamp}` | Shell (reload projects), ProjectDetail |
| `process-exited` | `{project, timestamp}` | Shell (reload), ProjectDetail |
| `install-started` | `{project, timestamp}` | — |
| `task-finished` | `{project_id, project_name, task, label, exit_code, timestamp}` | Shell (toast), ProjectDetail (clears installing) |
| `settings-changed` | `()` | Shell (reload projects) |

---

## 7. Backend implementation details

### `scanner.rs` responsibilities
- **Project detection** (`add_project`, `detect_python`, `detect_go`, `detect_rust`, nested subdir scan) in priority order: node `package.json` → python → go → rust. Aggregate framework detection for node via `detect_framework`.
- **Dev script selection**: `pick_dev_script` — prefers expected dev-ish scripts, **skips `build`/`test`-only scripts**, falls back by heuristic; `run_command_for(runtime, script)` maps to a display command.
- **Entry-file resolution**: `resolve_run_command(runtime, project_dir, entry)` builds the launch command from a picked file:
  - node → `node <file>` (`.ts`/`.mts`/`.cts` → `npx tsx <file>`)
  - python → if file contains `FastAPI(`/`uvicorn.run(` → `uvicorn <module>:<app_var> --host 127.0.0.1`, else `python <file>`
  - go → `go run <file>`; rust → `cargo run` (or `cargo run --bin <stem>` for `src/bin/*`)
- **FastAPI detection** is score-based: real `FastAPI(...)` usage, `uvicorn.run(...)`, package subdirs, common names (`web.py`, `server.py`, `app/main.py`) → module `name:app-var`.
- **Ports**: `detect_port` (CLI flags, Vite config, static mappings, defaults 5173/8000/8080), `is_port_open`, `get_free_port`.
- **Go/WASM components**: `detect_go_wasm_components` for node projects with Go wasm subdirs.
- **Settings**: lazy_static `SETTINGS` Mutex; `load_settings`/`save_settings`/`current_settings`.
- **Logging**: lazy_static `PROJECT_LOGS` (500-line cap), `append_log`, `strip_ansi` (regex), file append + rollover.
- **Runtime**: `RUNNING_PROCESSES` (in-memory), `RUNNING_RECORDS` (persisted), `save_runtime`/`load_runtime`.
- **History**: `RUN_HISTORY`, `record_run`, `run_history_map`.

### `lib.rs` responsibilities
- **Process spawn** (`start_project_internal`): builds the OS command per runtime:
  - override `start_command` **or** entry-file-derived command → `cmd /c "<cmd>"` (+ `PORT` env)
  - python → `<venv-python> -m uvicorn <script> --host 127.0.0.1 [--port N]`
  - go → `cmd /c go run .`; rust → `cmd /c <script>` (+ `--port` for trunk)
  - node → `cmd /c npm run <script> [-- --port N]`
  - If the detected port is **already open**, auto-increments to a free port and injects `PORT`.
  - Applies override env vars + auto port bump. Records running, saves history, emits `process-started`.
- **Output monitoring** (`spawn_output_monitor`): per-line stdout/stderr → `append_log` + `process-log` event; on exit → cleanup, remove record, save runtime, emit `process-exited` + a "Project stopped" notification.
- **One-off tasks** (`spawn_task_monitor`): emits `task-finished` with the exit code + notification.
- **GPU sampling**: `spawn_gpu_sampler()` background thread (Windows: nvidia-smi → fallback `\GPU Engine\*` perf counters); per-PID attribution; results cached in `GPU_CACHE` (used by `get_resource_stats`, refreshed on interval).
- **Tray**: `build_tray` — start all/stop all/show/quit; supports tray-icon click to focus.
- **Global shortcut (native)**: `settings.global_shortcut` (default `Ctrl+Alt+D`) shows/focuses the window (single-instance too).
- **Auto-start**: on setup, loops `settings.auto_start` and starts each.
- **Platform helpers**: `command()` wrapper adds `CREATE_NO_WINDOW` on Windows; `kill_pid_tree` uses taskkill; `windows_vscode_exe` path probing.

---

## 8. Frontend implementation details

### Routing (`Shell.tsx`)
Custom-chromed window (TitleBar + SizedBox sidebar). Routes:
```
"/"                 → Home          (overview)
"/project"          → Dashboard     (projects browser)
"/project/:name"    → ProjectDetail (single project)  [params.name is the project key]
"/logs"             → Logs          (global log console)
"/settings"         → Settings
```

### Key flows & state
- **Polling** (`Shell`): initial `loadProjects()`; every 3s `get_resource_stats()` → `resourceStats` store, and health check loop for running projects → `health[name]`.
- **Event → reload**: `process-started`, `process-exited`, `settings-changed` all call `loadProjects()` → UI stays in sync without manual refresh.
- **Splash screen**: hides after `loading` resolves AND a 900ms min time.
- **Theme**: `ThemeContext` toggles `document.documentElement` classes (`light`/`dark`) and `data-accent`, persists via `save_settings`.
- **Keyboard (renderer)**: `Ctrl+Shift+R` refresh, `1/2/3` navigate, `T` theme, `B` sidebar.

### ProjectRow (the active row — memoized)
- Whole row click → `/project/:name`.
- Shows FrameworkIcon, name + `framework · path` subtitle, port (`Auto` when null), StatusBadge, actions.
- **Override indicator**: when `project.has_override` → a small `Custom` pill (sliders icon) next to the port.
- Actions: running → restart/stop/open; stopped → start, **set entry file** (FileText icon, opens native dialog + saves override + refreshes), install deps.
- Stopped/running buttons differ: only one "Open" (disabled until health `ready`).

### OverridesEditor (in ProjectDetail)
- Fields: **Dev Script** (select from `available_scripts`), **Port**, **Environment Variables** (key-value list), **Entry File** (text + Browse → native dialog filtered by runtime, stores project-relative path; clearing conflicts `start_command`), **Custom Run Command** (mutually exclusive with entry file — setting one clears the other).
- `Save Overrides` → loads current settings, cleans empty values (`entry_file` trimmed, etc.), deletes the override entirely if empty, calls `save_settings`, toasts.
- Props: `override`, `defaultScript`, `availableScripts`, `defaultPort`, `projectPath`, `runtime`, `dirty`, `onOverrideChange`, `onSave`.

### Data flow for overrides (the important "new" feature)
1. User sets `entry_file` (e.g. `web.py`) via editor or row shortcut → saved into `settings.overrides[name]`.
2. `scan_projects` re-applies overrides: sets `project.has_override = true`, `dev_script`, `port`, and `run_command` via `resolve_run_command` (entry file) or `start_command` (custom) with precedence `start_command` > `entry_file` > derived script.
3. ProjectRow shows the `Custom` pill; ProjectDetail's `DeploymentInfo` shows the resolved `run_command`.
4. `start_project_internal` also honors `start_command` (or entry-derived command) at spawn time, injecting `PORT`.

---

## 9. Design system / UI conventions

- **Tokens** in `tailwind.config.js`: `primary`, `tertiary`, `secondary`, `surface`, `surface-container(-low/-highest/-lowest)`, `background`, `on-surface(-variant)`, `outline-variant`, `error`; spacing `sm/md/lg/gutter`; radius `rounded-xl`; fonts `font-display`/`font-body`/`font-code` with `font-*` utilities.
- **Dark/light**: class-based on `<html>`; **accents**: `data-accent` attribute maps to token overrides (`teal` default).
- **Icons**: ONLY import from `src/components/ui/icons.ts` barrel (lucide-react re-exports). Add new icons there.
- **Buttons**: `Button` component variants `primary | secondary | outline | ghost`, optional `icon`.
- **Barrel/pattern**: components follow small-file + explicit-prop patterns; pages import sections rather than inline everything.

---

## 10. Build / run / test

```bash
npm install                          # frontend deps
npm run dev                          # frontend only (HMR)
npm run tauri dev                    # full desktop app (dev URL http://localhost:1420)
npm run build                        # tsc -b && vite build
npm run tauri build                  # package installer(s)
```

Backend verification (workspace root `src-tauri`):
```bash
cargo check
cargo test                           # currently 1 test: project_serializes_empty_components
```
Frontend typecheck (workspace root):
```bash
npx tsc -b
```

**Conventions when changing code:**
- Do NOT add code comments unless asked; match existing style.
- Rust uses snake_case for commands/IPC; frontend uses camelCase TS types that mirror serde field names.
- Any new icon must be added to `icons.ts`.
- Keep command names stable (used by frontend + docs).

---

## 11. Known quirks / gotchas

- `package.json` name is `dev-manager`, `tauri.conf.json` productName/identifier is `DevDock`/`com.devmanager.app` — mismatch is intentional.
- `ProjectTable.tsx` is dead code (not imported); don't build on it by default — use `ProjectRow`/`ProjectTree`.
- `server.js` is a legacy prototype; ignore it.
- Windows-specific: `cmd /c` wrapping everywhere (npm scripts, custom commands), `taskkill /T /F` for tree kill, `CREATE_NO_WINDOW` (`0x08000000`) to avoid console popups.
- Vite dev server must run on **1420** for `tauri dev` (configured in `tauri.conf.json` `devUrl` + vite config).
- `run-tauri.bat` at repo root is a convenience launcher.
- `check_health` returns "starting" when the port is closed but the process is known — openable UI button stays disabled until "ready".
- Overrides + port: if the override port is busy, runtime auto-increments and injects `PORT`; the UI port column shows the override/default, not the live bumped port (current behavior).