use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Instant;

#[derive(Debug, Clone, Serialize)]
pub struct Component {
    pub name: String,
    pub path: String,
    pub kind: String,
    pub target: String,
    pub build_script: Option<String>,
    pub port: Option<u16>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Project {
    pub id: String,
    pub name: String,
    pub path: String,
    pub group: String,
    /// `"service"` = runnable process; `"workspace"` = orchestration node whose
    /// children are services (or nested workspaces). A workspace does not own
    /// an OS process itself.
    pub kind: String,
    /// `"web_server"` (has/needs a port), `"desktop"` (Tauri app, no port),
    /// `"process"` (CLI/worker, no port), or `"workspace"`.
    pub service_type: String,
    /// Id of the immediate parent workspace, if this node is nested.
    pub parent_id: Option<String>,
    /// Ids of immediate child nodes (workspaces and services).
    pub children: Vec<String>,
    /// A workspace directory's own dev script, listed as one of its services.
    /// Bulk starts skip it, because it usually starts the other services itself.
    pub is_root_script: bool,
    pub dev_script: String,
    pub run_command: String,
    pub available_scripts: Vec<String>,
    pub port: Option<u16>,
    pub framework: String,
    pub status: String,
    pub pid: Option<u32>,
    pub uptime_seconds: Option<f64>,
    pub runtime: String,
    pub last_run: Option<f64>,
    pub has_override: bool,
    pub components: Vec<Component>,
}

/// Canonical form of a project path used to derive the stable project ID.
/// - `fs::canonicalize` resolves symlinks and case (Windows).
/// - On Windows, lowercase so `C:\Projects\App` == `c:\projects\app`.
/// - Trim trailing separators.
pub fn normalize_project_path(path: &std::path::Path) -> std::path::PathBuf {
    let canonical = path
        .canonicalize()
        .unwrap_or_else(|_| path.to_path_buf());
    let mut normalized = canonical.to_string_lossy().to_string();
    #[cfg(target_os = "windows")]
    {
        normalized = normalized.to_lowercase();
    }
    while normalized.ends_with(['/', '\\']) {
        normalized.pop();
    }
    std::path::PathBuf::from(normalized)
}

/// Deterministic, collision-averse project ID derived from the absolute path.
/// FNV-1a 64-bit -> 16 hex chars. Same path -> same ID; no randomness.
pub fn project_id_from_path(path: &std::path::Path) -> String {
    let normalized = normalize_project_path(path);
    let lossy = normalized.to_string_lossy();
    let bytes = lossy.as_bytes();
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for &b in bytes {
        hash ^= u64::from(b);
        hash = hash.wrapping_mul(0x0000_0001_0000_01b3);
    }
    format!("{:016x}", hash)
}

#[derive(Debug, Clone)]
pub struct RunningProcess {
    pub pid: u32,
    pub port: Option<u16>,
    pub start_time: Instant,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunningRecord {
    pub pid: u32,
    pub port: Option<u16>,
    pub started_at: f64,
    /// `true` only when ownership was confirmed at spawn time. Persisted
    /// records restored from a previous session (or migrated from the legacy
    /// name-keyed schema) default to `false` and are treated as tentative —
    /// a live PID + open port is a hint, not proof of ownership.
    #[serde(default)]
    pub verified: bool,
    /// OS start time (epoch seconds) of `pid`, used to detect PID reuse
    /// before killing a process restored from a previous session.
    #[serde(default)]
    pub process_start: Option<u64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LogLevel {
    Debug,
    Info,
    Success,
    Warn,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogEntry {
    pub id: String,
    pub project_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub project_name: Option<String>,
    pub stream: String,
    pub level: LogLevel,
    pub message: String,
    pub timestamp: f64,
}

lazy_static::lazy_static! {
    pub static ref RUNNING_PROCESSES: Mutex<HashMap<String, RunningProcess>> = Mutex::new(HashMap::new());
    pub static ref SETTINGS: Mutex<AppSettings> = Mutex::new(AppSettings::default());
    static ref SETTINGS_WARNING: Mutex<Option<String>> = Mutex::new(None);
    /// The settings file exists but couldn't be read; saving would destroy it.
    static ref SETTINGS_UNREADABLE: AtomicBool = AtomicBool::new(false);
    static ref WRITE_LOCK: Mutex<()> = Mutex::new(());
    pub static ref PROJECT_LOGS: Mutex<HashMap<String, VecDeque<LogEntry>>> = Mutex::new(HashMap::new());
    pub static ref RUNNING_RECORDS: Mutex<HashMap<String, RunningRecord>> = Mutex::new(HashMap::new());
    pub static ref LOGS_DIR: Mutex<Option<std::path::PathBuf>> = Mutex::new(None);
    pub static ref RUN_HISTORY: Mutex<HashMap<String, f64>> = Mutex::new(HashMap::new());
    pub static ref RUN_SESSIONS: Mutex<HashMap<String, Vec<(f64, f64)>>> = Mutex::new(HashMap::new());
    pub static ref LOG_SEQ: AtomicU64 = AtomicU64::new(0);
}

pub fn record_session_start(project_id: &str, ts: f64) {
    let mut sessions = RUN_SESSIONS.lock().unwrap();
    let list = sessions.entry(project_id.to_string()).or_default();
    if let Some(last) = list.last_mut() {
        if last.1 == 0.0 {
            return;
        }
    }
    list.push((ts, 0.0));
}

pub fn record_session_end(project_id: &str, ts: f64) {
    let mut sessions = RUN_SESSIONS.lock().unwrap();
    if let Some(list) = sessions.get_mut(project_id) {
        if let Some(last) = list.last_mut() {
            if last.1 == 0.0 {
                last.1 = ts;
            }
        }
        if list.len() > 50 {
            let drop_count = list.len() - 50;
            list.drain(0..drop_count);
        }
    }
}

pub fn project_sessions(project_id: &str) -> Vec<(f64, f64)> {
    RUN_SESSIONS
        .lock()
        .unwrap()
        .get(project_id)
        .cloned()
        .unwrap_or_default()
}

pub fn load_sessions(path: &PathBuf) {
    if let Ok(content) = std::fs::read_to_string(path) {
        if let Ok(map) = serde_json::from_str::<HashMap<String, Vec<(f64, f64)>>>(&content) {
            *RUN_SESSIONS.lock().unwrap() = map;
        }
    }
}

pub fn save_sessions(path: &PathBuf) -> Result<(), String> {
    let map = RUN_SESSIONS.lock().unwrap().clone();
    let content = serde_json::to_string_pretty(&map).map_err(|e| e.to_string())?;
    write_atomic(path, &content)
}

const MAX_LOG_BUFFER: usize = 500;
const MAX_LOG_FILE_BYTES: u64 = 1_048_576;

pub fn set_logs_dir(path: std::path::PathBuf) {
    *LOGS_DIR.lock().unwrap() = Some(path);
}

fn sanitize_filename(name: &str) -> String {
    name.replace(['/', '\\', ':', '*', '?', '"', '<', '>', '|'], "_")
}

fn format_ts(ts: f64) -> String {
    let secs = ts as u64;
    let nanos = ((ts - secs as f64) * 1_000_000_000.0) as u32;
    let dt = time_from_epoch(secs);
    format!(
        "{:04}-{:02}-{:02} {:02}:{:02}:{:02}.{:03}",
        dt[0], dt[1], dt[2], dt[3], dt[4], dt[5], nanos / 1_000_000
    )
}

fn time_from_epoch(secs: u64) -> [u64; 6] {
    let mut d = secs / 86_400;
    let rem = secs % 86_400;
    let h = rem / 3600;
    let m = (rem % 3600) / 60;
    let s = rem % 60;
    let mut y = 1970u64;
    loop {
        let leap = if y % 4 == 0 && (y % 100 != 0 || y % 400 == 0) { 366 } else { 365 };
        if d < leap {
            break;
        }
        d -= leap;
        y += 1;
    }
    let month_days = [31u64, if y % 4 == 0 && (y % 100 != 0 || y % 400 == 0) { 29 } else { 28 }, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let mut mo = 0u64;
    for (i, mdays) in month_days.iter().enumerate() {
        if d < *mdays {
            mo = i as u64 + 1;
            break;
        }
        d -= *mdays;
    }
    if mo == 0 {
        mo = 12;
    }
    [y, mo, d + 1, h, m, s]
}

fn write_log_to_disk(project_id: &str, stream: &str, message: &str, ts: f64) {
    let dir = LOGS_DIR.lock().unwrap().clone();
    let Some(dir) = dir else { return };
    let base = sanitize_filename(project_id);
    let path = dir.join(format!("{}.log", base));
    if let Ok(meta) = std::fs::metadata(&path) {
        if meta.len() > MAX_LOG_FILE_BYTES {
            let _ = std::fs::rename(&path, dir.join(format!("{}.old.log", base)));
        }
    }
    let line = format!("[{}] [{}] {}\n", format_ts(ts), stream, message);
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
        use std::io::Write;
        let _ = f.write_all(line.as_bytes());
    }
}

pub fn get_logs_dir() -> Option<std::path::PathBuf> {
    LOGS_DIR.lock().unwrap().clone()
}

pub fn get_free_port(start: u16, avoid: &[u16]) -> Option<u16> {
    (start..=start.saturating_add(200)).find(|p| !avoid.contains(p) && !is_port_open(*p))
}

pub fn now_ts() -> f64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs_f64()
}

pub fn strip_ansi(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        if c != '\u{1b}' {
            out.push(c);
            continue;
        }
        match chars.peek() {
            Some('[') => {
                chars.next();
                for c2 in chars.by_ref() {
                    if c2 >= '\u{40}' && c2 <= '\u{7e}' {
                        break;
                    }
                }
            }
            Some(']') => {
                chars.next();
                for c2 in chars.by_ref() {
                    if c2 == '\u{07}' || c2 == '\u{1b}' {
                        break;
                    }
                }
            }
            Some(_) => {
                chars.next();
            }
            None => {}
        }
    }
    out
}

lazy_static::lazy_static! {
    /// Reports of nothing going wrong: "0 errors", "no warnings", "errors: 0".
    static ref NO_PROBLEMS: regex::Regex = regex::Regex::new(
        r"(?i)\b(?:0|no|zero|without(?: any)?)\s+(?:\w+\s+)?(?:errors?|warnings?|exceptions?|failures?|failed)\b|\b(?:errors?|warnings?|exceptions?|failures?|failed)\s*[:=]\s*0\b"
    ).unwrap();
    /// Error words, but not inside a path or file name such as `/error-page` or `error.tsx`.
    static ref ERROR_WORDS: regex::Regex = regex::Regex::new(
        r"(?i)(?:^|[^\w./\\-])\w*(?:error|exception)s?(?:[^\w./\\-]|\.\s|\.?$)|\berr!|\b(?:failed|fatal|panic|panicked|econnrefused|unhandled|traceback)\b"
    ).unwrap();
    static ref WARN_WORDS: regex::Regex = regex::Regex::new(r"(?i)\bwarn(?:ings?)?\b|\w+warning\b").unwrap();
}

pub fn classify_level(stream: &str, message: &str) -> LogLevel {
    let text = NO_PROBLEMS.replace_all(message, " ");
    if ERROR_WORDS.is_match(&text) {
        return LogLevel::Error;
    }
    if WARN_WORDS.is_match(&text) {
        return LogLevel::Warn;
    }
    let lower = text.to_lowercase();
    for kw in ["ready", "success", "compiled", "started", "listening", "local:", "localhost", "running on"] {
        if lower.contains(kw) {
            return LogLevel::Success;
        }
    }
    if stream == "stderr" {
        return LogLevel::Warn;
    }
    LogLevel::Info
}

pub fn append_log(project_id: &str, project_name: &str, stream: &str, message: &str, ts: f64) -> LogEntry {
    let entry = LogEntry {
        id: format!("{}", LOG_SEQ.fetch_add(1, Ordering::Relaxed)),
        project_id: project_id.to_string(),
        project_name: Some(project_name.to_string()),
        stream: stream.to_string(),
        level: classify_level(stream, message),
        message: message.to_string(),
        timestamp: ts,
    };
    {
        let mut logs = PROJECT_LOGS.lock().unwrap();
        let queue = logs.entry(project_id.to_string()).or_default();
        if queue.len() >= MAX_LOG_BUFFER {
            queue.pop_front();
        }
        queue.push_back(entry.clone());
    }
    write_log_to_disk(project_id, stream, message, ts);
    entry
}

pub fn get_logs(project_id: &str) -> Vec<LogEntry> {
    let logs = PROJECT_LOGS.lock().unwrap();
    logs.get(project_id)
        .map(|q| q.iter().cloned().collect())
        .unwrap_or_default()
}

pub fn clear_logs(ids: Option<&[String]>) {
    let mut logs = PROJECT_LOGS.lock().unwrap();
    match ids {
        Some(ids) => logs.retain(|id, _| !ids.contains(id)),
        None => logs.clear(),
    }
}

pub fn get_all_logs() -> Vec<LogEntry> {
    let logs = PROJECT_LOGS.lock().unwrap();
    let mut all: Vec<LogEntry> = logs.values().flatten().cloned().collect();
    all.sort_by(|a, b| a.timestamp.partial_cmp(&b.timestamp).unwrap_or(std::cmp::Ordering::Equal));
    all
}

pub fn set_running_record(project_id: &str, record: RunningRecord) {
    RUNNING_RECORDS
        .lock()
        .unwrap()
        .insert(project_id.to_string(), record);
}

/// Remove a record if it still belongs to `pid`. Returns whether it did.
pub fn remove_running_record(project_id: &str, pid: u32) -> bool {
    let mut records = RUNNING_RECORDS.lock().unwrap();
    let ours = records.get(project_id).is_some_and(|r| r.pid == pid);
    if ours {
        records.remove(project_id);
    }
    ours
}

/// Drop records restored from disk whose PID no longer belongs to the process
/// DevDock started.
pub fn retain_running_records(keep: impl Fn(&RunningRecord) -> bool) {
    RUNNING_RECORDS.lock().unwrap().retain(|_, r| keep(r));
}

pub fn clear_running_records() {
    RUNNING_RECORDS.lock().unwrap().clear();
}

pub fn running_records() -> HashMap<String, RunningRecord> {
    RUNNING_RECORDS.lock().unwrap().clone()
}

pub fn load_runtime(path: &PathBuf) {
    if let Ok(content) = std::fs::read_to_string(path) {
        if let Ok(records) = serde_json::from_str::<HashMap<String, RunningRecord>>(&content) {
            *RUNNING_RECORDS.lock().unwrap() = records;
        }
    }
}

pub fn save_runtime(path: &PathBuf) -> Result<(), String> {
    let records = running_records();
    let content = serde_json::to_string_pretty(&records).map_err(|e| e.to_string())?;
    write_atomic(path, &content)
}

pub fn record_run(project_id: &str, ts: f64) {
    RUN_HISTORY.lock().unwrap().insert(project_id.to_string(), ts);
}

pub fn run_history_map() -> HashMap<String, f64> {
    RUN_HISTORY.lock().unwrap().clone()
}

pub fn load_history(path: &PathBuf) {
    if let Ok(content) = std::fs::read_to_string(path) {
        if let Ok(map) = serde_json::from_str::<HashMap<String, f64>>(&content) {
            *RUN_HISTORY.lock().unwrap() = map;
        }
    }
}

pub fn save_history(path: &PathBuf) -> Result<(), String> {
    let map = RUN_HISTORY.lock().unwrap().clone();
    let content = serde_json::to_string_pretty(&map).map_err(|e| e.to_string())?;
    write_atomic(path, &content)
}

/// Whether something listens on `port` on this machine. Checks IPv6 as well,
/// because servers such as Vite may listen only on `::1`.
pub fn is_port_open(port: u16) -> bool {
    use std::net::{Ipv4Addr, Ipv6Addr, SocketAddr, TcpStream};
    // Loopback answers at once when something is listening. Windows retries a
    // refused connection for longer than this, so a closed port costs the timeout.
    let timeout = std::time::Duration::from_millis(250);
    [
        SocketAddr::from((Ipv4Addr::LOCALHOST, port)),
        SocketAddr::from((Ipv6Addr::LOCALHOST, port)),
    ]
    .iter()
    .any(|addr| TcpStream::connect_timeout(addr, timeout).is_ok())
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProjectOverride {
    pub dev_script: Option<String>,
    pub port: Option<u16>,
    pub env: Option<HashMap<String, String>>,
    #[serde(default)]
    pub entry_file: Option<String>,
    #[serde(default)]
    pub start_command: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub scan_directories: Vec<String>,
    pub port_mappings: HashMap<String, u16>,
    pub auto_start: Vec<String>,
    #[serde(default)]
    pub overrides: HashMap<String, ProjectOverride>,
    #[serde(default)]
    pub theme: String,
    #[serde(default)]
    pub accent: String,
    #[serde(default)]
    pub exclude_directories: Vec<String>,
    /// Project ids whose exit/install notifications are muted.
    #[serde(default)]
    pub muted_notifications: Vec<String>,
    /// Project id → free-text note.
    #[serde(default)]
    pub notes: HashMap<String, String>,
    /// Scan depth below each root dir (0 = only roots, 1 = one level, ...).
    #[serde(default = "default_scan_depth")]
    pub scan_depth: u32,
    /// Group names started on app launch.
    #[serde(default)]
    pub auto_start_groups: Vec<String>,
    /// Project id → pinned quick commands (each executed via `cmd /c`).
    #[serde(default)]
    pub quick_commands: HashMap<String, Vec<String>>,
    /// Named run sequences: name → ordered list of project ids to start together.
    #[serde(default)]
    pub sequences: HashMap<String, Vec<String>>,
    /// Workspaces the user made: name → project ids shown under that cover.
    #[serde(default)]
    pub workspaces: HashMap<String, Vec<String>>,
    /// System-wide shortcut that shows the window. Empty turns it off.
    #[serde(default = "default_global_shortcut")]
    pub global_shortcut: String,
    /// 1 = legacy name-keyed data, 2 = id-keyed (current). Missing key on
    /// read falls back to 1 so old settings.json triggers the v1->v2 migration.
    #[serde(default = "legacy_schema_version")]
    pub schema_version: u32,
}

fn default_scan_depth() -> u32 {
    1
}

fn default_global_shortcut() -> String {
    "Ctrl+Alt+D".to_string()
}

fn legacy_schema_version() -> u32 {
    1
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            scan_directories: Vec::new(),
            port_mappings: HashMap::new(),
            auto_start: Vec::new(),
            overrides: HashMap::new(),
            theme: "dark".to_string(),
            accent: "blue".to_string(),
            exclude_directories: Vec::new(),
            schema_version: 2,
            muted_notifications: Vec::new(),
            notes: HashMap::new(),
            scan_depth: default_scan_depth(),
            global_shortcut: default_global_shortcut(),
            auto_start_groups: Vec::new(),
            quick_commands: HashMap::new(),
            sequences: HashMap::new(),
            workspaces: HashMap::new(),
        }
    }
}

/// Load settings from disk. A file that can't be parsed is moved aside, never
/// overwritten, and the problem is kept for `take_settings_warning`.
pub fn load_settings(path: &PathBuf) -> AppSettings {
    let content = match std::fs::read_to_string(path) {
        Ok(content) => content,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            SETTINGS_UNREADABLE.store(false, Ordering::Relaxed);
            let default = AppSettings::default();
            *SETTINGS.lock().unwrap() = default.clone();
            return default;
        }
        Err(e) => {
            SETTINGS_UNREADABLE.store(true, Ordering::Relaxed);
            set_settings_warning(format!(
                "DevDock couldn't read its settings ({}). Changes can't be saved until {} is readable.",
                e,
                path.display()
            ));
            return current_settings();
        }
    };
    match serde_json::from_str::<AppSettings>(&content) {
        Ok(settings) => {
            SETTINGS_UNREADABLE.store(false, Ordering::Relaxed);
            *SETTINGS.lock().unwrap() = settings.clone();
            settings
        }
        Err(e) => {
            let backup = path.with_file_name(format!("settings.damaged-{}.json", now_ts() as u64));
            let moved = std::fs::rename(path, &backup).is_ok();
            SETTINGS_UNREADABLE.store(!moved, Ordering::Relaxed);
            set_settings_warning(if moved {
                format!(
                    "The settings file was damaged ({}), so DevDock is using default settings. Your old file was kept at {}.",
                    e,
                    backup.display()
                )
            } else {
                format!(
                    "The settings file {} is damaged ({}). Changes can't be saved until it is fixed or removed.",
                    path.display(),
                    e
                )
            });
            let default = AppSettings::default();
            *SETTINGS.lock().unwrap() = default.clone();
            default
        }
    }
}

