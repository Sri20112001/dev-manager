mod bridge;
mod scanner;

use scanner::{service_ids_below, LogEntry, Project, RunningProcess, RUNNING_PROCESSES};
use std::collections::HashMap;
use std::io::BufRead;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, RunEvent,
};
use tauri_plugin_autostart::ManagerExt as AutostartManagerExt;
use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut, ShortcutState};
use tauri_plugin_notification::NotificationExt;

fn get_settings_path(app: &tauri::AppHandle) -> std::path::PathBuf {
    let mut path = app.path().app_data_dir().unwrap_or_default();
    path.push("settings.json");
    path
}

fn get_runtime_path(app: &tauri::AppHandle) -> std::path::PathBuf {
    let mut path = app.path().app_data_dir().unwrap_or_default();
    path.push("runtime.json");
    path
}

fn get_logs_dir_path(app: &tauri::AppHandle) -> std::path::PathBuf {
    let mut path = app.path().app_data_dir().unwrap_or_default();
    path.push("logs");
    path
}

fn get_history_path(app: &tauri::AppHandle) -> std::path::PathBuf {
    let mut path = app.path().app_data_dir().unwrap_or_default();
    path.push("history.json");
    path
}

fn command(program: &str, args: &[&str]) -> std::process::Command {
    let mut cmd = std::process::Command::new(program);
    cmd.args(args);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    cmd
}

