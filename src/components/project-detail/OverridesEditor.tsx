import { useEffect, useRef, useState } from "react";
import type { ProjectOverride } from "../../types";
import Button from "../ui/Button";
import { open } from "@tauri-apps/plugin-dialog";
import { SlidersHorizontal, Save, X, FolderOpen } from "../ui/icons";

type EnvRow = [key: string, value: string];

interface OverridesEditorProps {
  override: ProjectOverride;
  defaultScript: string;
  availableScripts: string[];
  defaultPort: number | null;
  projectPath: string;
  runtime?: string;
  dirty: boolean;
  onOverrideChange: (next: ProjectOverride) => void;
  onSave: () => void;
}

const inputClass =
  "bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-code-sm";

const labelClass =
  "font-label-caps text-label-caps text-on-surface-variant font-bold uppercase tracking-wide";

export default function OverridesEditor({
  override,
  defaultScript,
  availableScripts,
  defaultPort,
  projectPath,
  runtime,
  dirty,
  onOverrideChange,
  onSave,
}: OverridesEditorProps) {
  // Fallbacks & derived values
  const scripts = availableScripts.length > 0 ? availableScripts : [defaultScript];
  const [envRows, setEnvRows] = useState<EnvRow[]>(() => Object.entries(override.env ?? {}));
  const emittedEnv = useRef(override.env);

  useEffect(() => {
    if (override.env === emittedEnv.current) return;
    emittedEnv.current = override.env;
    setEnvRows(Object.entries(override.env ?? {}));
  }, [override.env]);

  const selectedScript = override.dev_script ?? defaultScript;
  const portValue = override.port ?? defaultPort ?? "";

  const filePlaceholder =
    runtime === "python"
      ? "web.py, server.py, app/main.py"
      : runtime === "go"
        ? "main.go"
        : runtime === "rust"
          ? "src/main.rs, src/bin/server.rs"
          : "web.js, server.js, index.ts";

  const toRelative = (abs: string, root: string) => {
    const sep = root.includes("\\") ? "\\" : "/";
    const normalizedRoot = root.endsWith(sep) ? root : root + sep;
    if (abs.startsWith(normalizedRoot)) return abs.slice(normalizedRoot.length);
    return abs.split(/[\\/]/).pop() ?? abs;
  };

  const handleBrowseFile = async () => {
    try {
      const filters =
        runtime === "python"
          ? [{ name: "Python", extensions: ["py"] }]
          : runtime === "go"
            ? [{ name: "Go", extensions: ["go"] }]
            : runtime === "rust"
              ? [{ name: "Rust", extensions: ["rs"] }]
              : [
                  {
                    name: "JavaScript / TypeScript",
                    extensions: ["js", "mjs", "cjs", "ts", "mts", "cts"],
                  },
                ];
      const selected = await open({
        directory: false,
        multiple: false,
        title: "Select entry file",
        defaultPath: projectPath,
        filters,
      });
      if (selected && typeof selected === "string") {
        onOverrideChange({
          ...override,
          entry_file: toRelative(selected, projectPath),
          start_command: undefined,
        });
      }
    } catch (err) {
      console.error("Failed to pick entry file:", err);
    }
  };

  // Rows are edited as a list so that typing a key which briefly matches
  // another one cannot overwrite that variable.
  const commitEnv = (rows: EnvRow[]) => {
    const env = Object.fromEntries(rows);
    emittedEnv.current = env;
    setEnvRows(rows);
    onOverrideChange({ ...override, env });
  };

  const handleAddEnv = () => commitEnv([...envRows, ["", ""]]);

  const handleEnvChange = (index: number, key: string, value: string) =>
    commitEnv(envRows.map((row, i): EnvRow => (i === index ? [key, value] : row)));

  const handleRemoveEnv = (index: number) => commitEnv(envRows.filter((_, i) => i !== index));

  return (
    <section
      aria-label="Project Overrides"
      className="bg-surface-container-low border-outline-variant flex flex-col gap-4 rounded-2xl border p-5 shadow-sm"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="bg-primary-container/20 text-primary flex h-10 w-10 items-center justify-center rounded-xl"
          >
            <SlidersHorizontal className="h-[22px] w-[22px]" />
          </div>
          <div>
            <h3 className="font-label-caps text-label-caps text-on-surface font-bold tracking-wider">
              Overrides
            </h3>
            <p className="font-body-sm text-on-surface-variant text-[11px]">
              Custom dev script, port, and environment variables for this project
            </p>
          </div>
        </div>
        {dirty && (
          <Button variant="primary" icon={Save} onClick={onSave}>
            Save Overrides
          </Button>
        )}
      </div>

      {/* Script & Port Options */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="dev-script-select" className={labelClass}>
            Dev Script
          </label>
          <select
            id="dev-script-select"
            value={selectedScript}
            onChange={(e) =>
              onOverrideChange({ ...override, dev_script: e.target.value })
            }
            className={inputClass}
          >
            {scripts.map((script) => (
              <option key={script} value={script}>
                {script}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="port-input" className={labelClass}>
            Port
          </label>
          <input
            id="port-input"
            type="number"
            value={portValue}
            onChange={(e) => {
              const val = e.target.value;
              onOverrideChange({
                ...override,
                port: val ? Number(val) : undefined,
              });
            }}
            placeholder="Auto"
            className={inputClass}
          />
        </div>

        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="entry-file-input" className={labelClass}>
            Entry File
          </label>
          <div className="flex items-center gap-2">
            <input
              id="entry-file-input"
              type="text"
              value={override.entry_file ?? ""}
              onChange={(e) =>
                onOverrideChange({
                  ...override,
                  entry_file: e.target.value || undefined,
                  start_command: undefined,
                })
              }
              placeholder={filePlaceholder}
              className={`flex-1 min-w-0 ${inputClass}`}
            />
            <Button variant="outline" icon={FolderOpen} onClick={handleBrowseFile}>
              Browse
            </Button>
          </div>
          <span className="font-body-sm text-on-surface-variant text-[11px]">
            Pick the file to launch (e.g. web.js, web.py). The run command is built
            automatically for the project runtime.
          </span>
        </div>

        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="start-command-input" className={labelClass}>
            Custom Run Command
          </label>
          <input
            id="start-command-input"
            type="text"
            value={override.start_command ?? ""}
            onChange={(e) =>
              onOverrideChange({
                ...override,
                start_command: e.target.value || undefined,
                entry_file: undefined,
              })
            }
            placeholder={`e.g. node web.js, python web.py (default: npm run ${defaultScript})`}
            className={inputClass}
          />
          <span className="font-body-sm text-on-surface-variant text-[11px]">
            Overrides how the project is launched. If set, it takes precedence over the
            entry file. Leave both empty to use the detected script.
          </span>
        </div>
      </div>

      {/* Environment Variables */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className={labelClass}>Environment Variables</span>
          <button
            type="button"
            onClick={handleAddEnv}
            className="font-label-caps text-label-caps text-primary transition-all hover:brightness-110"
          >
            + Add Variable
          </button>
        </div>

        {envRows.map(([key, value], index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              type="text"
              value={key}
              placeholder="KEY"
              aria-label={`Environment variable key ${index + 1}`}
              onChange={(e) => handleEnvChange(index, e.target.value, value)}
              className={`flex-1 min-w-0 ${inputClass}`}
            />
            <input
              type="text"
              value={value}
              placeholder="VALUE"
              aria-label={`Environment variable value for ${key || "new variable"}`}
              onChange={(e) => handleEnvChange(index, key, e.target.value)}
              className={`flex-1 min-w-0 ${inputClass}`}
            />
            <button
              type="button"
              onClick={() => handleRemoveEnv(index)}
              aria-label={`Remove environment variable ${key}`}
              className="shrink-0 text-error transition-all hover:brightness-110"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          </div>
        ))}

        {envRows.length === 0 && (
          <div className="bg-surface-container-lowest border-outline-variant font-body-sm text-on-surface-variant rounded-lg border border-dashed px-md py-sm">
            No environment variables configured.
          </div>
        )}
      </div>
    </section>
  );
}