# Process Management

This document describes how DevDock spawns, tracks, monitors, and terminates child processes, and how it reconstructs state after an app restart.

## Single-Project Lifecycle

```
start_project(name)
  ├─ guards: already in RUNNING_PROCESSES? → no-op
  │           persisted running record w/ open port? → no-op (assume alive)
  └─ start_project_internal(name)
       ├─ resolve project (fresh scan) + apply overrides
       ├─ choose runtime command (node vs python) and port
       ├─ if port busy → auto-pick next free port (port+1..)
       ├─ spawn child (piped stdout/stderr)
       ├─ insert_running → RUNNING_PROCESSES + RUNNING_RECORDS + save runtime.json
       ├─ record_run → history.json
       ├─ emit process-started
       └─ spawn_process_monitor
```

### Runtime selection

- **Node**: `cmd /c npm run <script>` (with optional `-- --port <n>`).
- **Python (FastAPI)**: `<venv-python> -m uvicorn <module>:<app> --host 127.0.0.1 [--port <n>]`, using the project's `.venv`/`venv` interpreter when it exists, otherwise fallback to system `python`.
- **Go**: `cmd /c go run .`.
- **Rust (native)**: `cmd /c cargo run`.
- **Rust (WASM)**: runs the detected dev script directly, e.g. `cmd /c trunk serve [--port <n>]` or `cmd /c wasm-pack build`.

### Extra environment

Per-project overrides (`settings.overrides[name].env`) are applied to the child environment. When a port is auto-assigned because the desired port was busy, a `PORT` env var is injected as well.

## Tracking Structures

| Structure | Where | Purpose |
| --- | --- | --- |
| `RUNNING_PROCESSES: Mutex<HashMap<String, RunningProcess>>` | memory (`scanner.rs`) | Live bookkeeping; `RunningProcess { pid, port, start_time }`. |
| `RUNNING_RECORDS: Mutex<HashMap<String, RunningRecord>>` | memory + `runtime.json` | Durable view used to restore state on restart. |
| `RUN_HISTORY: Mutex<HashMap<String, f64>>` | memory + `history.json` | Last-run timestamp per project. |

For a single project, `RUNNING_PROCESSES` and `RUNNING_RECORDS` are kept in sync by `insert_running` / `remove_running`.

## Output Streaming & Exit Monitoring

`spawn_output_monitor` takes the child and:

1. Spawns a **stdout reader thread** — for each line: strips ANSI, appends to the project log, and emits a `process-log` event.
2. Spawns a **stderr reader thread** — same handling with `stream: "stderr"`.
3. Spawns a **waiter thread** that joins both readers, then calls `child.wait()`.

After the child exits, `spawn_process_monitor`'s `on_exit` callback:
- Removes the project from `RUNNING_PROCESSES` and `RUNNING_RECORDS`.
- Persists `runtime.json`.
- Emits a desktop notification ("Project stopped: <name>") via the notification plugin.

The waiter thread also emits a `process-exited` event.

## Install Workflow

`install_deps` builds a shell command:
- **Node**: `npm install`.
- **Rust (WASM/native)**: `cargo build`.
- **Go**: `go mod tidy`.
- **Python**: `build_python_install_command` — creates `.venv` if missing, then runs `pip install` with:
  - `-r requirements.txt` when a requirements file exists,
  - `-e .` when only `pyproject.toml` exists,
  - otherwise a bare `pip install`.

The child runs through `spawn_install_monitor`, which emits `install-started`, then `install-finished` + a notification when the process completes.

## Batch Operations

- **`start_all`**: scans projects and starts every project whose status is `stopped` and which isn't already tracked as running.
- **`stop_all` / `stop_all_internal`**: drains `RUNNING_PROCESSES`, unions with the persisted `RUNNING_RECORDS`, kills each PID tree once (deduped), clears running records, and saves `runtime.json`.

`stop_all_internal` is also invoked on `RunEvent::Exit` so no orphaned dev servers survive an app quit.

## Termination

`kill_pid_tree(pid)` uses `taskkill /PID <pid> /T /F` on Windows — `/T` kills the whole process tree, `/F` forces it. This ensures npm/uvicorn and their descendants are torn down, not just the parent process.

## Port Handling & Restoration

- When starting, if the assigned port is already open, the app auto-allocates the next free port starting at `port + 1` and injects it as `PORT`.
- `stop_project` reads the pid from `RUNNING_PROCESSES` first, falling back to `RUNNING_RECORDS`.

## Restoring State on Restart

On startup (`setup`), the backend calls `load_runtime`, which reads `runtime.json` into `RUNNING_RECORDS`. During `scan_projects`, any project with a persisted record whose port is still open is reported as **running** (with its recorded pid and uptime computed from `started_at`). If the port is closed, the project shows as stopped even though a record existed.