fn set_settings_warning(message: String) {
    *SETTINGS_WARNING.lock().unwrap() = Some(message);
}

pub fn take_settings_warning() -> Option<String> {
    SETTINGS_WARNING.lock().unwrap().take()
}

/// Write through a temporary file, so a crash mid-write can't leave a
/// half-written file behind.
fn write_atomic(path: &std::path::Path, content: &str) -> Result<(), String> {
    use std::io::Write;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let _guard = WRITE_LOCK.lock().unwrap();
    let tmp = path.with_extension("json.tmp");
    let mut file = std::fs::File::create(&tmp).map_err(|e| e.to_string())?;
    file.write_all(content.as_bytes())
        .and_then(|_| file.sync_all())
        .map_err(|e| e.to_string())?;
    drop(file);
    std::fs::rename(&tmp, path).map_err(|e| e.to_string())
}

pub fn save_settings(path: &PathBuf, settings: &AppSettings) -> Result<(), String> {
    if SETTINGS_UNREADABLE.load(Ordering::Relaxed) {
        return Err(format!(
            "{} couldn't be read, so it wasn't overwritten",
            path.display()
        ));
    }
    let content = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    write_atomic(path, &content)?;
    *SETTINGS.lock().unwrap() = settings.clone();
    Ok(())
}

