import { useState } from "react";
import type { AppSettings } from "../../types";
import type { SettingsUpdateFn } from "../../hooks/useSettingsEditor";
import { useProjects } from "../../context/ProjectsContext";
import SettingsSection from "./SettingsSection";
import SettingsButton from "./SettingsButton";
import EmptyHint from "./EmptyHint";
import { Power, Plus, X, Layers } from "../ui/icons";

interface AutoStartSectionProps {
  settings: AppSettings;
  update: SettingsUpdateFn;
}

export default function AutoStartSection({ settings, update }: AutoStartSectionProps) {
  const { projects } = useProjects();
  const [selectedId, setSelectedId] = useState("");

  const projectOptions = [...projects]
    .filter((p) => p.kind === "service")
    .sort((a, b) => a.name.localeCompare(b.name));
  const projectsById = new Map(projects.map((p) => [p.id, p]));

  const selectClass =
    "bg-surface-container-lowest border border-outline-variant rounded-lg px-md py-sm text-on-surface placeholder-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-code-sm";

  const addAutoStart = () => {
    if (!selectedId || settings.auto_start.includes(selectedId)) return;
    update((s) => ({ ...s, auto_start: [...s.auto_start, selectedId] }));
    setSelectedId("");
  };

  const removeAutoStart = (id: string) => {
    update((s) => ({ ...s, auto_start: s.auto_start.filter((n) => n !== id) }));
  };

  const detailFor = (id: string) => {
    const p = projectsById.get(id);
    if (!p) return "unknown project";
    if (p.service_type === "web_server" && p.port) return `:${p.port} · ${p.framework}`;
    return p.framework !== "unknown" ? p.framework : "background process";
  };

  const groups = [...new Set(projects.filter((p) => p.kind === "service").map((p) => p.group))].sort();

  const toggleGroup = (group: string) => {
    update((s) => {
      const groups = s.auto_start_groups ?? [];
      const next = groups.includes(group)
        ? groups.filter((g) => g !== group)
        : [...groups, group];
      return { ...s, auto_start_groups: next };
    });
  };

  return (
    <SettingsSection
      icon={Power}
      iconTone="text-secondary"
      title="Startup Services"
      description="Projects DevDock launches automatically when the application starts."
    >
      {settings.auto_start.length > 0 ? (
        <div className="flex flex-col gap-xs">
          {settings.auto_start.map((id) => {
            const project = projectsById.get(id);
            return (
              <div
                key={id}
                className="flex items-center gap-sm bg-surface-container-lowest px-md py-2 rounded-xl border border-outline-variant/40"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    project?.status === "running" ? "bg-tertiary status-pulse" : "bg-outline"
                  }`}
                />
                <div className="flex flex-col min-w-0 flex-1 leading-tight">
                  <span className="font-body-md font-medium text-on-surface truncate">{project?.name ?? id}</span>
                  <span className="font-code-sm text-code-sm text-on-surface-variant/70 truncate">{detailFor(id)}</span>
                </div>
                <button
                  onClick={() => removeAutoStart(id)}
                  className="p-1 text-on-surface-variant hover:text-error hover:bg-error/10 rounded-lg transition-colors shrink-0"
                  title="Remove from startup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyHint>No projects configured for automatic execution.</EmptyHint>
      )}

      <div className="flex gap-xs pt-xs">
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addAutoStart()}
          className={`${selectClass} flex-1 min-w-0`}
        >
          <option value="" disabled>
            Select a service…
          </option>
          {projectOptions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <SettingsButton icon={Plus} onClick={addAutoStart} disabled={!selectedId}>
          Add Service
        </SettingsButton>
      </div>

      {groups.length > 0 && (
        <div className="pt-md mt-md border-t border-outline-variant/30">
          <div className="flex items-center gap-2 mb-xs text-on-surface-variant font-label-caps text-label-caps uppercase tracking-widest">
            <Layers className="w-3.5 h-3.5" />
            Start by group
          </div>
          <div className="flex flex-wrap gap-xs">
            {groups.map((group) => {
              const enabled = (settings.auto_start_groups ?? []).includes(group);
              const count = projects.filter((p) => p.group === group && p.kind === "service").length;
              return (
                <button
                  key={group}
                  onClick={() => toggleGroup(group)}
                  className={`flex items-center gap-2 px-md py-1.5 rounded-xl border font-body-sm transition-all ${
                    enabled
                      ? "bg-tertiary-container/20 border-tertiary/40 text-tertiary"
                      : "bg-surface-container-lowest border-outline-variant/40 text-on-surface-variant hover:border-outline-variant/70"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${enabled ? "bg-tertiary status-pulse" : "bg-outline"}`}
                  />
                  <span className="font-medium">{group}</span>
                  <span className="font-code-sm text-[10px] opacity-70">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </SettingsSection>
  );
}