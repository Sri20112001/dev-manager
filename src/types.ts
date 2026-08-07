export interface Component {
  name: string;
  path: string;
  kind: string;
  target: string;
  build_script?: string;
  port?: number | null;
}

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
  components: Component[];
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
  accent?: string;
  exclude_directories: string[];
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