pub fn current_settings() -> AppSettings {
    SETTINGS.lock().unwrap().clone()
}

/// One-time migration from the legacy name-keyed schema to id-keyed data.
/// Only runs when `schema_version < 2`. Keys are remapped name → id when
/// exactly one project carries that name; ambiguous or missing names are
/// dropped (they can be re-created next scan).
pub fn migrate_name_to_id(projects: &[Project]) {
    {
        let s = SETTINGS.lock().unwrap();
        if s.schema_version >= 2 {
            return;
        }
    }

    let mut counts: HashMap<String, usize> = HashMap::new();
    for p in projects {
        *counts.entry(p.name.clone()).or_insert(0) += 1;
    }
    let mut remap: HashMap<String, String> = HashMap::new();
    for p in projects {
        if counts.get(&p.name) == Some(&1) {
            remap.insert(p.name.clone(), p.id.clone());
        }
    }

    {
        let mut s = SETTINGS.lock().unwrap();
        let overrides: HashMap<String, ProjectOverride> = s
            .overrides
            .iter()
            .filter_map(|(k, v)| remap.get(k).map(|id| (id.clone(), v.clone())))
            .collect();
        s.overrides = overrides;
        let port_mappings: HashMap<String, u16> = s
            .port_mappings
            .iter()
            .filter_map(|(k, v)| remap.get(k).map(|id| (id.clone(), *v)))
            .collect();
        s.port_mappings = port_mappings;
        s.auto_start = s
            .auto_start
            .iter()
            .filter_map(|k| remap.get(k).cloned())
            .collect();
        s.schema_version = 2;
    }

    {
        let mut records = RUNNING_RECORDS.lock().unwrap();
        let migrated: HashMap<String, RunningRecord> = records
            .iter()
            .filter_map(|(k, v)| remap.get(k).map(|id| (id.clone(), v.clone())))
            .collect();
        *records = migrated;
    }

    {
        let mut history = RUN_HISTORY.lock().unwrap();
        let migrated: HashMap<String, f64> = history
            .iter()
            .filter_map(|(k, v)| remap.get(k).map(|id| (id.clone(), *v)))
            .collect();
        *history = migrated;
    }
}

