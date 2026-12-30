# Architecture

DevDock is a Tauri 2 desktop application with a Rust backend and a React/TypeScript frontend. The backend owns all state that matters (running processes, logs, settings, runtime records); the frontend is a thin presentation layer that talks to the backend exclusively through the Tauri IPC layer (`invoke` and event emitters).

## High-Level Overview

```
┌──────────────────────────────┐          ┌───────────────────────────────┐
│  React Frontend (WebView)    │          │  Rust Backend (Tauri)         │
│                              │          │                               │
│  Pages / Components          │  IPC      │  lib.rs                       │
│  Zustand stores              │ <───────> │    Tauri commands             │
│  ThemeContext /              │  events   │    tray / shortcut / autostart│
│  ProjectsContext             │          │  scanner.rs                   │
│                              │          │    detection, logs, settings  │
└──────────────────────────────┘          └───────────────┬───────────────┘
                                                          │ spawn/kill
                                                   ┌──────▼───────┐
                                                   │  Child proc  │
                                                   │  (npm, uvicorn)
                                                   └──────────────┘
```

The app never talks to a server or network service for its own data; everything is local on disk and in memory.

## Backend (Rust)

Two source files in `src-tauri/src/`:

### `scanner.rs`

Stateless helpers and shared in-memory state:

- **Global state** (via `lazy_static` mutexes):
  - `RUNNING_PROCESSES` — live `RunningProcess { pid, port, start_time }` map, keyed by project name.
  - `RUNNING_RECORDS` — persisted view of the same, keyed by project name.
  - `SETTINGS` — the current `AppSettings` (cache of `settings.json`).
  - `PROJECT_LOGS` — in-memory ring buffer of `LogEntry` per project.
  - `RUN_HISTORY` — last-run timestamp per project.
  - `LOGS_DIR` — the resolved app-data logs directory.
- **Pure logic**: project detection, framework detection, port discovery, ANSI stripping, log rotation, port liveness checks, JSON persistence of settings/runtime/history.
- Nothing here spawns processes or talks to the OS process table directly; that lives in `lib.rs`.

### `lib.rs`

The orchestrator and Tauri integration layer:

- All `#[tauri::command]` handlers (the IPC surface, see below).
- Process lifecycle: `start_project_internal`, `stop_project`, `restart_project`, `start_all`, `stop_all`, `install_deps`.
- Output streaming: spawns reader threads per child process that append to logs and emit `process-log` events.
- Notifications on process exit and install completion.
- System tray menu (`build_tray`) and left-click-to-show behavior.
- Global shortcut (`settings.global_shortcut`, default `Ctrl+Alt+D`) to show the main window.
- Single-instance plugin: a second launch focuses the existing window.
- Resource stats polling via `sysinfo`.
- On app exit (`RunEvent::Exit`), all running projects are killed.

## Frontend (React + TypeScript)

### Pages (`src/pages`)

| Page | Purpose |
| --- | --- |
| `Home.tsx` | Project tree grouped by directory; per-project actions. |
| `Dashboard.tsx` | Summary cards, running servers, CPU/memory usage. |
| `ProjectDetail.tsx` | Per-project view with controls and live logs. |
| `Logs.tsx` | Global/aggregate log viewer. |
| `Settings.tsx` | Scan dirs, excludes, port mappings, overrides, auto-start, theme, launch-at-login. |

### State (`src/context`)

Zustand stores bridge the UI to IPC:

- `ProjectsContext.tsx` — `Project[]`, health map, `ResourceStats`, and actions (`loadProjects`, `start/stop/restart`, `installDeps`, `startAll`/`stopAll`).
- `ThemeContext.tsx` — theme persistence by reading/writing `settings.theme` through IPC.

### Types (`src/types.ts`)

Mirrors the Rust serde structs: `Project`, `LogEntry`, `AppSettings`, `ProjectOverride`, `ResourceStats`, `ProcessStat`, `HealthStatus`.

## IPC Contract

### Commands (frontend → backend)

| Command | Description |
| --- | --- |
| `scan_projects` | Returns the full list of detected projects with status, pid, port, uptime, last-run. |
| `start_project` / `stop_project` / `restart_project` | Lifecycle control for a single named project. Runs the appropriate command per runtime: `npm run <script>`, `uvicorn <module>:<app>`, `go run .`, `cargo run`, or `trunk serve` / `wasm-pack build` for Rust WASM. |
| `install_deps` | Runs dependency install for a project. |
| `start_all` / `stop_all` | Batch lifecycle control. |
| `check_health` | Returns `"ready"` / `"starting"` / `"stopped"` for a project. |
| `get_settings` / `save_settings` | Read/write `AppSettings`. |
| `list_subdirectories` | Enumerate child dirs of a path (used by settings UI). |
| `open_in_explorer` / `open_in_vscode` / `open_url` | OS integration helpers. |
| `get_project_logs` / `get_all_logs` | Log retrieval. |
| `get_logs_dir` / `open_logs_folder` | Logs location helpers. |
| `set_autostart` / `is_autostart_enabled` | Launch-at-login control. |
| `get_resource_stats` | System + per-project CPU/memory. |

### Events (backend → frontend)

| Event | Payload | Meaning |
| --- | --- | --- |
| `process-log` | `{ project, stream, message, timestamp }` | One line of stdout/stderr. |
| `process-started` | `{ project, pid, port, timestamp }` | Project launched. |
| `process-exited` | `{ project, timestamp }` | Project process ended. |
| `install-started` | `{ project_id, project_name, timestamp }` | Dependency install began. |
| `task-finished` | `{ project_id, project_name, task, label, exit_code, timestamp }` | An install, script or quick command ended. |
| `settings-changed` | `()` | Settings were saved. |

## Persistence (`app_data_dir`)

| File | Contents |
| --- | --- |
| `settings.json` | `AppSettings` (see `configuration.md`). |
| `runtime.json` | Currently running processes (pid/port/started_at). |
| `history.json` | Last-run timestamp per project. |
| `logs/` | One `.log` file per project (rotated to `.old.log`). |

## Process & Thread Model

- One child OS process per running project.
- Per child: a stdout reader thread and a stderr reader thread, plus a waiter thread that blocks on `child.wait()`.
- `sysinfo` `System` instance guarded by a `Mutex`; resource polling is synchronous on the command.
- Tray and shortcut handlers run on Tauri's event loop.
