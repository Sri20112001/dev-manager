# DevDock

DevDock is a cross-platform desktop app built with [Tauri 2](https://tauri.app/) and [React](https://react.dev/). It scans, launches, and manages your local development servers from a single, tray-friendly dashboard — including live per-process resource monitoring and GPU utilization.

## Features

- **Android-style splash screen** — a branded launch screen shows while projects load.
- **Dashboard** — overview of projects, running servers, and real-time system resource usage (CPU, memory, GPU), including per-project process stats.
- **Project tree** — browse projects grouped by directory in a collapsible tree view, with subdirectory scanning, and per-project actions (start, stop, restart, open in browser, open in VS Code, open in Explorer, install deps).
- **Project detail** — a mini observability dashboard per project:
  - Deployment info (status, PID, uptime, port, active script) plus CPU and GPU VRAM readouts.
  - **Live resource charts** — rolling CPU / memory / GPU-utilization sparklines.
  - **Live log console** with follow/auto-scroll, copy, and clear (`stdout`/`stderr`, ANSI-stripped).
  - Per-project **overrides** for dev script, port, and environment variables.
- **Component detection** — Node projects can carry Go→WebAssembly child components (e.g. Ai-Studio's `go/` wasm build), surfaced as a `components` list on the project.
- **Language support** — Node/npm projects, Python **FastAPI** projects (via `uvicorn`, with virtual-environment detection), **Rust WASM** projects (via `trunk serve` or `wasm-pack`), **native Rust** projects (`cargo run`), and **Go** projects (`go run .`).
- **GPU monitoring** — global GPU utilization/VRAM (via `nvidia-smi`) with a Windows performance-counter fallback, and per-PID GPU utilization attributed to running projects (particularly useful for Python workloads).
- **Settings** — configure scan directories, exclude folders, static port mappings, per-project overrides, auto-start projects, **theme (light/dark) and accent color presets**, and launch-at-login.
- **System tray** — start/stop all, show window, and quit from the tray menu.
- **Global shortcut** — press `Ctrl+Shift+2` (`/logs`), `Ctrl+Shift+3` (`/settings`), `Ctrl+Shift+R` (refresh), `Ctrl+Shift+T` (toggle theme), `Ctrl+Shift+B` (sidebar) from anywhere.
- **Notifications** — alerts when a project starts or stops and when dependency installs finish.

## Tech Stack

- [Tauri 2](https://v2.tauri.app/) (Rust backend)
- [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Vite 6](https://vitejs.dev/)
- [Tailwind CSS](https://tailwindcss.com/) (Material 3–inspired design tokens; light/dark themes + selectable accent colors)
- [Zustand](https://zustand-demo.pmnd.rs/) (state management) + [React Router](https://reactrouter.com/)
- [sysinfo](https://crates.io/crates/sysinfo) (process / CPU / memory sampling)

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) 18+ and npm
- [Rust](https://www.rust-lang.org/tools/install) toolchain
- Platform prerequisites for [Tauri 2](https://v2.tauri.app/start/prerequisites/) (WebView2, etc.)

### Install

```bash
npm install
```

### Run in development

Frontend only (HMR in the browser):

```bash
npm run dev
```

Full desktop app (frontend + Tauri window):

```bash
npm run tauri dev
```

### Build

```bash
npm run build
npm run tauri build
```

## How It Works

The app scans the configured directories for the following project types, in order:

1. **Node projects** containing a `package.json` with a `dev`/`start` script (frameworks detected automatically: Next.js, Vite, CRA, Express, React, etc.).
2. **FastAPI projects** detected via `pyproject.toml`, `requirements.txt`, or `.py` files that import `fastapi`; launched with `uvicorn` using a project virtual environment when one exists.
3. **Go projects** (`go.mod` + `main.go`) launched with `go run .`.
4. **Rust WASM projects** detected via a `Cargo.toml` that declares a `cdylib` crate and pulls in a wasm toolchain (`wasm-bindgen`, `trunk`, `yew`, `leptos`, `dioxus`, etc.); launched with `trunk serve` (default port `8080`) or `wasm-pack build`.
5. **Native Rust projects** (a `Cargo.toml` with a runnable `bin` target) launched with `cargo run`.

Each project can be started, stopped, restarted, or have its dependencies installed (`npm install`, `pip`, `cargo build`, or `go mod tidy`). Running processes are tracked in memory and persisted to `runtime.json` (so state survives restarts), health-checked via their assigned ports, and their output is captured, ANSI-stripped, and persisted to the app data logs folder.

**Ports** are resolved from CLI flags, Vite config files, static `port_mappings`, or known defaults. If a detected port is already in use at launch, the port auto-increments to a free one.

**Components** — when a Node project has an immediate subdirectory with a `go.mod` that appears to target WebAssembly (imports `syscall/js` or exposes a `wasm` npm script), DevDock records a `go`/`wasm` child component on the project and drives it with the matching npm script.

**GPU stats** are sampled on a background thread (so the UI never blocks): global utilization + VRAM via `nvidia-smi` (NVIDIA) or Windows `\GPU Engine\*` performance counters (any vendor), and per-PID GPU utilization attributed per project.

## Project Structure

```
src/              React frontend (pages, components, context, hooks, store, types)
src-tauri/        Rust backend (Tauri commands, project scanner, process manager)
  src/scanner.rs    Project detection, settings, logging, port discovery, components
  src/lib.rs        Tauri commands, process management, tray, shortcuts, GPU sampling
docs/             Architecture and design documentation
```

## Configuration

Settings are stored in the app data directory (`settings.json`) and include:

- `scan_directories` — folders to scan for projects
- `exclude_directories` — folders to skip during scanning
- `port_mappings` — static port overrides per project
- `auto_start` — projects launched automatically on startup
- `overrides` — per-project dev script, port, and env overrides
- `theme` — `dark` or `light`
- `accent` — accent color scheme (e.g. `cyan`, `indigo`, `emerald`, `violet`, `rose`, `amber`)

Runtime state (currently running processes) is persisted in `runtime.json`, log files are written under `logs/`, and run history is kept in `history.json`.

## Documentation

See the [`docs/`](docs/) folder for deeper explanations of the architecture, project detection, process management, port discovery, logging, and configuration.