pub fn get_scan_directories() -> Vec<PathBuf> {
    let settings = SETTINGS.lock().unwrap();
    if settings.scan_directories.is_empty() {
        let current = std::env::current_dir().unwrap_or_default();
        let default = current.parent().unwrap_or(&current).to_path_buf();
        if default.exists() {
            vec![default]
        } else if let Some(home) = std::env::home_dir() {
            vec![home]
        } else {
            vec![current]
        }
    } else {
        settings.scan_directories.iter().map(PathBuf::from).collect()
    }
}

/// Directories that are never treated as projects or descended into during
/// recursive scanning (generated/build artifacts and tooling backing dirs).
pub const SKIP_DIRS: &[&str] = &[
    "node_modules",
    ".git",
    "target",
    "dist",
    "build",
    ".venv",
    "venv",
    "__pycache__",
    ".next",
    ".nuxt",
    ".cache",
    "coverage",
    "src-tauri",
    "dev-manager",
];

pub fn should_skip_dir(name: &str) -> bool {
    name.starts_with('.') || SKIP_DIRS.iter().any(|d| *d == name)
}

pub fn is_path_excluded(path: &std::path::Path) -> bool {
    let excluded = {
        let settings = SETTINGS.lock().unwrap();
        settings.exclude_directories.clone()
    };
    if excluded.is_empty() {
        return false;
    }
    let norm = |s: &str| s.replace('/', &std::path::MAIN_SEPARATOR.to_string()).to_lowercase();
    let path_str = norm(&path.to_string_lossy());
    for ex in &excluded {
        let ex_str = ex.trim();
        if ex_str.is_empty() {
            continue;
        }
        let ex_norm = norm(ex_str);
        let separator = std::path::MAIN_SEPARATOR.to_string();
        if path_str == ex_norm || path_str.starts_with(&format!("{}{}", ex_norm, separator)) {
            return true;
        }
        if path
            .components()
            .any(|c| c.as_os_str().to_string_lossy().to_lowercase() == ex_norm)
        {
            return true;
        }
    }
    false
}

pub fn detect_framework(pkg: &serde_json::Value) -> String {
    let deps: Vec<&String> = ["dependencies", "devDependencies"]
        .iter()
        .filter_map(|key| pkg.get(key).and_then(|d| d.as_object()))
        .flat_map(|m| m.keys())
        .collect();

    if deps.iter().any(|k| *k == "next") {
        "Next.js".to_string()
    } else if deps.iter().any(|k| *k == "vite") {
        "Vite".to_string()
    } else if deps.iter().any(|k| *k == "react-scripts") {
        "CRA".to_string()
    } else if deps.iter().any(|k| *k == "express") {
        "Express".to_string()
    } else if deps.iter().any(|k| *k == "react") {
        "React".to_string()
    } else {
        "Node".to_string()
    }
}

fn port_from_cli(script: &str) -> Option<u16> {
    for token in ["--port", "--server.port"] {
        if let Some(cap) = script.split(token).nth(1) {
            if let Some(port_str) = cap.trim().split_whitespace().next() {
                if let Some(rest) = port_str.split("=").nth(1) {
                    if let Ok(port) = rest.parse::<u16>() {
                        return Some(port);
                    }
                }
                if let Ok(port) = port_str.parse::<u16>() {
                    return Some(port);
                }
            }
        }
    }
    // PORT=5000 / set PORT=5000 (cross-platform)
    let re = regex::Regex::new(r"(?i)\bport\s*=\s*(\d+)").ok()?;
    if let Some(cap) = re.captures(script) {
        return cap.get(1).and_then(|m| m.as_str().parse::<u16>().ok());
    }
    None
}

fn port_from_vite_config(dir: &std::path::Path) -> Option<u16> {
    for file in ["vite.config.ts", "vite.config.mts", "vite.config.js", "vite.config.mjs"] {
        let Ok(content) = std::fs::read_to_string(dir.join(file)) else {
            continue;
        };
        let re = regex::Regex::new(r"server\s*:\s*\{[^}]*?\bport\s*:\s*(\d+)").ok()?;
        if let Some(cap) = re.captures(&content) {
            return cap.get(1).and_then(|m| m.as_str().parse::<u16>().ok());
        }
        let re = regex::Regex::new(r"defineConfig\([^)]*?\bport\s*:\s*(\d+)").ok()?;
        if let Some(cap) = re.captures(&content) {
            return cap.get(1).and_then(|m| m.as_str().parse::<u16>().ok());
        }
    }
    None
}

fn detect_port(dir: &std::path::Path, script: &str, name: &str, id: &str) -> Option<u16> {
    if let Some(port) = port_from_cli(script) {
        return Some(port);
    }
    let settings = SETTINGS.lock().unwrap();
    if let Some(port) = settings.port_mappings.get(id) {
        return Some(*port);
    }
    if let Some(port) = port_from_vite_config(dir) {
        return Some(port);
    }
    let known_ports = [
        ("manhwa-client", 5173u16),
        ("manhwa-server", 5000),
        ("manhwa-analytics", 5174),
        ("manhwa-desktop", 5175),
    ];
    for (k, v) in known_ports {
        if name.contains(k) {
            return Some(v);
        }
    }
    None
}

