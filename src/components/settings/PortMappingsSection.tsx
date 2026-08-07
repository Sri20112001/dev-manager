import { useState } from "react";
import type { AppSettings } from "../../types";
import SettingsSection from "./SettingsSection";
import SettingsButton from "./SettingsButton";
import ListItem from "./ListItem";
import TextField from "./TextField";
import EmptyHint from "./EmptyHint";
import { useProjects } from "../../context/ProjectsContext";
import { Router } from "../ui/icons";

interface PortMappingsSectionProps {
  settings: AppSettings;
  setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
}

export default function PortMappingsSection({ settings, setSettings }: PortMappingsSectionProps) {
  const { projects } = useProjects();
  const [newKey, setNewKey] = useState("");
  const [newPort, setNewPort] = useState("");

  const projectNames = [...projects]
    .map((p) => p.name)
    .sort((a, b) => a.localeCompare(b));

  const selectClass =
    "bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm text-on-surface placeholder-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-code-sm";

  const addMapping = () => {
    if (!newKey || !newPort) return;
    const port = parseInt(newPort, 10);
    if (isNaN(port) || port < 1 || port > 65535) return;
    setSettings((s) => ({ ...s, port_mappings: { ...s.port_mappings, [newKey]: port } }));
    setNewKey("");
    setNewPort("");
  };

  const removeMapping = (key: string) => {
    const { [key]: _, ...rest } = settings.port_mappings;
    setSettings((s) => ({ ...s, port_mappings: rest }));
  };

  return (
    <SettingsSection
      icon={Router}
      iconTone="text-tertiary"
      title="Static Port Overrides"
      description="Assign hardcoded ports to projects instead of auto-detection."
    >
      {Object.entries(settings.port_mappings).length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-xs">
          {Object.entries(settings.port_mappings).map(([key, port]) => (
            <ListItem key={key} onRemove={() => removeMapping(key)}>
              <span className="font-body-md font-medium text-on-surface truncate">{key}</span>
              <span className="bg-primary-container/30 text-primary px-2 py-0.5 rounded font-code-sm text-code-sm font-semibold ml-auto">
                :{port}
              </span>
            </ListItem>
          ))}
        </div>
      ) : (
        <EmptyHint>No port overrides set.</EmptyHint>
      )}

      <div className="flex flex-col sm:flex-row gap-xs pt-xs">
        <select
          value={newKey}
          onChange={(e) => setNewKey(e.target.value)}
          className={`${selectClass} flex-1 min-w-0`}
        >
          <option value="" disabled>
            Select a project…
          </option>
          {projectNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <TextField value={newPort} onChange={setNewPort} onEnter={addMapping} placeholder="Port" type="number" min={1} max={65535} className="w-full sm:w-28" />
        <SettingsButton onClick={addMapping} disabled={!newKey || !newPort}>Add Mapping</SettingsButton>
      </div>
    </SettingsSection>
  );
}