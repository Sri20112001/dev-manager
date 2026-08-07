# Logging

DevDock captures stdout/stderr from each child project, keeps them in an in-memory ring buffer, and persists them to disk for durability.

## Data Model

```rust
pub struct LogEntry {
    project: String,   // project name
    stream: String,    // "stdout" | "stderr"
    message: String,   // one cleaned line of output
    timestamp: f64,    // unix epoch seconds (float)
}
```

Wildcards: message is always a single line from the child (split on newlines by `BufReader.lines()`); timestamps are captured as the line is read.

## Capture Path

```
child stdout / stderr
   └── reader thread (per stream)
         ├── strip_ansi(line)          → remove escape codes
         ├── append_log(project, stream, line, ts)
         │     ├── push to PROJECT_LOGS ring buffer (max 500/project)
         │     └── write_log_to_disk(...)   → "<logs>/<name>.log"
         └── emit "process-log" { project, stream, message, timestamp }
```

- One reader thread is spawned per stream (stdout + stderr) inside `spawn_output_monitor`.
- Output from install commands also flows through this same pipeline.

## In-Memory Buffer

- `PROJECT_LOGS: Mutex<HashMap<String, VecDeque<LogEntry>>>`.
- Each project's `VecDeque` is capped at `MAX_LOG_BUFFER = 500` entries; the oldest entry is dropped when full.
- Access via `get_logs(name)` (single project) or `get_all_logs()` (merged, sorted chronologically).

## Disk Persistence

Location: the resolved app-data `logs/` directory (`get_logs_dir`, set during `setup`).

- One file per project: `<name>.log`, where `<name>` is sanitized via `sanitize_filename` (`/ \ : * ? " < > |` → `_`).
- Each written record is one line of the form:

  ```
  [YYYY-MM-DD HH:MM:SS.mmm] [stdout] <message>
  ```

- **Rotation**: if the file exceeds `MAX_LOG_FILE_BYTES = 1_048_576` (1 MiB) before writing, the current file is renamed to `<name>.old.log` and a fresh file is started. This happens per write, so each project keeps at most one `.log` (active) plus one `.old.log` (previous rotation).

## Timeline Formatting

Timestamps are converted to wall-clock time using a custom epoch-to-calendar routine (`time_from_epoch` + `format_ts`) rather than a time crate; it supports years, leap years, and month lengths. Millisecond precision is derived from the fractional part of the epoch float.

## ANSI Stripping

`strip_ansi` removes ANSI escape sequences from output so logs are readable:

- CSI sequences (`ESC[...`) consumed up to the final byte in `0x40..0x7E`.
- OSC sequences (`ESC]...`) consumed up to `BEL` (`\x07`) or `ESC`.
- Any other `ESC` consumes one following byte.

This is applied before both the in-memory log entry and the disk write, and to the `message` forwarded in `process-log` events.

## IPC to the Frontend

- **`get_project_logs(name)`** — returns `Vec<LogEntry>` for one project.
- **`get_all_logs()`** — returns all log entries, sorted by timestamp (feeds the global Logs page).
- **`get_logs_dir()`** / **`open_logs_folder()`** — expose/open the logs directory in the file manager.
- **`process-log`** events stream new lines live to whichever screens subscribe.

## Caveats / Limits

- Logs are per-process since app launch plus whatever was restored in memory; historically rotated `.old.log` files are not re-read into the buffer on startup.
- The in-memory cap (500/project) bounds the UI's live view; full history lives on disk.