pub fn run_command_for(runtime: &str, script: &str) -> String {
    match runtime {
        "node" => format!("npm run {}", script),
        "tauri" => "npm run tauri dev".to_string(),
        "python" => format!("python -m uvicorn {} --host 127.0.0.1", script),
        _ => script.to_string(),
    }
}

/// True when a package.json + directory is a Tauri desktop app (as opposed to a
/// plain Node web server). Detected via the `@tauri-apps/cli` dev dependency, a
/// `tauri` npm script, or a `src-tauri` backing directory.
pub fn is_tauri_project(pkg: &serde_json::Value, dir: &std::path::Path) -> bool {
    if dir.join("src-tauri").is_dir() {
        return true;
    }
    if let Some(scripts) = pkg.get("scripts").and_then(|s| s.as_object()) {
        if scripts.keys().any(|k| k == "tauri") {
            return true;
        }
        if let Some(v) = scripts.get("dev").and_then(|s| s.as_str()) {
            if v.to_lowercase().contains("tauri") {
                return true;
            }
        }
    }
    ["dependencies", "devDependencies"]
        .iter()
        .any(|key| pkg.get(key).is_some_and(|d| d.get("@tauri-apps/cli").is_some()))
}

/// Build a launch command from a user-picked entry file, per runtime.
/// `entry` is relative to `project_dir` (e.g. `web.js`, `app/main.py`).
pub fn resolve_run_command(
    runtime: &str,
    project_dir: &std::path::Path,
    entry: &str,
) -> String {
    let quoted = if entry.contains(' ') {
        format!("\"{}\"", entry)
    } else {
        entry.to_string()
    };
    match runtime {
        "node" => {
            let lower = entry.to_lowercase();
            if lower.ends_with(".ts") || lower.ends_with(".mts") || lower.ends_with(".cts") {
                format!("npx tsx {}", quoted)
            } else {
                format!("node {}", quoted)
            }
        }
        "python" => {
            if let Ok(content) = std::fs::read_to_string(project_dir.join(entry)) {
                let lower = content.to_lowercase();
                if lower.contains("fastapi(")
                    || lower.contains("fastapi (")
                    || lower.contains("uvicorn.run(")
                {
                    let module = entry.trim_end_matches(".py").replace(['/', '\\'], ".");
                    let app_var = find_python_app_var(project_dir, entry);
                    return format!("python -m uvicorn {}:{} --host 127.0.0.1", module, app_var);
                }
            }
            format!("python {}", quoted)
        }
        "go" => format!("go run {}", quoted),
        "tauri" => "npm run tauri dev".to_string(),
        "rust" => {
            if entry.contains("src/bin/") {
                let stem = std::path::Path::new(entry)
                    .file_stem()
                    .map(|s| s.to_string_lossy().into_owned())
                    .unwrap_or_default();
                format!("cargo run --bin {}", stem)
            } else {
                "cargo run".to_string()
            }
        }
        _ => format!("node {}", quoted),
    }
}

fn pick_dev_script(scripts: &serde_json::Map<String, serde_json::Value>) -> (String, String) {
    let preferred = ["dev", "start", "dev:server", "dev:client", "serve", "dev:start"];
    for key in preferred {
        if let Some(v) = scripts.get(key).and_then(|s| s.as_str()) {
            return (key.to_string(), v.to_string());
        }
    }
    let skip = [
        "build", "lint", "test", "format", "typecheck", "check", "preview", "analyze", "clean",
    ];
    let run_like = [
        "node ", "vite", "next ", "nuxt ", "tsx ", "ts-node", "nodemon", "serve", "dev",
        "start", "webpack", "parcel", "babel-node", "electron .", "svelte", "astro ",
    ];
    for (k, v) in scripts.iter() {
        if skip.iter().any(|s| *s == k.as_str()) {
            continue;
        }
        if let Some(vs) = v.as_str() {
            let lv = vs.to_lowercase();
            if run_like.iter().any(|r| lv.contains(r)) {
                return (k.clone(), vs.to_string());
            }
        }
    }
    for (k, v) in scripts.iter() {
        if skip.iter().any(|s| *s == k.as_str()) {
            continue;
        }
        if let Some(vs) = v.as_str() {
            return (k.clone(), vs.to_string());
        }
    }
    for (k, v) in scripts.iter() {
        return (k.clone(), v.as_str().unwrap_or_default().to_string());
    }
    ("dev".to_string(), String::new())
}

/// Detect a Node (or Tauri) service at `path` from its `package.json`.
pub fn detect_node_project(
    name: &str,
    group: &str,
    path: &std::path::Path,
    pkg_path: &std::path::Path,
) -> Option<Project> {
    let Ok(content) = std::fs::read_to_string(pkg_path) else {
        return None;
    };
    let Ok(pkg) = serde_json::from_str::<serde_json::Value>(&content) else {
        return None;
    };
    let scripts = pkg
        .get("scripts")
        .and_then(|s| s.as_object())
        .cloned()
        .unwrap_or_default();

    let all_scripts: Vec<String> = scripts.keys().cloned().collect();
    if all_scripts.is_empty() {
        return None;
    }

    let is_tauri = is_tauri_project(&pkg, path);
    let (runtime, service_type, framework, (script_key, script_value)) = if is_tauri {
        let tauri_script = scripts.get("tauri").and_then(|s| s.as_str());
        let script = if tauri_script.is_some() {
            ("tauri".to_string(), tauri_script.unwrap_or("tauri dev").to_string())
        } else {
            pick_dev_script(&scripts)
        };
        ("tauri".to_string(), "desktop".to_string(), "Tauri".to_string(), script)
    } else {
        (
            "node".to_string(),
            "web_server".to_string(),
            detect_framework(&pkg),
            pick_dev_script(&scripts),
        )
    };

    let id = project_id_from_path(path);
    let port = if is_tauri {
        None
    } else {
        detect_port(path, &script_value, name, &id)
    };
    let components = detect_go_wasm_components(path, &all_scripts);
    Some(Project {
        id,
        name: name.to_string(),
        path: path.to_string_lossy().to_string(),
        group: group.to_string(),
        kind: "service".to_string(),
        service_type,
        parent_id: None,
        children: Vec::new(),
        is_root_script: false,
        dev_script: script_key.clone(),
        run_command: run_command_for(&runtime, &script_key),
        available_scripts: all_scripts,
        port,
        framework,
        status: "stopped".to_string(),
        pid: None,
        uptime_seconds: None,
        runtime,
        last_run: None,
        has_override: false,
        components,
    })
}

/// Narrowly detect Go/WASM child components inside a detected Node project.
/// For each immediate subdirectory that contains a `go.mod`, if it looks WASM-targeted
/// (a `.go` source imports `syscall/js`, or the project exposes a wasm npm script),
/// emit a `go`/`wasm` Component driven by that npm script.
fn detect_go_wasm_components(dir: &std::path::Path, scripts: &[String]) -> Vec<Component> {
    let mut components = Vec::new();
    let wasm_script = scripts
        .iter()
        .find(|s| s.to_lowercase().contains("wasm"))
        .cloned();

    let Ok(entries) = std::fs::read_dir(dir) else {
        return components;
    };

    for entry in entries.flatten() {
        let sub = entry.path();
        if !sub.is_dir() || !sub.join("go.mod").is_file() {
            continue;
        }
        let is_wasm = go_uses_syscall_js(&sub) || wasm_script.is_some();
        if !is_wasm {
            continue;
        }
        let sub_name = sub
            .file_name()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default();
        if sub_name.is_empty() {
            continue;
        }
        let mut label = sub_name.clone();
        if let Some(c) = label.get_mut(0..1) {
            c.make_ascii_uppercase();
        }
        components.push(Component {
            name: format!("{} WASM", label),
            path: sub_name,
            kind: "go".to_string(),
            target: "wasm".to_string(),
            build_script: wasm_script.as_ref().map(|s| format!("npm run {}", s)),
            port: None,
        });
    }

    components
}

