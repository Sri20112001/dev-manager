// Local HTTP/WS bridge for the DevDock Companion browser extension.
// Binds 127.0.0.1 only, requires a per-installation bearer token on every
// endpoint except /api/v1/health. The Rust runtime stays authoritative: the
// bridge only proxies existing operations (start/stop/restart/logs/context).

use crate::scanner;
use axum::{
    Json, Router,
    body::Body,
    extract::{
        Path, Query, State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    http::{HeaderMap, HeaderValue, Method, Request, StatusCode, header::AUTHORIZATION},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::Manager;
use futures_util::{SinkExt, StreamExt};

const DEFAULT_PORT: u16 = 17872;
const BRIDGE_FILENAME: &str = "bridge.json";

#[derive(Debug, Clone)]
pub struct BridgeConfig {
    pub token: String,
    pub port: u16,
    pub enabled: bool,
}

lazy_static::lazy_static! {
    static ref BRIDGE_CONFIG: Mutex<Option<BridgeConfig>> = Mutex::new(None);
    static ref BRIDGE_RUNNING: AtomicBool = AtomicBool::new(false);
    static ref SHUTDOWN_TX: Mutex<Option<tokio::sync::watch::Sender<bool>>> = Mutex::new(None);
}

#[derive(Clone)]
struct BridgeState {
    app: tauri::AppHandle,
}

type ApiError = (StatusCode, Json<Value>);

fn api_err(status: StatusCode, message: &str) -> ApiError {
    (status, Json(json!({ "error": message })))
}

fn config_path(app: &tauri::AppHandle) -> std::path::PathBuf {
    let mut p = app.path().app_data_dir().unwrap_or_default();
    p.push(BRIDGE_FILENAME);
    p
}

fn generate_token() -> String {
    use rand::RngCore;
    let mut bytes = [0u8; 32];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    let mut hex = String::with_capacity(64);
    for b in bytes {
        hex.push_str(&format!("{:02x}", b));
    }
    hex
}

fn persist_config(app: &tauri::AppHandle, cfg: &BridgeConfig) -> Result<(), String> {
    let path = config_path(app);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let body = json!({
        "token": cfg.token,
        "port": cfg.port,
        "enabled": cfg.enabled,
    });
    let content = serde_json::to_string_pretty(&body).map_err(|e| e.to_string())?;
    std::fs::write(path, content).map_err(|e| e.to_string())
}

pub fn init_config(app: &tauri::AppHandle) -> BridgeConfig {
    let mut guard = BRIDGE_CONFIG.lock().unwrap();
    if let Some(cfg) = guard.as_ref() {
        return cfg.clone();
    }
    let existing = std::fs::read_to_string(config_path(app))
        .ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok());
    let cfg = BridgeConfig {
        token: existing
            .as_ref()
            .and_then(|v| v.get("token"))
            .and_then(|t| t.as_str())
            .map(|s| s.to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(generate_token),
        port: existing
            .as_ref()
            .and_then(|v| v.get("port"))
            .and_then(|p| p.as_u64())
            .map(|p| p as u16)
            .unwrap_or(DEFAULT_PORT),
        enabled: existing
            .as_ref()
            .and_then(|v| v.get("enabled"))
            .and_then(|e| e.as_bool())
            .unwrap_or(true),
    };
    let _ = persist_config(app, &cfg);
    *guard = Some(cfg.clone());
    cfg
}

pub fn is_running() -> bool {
    BRIDGE_RUNNING.load(Ordering::SeqCst)
}

pub fn regenerate_token(app: &tauri::AppHandle) -> Result<String, String> {
    let mut guard = BRIDGE_CONFIG.lock().unwrap();
    let mut cfg = guard
        .clone()
        .unwrap_or_else(|| BridgeConfig { token: generate_token(), port: DEFAULT_PORT, enabled: true });
    cfg.token = generate_token();
    persist_config(app, &cfg)?;
    *guard = Some(cfg.clone());
    Ok(cfg.token)
}

pub fn set_enabled(app: &tauri::AppHandle, enabled: bool) -> Result<(), String> {
    {
        let mut guard = BRIDGE_CONFIG.lock().unwrap();
        let mut cfg = guard
            .clone()
            .unwrap_or_else(|| BridgeConfig { token: generate_token(), port: DEFAULT_PORT, enabled: true });
        cfg.enabled = enabled;
        persist_config(app, &cfg)?;
        *guard = Some(cfg.clone());
    }
    if enabled {
        if !is_running() {
            start(app.clone());
        }
    } else if let Some(tx) = SHUTDOWN_TX.lock().unwrap().as_ref() {
        let _ = tx.send(false);
    }
    Ok(())
}

pub fn start(app: tauri::AppHandle) {
    let cfg = init_config(&app);
    if !cfg.enabled {
        return;
    }
    std::thread::spawn(move || {
        let rt = match tokio::runtime::Runtime::new() {
            Ok(rt) => rt,
            Err(e) => {
                eprintln!("bridge: failed to start tokio runtime: {}", e);
                return;
            }
        };
        rt.block_on(serve(app, cfg));
    });
}

async fn serve(app: tauri::AppHandle, mut cfg: BridgeConfig) {
    let router = Router::new()
        .route("/api/v1/health", get(health))
        .route("/api/v1/browser/context", get(context))
        .route("/api/v1/projects", get(projects))
        .route("/api/v1/projects/{id}/start", post(start_project_handler))
        .route("/api/v1/projects/{id}/stop", post(stop_project_handler))
        .route("/api/v1/projects/{id}/restart", post(restart_project_handler))
        .route("/api/v1/projects/{id}/logs", get(project_logs))
        .route("/api/v1/projects/{id}/logs/ws", get(ws_logs))
        .with_state(BridgeState { app: app.clone() })
        .layer(middleware::from_fn(cors_mw));

    let mut port = cfg.port;
    let listener = loop {
        match tokio::net::TcpListener::bind(("127.0.0.1", port)).await {
            Ok(listener) => break listener,
            Err(_) => {
                if port >= 65535 {
                    eprintln!("bridge: no free port found");
                    return;
                }
                port += 1;
            }
        }
    };

    if port != cfg.port {
        cfg.port = port;
        {
            let mut guard = BRIDGE_CONFIG.lock().unwrap();
            *guard = Some(cfg.clone());
        }
        let _ = persist_config(&app, &cfg);
    }

    let (shutdown_tx, mut shutdown_rx) = tokio::sync::watch::channel(true);
    *SHUTDOWN_TX.lock().unwrap() = Some(shutdown_tx);
    BRIDGE_RUNNING.store(true, Ordering::SeqCst);

    eprintln!("bridge: listening on 127.0.0.1:{}", port);
    let _ = axum::serve(listener, router)
        .with_graceful_shutdown(async move {
            let _ = shutdown_rx.changed().await;
        })
        .await;
    BRIDGE_RUNNING.store(false, Ordering::SeqCst);
    eprintln!("bridge: stopped");
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

fn check_auth(headers: &HeaderMap, params: &HashMap<String, String>) -> Result<(), ApiError> {
    let token_query = params.get("token").map(String::as_str);
    let provided = headers
        .get(AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .or(token_query);
    let guard = BRIDGE_CONFIG.lock().unwrap();
    let Some(cfg) = guard.as_ref() else {
        return Err(api_err(StatusCode::UNAUTHORIZED, "bridge not initialized"));
    };
    let ok = provided.map_or(false, |p| {
        p.len() == cfg.token.len() && p.bytes().zip(cfg.token.bytes()).all(|(a, b)| a == b)
    });
    if ok {
        Ok(())
    } else {
        Err(api_err(StatusCode::UNAUTHORIZED, "invalid or missing token"))
    }
}

// ---------------------------------------------------------------------------
// CORS
// ---------------------------------------------------------------------------

fn origin_allowed(origin: &str) -> bool {
    if origin == "null" {
        return false;
    }
    if let Some(rest) = origin.strip_prefix("chrome-extension://") {
        return rest.len() == 32 && rest.chars().all(|c| ('a'..='p').contains(&c));
    }
    for host in ["tauri://localhost", "http://tauri.localhost", "https://tauri.localhost"] {
        if origin.starts_with(host) {
            return true;
        }
    }
    for host in ["http://localhost", "http://127.0.0.1", "https://localhost"] {
        if let Some(rest) = origin.strip_prefix(host) {
            if rest.is_empty() || rest.starts_with(':') {
                return true;
            }
        }
    }
    false
}

async fn cors_mw(req: Request<Body>, next: Next) -> Response {
    let origin = req
        .headers()
        .get("origin")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string());
    let allowed = origin.as_deref().map(origin_allowed).unwrap_or(true);
    let is_preflight = req.method() == Method::OPTIONS;

    if is_preflight {
        let mut resp = Response::builder()
            .status(StatusCode::NO_CONTENT)
            .body(Body::empty())
            .unwrap();
        if let (Some(o), true) = (&origin, allowed) {
            if let Ok(v) = HeaderValue::from_str(o) {
                resp.headers_mut().insert("access-control-allow-origin", v);
            }
        }
        if let Ok(v) = HeaderValue::from_str("GET, POST, OPTIONS") {
            resp.headers_mut().insert("access-control-allow-methods", v);
        }
        if let Ok(v) = HeaderValue::from_str("Authorization, Content-Type, X-DevDock-Token") {
            resp.headers_mut().insert("access-control-allow-headers", v);
        }
        return resp;
    }

    let mut resp = next.run(req).await;
    if let Some(o) = origin {
        if allowed {
            if let Ok(v) = HeaderValue::from_str(&o) {
                resp.headers_mut().insert("access-control-allow-origin", v);
            }
            if let Ok(v) = HeaderValue::from_str("Origin") {
                resp.headers_mut().append("vary", v);
            }
        }
    }
    resp
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

async fn health(State(state): State<BridgeState>) -> impl IntoResponse {
    let config = BRIDGE_CONFIG.lock().unwrap().clone();
    Json(json!({
        "app": "DevDock",
        "version": env!("CARGO_PKG_VERSION"),
        "api": "v1",
        "status": if is_running() { "running" } else { "stopped" },
        "bridge_port": config.map(|c| c.port),
        "time": scanner::now_ts(),
        "_app": state.app.package_info().version.to_string(),
    }))
}

fn project_json(p: &scanner::Project) -> Value {
    json!({
        "id": p.id,
        "name": p.name,
        "path": p.path,
        "group": p.group,
        "kind": p.kind,
        "service_type": p.service_type,
        "parent_id": p.parent_id,
        "children": p.children,
        "framework": p.framework,
        "port": p.port,
        "status": p.status,
        "pid": p.pid,
        "run_command": p.run_command,
        "has_override": p.has_override,
    })
}

async fn projects(
    State(_state): State<BridgeState>,
    headers: HeaderMap,
    Query(params): Query<HashMap<String, String>>,
) -> Result<Json<Value>, ApiError> {
    check_auth(&headers, &params)?;
    let projects: Vec<Value> = crate::bridge_scan_projects().iter().map(project_json).collect();
    Ok(Json(json!({ "projects": projects })))
}

async fn context(
    State(_state): State<BridgeState>,
    headers: HeaderMap,
    Query(params): Query<HashMap<String, String>>,
) -> Result<Json<Value>, ApiError> {
    check_auth(&headers, &params)?;
    let port: u16 = params
        .get("port")
        .and_then(|s| s.parse().ok())
        .ok_or_else(|| api_err(StatusCode::BAD_REQUEST, "missing or invalid 'port' query param"))?;

    let projects = crate::bridge_scan_projects();
    // Clone so the lock is released before runtime_stats_for locks it again.
    let running = scanner::RUNNING_PROCESSES.lock().unwrap().clone();
    let records = scanner::running_records();

    // Resolution order: live process by actual bound port, then persisted
    // runtime record, then static mapping/override, then detected port.
    let mut matched: Option<(String, Option<f64>)> = None;
    if let Some((id, info)) = running.iter().find(|(_, i)| i.port == Some(port)) {
        matched = Some((id.clone(), Some(info.start_time.elapsed().as_secs_f64())));
    } else if let Some((id, rec)) = records.iter().find(|(_, r)| r.port == Some(port)) {
        matched = Some((
            id.clone(),
            Some((scanner::now_ts() - rec.started_at).max(0.0)),
        ));
    }
    if matched.is_none() {
        let settings = scanner::current_settings();
        matched = settings
            .port_mappings
            .iter()
            .find(|(_, p)| **p == port)
            .map(|(id, _)| (id.clone(), None));
    }
    if matched.is_none() {
        matched = projects
            .iter()
            .find(|p| p.port == Some(port))
            .map(|p| (p.id.clone(), None));
    }

    let response = match matched {
        Some((id, uptime)) => {
            let runtime = match uptime {
                Some(uptime) => {
                    let stats = crate::runtime_stats_for(&id);
                    json!({
                        "uptime_seconds": uptime,
                        "cpu": stats.map(|(cpu, _)| cpu),
                        "memory_bytes": stats.map(|(_, mem)| mem),
                    })
                }
                None => Value::Null,
            };
            match projects.iter().find(|p| p.id == id) {
                Some(p) => json!({
                    "port": port,
                    "known": true,
                    "project": project_json(p),
                    "runtime": runtime,
                }),
                None => json!({
                    "port": port,
                    "known": true,
                    "project": null,
                    "runtime": null,
                }),
            }
        }
        None => json!({
            "port": port,
            "known": false,
            "project": null,
            "runtime": null,
        }),
    };
    Ok(Json(response))
}

async fn mutate_project(
    State(state): State<BridgeState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Query(params): Query<HashMap<String, String>>,
    action: fn(tauri::AppHandle, String) -> Result<(), String>,
) -> Result<Json<Value>, ApiError> {
    check_auth(&headers, &params)?;
    let app = state.app.clone();
    let id_for_task = id.clone();
    let result = tokio::task::spawn_blocking(move || action(app, id_for_task)).await;
    match result {
        Ok(Ok(())) => Ok(Json(json!({ "ok": true, "project_id": id }))),
        Ok(Err(e)) => Err(api_err(StatusCode::BAD_REQUEST, &e)),
        Err(_) => Err(api_err(StatusCode::INTERNAL_SERVER_ERROR, "bridge task failed")),
    }
}

async fn start_project_handler(
    state: State<BridgeState>,
    path: Path<String>,
    headers: HeaderMap,
    params: Query<HashMap<String, String>>,
) -> Result<Json<Value>, ApiError> {
    mutate_project(state, path, headers, params, crate::bridge_start_project).await
}

async fn stop_project_handler(
    state: State<BridgeState>,
    path: Path<String>,
    headers: HeaderMap,
    params: Query<HashMap<String, String>>,
) -> Result<Json<Value>, ApiError> {
    mutate_project(state, path, headers, params, crate::bridge_stop_project).await
}

async fn restart_project_handler(
    state: State<BridgeState>,
    path: Path<String>,
    headers: HeaderMap,
    params: Query<HashMap<String, String>>,
) -> Result<Json<Value>, ApiError> {
    mutate_project(state, path, headers, params, crate::bridge_restart_project).await
}

async fn project_logs(
    State(_state): State<BridgeState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Query(params): Query<HashMap<String, String>>,
) -> Result<Json<Value>, ApiError> {
    check_auth(&headers, &params)?;
    let limit: usize = params
        .get("limit")
        .and_then(|s| s.parse().ok())
        .unwrap_or(200)
        .min(500);
    let logs = scanner::get_logs(&id);
    let entries: Vec<Value> = logs
        .iter()
        .rev()
        .take(limit)
        .rev()
        .map(|e| serde_json::to_value(e).unwrap_or_default())
        .collect();
    Ok(Json(json!({ "project_id": id, "entries": entries })))
}

async fn ws_logs(
    State(_state): State<BridgeState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    Query(params): Query<HashMap<String, String>>,
    ws: WebSocketUpgrade,
) -> Result<Response, ApiError> {
    check_auth(&headers, &params)?;
    Ok(ws.on_upgrade(move |socket| stream_logs(socket, id)))
}

async fn stream_logs(socket: WebSocket, id: String) {
    let (mut sender, mut receiver) = socket.split();

    let history = scanner::get_logs(&id);
    let tail: Vec<Value> = history
        .iter()
        .rev()
        .take(100)
        .rev()
        .map(|e| serde_json::to_value(e).unwrap_or_default())
        .collect();
    let mut last_seen: Option<u64> = history.iter().filter_map(|e| e.id.parse::<u64>().ok()).max();
    if sender
        .send(Message::Text(json!({ "type": "history", "entries": tail }).to_string().into()))
        .await
        .is_err()
    {
        return;
    }

    loop {
        tokio::select! {
            msg = receiver.next() => {
                match msg {
                    Some(Ok(Message::Ping(p))) => {
                        if sender.send(Message::Pong(p)).await.is_err() { break; }
                    }
                    Some(Ok(Message::Close(_))) | None => break,
                    Some(Ok(_)) => {}
                    Some(Err(_)) => break,
                }
            }
            _ = tokio::time::sleep(std::time::Duration::from_millis(300)) => {
                let logs = scanner::get_logs(&id);
                let new: Vec<Value> = logs
                    .iter()
                    .filter(|e| match e.id.parse::<u64>() {
                        Ok(n) => last_seen.map_or(true, |ls| n > ls),
                        Err(_) => false,
                    })
                    .map(|e| serde_json::to_value(e).unwrap_or_default())
                    .collect();
                if new.is_empty() {
                    continue;
                }
                if let Some(m) = new
                    .iter()
                    .filter_map(|e| e.get("id").and_then(|i| i.as_str()))
                    .filter_map(|s| s.parse::<u64>().ok())
                    .max()
                {
                    last_seen = Some(m);
                }
                let text = json!({ "type": "entries", "entries": new }).to_string();
                if sender.send(Message::Text(text.into())).await.is_err() {
                    break;
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::origin_allowed;

    #[test]
    fn allows_chrome_extension_ids() {
        assert!(origin_allowed("chrome-extension://nmmhkkegccagdldgiimedpiccmgmieda"));
        assert!(!origin_allowed("chrome-extension://zmmhkkegccagdldgiimedpiccmgmieda"));
        assert!(!origin_allowed("chrome-extension://short"));
        assert!(!origin_allowed("https://example.com"));
    }
}