fn find_venv_python(project_dir: &str) -> Option<std::path::PathBuf> {
    for name in [".venv", "venv"] {
        #[cfg(target_os = "windows")]
        let candidate = std::path::Path::new(project_dir)
            .join(name)
            .join("Scripts")
            .join("python.exe");
        #[cfg(not(target_os = "windows"))]
        let candidate = std::path::Path::new(project_dir).join(name).join("bin").join("python");
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

fn build_python_install_command(path: &str) -> String {
    let venv = ".venv";
    let venv_dir = std::path::Path::new(path).join(venv);
    let has_req = std::path::Path::new(path).join("requirements.txt").is_file();
    let has_pyproj = std::path::Path::new(path).join("pyproject.toml").is_file();

    let mut parts: Vec<String> = Vec::new();
    if !venv_dir.exists() {
        parts.push("python -m venv .venv".to_string());
    }
    let pip = format!("{}\\Scripts\\python -m pip", venv);
    if has_req {
        parts.push(format!("{} install -r requirements.txt", pip));
    } else if has_pyproj {
        parts.push(format!("{} install -e .", pip));
    } else {
        parts.push(format!("{} install", pip));
    }
    parts.join(" && ")
}

fn kill_pid_tree(pid: u32) {
    let _ = command("taskkill", &["/PID", &pid.to_string(), "/T", "/F"]).output();
}

fn insert_running(
    app: &tauri::AppHandle,
    project_id: &str,
    pid: u32,
    port: Option<u16>,
) {
    let ts = scanner::now_ts();
    {
        let mut running = RUNNING_PROCESSES.lock().unwrap();
        running.insert(
            project_id.to_string(),
            RunningProcess {
                pid,
                port,
                start_time: std::time::Instant::now(),
            },
        );
    }
    scanner::set_running_record(
        project_id,
        scanner::RunningRecord {
            pid,
            port,
            started_at: ts,
            verified: true,
        },
    );
    let _ = scanner::save_runtime(&get_runtime_path(app));
}

fn remove_running(app: &tauri::AppHandle, project_id: &str) {
    {
        let mut running = RUNNING_PROCESSES.lock().unwrap();
        running.remove(project_id);
    }
    scanner::remove_running_record(project_id);
    let _ = scanner::save_runtime(&get_runtime_path(app));
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[tauri::command]
fn scan_projects() -> Vec<Project> {
    let mut projects = Vec::new();
    let scan_dirs = scanner::get_scan_directories();

    for scan_dir in scan_dirs {
        let group = scan_dir
            .file_name()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_else(|| scan_dir.to_string_lossy().into_owned());
        let Ok(entries) = std::fs::read_dir(&scan_dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            if scanner::is_path_excluded(&path) {
                continue;
            }
            let Some(name) = path.file_name().map(|s| s.to_string_lossy().to_string()) else {
                continue;
            };
            if scanner::should_skip_dir(&name) {
                continue;
            }
            projects.append(&mut scanner::scan_tree(&path, &group));
        }
    }

    let settings = scanner::current_settings();
    for project in &mut projects {
        if let Some(ov) = settings.overrides.get(&project.id) {
            project.has_override = true;
            if let Some(p) = ov.port {
                project.port = Some(p);
            }
            if let Some(s) = &ov.dev_script {
                project.dev_script = s.clone();
            }
            if let Some(c) = &ov.start_command {
                project.run_command = c.clone();
            } else if let Some(f) = &ov.entry_file {
                project.run_command = scanner::resolve_run_command(
                    &project.runtime,
                    std::path::Path::new(&project.path),
                    f,
                );
            } else if ov.dev_script.is_some() {
                project.run_command =
                    scanner::run_command_for(&project.runtime, &project.dev_script);
            }
        }
    }

    let running = RUNNING_PROCESSES.lock().unwrap();
    for project in &mut projects {
        if project.kind == "workspace" {
            continue;
        }
        if let Some(info) = running.get(&project.id) {
            project.status = "running".to_string();
            project.pid = Some(info.pid);
            project.uptime_seconds = Some(info.start_time.elapsed().as_secs_f64());
        }
    }
    drop(running);

    let records = scanner::running_records();
    let now = scanner::now_ts();
    for project in &mut projects {
        if project.kind == "workspace" || project.status == "running" {
            continue;
        }
        if let Some(rec) = records.get(&project.id) {
            if let Some(port) = rec.port {
                if scanner::is_port_open(port) {
                    project.status = "running".to_string();
                    project.pid = Some(rec.pid);
                    project.uptime_seconds = Some((now - rec.started_at).max(0.0));
                }
            }
        }
    }

    let history = scanner::run_history_map();
    for project in &mut projects {
        if let Some(ts) = history.get(&project.id) {
            project.last_run = Some(*ts);
        }
    }

    // Workspace status is derived from child services after their own statuses
    // have been resolved above.
    let ids_by_id: std::collections::HashMap<String, usize> = projects
        .iter()
        .enumerate()
        .map(|(i, p)| (p.id.clone(), i))
        .collect();
    for i in 0..projects.len() {
        if projects[i].kind != "workspace" || projects[i].children.is_empty() {
            continue;
        }
        let child_ids = projects[i].children.clone();
        let mut running_count = 0usize;
        let mut total = 0usize;
        for cid in &child_ids {
            if let Some(&ci) = ids_by_id.get(cid) {
                total += 1;
                if projects[ci].status == "running" {
                    running_count += 1;
                }
            }
        }
        projects[i].status = if running_count == total {
            "running".to_string()
        } else if running_count > 0 {
            "partial".to_string()
        } else {
            "stopped".to_string()
        };
    }

    projects
}

fn spawn_output_monitor(
    app: tauri::AppHandle,
    id: String,
    name: String,
    mut child: std::process::Child,
    on_exit: Option<Box<dyn FnOnce(&tauri::AppHandle) + Send + 'static>>,
) {
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();

    let stdout_handle = if let Some(stdout) = stdout {
        let app_clone = app.clone();
        let id_clone = id.clone();
        let name_clone = name.clone();
        Some(std::thread::spawn(move || {
            let reader = std::io::BufReader::new(stdout);
            for line in reader.lines().flatten() {
                let line = scanner::strip_ansi(&line);
                let ts = scanner::now_ts();
                let entry = scanner::append_log(&id_clone, &name_clone, "stdout", &line, ts);
                let _ = app_clone.emit("process-log", entry);
            }
        }))
    } else {
        None
    };

    let stderr_handle = if let Some(stderr) = stderr {
        let app_clone = app.clone();
        let id_clone = id.clone();
        let name_clone = name.clone();
        Some(std::thread::spawn(move || {
            let reader = std::io::BufReader::new(stderr);
            for line in reader.lines().flatten() {
                let line = scanner::strip_ansi(&line);
                let ts = scanner::now_ts();
                let entry = scanner::append_log(&id_clone, &name_clone, "stderr", &line, ts);
                let _ = app_clone.emit("process-log", entry);
            }
        }))
    } else {
        None
    };

    let app_for_wait = app.clone();
    let id_for_wait = id.clone();
    let name_for_wait = name.clone();
    std::thread::spawn(move || {
        if let Some(h) = stdout_handle {
            let _ = h.join();
        }
        if let Some(h) = stderr_handle {
            let _ = h.join();
        }
        let _ = child.wait();
        if let Some(f) = on_exit {
            f(&app_for_wait);
        }
        let _ = app_for_wait.emit("process-exited", serde_json::json!({
            "project_id": id_for_wait,
            "project_name": name_for_wait,
            "timestamp": scanner::now_ts(),
        }));
    });
}

fn spawn_process_monitor(app: tauri::AppHandle, id: String, name: String, child: std::process::Child) {
    let app_clone = app.clone();
    spawn_output_monitor(app, id.clone(), name.clone(), child, Some(Box::new(move |app| {
        let mut running = RUNNING_PROCESSES.lock().unwrap();
        running.remove(&id);
        drop(running);
        scanner::remove_running_record(&id);
        let _ = scanner::save_runtime(&get_runtime_path(app));
        let _ = app_clone.notification()
            .builder()
            .title("Project stopped")
            .body(format!("{} has exited", name))
            .show();
    })));
}

fn spawn_install_monitor(app: tauri::AppHandle, id: String, name: String, child: std::process::Child) {
    let app_clone = app.clone();
    let name_clone = name.clone();
    spawn_output_monitor(app, id.clone(), name.clone(), child, Some(Box::new(move |_app| {
        let _ = app_clone.emit("install-finished", serde_json::json!({
            "project_id": id,
            "project_name": name_clone,
            "timestamp": scanner::now_ts(),
        }));
        let _ = app_clone.notification()
            .builder()
            .title("Install finished")
            .body(format!("Dependencies installed for {}", name_clone))
            .show();
    })));
}

fn start_project_internal(app: tauri::AppHandle, id: &str) -> Result<(), String> {
    let projects = scan_projects();
    let project = projects
        .iter()
        .find(|p| p.id == id)
        .ok_or("Project not found")?
        .clone();

    if project.kind == "workspace" {
        let service_ids = service_ids_below(&projects, id);
        for service_id in service_ids {
            let _ = start_project_internal(app.clone(), &service_id);
        }
        return Ok(());
    }

    let mut script = project.dev_script.clone();
    let cwd = project.path.clone();
    let mut port = project.port;

    let settings = scanner::current_settings();
    if let Some(ov) = settings.overrides.get(id) {
        if let Some(s) = &ov.dev_script {
            script = s.clone();
        }
        if let Some(p) = ov.port {
            port = Some(p);
        }
    }

    let mut extra_env: Vec<(String, String)> = Vec::new();
    if let Some(ov) = settings.overrides.get(id) {
        if let Some(env) = &ov.env {
            extra_env = env.iter().map(|(k, v)| (k.clone(), v.clone())).collect();
        }
    }

    if let Some(p) = port {
        if scanner::is_port_open(p) {
            if let Some(free) = scanner::get_free_port(p + 1) {
                port = Some(free);
                extra_env.push(("PORT".to_string(), free.to_string()));
            }
        }
    }

    let mut cmd;
    let ov = settings.overrides.get(id);
    let custom_command = ov.and_then(|o| o.start_command.clone());
    let entry_command = ov
        .and_then(|o| o.entry_file.clone())
        .map(|f| scanner::resolve_run_command(&project.runtime, std::path::Path::new(&cwd), &f));
    if let Some(start_cmd) = custom_command.or(entry_command) {
        cmd = command("cmd", &["/c", start_cmd.as_str()]);
        if let Some(p) = port {
            if !extra_env.iter().any(|(k, _)| k == "PORT") {
                extra_env.push(("PORT".to_string(), p.to_string()));
            }
        }
    } else if project.runtime == "python" {
        let python_prog = find_venv_python(&cwd)
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| "python".to_string());
        cmd = command(&python_prog, &["-m", "uvicorn", &script, "--host", "127.0.0.1"]);
        if let Some(p) = port {
            cmd.arg("--port").arg(p.to_string());
        }
    } else if project.runtime == "go" {
        cmd = command("cmd", &["/c", &script]);
    } else if project.runtime == "rust" {
        cmd = command("cmd", &["/c", &script]);
        if let Some(p) = port {
            if script.starts_with("trunk") {
                cmd.arg("--port").arg(p.to_string());
            }
        }
    } else if project.runtime == "tauri" {
        // Launch the desktop app: `npm run tauri dev` (the `tauri` script).
        let cmd_str = if script == "tauri" {
            "npm run tauri dev".to_string()
        } else {
            format!("npm run {}", script)
        };
        cmd = command("cmd", &["/c", cmd_str.as_str()]);
    } else {
        cmd = command("cmd", &["/c", "npm", "run", &script]);
        if let Some(p) = port {
            if settings.overrides.get(id).and_then(|o| o.port).is_none() {
                cmd.arg("--").arg("--port").arg(p.to_string());
            }
        }
    }
    for (k, v) in &extra_env {
        cmd.env(k, v);
    }

    let child = cmd
        .current_dir(&cwd)
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to start: {}", e))?;

    let pid = child.id();
    insert_running(&app, id, pid, port);
    scanner::record_run(id, scanner::now_ts());
    let _ = scanner::save_history(&get_history_path(&app));

    let ts = scanner::now_ts();
    let _ = app.emit("process-started", serde_json::json!({
        "project_id": id,
        "project_name": project.name,
        "pid": pid,
        "port": port,
        "timestamp": ts,
    }));

    spawn_process_monitor(app, id.to_string(), project.name, child);

    Ok(())
}

#[tauri::command]
fn start_project(app: tauri::AppHandle, id: String) -> Result<(), String> {
    let projects = scan_projects();
    let project = projects
        .iter()
        .find(|p| p.id == id)
        .ok_or("Project not found")?;
    if project.kind == "workspace" {
        let service_ids = service_ids_below(&projects, &id);
        for service_id in service_ids {
            let _ = start_project_internal(app.clone(), &service_id);
        }
        return Ok(());
    }
    {
        let running = RUNNING_PROCESSES.lock().map_err(|e| e.to_string())?;
        if running.contains_key(&id) {
            return Ok(());
        }
    }
    if let Some(rec) = scanner::running_records().get(&id) {
        if let Some(port) = rec.port {
            if scanner::is_port_open(port) {
                return Ok(());
            }
        }
    }
    start_project_internal(app, &id)
}

#[tauri::command]
fn stop_project(app: tauri::AppHandle, id: String) -> Result<(), String> {
    let projects = scan_projects();
    let project = projects
        .iter()
        .find(|p| p.id == id)
        .ok_or("Project not found")?;
    if project.kind == "workspace" {
        let service_ids = service_ids_below(&projects, &id);
        for service_id in service_ids {
            let _ = stop_project(app.clone(), service_id);
        }
        return Ok(());
    }
    let pid = {
        let mut running = RUNNING_PROCESSES.lock().map_err(|e| e.to_string())?;
        running.remove(&id).map(|p| p.pid)
    };
    let pid = match pid {
        Some(p) => p,
        None => scanner::running_records()
            .get(&id)
            .map(|r| r.pid)
            .ok_or("Project is not running")?,
    };
    kill_pid_tree(pid);
    remove_running(&app, &id);
    Ok(())
}

#[tauri::command]
fn restart_project(app: tauri::AppHandle, id: String) -> Result<(), String> {
    let projects = scan_projects();
    let project = projects
        .iter()
        .find(|p| p.id == id)
        .ok_or("Project not found")?;
    if project.kind == "workspace" {
        let service_ids = service_ids_below(&projects, &id);
        let running_ids: Vec<String> = service_ids
            .iter()
            .filter(|sid| RUNNING_PROCESSES.lock().map_err(|e| e.to_string()).map(|r| r.contains_key(*sid)).unwrap_or(false))
            .cloned()
            .collect();
        if running_ids.is_empty() {
            return Ok(());
        }
        for service_id in &running_ids {
            let _ = stop_project(app.clone(), service_id.clone());
        }
        std::thread::sleep(std::time::Duration::from_millis(500));
        for service_id in running_ids {
            let _ = start_project(app.clone(), service_id);
        }
        return Ok(());
    }
    {
        let running = RUNNING_PROCESSES.lock().map_err(|e| e.to_string())?;
        if running.contains_key(&id) {
            drop(running);
            stop_project(app.clone(), id.clone())?;
            std::thread::sleep(std::time::Duration::from_millis(500));
        }
    }
    start_project(app, id)
}

#[tauri::command]
fn install_deps(app: tauri::AppHandle, id: String) -> Result<(), String> {
    let projects = scan_projects();
    let project = projects
        .iter()
        .find(|p| p.id == id)
        .ok_or("Project not found")?
        .clone();
    if project.kind == "workspace" {
        return Err("Workspaces are orchestration containers; install dependencies on the services they contain".to_string());
    }

    let install_cmd = if project.runtime == "python" {
        build_python_install_command(&project.path)
    } else if project.runtime == "rust" {
        "cargo build".to_string()
    } else if project.runtime == "go" {
        "go mod tidy".to_string()
    } else {
        "npm install".to_string()
    };

    let child = command("cmd", &["/c", &install_cmd])
        .current_dir(&project.path)
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to install deps: {}", e))?;

    let ts = scanner::now_ts();
    let _ = app.emit("install-started", serde_json::json!({
        "project_id": id,
        "project_name": project.name,
        "timestamp": ts,
    }));

    spawn_install_monitor(app, id, project.name, child);
    Ok(())
}

fn stop_all_internal(app: &tauri::AppHandle) {
    let procs: Vec<u32> = {
        let mut running = RUNNING_PROCESSES.lock().unwrap();
        running.drain().map(|(_, p)| p.pid).collect()
    };
    let records = scanner::running_records();
    for (_, rec) in records {
        if !procs.contains(&rec.pid) {
            kill_pid_tree(rec.pid);
        }
    }
    for pid in procs {
        kill_pid_tree(pid);
    }
    scanner::clear_running_records();
    let _ = scanner::save_runtime(&get_runtime_path(app));
}

#[tauri::command]
fn start_all(app: tauri::AppHandle) -> Result<(), String> {
    let projects = scan_projects();
    for project in projects {
        if project.kind == "workspace" {
            continue;
        }
        if project.status == "stopped" {
            {
                let running = RUNNING_PROCESSES.lock().map_err(|e| e.to_string())?;
                if running.contains_key(&project.id) {
                    continue;
                }
            }
            let _ = start_project_internal(app.clone(), &project.id);
        }
    }
Ok(())
}

#[tauri::command]
fn stop_all(app: tauri::AppHandle) -> Result<(), String> {
    stop_all_internal(&app);
    Ok(())
}

#[tauri::command]
fn check_health(id: String) -> Result<String, String> {
    let running_info = RUNNING_PROCESSES.lock().map_err(|e| e.to_string())?.get(&id).cloned();
    if let Some(info) = running_info {
        if let Some(port) = info.port {
            if scanner::is_port_open(port) {
                return Ok("ready".to_string());
            }
            return Ok("starting".to_string());
        }
        return Ok("running".to_string());
    }
    let rec = scanner::running_records().get(&id).cloned();
    if let Some(rec) = rec {
        if let Some(port) = rec.port {
            if scanner::is_port_open(port) {
                return Ok("ready".to_string());
            }
            return Ok("starting".to_string());
        }
        return Ok("stopped".to_string());
    }
    Ok("stopped".to_string())
}

#[tauri::command]
fn list_subdirectories(path: String) -> Result<Vec<String>, String> {
    let entries = std::fs::read_dir(&path).map_err(|e| e.to_string())?;
    let mut dirs = Vec::new();
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            if let Some(name) = p.file_name().map(|f| f.to_string_lossy().to_string()) {
                if name.starts_with('.') || name == "node_modules" {
                    continue;
                }
                dirs.push(p.to_string_lossy().to_string());
            }
        }
    }
    dirs.sort();
    Ok(dirs)
}