fn go_uses_syscall_js(dir: &std::path::Path) -> bool {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return false;
    };
    entries
        .flatten()
        .filter(|e| e.path().extension().map(|x| x == "go").unwrap_or(false))
        .any(|e| {
            std::fs::read_to_string(&e.path())
                .map(|c| c.contains("syscall/js"))
                .unwrap_or(false)
        })
}

fn file_contains(dir: &std::path::Path, filename: &str, needles: &[&str]) -> bool {
    let path = dir.join(filename);
    let Ok(content) = std::fs::read_to_string(&path) else {
        return false;
    };
    let lower = content.to_lowercase();
    needles.iter().any(|n| lower.contains(n))
}

fn any_py_file_contains(dir: &std::path::Path, needles: &[&str]) -> bool {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return false;
    };
    entries.flatten().any(|entry| {
        let path = entry.path();
        if !path.is_file() {
            return false;
        }
        let Some(fname) = path.file_name().map(|f| f.to_string_lossy().to_string()) else {
            return false;
        };
        if fname.starts_with('.') || fname == "__init__.py" {
            return false;
        }
        path.extension().map(|e| e == "py").unwrap_or(false)
            && file_contains(dir, &fname, needles)
    })
}

fn collect_py_files(dir: &std::path::Path, prefix: &str, out: &mut Vec<String>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(fname) = path.file_name().map(|f| f.to_string_lossy().to_string()) else {
            continue;
        };
        if fname.starts_with('.') || fname == "__init__.py" {
            continue;
        }
        if path.extension().map(|e| e == "py").unwrap_or(false) {
            out.push(format!("{}{}", prefix, fname));
        }
    }
}

fn score_python_entry(dir: &std::path::Path, rel: &str) -> i32 {
    let Ok(content) = std::fs::read_to_string(dir.join(rel)) else {
        return 0;
    };
    let lower = content.to_lowercase();
    let mut score = 0;
    if lower.contains("uvicorn.run(") {
        score += 3;
    }
    if lower.contains("fastapi(") || lower.contains("fastapi (") {
        score += 3;
    }
    if lower.contains("create_app") {
        score += 1;
    }
    if lower.contains("if __name__ == \"__main__\":")
        || lower.contains("if __name__ == '__main__':")
    {
        score += 1;
    }
    let fname = rel.rsplit(['/', '\\']).next().unwrap_or(rel);
    if [
        "main.py", "app.py", "server.py", "run.py", "api.py", "web.py", "index.py", "wsgi.py",
        "asgi.py",
    ]
    .contains(&fname)
    {
        score += 2;
    }
    score
}

fn find_python_entry(dir: &std::path::Path) -> Option<String> {
    let mut candidates: Vec<String> = Vec::new();
    collect_py_files(dir, "", &mut candidates);

    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let Some(dname) = path.file_name().map(|f| f.to_string_lossy().to_string()) else {
                continue;
            };
            if dname.starts_with('.')
                || [
                    "node_modules", ".venv", "venv", "env", "__pycache__", "dist", "build",
                    "tests", "test", ".git",
                ]
                .contains(&dname.as_str())
            {
                continue;
            }
            if !path.join("__init__.py").is_file() {
                continue;
            }
            collect_py_files(&path, &format!("{}/", dname), &mut candidates);
        }
    }

    if candidates.is_empty() {
        return None;
    }

    let name_priority = |f: &str| -> u8 {
        match f {
            "main.py" => 0,
            "app.py" => 1,
            "server.py" => 2,
            "run.py" => 3,
            "api.py" => 4,
            "web.py" => 5,
            "index.py" => 6,
            "wsgi.py" | "asgi.py" => 7,
            _ => 8,
        }
    };

    candidates
        .into_iter()
        .max_by(|a, b| {
            let sa = score_python_entry(dir, a);
            let sb = score_python_entry(dir, b);
            match sa.cmp(&sb) {
                std::cmp::Ordering::Equal => {
                    let pa = name_priority(a.rsplit(['/', '\\']).next().unwrap_or(a));
                    let pb = name_priority(b.rsplit(['/', '\\']).next().unwrap_or(b));
                    match pb.cmp(&pa) {
                        std::cmp::Ordering::Equal => a.cmp(b),
                        other => other,
                    }
                }
                other => other,
            }
        })
}

fn is_valid_ident(s: &str) -> bool {
    let mut chars = s.chars();
    match chars.next() {
        Some(c) if c.is_alphabetic() || c == '_' => {
            chars.all(|c| c.is_alphanumeric() || c == '_')
        }
        _ => false,
    }
}

fn find_python_app_var(dir: &std::path::Path, rel: &str) -> String {
    let Ok(content) = std::fs::read_to_string(dir.join(rel)) else {
        return "app".to_string();
    };

    for line in content.lines() {
        let t = line.trim();
        if t.contains("uvicorn.run(") {
            let open = t.find('"').or_else(|| t.find('\''));
            if let Some(start) = open {
                let quote = t.as_bytes()[start] as char;
                let rest = &t[start + 1..];
                if let Some(end) = rest.find(quote) {
                    let target = &rest[..end];
                    if let Some(colon) = target.rfind(':') {
                        let var = target[colon + 1..].trim();
                        if is_valid_ident(var) {
                            return var.to_string();
                        }
                    }
                }
            }
        }
    }

    for line in content.lines() {
        let t = line.trim();
        let idx = t.find("FastAPI(").or_else(|| t.find("FastAPI ("));
        if let Some(idx) = idx {
            let before = &t[..idx];
            if let Some(eq) = before.rfind('=') {
                let var = before[..eq].trim().trim_matches([' ', '\t', '\'', '"']);
                if is_valid_ident(var) {
                    return var.to_string();
                }
            }
        }
    }

    for line in content.lines() {
        let t = line.trim();
        let idx = t.find("create_app(");
        if let Some(idx) = idx {
            let before = &t[..idx];
            if let Some(eq) = before.rfind('=') {
                let var = before[..eq].trim().trim_matches([' ', '\t', '\'', '"']);
                if is_valid_ident(var) {
                    return var.to_string();
                }
            }
        }
    }

    "app".to_string()
}

