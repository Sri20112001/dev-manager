# Port Detection

DevDock discovers the port a project listens on so it can health-check the process (`check_health`), label it running after restart, and avoid colliding with busy ports.

## Priority Order for Node Projects

`detect_port(dir, script, name)` resolves a port in this order:

1. **CLI flags in the dev script** — `port_from_cli` scans the script value for:
   - `--port <n>` / `--port=<n>`
   - `--server.port <n>` / `--server.port=<n>`
   - a `PORT=<n>` assignment (case-insensitive regex, e.g. `PORT=5000` or `set PORT=5000`).
2. **Static mapping** — `settings.port_mappings[name]`.
3. **Vite config** — `port_from_vite_config` reads `vite.config.{ts,mts,js,mjs}` and regex-matches:
   - `server: { ...port: <n> }`
   - `defineConfig(... port: <n>)`.
4. **Known defaults** — a hard-coded table of project-name substrings → ports:

   | Name contains | Port |
   | --- | --- |
   | `manhwa-client` | 5173 |
   | `manhwa-server` | 5000 |
   | `manhwa-analytics` | 5174 |
   | `manhwa-desktop` | 5175 |

## Python (FastAPI) Ports

FastAPI projects have no dev-script port to parse. Their port is:

- `settings.port_mappings[name]`, or
- default `8000`.

## Why "Expected" Port vs "Actual" Port

The detected port is the **expected/default** port. When a process actually starts:

- If the expected port is already open (occupied), `start_project_internal` **auto-allocates** the next free port starting at `expected + 1` (`get_free_port`), injects `PORT=<free>` into the child env, and records the actual port in the running record.
- Health checks follow the recorded port.

This means a project may be reachable on a different port than its config suggests when its default was taken.

## Port Liveness

`is_port_open(port)` attempts a TCP connect to `127.0.0.1:<port>` with a 1-second timeout. It is used for:

- health status (`check_health`, `scan_projects` status resolution),
- restarting the runtime state check,
- port-occupancy at start time.

`get_free_port(start)` scans ascending from `start` up to `start + 200` and returns the first port that is **not** open.