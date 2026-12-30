export interface Component {
  name: string;
  path: string;
  kind: string;
  target: string;
  build_script?: string;
  port?: number | null;
}

export type ProjectKind = "workspace" | "service";
export type ServiceType = "web_server" | "process" | "desktop" | "workspace";
export type ProjectStatus = "running" | "partial" | "stopped";

export interface Project {
  id: string;
  name: string;
  path: string;
  group: string;
  kind: ProjectKind;
  service_type: ServiceType;
  parent_id: string | null;
  children: string[];
  /** A workspace directory's own dev script. Bulk starts skip it. */
  is_root_script?: boolean;
  dev_script: string;
  run_command: string;
  available_scripts: string[];
  port: number | null;
  framework: string;
  status: ProjectStatus;
  pid: number | null;
  uptime_seconds: number | null;
  runtime: string;
  last_run: number | null;
  has_override: boolean;
  components: Component[];
}

export type HealthStatus = "stopped" | "starting" | "ready" | "running";

export type LogLevel = "debug" | "info" | "success" | "warn" | "error";

export interface LogEntry {
  id: string;
  project_id: string;
  project_name?: string;
  stream: "stdout" | "stderr";
  level: LogLevel;
  message: string;
  timestamp: number;
}

export interface ProjectOverride {
  dev_script?: string;
  port?: number;
  env?: Record<string, string>;
  entry_file?: string;
  start_command?: string;
}

export interface AppSettings {
  scan_directories: string[];
  port_mappings: Record<string, number>;
  auto_start: string[];
  overrides: Record<string, ProjectOverride>;
  theme: string;
  accent?: string;
  exclude_directories: string[];
  schema_version?: number;
  muted_notifications?: string[];
  notes?: Record<string, string>;
  scan_depth?: number;
  auto_start_groups?: string[];
  quick_commands?: Record<string, string[]>;
  sequences?: Record<string, string[]>;
  /** Workspaces the user made: name to project ids. */
  workspaces?: Record<string, string[]>;
  /** System-wide shortcut that shows the window. Empty turns it off. */
  global_shortcut?: string;
}

export interface ProcessStat {
  pid: number;
  cpu: number;
  memory: number;
}

export interface GpuProcessStat {
  pid: number;
  name: string;
  used_memory_bytes: number;
  utilization: number;
}

export interface GpuStats {
  available: boolean;
  vendor: string;
  utilization: number;
  memory_used_bytes: number;
  memory_total_bytes: number;
  processes: GpuProcessStat[];
}

export interface ResourceStats {
  system_cpu: number;
  total_memory: number;
  used_memory: number;
  processes: Record<string, ProcessStat>;
  gpu?: GpuStats;
}

export interface BridgeStatus {
  running: boolean;
  enabled: boolean;
  port: number | null;
  token: string | null;
  app_version: string;
}

/** Payload of `task-finished`: a one-off install, script or quick command ended. */
export interface TaskFinished {
  project_id: string;
  project_name: string;
  task: "install" | "script" | "command";
  label: string;
  exit_code: number;
}