fn detect_python_project(dir: &std::path::Path, name: &str, group: &str) -> Option<Project> {
    let is_fastapi = file_contains(dir, "pyproject.toml", &["fastapi", "uvicorn"])
        || file_contains(dir, "requirements.txt", &["fastapi", "uvicorn"])
        || file_contains(dir, "Pipfile", &["fastapi", "uvicorn"])
        || file_contains(dir, "environment.yml", &["fastapi", "uvicorn"])
        || file_contains(dir, "setup.py", &["fastapi", "uvicorn"])
        || any_py_file_contains(dir, &["fastapi", "uvicorn"]);
    if !is_fastapi {
        return None;
    }

    let entry = find_python_entry(dir)?;
    let module = entry.trim_end_matches(".py").replace(['/', '\\'], ".");
    let id = project_id_from_path(dir);

    let app_var = find_python_app_var(dir, &entry);
    let dev_script = format!("{}:{}", module, app_var);

    let port = {
        let settings = SETTINGS.lock().unwrap();
        settings.port_mappings.get(&id).copied().or(Some(8000u16))
    };

    Some(Project {
        id,
        name: name.to_string(),
        path: dir.to_string_lossy().to_string(),
        group: group.to_string(),
        kind: "service".to_string(),
        service_type: "web_server".to_string(),
        parent_id: None,
        children: Vec::new(),
        is_root_script: false,
        dev_script: dev_script.clone(),
        run_command: run_command_for("python", &dev_script),
        available_scripts: vec![dev_script.clone()],
        port,
        framework: "FastAPI".to_string(),
        status: "stopped".to_string(),
        pid: None,
        uptime_seconds: None,
        runtime: "python".to_string(),
        last_run: None,
        has_override: false,
        components: Vec::new(),
    })
}

pub fn detect_python(dir: &std::path::Path, name: &str, group: &str) -> Option<Project> {
    detect_python_project(dir, name, group)
}

