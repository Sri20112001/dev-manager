# DevDock

DevDock is a Windows-first desktop app (it also builds on Linux and macOS, where it is less tested) built with [Tauri 2](https://tauri.app/) and [React 19](https://react.dev/). It scans local directories for development projects (Node, Tauri desktop apps, Python/FastAPI, Go, Rust), detects their framework and dev script, resolves a port, and lets the user **launch, stop, restart, monitor, and log** their dev servers from a single, tray-friendly dashboard — including live per-process resource monitoring and GPU utilization.

> This README doubles as a self-contained engineering context document. It is kept in sync with the codebase so it can be used as reference context for AI assistants.

---

## 1. Features

- **Android-style splash screen** — a branded launch screen shows while projects load.
- **Dashboard (Home)** — overview of projects, running servers, framework breakdown, and real-time system resource usage (CPU, memory, GPU), including per-project process stats.
- **Project browser** — recursive project tree grouped by scan directory, with workspaces nesting their child services. Per-project actions: start, stop, restart, open in browser, open in VS Code, open in Explorer, install deps, set entry file.
- **Project detail** — a mini observability dashboard per project:
  - Deployment info (status, PID, uptime, port, active script) plus CPU and GPU VRAM readouts.
  - **Live resource charts** — rolling CPU / memory / GPU-utilization sparklines.
  - **Live log console** with follow/auto-scroll, copy, and clear (`stdout`/`stderr`, ANSI-stripped).
  - Per-project **overrides** for dev script, port, environment variables, **entry file**, and **custom run command**.
- **Workspaces & services** — a directory with runnable descendants becomes a *workspace* orchestration node; starting/stopping/restarting it cascades to all nested services. If the directory has a dev script of its own, it is listed inside as `<name> (root)`; starting the workspace leaves that one alone, because it usually starts the other services itself. Its status is derived from children (`running` / `partial` / `stopped`).
- **Component detection** — Node projects can carry Go→WebAssembly child components (e.g. Ai-Studio's `go/` wasm build), surfaced as a `components` list on the project.
- **Language support**:
  - Node/npm projects (Vite, Next.js, CRA, Express, React, …) → `npm run <script>`
  - **Tauri desktop apps** (detected via `src-tauri/`, `@tauri-apps/cli`, or a `tauri` npm script) → `npm run tauri dev` (service type `desktop`, no port)
  - Python **FastAPI** projects via `uvicorn`, with virtual-environment detection (`.venv`/`venv`)
  - **Rust WASM** projects (`cdylib` + wasm toolchain) via `trunk serve` (default `8080`) or `wasm-pack build`
  - **Native Rust** projects (`cargo run`)
  - **Go** projects (`go run .`)
- **GPU monitoring** — global GPU utilization/VRAM (via `nvidia-smi`) with a Windows performance-counter fallback, and per-PID GPU utilization attributed to running projects (particularly useful for Python workloads).
- **Settings** — configure scan directories, exclude folders, static port mappings, per-project overrides, auto-start projects, theme (light/dark) + accent color presets, and launch-at-login.
- **System tray** — start all / stop all / show / quit from the tray menu; left-click the icon to focus the window.
- **Global shortcut** — `Ctrl+Alt+D` shows/focuses the window from anywhere (change it in Settings → Appearance; works via single-instance too). In-app shortcuts (all `Ctrl+Shift`): `1` home, `2` logs, `3` settings, `R` refresh, `T` toggle theme, `B` sidebar.
- **Notifications** — alerts when a project starts/stops and when dependency installs finish.
- **State persistence** — running processes are persisted to `runtime.json` so state survives app restarts; run history is kept in `history.json`.

---

## 2. Tech Stack

| Layer | Tech |
|---|---|
| Desktop shell | Tauri 2 (Rust), `tauri-build` = `2`, edition 2021 |
| Frontend | React 19, TypeScript (strict, `tsc -b`), Vite 6 |
| Styling | Tailwind CSS 3.4, Material-3-inspired design tokens, light/dark + accent presets |
| State | Zustand 5 (cross-tab store) + React Router 7 |
| Icons | `lucide-react` via a single barrel file (`src/components/ui/icons.ts`) |
| Rust crates | `sysinfo` (0.30), `serde`/`serde_json`, `lazy_static`, `regex` |
| Tauri plugins | shell, single-instance, global-shortcut, notification, dialog, autostart |
| JS runtime deps | `@tauri-apps/api` (core IPC/events), `@tauri-apps/plugin-dialog` |

**Package naming note:** the npm/Cargo package name is `dev-manager` while the Tauri `productName`/`identifier` is `DevDock` / `com.devmanager.app` — this mismatch is intentional.

---

## 3. Repository Structure

```
dev-manager/
├─ CONTEXT.md                 ← comprehensive engineering context (this document's sibling)
├─ README.md                  ← this file (overview + engineering context)
├─ package.json               ← frontend scripts/deps (name: dev-manager, version 1.0.0)
├─ vite.config.ts             ← Vite config (dev port 1420, Tauri plugins)
├─ tailwind.config.js         ← design tokens (colors, fonts, spacing, border radius)
├─ index.html                 ← frontend HTML entry
├─ server.js                  ← ⚠️ LEGACY node-only prototype; NOT part of the current app
├─ src/                       ← React frontend
├─ src-tauri/                 ← Rust backend
├─ run-tauri.bat              ← convenience launcher
└─ docs/                      ← deep-dive docs (architecture, detection, process mgmt, logging, ports, config, id migration)
```

### Frontend `src/`
```
src/
├─ main.tsx                     ReactDOM root + BrowserRouter + App
├─ index.css                    Tailwind entry + tokens/animations
├─ App.tsx                      <ToastProvider><Shell/></ToastProvider>
├─ types.ts                     ⚠️ ALL shared TS types (Project, ProjectOverride, AppSettings, LogEntry, ResourceStats, GpuStats, Component)
├─ icons/AppLogo.tsx            branded logo
├─ context/
│  ├─ ProjectsContext.tsx       Zustand store: projects, health, resourceStats + actions (load/start/stop/restart/deps/startAll/stopAll)
│  └─ ThemeContext.tsx          Zustand store: theme (dark/light) + accent (teal/sky/blue/violet/rose/slate), persisted via save_settings
├─ hooks/
│  └─ useProcessMetrics.ts      Builds a rolling 240-point CPU/mem/GPU series for one project from resourceStats
├─ pages/
│  ├─ Home.tsx                  Dashboard/summary page (route "/"): stat cards, system resources, framework breakdown, running/recent lists
│  ├─ Project.tsx               Projects browser (route "/project"): search/filter/sort, ProjectTree, start/stop/group actions, "set entry file" handler
│  ├─ ProjectDetail.tsx         Per-project page (route "/project/:id"): header actions, resource chart, DeploymentInfo/WorkspaceDetail, OverridesEditor, LogConsole
│  ├─ Logs.tsx                  Global log viewer (route "/logs"): follow/filter/clear + open logs folder
│  └─ Settings.tsx              Settings page (route "/settings"): tabs of setting sections
├─ components/
│  ├─ ui/                       Button, Badge, Toast, TitleBar, Sidebar, SplashScreen, SearchBar,
│  │                            SearchMenu, ConfirmDialog, FrameworkIcon, icons.ts (barrel), searchOptions.ts
│  ├─ home/                     Shell (layout+routes+events), HomeHeader, StatCard, Meter, Panel,
│  │                            SystemResourcesPanel, FrameworkBreakdown, RunningProjectsList, RecentlyRunList, SkeletonCard
│  ├─ project/                  ProjectTree (recursive workspaces), WorkspaceNode, ProjectRow (memoized),
│  │                            ProjectTable (⚠️ NOT currently used), GroupHeader, StatusBadge
│  ├─ project-detail/           ProjectDetailHeader, DeploymentInfo, WorkspaceDetail, OverridesEditor,
│  │                            ResourceChart, LogConsole, LogPanel, InfoTile
│  └─ settings/                 SettingsTabs, ScanningSection, AppearanceSection, PortMappingsSection, AutoStartSection, TextField, ListItem, SettingsSection, SettingsFooter, SettingsButton, EmptyHint
└─ utils/format.ts              formatMemory() etc.
```

### Backend `src-tauri/`
```
src-tauri/
├─ Cargo.toml                   lib name = dev_manager_lib; crate-type [lib, cdylib, staticlib]
├─ tauri.conf.json              productName "DevDock" (package name mismatch intentional); window 1280×800, min 900×600, decorations: false; dev URL :1420
├─ capabilities/default.json    window "main" permissions for core, shell:allow-open, global-shortcut, notification, autostart, dialog
├─ icons/                       app icons (.ico/.png/.icns)
└─ src/
   ├─ main.rs                   entry: dev_manager_lib::run()
   └─ two files (no modules folder):
      ├─ scanner.rs             (~1500 lines): project detection, workspaces, settings, logging, ports, overrides, id derivation, schema migration
      └─ lib.rs                 (~1200 lines): all #[tauri::command]s, process lifecycle, GPU sampler, tray, shortcuts, autostart
```

---

## 4. Data Model

### Project (frontend `Project` ⇄ backend serialized struct)

| Field | Type | Notes |
|---|---|---|
| `id` | string | **Immutable identity** — 16-char hex (FNV-1a 64-bit hash of the normalized absolute path). Key used everywhere: IPC, events, runtime records, history, overrides, metrics, logs, routes. Same path → same ID. |
| `name` | string | display-only |
| `path` | string | canonical absolute path (source of `id`) |
| `group` | string | top-level scan-directory name (groups projects in UI) |
| `kind` | `"service"` \| `"workspace"` | service = runnable process; workspace = orchestration node with `children` (a workspace owns no OS process) |
| `service_type` | `"web_server"` \| `"desktop"` \| `"process"` \| `"workspace"` | web_server needs/has a port; desktop = Tauri app (no port); process = CLI/worker (no port) |
| `parent_id` | string \| null | id of the immediate parent workspace, if nested |
| `children` | string[] | ids of immediate child nodes (workspaces and services) |
| `is_root_script` | boolean | the workspace directory's own dev script; bulk starts skip it |
| `dev_script` | string | detected or overridden dev script (e.g. `dev`, `main:app`, `trunk serve`, `go run .`, `cargo run`) |
| `run_command` | string | resolved launch command shown in UI |
| `available_scripts` | string[] | from `package.json` scripts or a single default per runtime |
| `port` | number \| null | resolved port (FastAPI defaults `8000`, trunk `8080`; node from CLI flags, vite config, mappings, or known names) |
| `framework` | string | display label (Vite, Next.js, CRA, Express, React, Tauri, FastAPI, Go, Rust, Rust WASM (Trunk), Workspace, …) |
| `status` | `"running"` \| `"partial"` \| `"stopped"` | workspaces derive status from children |
| `pid` | number \| null | |
| `uptime_seconds` | number \| null | |
| `runtime` | `"node"` \| `"tauri"` \| `"python"` \| `"go"` \| `"rust"` \| `"workspace"` | |
| `last_run` | number \| null | epoch ms from history.json |
| `has_override` | boolean | true if `settings.overrides` has an entry for this project id |
| `components` | Component[] | Go→WASM child components |

`Component`: `{ name, path, kind: "go", target: "wasm", build_script?: string, port?: number | null }`

### ProjectOverride (keyed by project id in `settings.overrides`)
```
dev_script?     string               override the picked script
port?           number (u16)         override the port
env?            Record<string,string>  extra env vars (PORT is injected automatically when the port is bumped)
entry_file?     string               project-relative file path (e.g. "web.js", "app/main.py");
                                     run command auto-built via resolve_run_command
start_command?  string               free-text full command; takes precedence over entry_file
```

### AppSettings (persisted to `settings.json`)
```
scan_directories    string[]
port_mappings       Record<projectId, number>
auto_start          string[]          project ids started on app launch
overrides           Record<projectId, ProjectOverride>
theme               "dark" | "light"  (default dark)
accent              string            frontend supports teal/sky/blue/violet/rose/slate
exclude_directories string[]
schema_version      number           1 = legacy name-keyed, 2 = id-keyed (current)
```

### LogEntry
```
project_id   string          authoritative key (project id)
project_name string?         display name (included in event payloads)
stream       "stdout"|"stderr"
message      string
timestamp    number          epoch ms
```

### ResourceStats (from `get_resource_stats`)
```
system_cpu   number
total_memory number
used_memory  number
processes    Record<projectId, { pid, cpu (%), memory (bytes) }>
gpu?         { available, vendor, utilization, memory_used_bytes, memory_total_bytes,
               processes: [{ pid, name, used_memory_bytes, utilization }] }
```

⚠️ **Naming note:** Tauri commands are invoked from JS in snake_case (e.g. `invoke("scan_projects")`, `invoke("save_settings", { settings })`). Rust function names match the JS invocation names directly (they are the Tauri command names).

---

## 5. Settings / Persistence Files

All live in Tauri's **app data dir** (`app.path().app_data_dir()`, e.g. `%APPDATA%\com.devmanager.app\`).

| File | Contents | Managed by |
|---|---|---|
| `settings.json` | AppSettings (scan dirs, mappings, auto-start, overrides, theme, accent, excludes, schema_version) | `get_settings` / `save_settings` |
| `runtime.json` | currently "running" records `{projectId: {pid, port, started_at, verified}}` — used to rebuild running state after restart | `load_runtime` / `save_runtime` |
| `history.json` | map projectId → last-run epoch ms | `record_run` / `save_history` / `run_history_map` |
| `logs/` | per-project `.log` files (capped at ~1 MB each, rolled over to `.old.log`), 500-line in-memory buffer | `append_log` / `get_logs` / `get_all_logs` |

- The app data dir is created during `setup`; `set_logs_dir` registers it.
- On exit, all running processes are killed (`stop_all_internal`).
- **Schema migration (v1 → v2):** on startup, if `schema_version < 2`, `migrate_name_to_id` remaps all name-keyed data (overrides, port mappings, auto-start, runtime records, history) to ids. Keys remap only when exactly one project carries that name; ambiguous/missing names are dropped (re-created next scan).

---

## 6. Tauri Commands (Rust ⇄ JS IPC Surface)

All defined in `src-tauri/src/lib.rs` and registered in `invoke_handler`. **All per-project commands take the project `id` (not the name).**

| Command | Args | Returns | Notes |
|---|---|---|---|
| `scan_projects` | — | `Project[]` | Recursive scan; reapplies overrides, marks running from memory + verified records, derives workspace status from children, sets `last_run`, sets `has_override` |
| `start_project` | `id` | `Ok/Err` | idempotent (skips if already running/records open); **workspaces cascade to all child services** |
| `stop_project` | `id` | `Ok/Err` | kills PID tree via `taskkill /PID x /T /F`; **workspaces cascade** |
| `restart_project` | `id` | `Ok/Err` | stop (500ms) then start; **workspaces restart their running children** |
| `install_deps` | `id` | `Ok/Err` | npm install / python venv+pip / `cargo build` / `go mod tidy`; emits install-started/finished; **workspaces reject** (install on services) |
| `start_all` | — | `Ok/Err` | starts every stopped service (skips workspaces) |
| `stop_all` | — | `Ok/Err` | kills everything + clears records |
| `check_health` | `id` | `"ready"` \| `"starting"` \| `"running"` \| `"stopped"` | port-open check |
| `get_settings` | — | `AppSettings` | loads (and caches) settings.json |
| `save_settings` | `settings` | `Ok/Err` | writes file, updates in-memory SETTINGS, emits `settings-changed` |
| `list_subdirectories` | `path` | `string[]` | dirs, skips dot/node_modules — used by settings scanner UI |
| `open_in_explorer` | `path` | `Ok/Err` | `explorer` |
| `open_in_vscode` | `path` | `Ok/Err` | prefers real `Code.exe`/`Code - Insiders.exe`, else `code` |
| `open_url` | `url` | `Ok/Err` | `cmd /c start <url>` on Windows |
| `get_project_logs` | `id` | `LogEntry[]` | from in-memory buffer |
| `clear_logs` | `ids` (or `null` for all) | — | Forgets stored log lines; log files on disk are kept |
| `get_all_logs` | — | `LogEntry[]` | merged across projects |
| `get_logs_dir` | — | `string` | resolved logs folder |
| `open_logs_folder` | — | `Ok/Err` | opens logs dir in explorer |
| `set_autostart` | `enabled` | `Ok/Err` | tauri autostart plugin |
| `is_autostart_enabled` | — | `bool` | |
| `get_resource_stats` | — | `ResourceStats` | system CPU/mem + per-project process stats + GPU (cached ~2s) |

### Events the backend emits (frontend `listen()`)
| Event | Payload | Who listens |
|---|---|---|
| `process-log` | `{project_id, project_name, stream, message, timestamp}` | ProjectDetail, Logs |
| `process-started` | `{project_id, project_name, pid, port, timestamp}` | Shell (reload projects), ProjectDetail |
| `process-exited` | `{project_id, project_name, timestamp}` | Shell (reload), ProjectDetail |
| `install-started` | `{project_id, project_name, timestamp}` | — |
| `task-finished` | `{project_id, project_name, task, label, exit_code, timestamp}` (`task`: `install`, `script`, `command`) | Shell (toast), ProjectDetail (clears installing) |
| `close-requested` | number of running servers | Shell (asks whether to quit or stay in the tray) |
| `settings-changed` | `()` | Shell (reload projects) |

### Frontend routes
```
"/"             → Home          (overview)
"/project"      → Project       (projects browser)
"/project/:id"  → ProjectDetail (single project; param is the project id)
"/logs"         → Logs          (global log console)
"/settings"     → Settings
```

---

## 7. How It Works

### Project detection (`scanner.rs`)
Recursive scan (max depth 12) per configured scan directory. A directory becomes a **workspace** when it has runnable descendants; otherwise it is a **service**. A workspace's own runnable script is an extra child service (`is_root_script`, id `<workspace id>-root`). Each node carries a deterministic `id = project_id_from_path(path)` (FNV-1a 64-bit over the canonicalized, lowercased-on-Windows, trailing-separator-trimmed absolute path).

Detection priority for a runnable directory:
1. **Node/Tauri** — `package.json` with scripts. Tauri apps detected via `src-tauri/` dir, `tauri` npm script, or `@tauri-apps/cli` dep → runtime `tauri`, service_type `desktop`. Otherwise runtime `node`, service_type `web_server`, framework via `detect_framework` (Next.js → Vite → CRA → Express → React → Node).
2. **Python/FastAPI** — `pyproject.toml`/`requirements.txt`/`Pipfile`/`environment.yml`/`setup.py`/`.py` files containing `fastapi`/`uvicorn`. Entry file + app variable are scored/picked heuristically (`uvicorn.run(...)`, `FastAPI(...)`, common names). Default port `8000`.
3. **Go** — `go.mod` + `main.go` → `go run .` (port from mappings only).
4. **Rust** — a `Cargo.toml` containing `[package]`:
   - WASM (`cdylib` + wasm-bindgen/trunk/yew/leptos/dioxus/…) → `trunk serve` (default `8080`, service_type `web_server`) or `wasm-pack build` (`process`).
   - Native (`src/main.rs` or `[[bin]]`) → `cargo run` (`process`).

**Dev script selection** (`pick_dev_script`) prefers `dev`/`start`/`dev:server`/`dev:client`/`serve`/`dev:start`, skips build/test/lint-only scripts, then falls back heuristically.

**Entry-file resolution** (`resolve_run_command`):
- node → `node <file>` (`.ts`/`.mts`/`.cts` → `npx tsx <file>`)
- python → if the file contains `FastAPI(`/`uvicorn.run(` → `uvicorn <module>:<app_var> --host 127.0.0.1`, else `python <file>`
- go → `go run <file>`; rust → `cargo run` (or `cargo run --bin <stem>` for `src/bin/*`)

**Go/WASM components** — immediate subdirs with a `go.mod` that import `syscall/js` (or a wasm npm script exists) become `go`/`wasm` Components with a build script.

### Ports (`detect_port`)
Resolved from: CLI flags in the script (`--port`, `--server.port`, `PORT=`) → static `port_mappings[id]` → Vite config `server.port` → known defaults/names. FastAPI defaults `8000`, trunk `8080`. **If the detected port is already open at launch, it auto-increments to a free one and injects `PORT` into the child env.**

### Process management (`lib.rs`)
`start_project_internal` builds the OS command per runtime (through `shell_command`: `cmd /D /S /C "<line>"` on Windows with `CREATE_NO_WINDOW`, `sh -c` elsewhere):
- override `start_command` **or** entry-file-derived command → `cmd /c "<cmd>"` (+ `PORT` env)
- python → `<venv-python> -m uvicorn <script> --host 127.0.0.1 [--port N]`
- go → `cmd /c go run .`; rust → `cmd /c <script>` (+ `--port` for trunk)
- tauri → `npm run tauri dev`
- node → `cmd /c npm run <script> [-- --port N]`

Each child gets stdout/stderr piped to a per-line monitor thread (`spawn_output_monitor`) that strips ANSI, appends to the in-memory buffer + disk log, and emits `process-log`. On exit it cleans up runtime records, saves `runtime.json`, emits `process-exited`, and shows a "Project stopped" notification. Runs are recorded in `history.json`.

### Runtime/health semantics
- In-memory `RUNNING_PROCESSES` (id-keyed) = processes this session owns → `running`.
- `runtime.json` records survive restarts but are **tentative**: `verified: true` only when ownership was confirmed at spawn time; a migrated/restored record with a live PID + open port is treated as a hint (`verified: false`) and only re-surfaced as running if its port is open.
- Workspace status is derived after child statuses resolve: all running → `running`, some → `partial`, none → `stopped`.

### GPU sampling (`spawn_gpu_sampler`)
Background thread (UI never blocks), cached ~2s in `GPU_CACHE`:
- NVIDIA: `nvidia-smi` global utilization + VRAM and per-process compute apps; per-PID utilization from Windows `\GPU Engine\*` performance counters.
- Fallback (any vendor on Windows): aggregate GPU Engine utilization counters + per-PID attribution to running projects.

### System integration
- **Closing the window** quits when nothing is running; otherwise it asks whether to stop the servers and quit, or stay in the tray.
- **Damaged settings**: an unreadable `settings.json` is kept as `settings.damaged-<time>.json` and reported, never overwritten.
- **Tray** (`build_tray`): Start All / Stop All / Show / Quit; left-click focuses the window.
- **Global shortcut**: `settings.global_shortcut` (default `Ctrl+Alt+D`, empty = off) shows/focuses the window (also via single-instance).
- **Auto-start**: on `setup`, loops `settings.auto_start` and starts each id.
- **Single instance**: a second launch focuses the existing window.

---

## 8. Frontend Implementation Notes

### Key flows & state (`Shell.tsx`)
- **Polling**: initial `loadProjects()`; every 3s `get_resource_stats()` → `resourceStats` store, and a health-check loop for running projects → `health[id]`.
- **Event → reload**: `process-started`, `process-exited`, `settings-changed` all call `loadProjects()` → UI stays in sync.
- **Splash screen**: hides after `loading` resolves AND a 900ms min time.
- **Theme**: `ThemeContext` toggles `document.documentElement` classes (`light`/`dark`) and `data-accent`, persists via `save_settings`.
- **Keyboard (renderer)**: all with `Ctrl+Shift`: `R` refresh, `1` home, `2` logs, `3` settings, `T` theme, `B` sidebar.

### ProjectRow (the active row — memoized)
- Whole-row click → `/project/:id`.
- Shows FrameworkIcon, name + `framework · path`, port (`Auto` when null), StatusBadge, actions.
- **Override indicator**: when `project.has_override` → a small `Custom` pill (sliders icon) next to the port.
- Actions: running → restart/stop/open; stopped → start, **set entry file** (FileText icon, opens native dialog + saves override + refreshes), install deps.

### OverridesEditor (in ProjectDetail)
- Fields: **Dev Script** (select from `available_scripts`), **Port**, **Environment Variables** (key-value list), **Entry File** (text + Browse → native dialog filtered by runtime, stores project-relative path; clearing conflicts `start_command`), **Custom Run Command** (mutually exclusive with entry file — setting one clears the other).
- `Save Overrides` → loads current settings, cleans empty values, deletes the override entirely if empty, calls `save_settings`, toasts.
- Data flow: override saved → `scan_projects` re-applies it (`has_override`, `dev_script`, `port`, `run_command` via `resolve_run_command` or `start_command`, precedence `start_command` > `entry_file` > derived script) → UI shows the `Custom` pill and resolved `run_command`.

### Design system / UI conventions
- **Tokens** in `tailwind.config.js`: `primary`, `tertiary`, `secondary`, `surface`, `surface-container(-low/-highest/-lowest)`, `background`, `on-surface(-variant)`, `outline-variant`, `error`; spacing `sm/md/lg/gutter`; radius `rounded-xl`; fonts `font-display`/`font-body`/`font-code`.
- **Dark/light**: class-based on `<html>`; **accents**: `data-accent` attribute maps to token overrides (teal default).
- **Icons**: ONLY import from `src/components/ui/icons.ts` barrel (lucide-react re-exports). Add new icons there.
- **Buttons**: `Button` component variants `primary | secondary | outline | ghost`, optional `icon`.

---

## 9. Build / Run / Test

```bash
npm install            # frontend deps
npm run dev            # frontend only (HMR at http://localhost:1420)
npm run tauri dev      # full desktop app
npm run build          # tsc -b && vite build
npm run tauri build    # package installer(s)
```

Backend verification (workspace root `src-tauri`):
```bash
cargo check
cargo test             # 2 tests: project serialization + deterministic id
```

Frontend typecheck:
```bash
npx tsc -b
```

---

## 10. Conventions & Gotchas

- Do NOT add code comments unless asked; match existing style.
- Rust uses snake_case for commands/IPC; frontend uses camelCase TS types that mirror serde field names.
- Any new icon must be added to `src/components/ui/icons.ts`.
- Keep command names stable (used by frontend + docs).
- `ProjectTable.tsx` is dead code (not imported); use `ProjectRow`/`ProjectTree`/`WorkspaceNode`.
- `server.js` is a legacy node-only prototype; ignore it.
- Windows-specific: `cmd /c` wrapping everywhere, `taskkill /T /F` for tree kills, `CREATE_NO_WINDOW` (`0x08000000`) to avoid console popups.
- Vite dev server must run on **1420** for `tauri dev` (configured in `tauri.conf.json` `devUrl` + vite config).
- `check_health` returns `"starting"` when the port is closed but the process is known; the open-in-browser button stays disabled until `"ready"`.
- Overrides + port: if the override port is busy, runtime auto-increments and injects `PORT`; the UI port column shows the override/default, not the live bumped port (current behavior).
- Workspaces are orchestration containers — `install_deps` is rejected on them; install on the services they contain.

---

## 11. Documentation

See the [`docs/`](docs/) folder for deeper explanations: architecture, project detection, process management, port discovery, logging, configuration, and the project-id migration (v1 → v2).