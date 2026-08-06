import type { ProjectOverride } from "../../types";
import Button from "../ui/Button";
import { SlidersHorizontal, Save, X } from "../ui/icons";

interface OverridesEditorProps {
  override: ProjectOverride;
  defaultScript: string;
  availableScripts: string[];
  defaultPort: number | null;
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
  dirty,
  onOverrideChange,
  onSave,
}: OverridesEditorProps) {
  // Fallbacks & derived values
  const scripts = availableScripts.length > 0 ? availableScripts : [defaultScript];
  const envEntries = Object.entries(override.env ?? {});
  const selectedScript = override.dev_script ?? defaultScript;
  const portValue = override.port ?? defaultPort ?? "";

  // Environment variable handlers
  const handleAddEnv = () => {
    onOverrideChange({
      ...override,
      env: { ...(override.env ?? {}), "": "" },
    });
  };

  const handleEnvKeyChange = (oldKey: string, newKey: string, value: string) => {
    const nextEnv: Record<string, string> = {};
    for (const [k, v] of Object.entries(override.env ?? {})) {
      nextEnv[k === oldKey ? newKey : k] = k === oldKey ? value : v;
    }
    onOverrideChange({ ...override, env: nextEnv });
  };

  const handleEnvValueChange = (key: string, value: string) => {
    onOverrideChange({
      ...override,
      env: { ...(override.env ?? {}), [key]: value },
    });
  };

  const handleRemoveEnv = (key: string) => {
    const nextEnv = { ...(override.env ?? {}) };
    delete nextEnv[key];
    onOverrideChange({ ...override, env: nextEnv });
  };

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

        {envEntries.map(([key, value], index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              type="text"
              value={key}
              placeholder="KEY"
              aria-label={`Environment variable key ${index + 1}`}
              onChange={(e) => handleEnvKeyChange(key, e.target.value, value)}
              className={`flex-1 ${inputClass}`}
            />
            <input
              type="text"
              value={value}
              placeholder="VALUE"
              aria-label={`Environment variable value for ${key || "new variable"}`}
              onChange={(e) => handleEnvValueChange(key, e.target.value)}
              className={`flex-1 ${inputClass}`}
            />
            <button
              type="button"
              onClick={() => handleRemoveEnv(key)}
              aria-label={`Remove environment variable ${key}`}
              className="text-error transition-all hover:brightness-110"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
          </div>
        ))}

        {envEntries.length === 0 && (
          <div className="bg-surface-container-lowest border-outline-variant font-body-sm text-on-surface-variant rounded-lg border border-dashed px-md py-sm">
            No environment variables configured.
          </div>
        )}
      </div>
    </section>
  );
}