#[tauri::command]
fn get_settings(app: tauri::AppHandle) -> scanner::AppSettings {
    let path = get_settings_path(&app);
    scanner::load_settings(&path)
}

#[tauri::command]
fn save_settings(app: tauri::AppHandle, settings: scanner::AppSettings) -> Result<(), String> {
    let path = get_settings_path(&app);
    scanner::save_settings(&path, &settings)?;
    let _ = app.emit("settings-changed", ());
    Ok(())
}

#[tauri::command]
fn open_in_explorer(path: String) -> Result<(), String> {
    let _ = command("explorer", &[&path])
        .spawn()
        .map_err(|e| format!("Failed to open explorer: {}", e))?;
    Ok(())
}

#[tauri::command]
fn open_in_vscode(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        // VS Code's CLI is `bin\code.cmd` (no code.exe), which CreateProcess
        // can't launch. Prefer the real Code.exe, fall back to the `code` command.
        let exe = windows_vscode_exe().unwrap_or_else(|| "code".to_string());
        let _ = command(&exe, &[&path])
            .spawn()
            .map_err(|e| format!("Failed to open VS Code: {}", e))?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = command("code", &[&path])
            .spawn()
            .map_err(|e| format!("Failed to open VS Code: {}", e))?;
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn windows_vscode_exe() -> Option<String> {
    let local = std::env::var_os("LOCALAPPDATA")?.to_string_lossy().into_owned();
    let prog = std::env::var_os("ProgramFiles")?.to_string_lossy().into_owned();
    let candidates = [
        format!("{local}\\Programs\\Microsoft VS Code\\Code.exe"),
        format!("{local}\\Programs\\Microsoft VS Code Insiders\\Code - Insiders.exe"),
        format!("{prog}\\Microsoft VS Code\\Code.exe"),
        format!("{prog}\\Microsoft VS Code Insiders\\Code - Insiders.exe"),
    ];
    candidates.into_iter().find(|p| std::path::Path::new(p).exists())
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::process::Command;
        Command::new("cmd")
            .args(["/c", "start", "", &url])
            .spawn()
            .map_err(|e| format!("Failed to open url: {}", e))?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = command("xdg-open", &[&url]).spawn();
    }
    Ok(())
}

