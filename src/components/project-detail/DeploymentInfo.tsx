import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Project } from "../../types";
import Button from "../ui/Button";
import InfoTile from "./InfoTile";
import { useToast } from "../ui/Toast";
import { formatUptime } from "../../utils/format";
import {
  Rocket,
  Braces,
  Folder,
  Link,
  PlayCircle,
  Timer,
  Database,
  Terminal,
  Copy,
  Loader2,
  Check,
  ChevronDown,
  PackageCheck,
  PackageX,
  FileDown,
  Container,
} from "../ui/icons";

interface DependencyStatus {
  runtime: string;
  installed: boolean;
  marker: string | null;
  detail: string;
}

interface DockerStatus {
  has_dockerfile: boolean;
  compose_file: string | null;
}

interface DeploymentInfoProps {
  project: Project;
  isRunning: boolean;
  uptime: number | null;
  onOpenExplorer: () => void;
  onOpenVSCode: () => void;
}

export default function DeploymentInfo({
  project,
  isRunning,
  uptime,
  onOpenExplorer,
  onOpenVSCode,
}: DeploymentInfoProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [scriptOpen, setScriptOpen] = useState(false);
  const [runningScript, setRunningScript] = useState<string | null>(null);
  const [deps, setDeps] = useState<DependencyStatus | null>(null);
  const [docker, setDocker] = useState<DockerStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    invoke<DependencyStatus>("get_dependency_status", { id: project.id })
      .then((status) => {
        if (!cancelled) setDeps(status);
      })
      .catch(() => undefined);
    invoke<DockerStatus>("get_docker_status", { id: project.id })
      .then((status) => {
        if (!cancelled) setDocker(status);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [project.id]);

  const processPid = project.pid?.toString() ?? "—";
  const uptimeDisplay =
    uptime != null ? formatUptime(uptime) : "—";
  const portDisplay = project.port
    ? `:${project.port}`
    : project.service_type === "web_server"
      ? "Auto Assign"
      : "—";

  const scripts = project.available_scripts ?? [];

  const copyRunCommand = async () => {
    try {
      await navigator.clipboard.writeText(project.run_command || "");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
      toast("success", "Run command copied to clipboard");
    } catch {
      toast("error", "Failed to copy command");
    }
  };

  const handleExportEnv = async () => {
    try {
      const content = await invoke<string>("export_env", { id: project.id });
      await navigator.clipboard.writeText(content);
      toast("success", "Environment exported to clipboard");
    } catch (err) {
      toast("error", `Failed to export environment: ${err}`);
    }
  };

  const runScript = async (script: string) => {
    setRunningScript(script);
    try {
      await invoke("run_script", { id: project.id, script });
      toast("info", `Running \`${script}\` in ${project.name}...`);
      setScriptOpen(false);
    } catch (err) {
      toast("error", `Failed to run \`${script}\`: ${err}`);
    } finally {
      setRunningScript(null);
    }
  };

  return (
    <section
      aria-label="Deployment Information"
      className="relative overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-low/80 p-6 backdrop-blur-md shadow-sm transition-all duration-300 hover:border-outline-variant/70 flex flex-col"
    >
      {/* Decorative ambient background accent */}
      <div className="pointer-events-none absolute -right-16 -top-16 h-32 w-32 rounded-full bg-primary/10 blur-3xl" />

      {/* Header Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div
            aria-hidden="true"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shadow-inner border border-primary/20"
          >
            <Rocket className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="font-label-caps text-sm font-bold tracking-wider text-on-surface">
                Deployment Info
              </h3>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${
                  isRunning
                    ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                    : "bg-surface-variant text-on-surface-variant/80 border border-outline-variant/30"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isRunning
                      ? "bg-emerald-500 animate-pulse"
                      : "bg-on-surface-variant/50"
                  }`}
                />
                {isRunning ? "Online" : "Offline"}
              </span>
            </div>
            <p className="font-body-sm text-xs text-on-surface-variant/80">
              Runtime metrics and system configurations
            </p>
          </div>
        </div>

        {/* Header Action */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            icon={Braces}
            onClick={onOpenVSCode}
            className="hover:border-primary/40 hover:bg-primary/5 transition-colors"
          >
            VS Code
          </Button>
        </div>
      </div>

      {/* Main Metadata Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 ">
        {isRunning && (
          <InfoTile
            icon={Timer}
            label="Uptime"
            value={uptimeDisplay}
            highlight={isRunning}
          />
        )}

        <InfoTile
          icon={Folder}
          label="Directory"
          value={project.path}
          isCode
          clickable
          onClick={onOpenExplorer}
        />
        <InfoTile
          icon={Link}
          label="Local Port"
          value={portDisplay}
          isCode
          highlight={Boolean(project.port)}
        />
        <InfoTile
          icon={PlayCircle}
          label="Active Script"
          value={project.dev_script}
          isCode
        />
        <div className="flex flex-col gap-1.5">
          <InfoTile
            icon={Terminal}
            label="Run Command"
            value={project.run_command}
            isCode
            highlight={Boolean(project.run_command)}
          />
          {project.run_command && (
            <button
              onClick={copyRunCommand}
              className="self-end flex items-center gap-1.5 px-2 py-1 text-[10px] font-code-sm rounded-md text-primary hover:bg-primary/10 transition-all"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copied ? "Copied" : "Copy command"}
            </button>
          )}
        </div>
        {!isRunning && (
          <InfoTile
            icon={Database}
            label="Process PID"
            value={processPid}
            isCode
          />
        )}
      </div>

      {/* Dependency status */}
      <div className="mt-5 border-t border-outline-variant/40 pt-4 flex items-center gap-2.5">
        {deps == null ? (
          <span className="flex items-center gap-2 text-xs text-on-surface-variant">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Checking dependencies...
          </span>
        ) : deps.installed ? (
          <span className="flex items-center gap-2 px-2.5 py-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 text-[11px] font-code-sm">
            <PackageCheck className="w-3.5 h-3.5" />
            Dependencies ready
            {deps.marker && <span className="opacity-70">· {deps.marker}</span>}
          </span>
        ) : (
          <span className="flex items-center gap-2 px-2.5 py-1 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-500 text-[11px] font-code-sm">
            <PackageX className="w-3.5 h-3.5" />
            Dependencies missing
            {deps.detail && <span className="opacity-70">· {deps.detail}</span>}
          </span>
        )}

        {docker && (docker.has_dockerfile || docker.compose_file) && (
          <span
            title="Docker configuration detected"
            className="flex items-center gap-2 px-2.5 py-1 rounded-md border border-sky-500/30 bg-sky-500/10 text-sky-500 text-[11px] font-code-sm"
          >
            <Container className="w-3.5 h-3.5" />
            {docker.compose_file ?? "Dockerfile"}
          </span>
        )}

        <button
          onClick={handleExportEnv}
          className="ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-md text-primary hover:bg-primary/10 text-[11px] font-code-sm transition-all"
          title="Copy .env-style export of this project's environment"
        >
          <FileDown className="w-3.5 h-3.5" />
          Export env
        </button>
      </div>

      {/* Script Runner */}
      {scripts.length > 0 && (
        <div className="mt-5 border-t border-outline-variant/40 pt-4">
          <button
            onClick={() => setScriptOpen((o) => !o)}
            className="flex items-center justify-between w-full text-left group"
          >
            <span className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant group-hover:text-on-surface transition-colors">
              <Terminal className="w-3.5 h-3.5" />
              Run a script
              <span className="font-code-sm text-[10px] text-on-surface-variant/60">
                ({scripts.length} available)
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-on-surface-variant transition-transform ${scriptOpen ? "rotate-180" : ""}`}
            />
          </button>
          {scriptOpen && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {scripts.map((s) => (
                <button
                  key={s}
                  disabled={runningScript !== null}
                  onClick={() => runScript(s)}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-code-sm rounded-md border border-outline-variant/60 bg-surface-container text-on-surface hover:border-primary/40 hover:text-primary disabled:opacity-50 transition-all"
                >
                  {runningScript === s ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <PlayCircle className="w-3 h-3" />
                  )}
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}