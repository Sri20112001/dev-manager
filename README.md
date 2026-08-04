# Dev Server Manager

A cross-platform desktop app built with [Tauri](https://tauri.app/) and [React](https://react.dev/) that scans, launches, and manages your local development servers from a single tray-friendly dashboard.

## Features

- **Dashboard** — overview of projects, running servers, and system resource usage (CPU/memory).
- **Project tree** — browse projects grouped by directory in a collapsible tree view with per-project actions (start, stop, restart, open, install deps).
- **Project detail & logs** — stream stdout/stderr logs per project with health checks.
- **Settings** — configure scan directories, exclude folders, static port mappings, auto-start projects, theme, and launch-at-login.
- **System tray** — start/stop all, show window, and quit from the tray menu.
- **Notifications** — alerts when a project starts or stops and when dependency installs finish.

## Tech Stack

- [Tauri 2](https://v2.tauri.app/) (Rust backend)
- [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- [Vite 6](https://vitejs.dev/)
- [Tailwind CSS](https://tailwindcss.com/) (Material 3–inspired design tokens, light/dark themes)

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

The app scans the configured directories for projects containing a `package.json` with a `dev`/`start` script. Each project can be started, stopped, restarted, or have its dependencies installed. Running processes are tracked, health-checked via their assigned ports, and their output is captured and persisted to the app data logs folder.

## Project Structure

```
src/              React frontend (pages, components, context, types)
src-tauri/        Rust backend (Tauri commands, project scanner, process manager)
```

## Configuration

Settings are stored in the app data directory (`settings.json`) and include:

- `scan_directories` — folders to scan for projects
- `exclude_directories` — folders to skip during scanning
- `port_mappings` — static port overrides per project
- `auto_start` — projects launched automatically on startup
- `overrides` — per-project dev script, port, and env overrides
- `theme` — light or dark
