export interface Project {
  name: string;
  path: string;
  group: string;
  dev_script: string;
  available_scripts: string[];
  port: number | null;
  framework: string;
  status: "running" | "stopped";
  pid: number | null;
  uptime_seconds: number | null;
  runtime: string;
  last_run: number | null;
}

export type HealthStatus = "stopped" | "starting" | "ready";

export interface LogEntry {
  project: string;
  stream: "stdout" | "stderr";
  message: string;
  timestamp: number;
}

export interface ProjectOverride {
  dev_script?: string;
  port?: number;
  env?: Record<string, string>;
}

export interface AppSettings {
  scan_directories: string[];
  port_mappings: Record<string, number>;
  auto_start: string[];
  overrides: Record<string, ProjectOverride>;
  theme: string;
  exclude_directories: string[];
}

export interface ProcessStat {
  pid: number;
  cpu: number;
  memory: number;
}

export interface ResourceStats {
  system_cpu: number;
  total_memory: number;
  used_memory: number;
  processes: Record<string, ProcessStat>;
}
