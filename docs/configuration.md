# Configuration

All user configuration is stored in `settings.json` inside the Tauri app-data directory. The frontend reads and writes it through `get_settings` / `save_settings` IPC commands; the backend caches it under `SETTINGS`.

## Schema

`src-tauri/src/scanner.rs` defines `AppSettings` (serde-serializable):

```rust
pub struct AppSettings {
    pub scan_directories: Vec<String>,
    pub port_mappings: HashMap<String, u16>,
    pub auto_start: Vec<String>,
    #[serde(default)]
    pub overrides: HashMap<String, ProjectOverride>,
    #[serde(default)]
    pub theme: String,               // "dark" | "light"
    #[serde(default)]
    pub exclude_directories: Vec<String>,
}

pub struct ProjectOverride {
    pub dev_script: Option<String>,
    pub port: Option<u16>,
    pub env: Option<HashMap<String, String>>,
}
```

## The Table of Settings

| Field | Type | Default | Purpose |
| --- | --- | --- | --- |
| `scan_directories` | `String[]` | `[]` (→ resolved default) | Folders scanned for projects. When empty, a default is derived: the parent of the app's current directory, falling back to the user's home/current dir. |
| `port_mappings` | `Map<string, number>` | `{}` | Static port per project name (a source for `detect_port`). |
| `auto_start` | `String[]` | `[]` | Project names launched automatically on app startup. |
| `overrides` | `Map<string, ProjectOverride>` | `{}` | Per-project overrides (script, port, env). |
| `theme` | `string` | `"dark"` | UI theme; `"dark"` or `"light"`. |
| `exclude_directories` | `String[]` | `[]` | Paths/folder names skipped during scanning. |

### Overrides

Each entry in `overrides` (`ProjectOverride`) can override:

- `dev_script` — replace the detected dev script (e.g. choose a different `npm run …` target).
- `port` — force a specific port for this project (takes precedence in detection and launch).
- `env` — extra environment variables (key→value map) injected into the child process.

## Where Settings Are Used

| Setting | Used by |
| --- | --- |
| `scan_directories` | `get_scan_directories` during `scan_projects`. |
| `exclude_directories` | `is_path_excluded` during scanning. |
| `port_mappings` | `detect_port` (Node) and FastAPI default port. |
| `overrides` | Applied in `scan_projects` and `start_project_internal` (script/port/env). |
| `auto_start` | `setup` launches each named project when the app boots. |
| `theme` | Read/written by the frontend theme store. |

## Other Persisted Files

The backend also persists runtime state in the same app-data directory:

| File | Contents |
| --- | --- |
| `settings.json` | `AppSettings` (this document). |
| `runtime.json` | `Map<string, RunningRecord>` — `{ pid, port, started_at }` of running processes, restored on restart. |
| `history.json` | `Map<string, number>` — last-run epoch timestamp per project. |
| `logs/` | `.log` (and rotated `.old.log`) files per project. |

## Loading / Saving Flow

- On startup (`setup`): `load_settings` reads `settings.json` into the `SETTINGS` cache (falling back to `AppSettings::default()`); `load_runtime` and `load_history` similarly populate their caches.
- `save_settings` writes JSON, updates the cache, and emits a `settings-changed` event to the frontend.
- `save_runtime` / `save_history` are called on start/stop and run-record mutations to keep the durable state in sync.

## Theme Persistence (Frontend)

`ThemeContext.tsx` reads `settings.theme` on init and, on change, re-reads the full settings object, updates `theme`, and calls `save_settings`, preserving all other fields.

## Example `settings.json`

```json
{
  "scan_directories": ["C:\\projects"],
  "port_mappings": { "my-api": 5000 },
  "auto_start": ["my-api"],
  "overrides": {
    "my-api": {
      "dev_script": "dev",
      "port": 5000,
      "env": { "NODE_ENV": "development" }
    }
  },
  "theme": "dark",
  "exclude_directories": ["node_modules", "C:\\projects\\legacy"]
}
```
## Workspaces

`workspaces` maps a name to a list of project ids. Each entry is a cover in the
sidebar, next to the covers DevDock makes for monorepos and project groups. Add
one with "Add workspace"; edit or delete it from its page.