#[tauri::command]
fn get_project_logs(id: String) -> Vec<LogEntry> {
    scanner::get_logs(&id)
}

#[tauri::command]
fn get_all_logs() -> Vec<LogEntry> {
    scanner::get_all_logs()
}

#[tauri::command]
fn get_logs_dir(_app: tauri::AppHandle) -> Result<String, String> {
    scanner::get_logs_dir()
        .map(|p| p.to_string_lossy().to_string())
        .ok_or_else(|| "Logs directory not initialized".to_string())
}

#[tauri::command]
fn open_logs_folder(_app: tauri::AppHandle) -> Result<(), String> {
    if let Some(dir) = scanner::get_logs_dir() {
        let _ = command("explorer", &[&dir.to_string_lossy()])
            .spawn()
            .map_err(|e| format!("Failed to open logs folder: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
fn set_autostart(app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
    if enabled {
        app.autolaunch().enable().map_err(|e| e.to_string())?;
    } else {
        app.autolaunch().disable().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn is_autostart_enabled(app: tauri::AppHandle) -> Result<bool, String> {
    app.autolaunch().is_enabled().map_err(|e| e.to_string())
}

lazy_static::lazy_static! {
    static ref SYSINFO: std::sync::Mutex<sysinfo::System> = std::sync::Mutex::new(sysinfo::System::new());
    static ref GPU_CACHE: std::sync::Mutex<Option<GpuStats>> = std::sync::Mutex::new(None);
}

#[derive(Debug, Clone, serde::Serialize)]
struct ProcessStat {
    pid: u32,
    cpu: f32,
    memory: u64,
}

#[derive(Debug, Clone, serde::Serialize)]
struct ResourceStats {
    system_cpu: f32,
    total_memory: u64,
    used_memory: u64,
    processes: HashMap<String, ProcessStat>,
    #[serde(skip_serializing_if = "Option::is_none")]
    gpu: Option<GpuStats>,
}

#[derive(Debug, Clone, Default, serde::Serialize)]
struct GpuProcessStat {
    pid: u32,
    name: String,
    used_memory_bytes: u64,
    utilization: f32,
}

#[derive(Debug, Clone, serde::Serialize)]
struct GpuStats {
    available: bool,
    vendor: String,
    utilization: f32,
    memory_used_bytes: u64,
    memory_total_bytes: u64,
    processes: Vec<GpuProcessStat>,
}

fn run_capture(program: &str, args: &[&str]) -> Option<String> {
    let out = command(program, args).output().ok()?;
    if !out.status.success() {
        return None;
    }
    Some(String::from_utf8_lossy(&out.stdout).into_owned())
}

/// Per-PID GPU utilization (Windows perf counters). Counter instances are named
/// like `pid_1234_luid_..._phys_0_eng_0_eng_1_3D`. Returns pid -> summed utilization.
#[cfg(target_os = "windows")]
fn collect_gpu_util_by_pid() -> HashMap<u32, f32> {
    let mut map = HashMap::new();
    let ps = "try { (Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -ErrorAction Stop).CounterSamples | Where-Object { $_.InstanceName -match 'pid_([0-9]+)' } | ForEach-Object { [PSCustomObject]@{ Pid=[int]$Matches[1]; V=[double]$_.CookedValue } } | Group-Object Pid | ForEach-Object { Write-Output (\"{0}={1}\" -f $_.Name, (($_.Group | Measure-Object -Property V -Sum).Sum)) } } catch { }";
    if let Some(out) = run_capture("powershell", &["-NoProfile", "-Command", ps]) {
        for line in out.lines() {
            let line = line.trim();
            if let Some((k, v)) = line.split_once('=') {
                if let (Ok(pid), Ok(util)) = (k.parse::<u32>(), v.parse::<f32>()) {
                    map.insert(pid, util);
                }
            }
        }
    }
    map
}

fn collect_gpu() -> Option<GpuStats> {
    // NVIDIA via nvidia-smi (global + per-process compute apps).
    if let Some(global) = run_capture(
        "nvidia-smi",
        &[
            "--query-gpu=utilization.gpu,memory.used,memory.total",
            "--format=csv,noheader,nounits",
        ],
    ) {
        let fields: Vec<&str> = global
            .lines()
            .next()?
            .split(',')
            .map(|s| s.trim())
            .collect();
        if fields.len() == 3 {
            let utilization = fields[0].parse::<f32>().unwrap_or(0.0);
            let mem_used_mib = fields[1].parse::<u64>().unwrap_or(0);
            let mem_total_mib = fields[2].parse::<u64>().unwrap_or(0);

            let mut processes = Vec::new();
            #[cfg(target_os = "windows")]
            let util_by_pid = collect_gpu_util_by_pid();
            #[cfg(not(target_os = "windows"))]
            let util_by_pid = HashMap::new();
            if let Some(proc_out) = run_capture(
                "nvidia-smi",
                &[
                    "--query-compute-apps=pid,process_name,used_memory",
                    "--format=csv,noheader,nounits",
                ],
            ) {
                for line in proc_out.lines() {
                    let fields: Vec<&str> = line.split(',').map(|s| s.trim()).collect();
                    if fields.len() < 2 {
                        continue;
                    }
                    let Ok(pid) = fields[0].parse::<u32>() else {
                        continue;
                    };
                    let mem_mib: u64 = fields[fields.len() - 1].parse().unwrap_or(0);
                    let name = fields[1..fields.len() - 1].join(",").to_string();
                    processes.push(GpuProcessStat {
                        pid,
                        name,
                        used_memory_bytes: mem_mib * 1024 * 1024,
                        utilization: util_by_pid.get(&pid).copied().unwrap_or(0.0),
                    });
                }
            }

            return Some(GpuStats {
                available: true,
                vendor: "NVIDIA".to_string(),
                utilization,
                memory_used_bytes: mem_used_mib * 1024 * 1024,
                memory_total_bytes: mem_total_mib * 1024 * 1024,
                processes,
            });
        }
    }

// Fallback (any vendor on Windows): aggregate GPU Engine utilization counters.
    #[cfg(target_os = "windows")]
    {
        if let Some(out) = run_capture(
            "powershell",
            &[
                "-NoProfile",
                "-Command",
                "try { $s=(Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -ErrorAction Stop).CounterSamples | Measure-Object -Property CookedValue -Sum; Write-Output $s.Sum } catch { Write-Output -1 }",
            ],
        ) {
            if let Some(value) = out
                .lines()
                .map(|l| l.trim())
                .find(|l| !l.is_empty())
                .and_then(|l| l.parse::<f32>().ok())
            {
                if value >= 0.0 {
                    let util_by_pid = collect_gpu_util_by_pid();
                    let running: Vec<(String, u32)> = {
                        let running = RUNNING_PROCESSES.lock().unwrap();
                        running.iter().map(|(k, v)| (k.clone(), v.pid)).collect()
                    };
                    let mut processes = Vec::new();
                    for (pid, util) in util_by_pid {
                        if let Some(name) = running.iter().find(|(_, p)| *p == pid).map(|(n, _)| n) {
                            processes.push(GpuProcessStat {
                                pid,
                                name: name.clone(),
                                used_memory_bytes: 0,
                                utilization: util,
                            });
                        }
                    }
                    return Some(GpuStats {
                        available: true,
                        vendor: "GPU Engine".to_string(),
                        utilization: value,
                        memory_used_bytes: 0,
                        memory_total_bytes: 0,
                        processes,
                    });
                }
}
        }
    }

    None
}

#[tauri::command]
fn get_resource_stats() -> ResourceStats {
    let mut sys = SYSINFO.lock().unwrap();
    sys.refresh_cpu_usage();
    sys.refresh_memory();
    sys.refresh_processes();

    let system_cpu = sys.global_cpu_info().cpu_usage();
    let total_memory = sys.total_memory();
    let used_memory = sys.used_memory();

    let mut processes = HashMap::new();
    let running: Vec<(String, u32)> = {
        let running = RUNNING_PROCESSES.lock().unwrap();
        running.iter().map(|(k, v)| (k.clone(), v.pid)).collect()
    };
    for (id, pid) in running {
        if let Some(proc) = sys.process(sysinfo::Pid::from_u32(pid)) {
            processes.insert(
                id,
                ProcessStat {
                    pid,
                    cpu: proc.cpu_usage(),
                    memory: proc.memory(),
                },
            );
        }
    }

    ResourceStats {
        system_cpu,
        total_memory,
        used_memory,
        processes,
        gpu: GPU_CACHE.lock().unwrap().clone(),
    }
}

pub(crate) fn runtime_stats_for(id: &str) -> Option<(f32, u64)> {
    let stats = get_resource_stats();
    stats.processes.get(id).map(|p| (p.cpu, p.memory))
}

pub(crate) fn bridge_scan_projects() -> Vec<Project> {
    scan_projects()
}

pub(crate) fn bridge_start_project(app: tauri::AppHandle, id: String) -> Result<(), String> {
    start_project(app, id)
}

pub(crate) fn bridge_stop_project(app: tauri::AppHandle, id: String) -> Result<(), String> {
    stop_project(app, id)
}

pub(crate) fn bridge_restart_project(app: tauri::AppHandle, id: String) -> Result<(), String> {
    restart_project(app, id)
}

#[derive(serde::Serialize)]
struct BridgeStatus {
    running: bool,
    enabled: bool,
    port: Option<u16>,
    token: Option<String>,
    app_version: String,
}

#[tauri::command]
fn get_bridge_status(app: tauri::AppHandle) -> BridgeStatus {
    let cfg = bridge::init_config(&app);
    BridgeStatus {
        running: bridge::is_running(),
        enabled: cfg.enabled,
        port: Some(cfg.port),
        token: Some(cfg.token),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
    }
}

#[tauri::command]
fn regenerate_bridge_token(app: tauri::AppHandle) -> Result<String, String> {
    bridge::regenerate_token(&app)
}

#[tauri::command]
fn set_bridge_enabled(app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
    bridge::set_enabled(&app, enabled)
}

fn spawn_gpu_sampler() {
    std::thread::spawn(move || loop {
        let start = std::time::Instant::now();
        let gpu = collect_gpu();
        *GPU_CACHE.lock().unwrap() = gpu;
        // Refresh roughly every 2s, ignoring how long collection took.
        let elapsed = start.elapsed();
        let wait = std::time::Duration::from_secs(2).saturating_sub(elapsed);
        std::thread::sleep(wait);
    });
}

fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, "show", "Show DevDock", true, None::<&str>)?;
    let start_all_item = MenuItem::with_id(app, "start_all", "Start All", true, None::<&str>)?;
    let stop_all_item = MenuItem::with_id(app, "stop_all", "Stop All", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[&show_item, &start_all_item, &stop_all_item, &separator, &quit_item],
    )?;

    TrayIconBuilder::with_id("main-tray")
        .icon(app.default_window_icon().unwrap().clone())
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_main_window(app),
            "start_all" => {
                let _ = start_all(app.clone());
            }
            "stop_all" => {
                let _ = stop_all(app.clone());
            }
            "quit" => {
                let handle = app.clone();
                let _ = handle.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_shortcut(Shortcut::new(
                    Some(Modifiers::CONTROL | Modifiers::SHIFT),
                    Code::KeyS,
                ))
                .unwrap()
                .with_handler(|app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        show_main_window(app);
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let handle = app.handle().clone();
            let logs_dir = get_logs_dir_path(&handle);
            let _ = std::fs::create_dir_all(&logs_dir);
            scanner::set_logs_dir(logs_dir);
            scanner::load_settings(&get_settings_path(&handle));
            scanner::load_runtime(&get_runtime_path(&handle));
            scanner::load_history(&get_history_path(&handle));
            let settings_path = get_settings_path(&handle);
            let runtime_path = get_runtime_path(&handle);
            let history_path = get_history_path(&handle);

            let projects = scan_projects();
            let needs_migration = scanner::current_settings().schema_version < 2;
            if needs_migration {
                scanner::migrate_name_to_id(&projects);
                let _ = scanner::save_settings(&settings_path, &scanner::current_settings());
                let _ = scanner::save_runtime(&runtime_path);
                let _ = scanner::save_history(&history_path);
            }

            let settings = scanner::current_settings();
            spawn_gpu_sampler();
            for id in &settings.auto_start {
                let _ = start_project_internal(handle.clone(), id);
            }
            let _ = build_tray(app);
            bridge::start(handle.clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            scan_projects,
            start_project,
            stop_project,
            restart_project,
            install_deps,
            start_all,
            stop_all,
            check_health,
            get_settings,
            save_settings,
            list_subdirectories,
            open_in_explorer,
            open_in_vscode,
            open_url,
            get_project_logs,
            get_all_logs,
            get_logs_dir,
            open_logs_folder,
            set_autostart,
            is_autostart_enabled,
            get_resource_stats,
            get_bridge_status,
            regenerate_bridge_token,
            set_bridge_enabled,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            stop_all_internal(handle);
        }
    });
}
