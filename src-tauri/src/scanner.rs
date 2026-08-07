use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::path::PathBuf;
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
    pub name: String,
    pub path: String,
    pub group: String,
    pub dev_script: String,
    pub available_scripts: Vec<String>,
    pub port: Option<u16>,
    pub framework: String,
    pub status: String,
    pub pid: Option<u32>,
    pub uptime_seconds: Option<f64>,
    pub runtime: String,
    pub last_run: Option<f64>,
    pub components: Vec<Component>,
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
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogEntry {
    pub project: String,
    pub stream: String,
    pub message: String,
    pub timestamp: f64,
}

lazy_static::lazy_static! {
    pub static ref RUNNING_PROCESSES: Mutex<HashMap<String, RunningProcess>> = Mutex::new(HashMap::new());
    pub static ref SETTINGS: Mutex<AppSettings> = Mutex::new(AppSettings::default());
    pub static ref PROJECT_LOGS: Mutex<HashMap<String, VecDeque<LogEntry>>> = Mutex::new(HashMap::new());
    pub static ref RUNNING_RECORDS: Mutex<HashMap<String, RunningRecord>> = Mutex::new(HashMap::new());
    pub static ref LOGS_DIR: Mutex<Option<std::path::PathBuf>> = Mutex::new(None);
    pub static ref RUN_HISTORY: Mutex<HashMap<String, f64>> = Mutex::new(HashMap::new());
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

fn write_log_to_disk(project: &str, stream: &str, message: &str, ts: f64) {
    let dir = LOGS_DIR.lock().unwrap().clone();
    let Some(dir) = dir else { return };
    let base = sanitize_filename(project);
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

pub fn get_free_port(start: u16) -> Option<u16> {
    (start..=start.saturating_add(200)).find(|p| !is_port_open(*p))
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

pub fn append_log(project: &str, stream: &str, message: &str, ts: f64) {
    let entry = LogEntry {
        project: project.to_string(),
        stream: stream.to_string(),
        message: message.to_string(),
        timestamp: ts,
    };
    {
        let mut logs = PROJECT_LOGS.lock().unwrap();
        let queue = logs.entry(project.to_string()).or_default();
        if queue.len() >= MAX_LOG_BUFFER {
            queue.pop_front();
        }
        queue.push_back(entry);
    }
    write_log_to_disk(project, stream, message, ts);
}

pub fn get_logs(project: &str) -> Vec<LogEntry> {
    let logs = PROJECT_LOGS.lock().unwrap();
    logs.get(project)
        .map(|q| q.iter().cloned().collect())
        .unwrap_or_default()
}

pub fn get_all_logs() -> Vec<LogEntry> {
    let logs = PROJECT_LOGS.lock().unwrap();
    let mut all: Vec<LogEntry> = logs.values().flatten().cloned().collect();
    all.sort_by(|a, b| a.timestamp.partial_cmp(&b.timestamp).unwrap_or(std::cmp::Ordering::Equal));
    all
}

pub fn set_running_record(name: &str, record: RunningRecord) {
    RUNNING_RECORDS
        .lock()
        .unwrap()
        .insert(name.to_string(), record);
}

pub fn remove_running_record(name: &str) {
    RUNNING_RECORDS.lock().unwrap().remove(name);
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
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let records = running_records();
    let content = serde_json::to_string_pretty(&records).map_err(|e| e.to_string())?;
    std::fs::write(path, &content).map_err(|e| e.to_string())
}

pub fn record_run(name: &str, ts: f64) {
    RUN_HISTORY.lock().unwrap().insert(name.to_string(), ts);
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
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let map = RUN_HISTORY.lock().unwrap().clone();
    let content = serde_json::to_string_pretty(&map).map_err(|e| e.to_string())?;
    std::fs::write(path, &content).map_err(|e| e.to_string())
}

pub fn is_port_open(port: u16) -> bool {
    use std::net::{SocketAddr, TcpStream};
    let addr = format!("127.0.0.1:{}", port);
    match addr.parse::<SocketAddr>() {
        Ok(sa) => TcpStream::connect_timeout(&sa, std::time::Duration::from_secs(1)).is_ok(),
        Err(_) => false,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProjectOverride {
    pub dev_script: Option<String>,
    pub port: Option<u16>,
    pub env: Option<HashMap<String, String>>,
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
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            scan_directories: Vec::new(),
            port_mappings: HashMap::new(),
            auto_start: Vec::new(),
            overrides: HashMap::new(),
            theme: "dark".to_string(),
            accent: "cyan".to_string(),
            exclude_directories: Vec::new(),
        }
    }
}

pub fn load_settings(path: &PathBuf) -> AppSettings {
    if let Ok(content) = std::fs::read_to_string(path) {
        if let Ok(settings) = serde_json::from_str::<AppSettings>(&content) {
            let mut s = SETTINGS.lock().unwrap();
            *s = settings.clone();
            return settings;
        }
    }
    let default = AppSettings::default();
    let mut s = SETTINGS.lock().unwrap();
    *s = default.clone();
    default
}

pub fn save_settings(path: &PathBuf, settings: &AppSettings) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let content = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    std::fs::write(path, &content).map_err(|e| e.to_string())?;
    let mut s = SETTINGS.lock().unwrap();
    *s = settings.clone();
    Ok(())
}

pub fn current_settings() -> AppSettings {
    SETTINGS.lock().unwrap().clone()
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
    let deps = pkg
        .get("dependencies")
        .or_else(|| pkg.get("devDependencies"))
        .and_then(|d| d.as_object())
        .map(|m| m.keys().cloned().collect::<Vec<_>>())
        .unwrap_or_default();

    if deps.iter().any(|k| k == "next") {
        "Next.js".to_string()
    } else if deps.iter().any(|k| k == "vite") {
        "Vite".to_string()
    } else if deps.iter().any(|k| k == "react-scripts") {
        "CRA".to_string()
    } else if deps.iter().any(|k| k == "express") {
        "Express".to_string()
    } else if deps.iter().any(|k| k == "react") {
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

fn detect_port(dir: &std::path::Path, script: &str, name: &str) -> Option<u16> {
    if let Some(port) = port_from_cli(script) {
        return Some(port);
    }
    let settings = SETTINGS.lock().unwrap();
    if let Some(port) = settings.port_mappings.get(name) {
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

pub fn add_project(
    projects: &mut Vec<Project>,
    name: &str,
    group: &str,
    path: &std::path::Path,
    pkg_path: &std::path::Path,
) {
    if let Ok(content) = std::fs::read_to_string(pkg_path) {
        if let Ok(pkg) = serde_json::from_str::<serde_json::Value>(&content) {
            let scripts = pkg
                .get("scripts")
                .and_then(|s| s.as_object())
                .cloned()
                .unwrap_or_default();

            let all_scripts: Vec<String> = scripts.keys().cloned().collect();
            if all_scripts.is_empty() {
                return;
            }

            let script_key = ["dev", "start", "dev:client", "dev:server"]
                .iter()
                .find(|k| scripts.contains_key(**k))
                .map(|k| k.to_string())
                .unwrap_or_else(|| all_scripts[0].clone());

            let script_value = scripts
                .get(&script_key)
                .and_then(|s| s.as_str())
                .unwrap_or_default()
                .to_string();
            let framework = detect_framework(&pkg);
            let port = detect_port(path, &script_value, name);
            let components = detect_go_wasm_components(path, &all_scripts);
            projects.push(Project {
                name: name.to_string(),
                path: path.to_string_lossy().to_string(),
                group: group.to_string(),
                dev_script: script_key.clone(),
                available_scripts: all_scripts,
                port,
                framework,
                status: "stopped".to_string(),
                pid: None,
                uptime_seconds: None,
                runtime: "node".to_string(),
                last_run: None,
                components,
            });
        }
    }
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

fn detect_python_project(dir: &std::path::Path, name: &str, group: &str) -> Option<Project> {
    let is_fastapi = file_contains(dir, "pyproject.toml", &["fastapi", "uvicorn"])
        || file_contains(dir, "requirements.txt", &["fastapi", "uvicorn"])
        || std::fs::read_dir(dir).map_or(false, |entries| {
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
                    && file_contains(dir, &fname, &["fastapi"])
            })
        });
    if !is_fastapi {
        return None;
    }

    let mut entry_file: Option<String> = None;
    for candidate in ["main.py", "app.py"] {
        if dir.join(candidate).is_file() {
            entry_file = Some(candidate.to_string());
            break;
        }
    }
    if entry_file.is_none() {
        if let Ok(entries) = std::fs::read_dir(dir) {
            let mut py_files: Vec<String> = entries
                .flatten()
                .filter(|e| {
                    e.path().is_file()
                        && e.path().extension().map(|x| x == "py").unwrap_or(false)
                        && file_contains(dir, &e.file_name().to_string_lossy(), &["fastapi"])
                })
                .map(|e| e.file_name().to_string_lossy().to_string())
                .collect();
            py_files.sort();
            entry_file = py_files.first().cloned();
        }
    }
    let entry = entry_file?;
    let module = entry.trim_end_matches(".py");

    let mut app_var = "app".to_string();
    if let Ok(content) = std::fs::read_to_string(dir.join(&entry)) {
        for line in content.lines() {
            let trimmed = line.trim();
            if let Some(idx) = trimmed.find("FastAPI(") {
                let before = &trimmed[..idx];
                if let Some(eq) = before.rfind('=') {
                    let var = before[..eq].trim().trim_matches([' ', '\t']);
                    if !var.is_empty() && var.chars().all(|c| c.is_alphanumeric() || c == '_') {
                        app_var = var.to_string();
                        break;
                    }
                }
            }
        }
    }

    let port = {
        let settings = SETTINGS.lock().unwrap();
        settings.port_mappings.get(name).copied().or(Some(8000u16))
    };

    Some(Project {
        name: name.to_string(),
        path: dir.to_string_lossy().to_string(),
        group: group.to_string(),
        dev_script: format!("{}:{}", module, app_var),
        available_scripts: vec![format!("{}:{}", module, app_var)],
        port,
        framework: "FastAPI".to_string(),
        status: "stopped".to_string(),
        pid: None,
        uptime_seconds: None,
        runtime: "python".to_string(),
        last_run: None,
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
    let port = {
        let settings = SETTINGS.lock().unwrap();
        settings.port_mappings.get(name).copied()
    };
    Some(Project {
        name: name.to_string(),
        path: dir.to_string_lossy().to_string(),
        group: group.to_string(),
        dev_script: "go run .".to_string(),
        available_scripts: vec!["go run .".to_string()],
        port,
        framework: "Go".to_string(),
        status: "stopped".to_string(),
        pid: None,
        uptime_seconds: None,
        runtime: "go".to_string(),
        last_run: None,
        components: Vec::new(),
    })
}

#[cfg(test)]
mod tests {
    use super::Project;

    #[test]
    fn project_serializes_empty_components() {
        let project = Project {
            name: "p".to_string(),
            path: "C:\\to\\p".to_string(),
            group: "p".to_string(),
            dev_script: "dev".to_string(),
            available_scripts: vec![],
            port: Some(5173),
            framework: "Vite".to_string(),
            status: "stopped".to_string(),
            pid: None,
            uptime_seconds: None,
            runtime: "node".to_string(),
            last_run: None,
            components: Vec::new(),
        };
        let json = serde_json::to_value(&project).unwrap();
        assert_eq!(json["components"], serde_json::json!([]));
        assert_eq!(json["framework"], "Vite");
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

        let port = {
            let settings = SETTINGS.lock().unwrap();
            if let Some(p) = settings.port_mappings.get(name) {
                Some(*p)
            } else if is_trunk {
                Some(8080u16)
            } else {
                None
            }
        };

        return Some(Project {
            name: name.to_string(),
            path: dir.to_string_lossy().to_string(),
            group: group.to_string(),
            dev_script: dev_script.clone(),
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
            components: Vec::new(),
        });
    }

    // Native Rust app: needs a runnable binary target so `cargo run` works.
    let has_bin = dir.join("src/main.rs").is_file() || lower.contains("[[bin]]");
    if !has_bin {
        return None;
    }

    let port = {
        let settings = SETTINGS.lock().unwrap();
        settings.port_mappings.get(name).copied()
    };

    Some(Project {
        name: name.to_string(),
        path: dir.to_string_lossy().to_string(),
        group: group.to_string(),
        dev_script: "cargo run".to_string(),
        available_scripts: vec!["cargo run".to_string()],
        port,
        framework: "Rust".to_string(),
        status: "stopped".to_string(),
        pid: None,
        uptime_seconds: None,
        runtime: "rust".to_string(),
        last_run: None,
        components: Vec::new(),
    })
}