pub fn detect_go(dir: &std::path::Path, name: &str, group: &str) -> Option<Project> {
    if !dir.join("go.mod").is_file() || !dir.join("main.go").is_file() {
        return None;
    }
    let id = project_id_from_path(dir);
    let port = {
        let settings = SETTINGS.lock().unwrap();
        settings.port_mappings.get(&id).copied()
    };
    Some(Project {
        id,
        name: name.to_string(),
        path: dir.to_string_lossy().to_string(),
        group: group.to_string(),
        kind: "service".to_string(),
        service_type: "web_server".to_string(),
        parent_id: None,
        children: Vec::new(),
        is_root_script: false,
        dev_script: "go run .".to_string(),
        run_command: run_command_for("go", "go run ."),
        available_scripts: vec!["go run .".to_string()],
        port,
        framework: "Go".to_string(),
        status: "stopped".to_string(),
        pid: None,
        uptime_seconds: None,
        runtime: "go".to_string(),
        last_run: None,
        has_override: false,
        components: Vec::new(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn project_serializes_empty_components() {
        let project = Project {
            id: "a8f41c2e7b913a42".to_string(),
            name: "p".to_string(),
            path: "C:\\to\\p".to_string(),
            group: "p".to_string(),
            kind: "service".to_string(),
            service_type: "web_server".to_string(),
            parent_id: None,
            children: Vec::new(),
            is_root_script: false,
            dev_script: "dev".to_string(),
            run_command: "npm run dev".to_string(),
            available_scripts: vec![],
            port: Some(5173),
            framework: "Vite".to_string(),
            status: "stopped".to_string(),
            pid: None,
            uptime_seconds: None,
            runtime: "node".to_string(),
            last_run: None,
            has_override: false,
            components: Vec::new(),
        };
        let json = serde_json::to_value(&project).unwrap();
        assert_eq!(json["components"], serde_json::json!([]));
        assert_eq!(json["framework"], "Vite");
        assert_eq!(json["id"], "a8f41c2e7b913a42");
        assert_eq!(json["kind"], "service");
        assert_eq!(json["service_type"], "web_server");
    }

    #[test]
    fn log_levels_ignore_reports_of_no_errors() {
        let level = |m: &str| classify_level("stdout", m);
        for m in [
            "Found 0 errors. Watching for file changes.",
            "12 passed, 0 failed",
            "Errors: 0",
            "GET /error-page 200",
            "compiled src/error.tsx",
        ] {
            assert_ne!(level(m), LogLevel::Error, "{m}");
        }
        for m in [
            "Error: boom",
            "TypeError: x is undefined",
            "Found 2 errors.",
            "npm ERR! code 1",
            "[error] port in use",
            "An unexpected error.",
            "Build failed",
            "Found 0 warnings and 3 errors",
        ] {
            assert_eq!(level(m), LogLevel::Error, "{m}");
        }
        assert_eq!(level("0 warnings"), LogLevel::Info);
        assert_eq!(level("(node:1) DeprecationWarning: x"), LogLevel::Warn);
    }

    #[test]
    fn framework_uses_dev_dependencies_too() {
        let pkg = serde_json::json!({
            "dependencies": { "react": "19" },
            "devDependencies": { "vite": "6" },
        });
        assert_eq!(detect_framework(&pkg), "Vite");
    }

    #[test]
    fn settings_without_scan_depth_scan_one_level() {
        let json = r#"{"scan_directories":[],"port_mappings":{},"auto_start":[]}"#;
        let settings: AppSettings = serde_json::from_str(json).unwrap();
        assert_eq!(settings.scan_depth, 1);
    }

    #[test]
    fn workspace_keeps_its_own_script_but_does_not_bulk_start_it() {
        let dir = std::env::temp_dir().join(format!("devdock-test-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("web")).unwrap();
        let pkg = r#"{"scripts":{"dev":"vite"}}"#;
        std::fs::write(dir.join("package.json"), pkg).unwrap();
        std::fs::write(dir.join("web/package.json"), pkg).unwrap();
        let projects = scan_dir_recursive(&dir, "g", 0, 2);
        std::fs::remove_dir_all(&dir).unwrap();

        let workspace = projects.iter().find(|p| p.kind == "workspace").unwrap();
        let root = projects.iter().find(|p| p.is_root_script).unwrap();
        let web = projects.iter().find(|p| p.name == "web").unwrap();
        assert_eq!(root.run_command, "npm run dev");
        assert_eq!(service_ids_below(&projects, &workspace.id), [root.id.clone(), web.id.clone()]);
        assert_eq!(startable_ids_below(&projects, &workspace.id), [web.id.clone()]);
    }

    #[test]
    fn project_id_is_deterministic_and_case_insensitive() {
        let a = project_id_from_path(&std::path::Path::new("C:\\Projects\\App"));
        let b = project_id_from_path(&std::path::Path::new("C:\\projects\\app\\"));
        assert_eq!(a, b);
        let c = project_id_from_path(&std::path::Path::new("D:\\Projects\\App"));
        assert_ne!(a, c);
        assert_eq!(a.len(), 16);
    }
}

pub fn detect_rust(dir: &std::path::Path, name: &str, group: &str) -> Option<Project> {
    let cargo_toml = dir.join("Cargo.toml");
    if !cargo_toml.is_file() {
        return None;
    }
    let Ok(content) = std::fs::read_to_string(&cargo_toml) else {
        return None;
    };

    let lower = content.to_lowercase();
    // Skip workspace roots without a root package; they are containers for member crates.
    if !lower.contains("[package]") {
        return None;
    }

    // WASM crates are cdylib crates that pull in a wasm framework/bindgen tool.
    let wasm_markers = [
        "wasm-bindgen",
        "wasm-pack",
        "trunk",
        "wasm-bindgen-futures",
        "wasm-bindgen-test",
        "yew",
        "leptos",
        "sycamore",
        "dioxus",
        "seeds",
    ];
    let is_wasm = lower.contains("cdylib")
        && wasm_markers.iter().any(|m| lower.contains(m));
    if is_wasm {
        let is_trunk = dir.join("Trunk.toml").is_file()
            || dir.join("index.html").is_file()
            || lower.contains("trunk");

        let dev_script = if is_trunk {
            "trunk serve".to_string()
        } else {
            "wasm-pack build".to_string()
        };

        let id = project_id_from_path(dir);
        let port = {
            let settings = SETTINGS.lock().unwrap();
            if let Some(p) = settings.port_mappings.get(&id) {
                Some(*p)
            } else if is_trunk {
                Some(8080u16)
            } else {
                None
            }
        };

        return Some(Project {
            id,
            name: name.to_string(),
            path: dir.to_string_lossy().to_string(),
            group: group.to_string(),
            kind: "service".to_string(),
            service_type: if is_trunk { "web_server" } else { "process" }.to_string(),
            parent_id: None,
            children: Vec::new(),
            is_root_script: false,
            dev_script: dev_script.clone(),
            run_command: run_command_for("rust", &dev_script),
            available_scripts: vec![dev_script],
            port,
            framework: if is_trunk {
                "Rust WASM (Trunk)".to_string()
            } else {
                "Rust WASM".to_string()
            },
            status: "stopped".to_string(),
            pid: None,
            uptime_seconds: None,
            runtime: "rust".to_string(),
            last_run: None,
            has_override: false,
            components: Vec::new(),
        });
    }

    // Native Rust app: needs a runnable binary target so `cargo run` works.
    let has_bin = dir.join("src/main.rs").is_file() || lower.contains("[[bin]]");
    if !has_bin {
        return None;
    }

    let id = project_id_from_path(dir);
    let port = {
        let settings = SETTINGS.lock().unwrap();
        settings.port_mappings.get(&id).copied()
    };

    Some(Project {
        id,
        name: name.to_string(),
        path: dir.to_string_lossy().to_string(),
        group: group.to_string(),
        kind: "service".to_string(),
        service_type: "process".to_string(),
        parent_id: None,
        children: Vec::new(),
        is_root_script: false,
        dev_script: "cargo run".to_string(),
        run_command: run_command_for("rust", "cargo run"),
        available_scripts: vec!["cargo run".to_string()],
        port,
        framework: "Rust".to_string(),
        status: "stopped".to_string(),
        pid: None,
        uptime_seconds: None,
        runtime: "rust".to_string(),
        last_run: None,
        has_override: false,
        components: Vec::new(),
    })
}

/// Placeholder Project for a directory that has runnable descendants but is not
/// itself runnable. Becomes a workspace (orchestration) node.
fn workspace_project(dir: &std::path::Path, group: &str) -> Project {
    let name = dir
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    Project {
        id: project_id_from_path(dir),
        name,
        path: dir.to_string_lossy().to_string(),
        group: group.to_string(),
        kind: "workspace".to_string(),
        service_type: "workspace".to_string(),
        parent_id: None,
        children: Vec::new(),
        is_root_script: false,
        dev_script: String::new(),
        run_command: String::new(),
        available_scripts: Vec::new(),
        port: None,
        framework: "Workspace".to_string(),
        status: "stopped".to_string(),
        pid: None,
        uptime_seconds: None,
        runtime: "workspace".to_string(),
        last_run: None,
        has_override: false,
        components: Vec::new(),
    }
}

/// Detect a runnable service at `dir` (Node/Tauri, FastAPI, Go, Rust). The
/// returned Project is always a `service`; workspace promotion happens later.
fn detect_runnable(dir: &std::path::Path, group: &str) -> Option<Project> {
    let name = dir
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();
    let pkg = dir.join("package.json");
    if pkg.is_file() {
        if let Some(p) = detect_node_project(&name, group, dir, &pkg) {
            return Some(p);
        }
    }
    if let Some(py) = detect_python(dir, &name, group) {
        return Some(py);
    }
    if let Some(go) = detect_go(dir, &name, group) {
        return Some(go);
    }
    detect_rust(dir, &name, group)
}

/// Id for a workspace directory's own dev script. The workspace itself keeps the
/// id derived from the path.
fn root_script_id(dir_id: &str) -> String {
    format!("{}-root", dir_id)
}

const MAX_SCAN_DEPTH: u32 = 12;

/// Recursively scan `dir` and return every node (workspaces and services)
/// discovered underneath it, including `dir` itself when it is a project or
/// workspace. A directory becomes a workspace when it has runnable descendants.
fn scan_dir_recursive(dir: &std::path::Path, group: &str, depth: u32, max_depth: u32) -> Vec<Project> {
    let dir_id = project_id_from_path(dir);
    let mut out: Vec<Project> = Vec::new();
    let mut child_node_ids: Vec<String> = Vec::new();

    if depth < max_depth {
        let Ok(entries) = std::fs::read_dir(dir) else {
            return out;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let Some(name) = path.file_name().map(|s| s.to_string_lossy().to_string()) else {
                continue;
            };
            if should_skip_dir(&name) {
                continue;
            }
            if is_path_excluded(&path) {
                continue;
            }
            let mut sub = scan_dir_recursive(&path, group, depth + 1, max_depth);
            let sub_dir_id = project_id_from_path(&path);
            if let Some(pos) = sub.iter().position(|p| p.id == sub_dir_id) {
                sub[pos].parent_id = Some(dir_id.clone());
                child_node_ids.push(sub[pos].id.clone());
            }
            out.append(&mut sub);
        }
    }

    let runnable = if depth < max_depth {
        detect_runnable(dir, group)
    } else {
        None
    };
    let has_descendants = !child_node_ids.is_empty();

    if runnable.is_some() || has_descendants {
        if has_descendants {
            let mut node = workspace_project(dir, group);
            if let Some(mut root) = runnable {
                root.id = root_script_id(&dir_id);
                root.name = format!("{} (root)", root.name);
                root.parent_id = Some(dir_id);
                root.is_root_script = true;
                if let Some(port) = current_settings().port_mappings.get(&root.id) {
                    root.port = Some(*port);
                }
                child_node_ids.insert(0, root.id.clone());
                out.insert(0, root);
            }
            node.children = child_node_ids;
            out.insert(0, node);
        } else if let Some(node) = runnable {
            out.insert(0, node);
        }
    }

    out
}

/// Entry point for recursive discovery of one subtree under a scan root.
/// The returned top-level node (if any) has `parent_id == None`.
pub fn scan_tree(root: &std::path::Path, group: &str) -> Vec<Project> {
    let depth = current_settings().scan_depth.min(MAX_SCAN_DEPTH);
    scan_dir_recursive(root, group, 0, depth + 1)
}

/// Collect the ids of every runnable service below `workspace_id` (recursively,
/// including services nested inside child workspaces). Used for workspace
/// start/stop/restart orchestration. When `id` is itself a service, returns `[id]`.
pub fn service_ids_below(projects: &[Project], id: &str) -> Vec<String> {
    let Some(node) = projects.iter().find(|p| p.id == id) else {
        return Vec::new();
    };
    if node.kind != "workspace" {
        return vec![id.to_string()];
    }
    let mut ids = Vec::new();
    for child_id in &node.children {
        ids.append(&mut service_ids_below(projects, child_id));
    }
    ids
}

/// Like `service_ids_below`, without the root scripts of workspaces: what
/// starting a workspace should launch.
pub fn startable_ids_below(projects: &[Project], id: &str) -> Vec<String> {
    let ids = service_ids_below(projects, id);
    let services: Vec<String> = ids
        .iter()
        .filter(|sid| projects.iter().any(|p| p.id == **sid && !p.is_root_script))
        .cloned()
        .collect();
    if services.is_empty() { ids } else { services }
}
