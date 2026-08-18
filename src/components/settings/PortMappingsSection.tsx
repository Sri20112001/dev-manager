import { useState } from "react";
import type { AppSettings } from "../../types";
import type { SettingsUpdateFn } from "../../hooks/useSettingsEditor";
import { useProjects } from "../../context/ProjectsContext";
import SettingsSection from "./SettingsSection";
import SettingsButton from "./SettingsButton";
import ListItem from "./ListItem";
import TextField from "./TextField";
import EmptyHint from "./EmptyHint";
import { Router, Plus } from "../ui/icons";

interface PortMappingsSectionProps {
  settings: AppSettings;
  update: SettingsUpdateFn;
}

export default function PortMappingsSection({ settings, update }: PortMappingsSectionProps) {
  const { projects } = useProjects();
  const [newKey, setNewKey] = useState("");
  const [newPort, setNewPort] = useState("");

  const projectOptions = [...projects]
    .filter((p) => p.kind === "service" && p.service_type === "web_server")
    .sort((a, b) => a.name.localeCompare(b.name));
  const projectsById = new Map(projects.map((p) => [p.id, p]));

  const selectClass =
    "bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm text-on-surface placeholder-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-code-sm";

  const addMapping = () => {
    if (!newKey || !newPort) return;
    const port = parseInt(newPort, 10);
    if (isNaN(port) || port < 1 || port > 65535) return;
    update((s) => ({ ...s, port_mappings: { ...s.port_mappings, [newKey]: port } }));
    setNewKey("");
    setNewPort("");
  };

  const removeMapping = (key: string) => {
    update((s) => {
      const { [key]: _, ...rest } = s.port_mappings;
      return { ...s, port_mappings: rest };
    });
  };

  const entries = Object.entries(settings.port_mappings);

  return (
    <SettingsSection
      icon={Router}
      iconTone="text-tertiary"
      title="Runtime Overrides"
      description="Force a fixed port for a project instead of auto-detection."
    >
      <div className="flex flex-col gap-xs">
        {entries.length > 0 ? (
          entries.map(([id, port]) => {
            const project = projectsById.get(id);
            const running = project?.status === "running";
            return (
              <ListItem key={id} onRemove={() => removeMapping(id)}>
                <div className="flex items-center gap-sm min-w-0 flex-1">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${running ? "bg-tertiary status-pulse" : "bg-outline"}`}
                    title={running ? "running" : "stopped"}
                  />
                  <span className="font-body-md font-medium text-on-surface truncate">{project?.name ?? id}</span>
                  <span className="bg-primary-container/30 text-primary px-2 py-0.5 rounded font-code-sm text-code-sm font-semibold ml-auto shrink-0">
                    :{port}
                  </span>
                  <span className="font-label-caps text-label-caps uppercase shrink-0 hidden sm:inline">
                    {running ? "active" : "stopped"}
                  </span>
                </div>
              </ListItem>
            );
          })
        ) : (
          <EmptyHint>No port overrides set. Projects fall back to detected or default ports.</EmptyHint>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-xs pt-xs">
        <select
          value={newKey}
          onChange={(e) => setNewKey(e.target.value)}
          className={`${selectClass} flex-1 min-w-0`}
        >
          <option value="" disabled>
            Select a project…
          </option>
          {projectOptions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <TextField
          value={newPort}
          onChange={setNewPort}
          onEnter={addMapping}
          placeholder="Port"
          type="number"
          min={1}
          max={65535}
          className="w-full sm:w-28"
        />
        <SettingsButton icon={Plus} onClick={addMapping} disabled={!newKey || !newPort}>
          Add Override
        </SettingsButton>
      </div>
    </SettingsSection>
  );
}