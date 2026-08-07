# Project Detection

`scan_projects` walks each configured scan directory and builds a flat list of `Project` structs. Detection logic lives in `scanner.rs` (`add_project`, `detect_python`, `detect_framework`); scanning orchestration lives in `lib.rs`.

## Scan Walk

For every directory entry in a scan directory, the walker:

1. Skips names that start with `.`, names equal to `node_modules`, or the app itself (`dev-manager`).
2. Skips paths matching `exclude_directories` via `is_path_excluded`.
3. Tries to detect a project:

```
entry is directory?
 ├─ package.json exists        → Node project (add_project)
 ├─ else FastAPI project?      → Python project (detect_python)
 ├─ else Go backend?           → Go project (detect_go)
 ├─ else Rust project?         → Rust WASM / native Rust (detect_rust)
 ├─ else → descend one level into subdirectories
       └─ (reapply same skip/exclude rules)
            ├─ package.json → Node project, name = "group/subname"
            ├─ FastAPI?      → Python project, name = "group/subname"
            ├─ Go?           → Go project, name = "group/subname"
            └─ Rust?         → Rust project, name = "group/subname"
```

This gives the collapsible tree grouping: top-level directory becomes the `group`, and a project recognized as a direct `package.json` is named after the directory, while nested projects are named `parent/sub`.

## Node Projects (`add_project`)

Reads `package.json` and requires at least one script entry (projects with no scripts are skipped).

- **Script selection** — the first of `dev`, `start`, `dev:client`, `dev:server` found in `scripts`; otherwise the alphabetically-first script. All script keys are surfaced as `available_scripts`.
- **Entrypoint script** — `dev_script` is the chosen script name (not its value).
- **Framework** — `detect_framework` inspects `dependencies`/`devDependencies` and reports, in priority order: `Next.js`, `Vite`, `CRA`, `Express`, `React`, else `Node`.
- **Port** — resolved via `detect_port` (see `port-detection.md`).

## Python / FastAPI Projects (`detect_python_project`)

Only FastAPI projects are currently supported. A directory counts as FastAPI if any of:

- `pyproject.toml` mentions `fastapi` or `uvicorn`,
- `requirements.txt` mentions `fastapi` or `uvicorn`,
- any top-level `.py` file (not `__init__.py` and not dotfile) contains `fastapi`.

Then the entrypoint/module is resolved:

1. Prefer `main.py`, then `app.py`.
2. Otherwise the alphabetically-first `.py` file importing `fastapi`.

The ASGI app variable is discovered by scanning the entry file for `FastAPI(` and taking the nearest identifier before the `=` sign (e.g. `app = FastAPI()` → `app`; falls back to `app`).

The `dev_script` is built as `"module:app_var"` (e.g. `"main:app"`), which is how `uvicorn` is invoked. Default port is `8000` (unless overridden).

## Rust WASM Projects (`detect_rust`)

Only Rust crates that target WebAssembly are detected. A directory counts when it has a `Cargo.toml` that:

- declares `crate-type` containing `cdylib`, **and**
- references a wasm toolchain/framework in its dependency list, e.g. `wasm-bindgen`, `wasm-pack`, `trunk`, `yew`, `leptos`, `sycamore`, `dioxus`, `seeds`, or `wasm-bindgen-futures`.

A crate is treated as a **Trunk** app when `Trunk.toml` or a root `index.html` exists (or `trunk` appears in `Cargo.toml`); otherwise it is treated as a **wasm-pack** crate.

| Aspect | Trunk app | wasm-pack crate |
| --- | --- | --- |
| `dev_script` | `trunk serve` | `wasm-pack build` |
| `framework` | `Rust WASM (Trunk)` | `Rust WASM` |
| default port | `8080` | none |
| `runtime` | `rust` | `rust` |

Default port can be overridden via `port_mappings` or per-project overrides, applied during `scan_projects` exactly like other runtimes.

Launch (`start_project_internal`) runs the dev script directly via `cmd /c` and appends `--port <n>` only for `trunk serve` commands; `install_deps` runs `cargo build`. Native (non-wasm) Rust crates are also detected unless they are library-only or workspace roots.

## Go Projects (`detect_go`)

A directory is a Go project when it contains a `go.mod` and a root `main.go` (so `go run .` compiles):

- `dev_script` — `go run .`
- `framework` — `Go`
- `runtime` — `"go"`
- default port — none (rely on `port_mappings`/overrides)
- `install_deps` — `go mod tidy`

## Native Rust Projects (`detect_rust`)

When a `Cargo.toml` exists but is not a WASM crate, it counts as a native Rust app if it has a **runnable binary target** — either a `src/main.rs` or a `[[bin]]` section — and is not a pure workspace root (requires a `[package]`):

- `dev_script` — `cargo run`
- `framework` — `Rust`
- `runtime` — `"rust"` (shared with WASM Rust)
- default port — none (rely on `port_manager`/overrides)
- `install_deps` — `cargo build`

Workspace roots that only declare `[workspace]` (no `[package]`) are skipped so their member crates can be discovered by the one-level descend instead.

## Exclusions

`is_path_excluded` normalizes separators and is case-insensitive. A path is excluded when it exactly matches an excluded folder, is a descendant of one, or contains a path component equal to an excluded folder name. Empty/whitespace exclude entries are ignored.

## Status Resolution (during `scan_projects`)

Each project's reported `status` is one of `running` or `stopped`:

- If present in `RUNNING_PROCESSES` → `running`, with live `pid` and `uptime_seconds`.
- Else if a persisted `RUNNING_RECORDS` entry exists and its port is currently open → `running`, with recorded `pid` and uptime derived from `started_at`.
- Otherwise → `stopped`.

`last_run` is pulled from `RUN_HISTORY` (the most recent `record_run` timestamp).

## Overrides Applied at Scan Time

Per-project overrides from `settings.overrides` are merged into the returned `Project`:

- `overrides[name].port` → overrides `project.port`.
- `overrides[name].dev_script` → overrides `project.dev_script`.

(NB: `start_project_internal` re-resolves the same overrides so the command and scan views stay consistent.)

> Note: native Go/Rust projects have no config file to parse for a port, so they default to no port. Set a `port_mappings` entry or a per-project override if you want port-based health checks and an "open in browser" target.