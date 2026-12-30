import { useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { AppSettings } from "../../types";
import type { SettingsUpdateFn } from "../../hooks/useSettingsEditor";
import { useProjects } from "../../context/ProjectsContext";
import SettingsSection from "./SettingsSection";
import SettingsButton from "./SettingsButton";
import EmptyHint from "./EmptyHint";
import { Layers, Plus, X, Play, Trash2, Save } from "../ui/icons";

interface SequencesSectionProps {
  settings: AppSettings;
  /** Sequences as last saved. Only these can be run. */
  saved: Record<string, string[]>;
  update: SettingsUpdateFn;
  onError: (message: string) => void;
}

export default function SequencesSection({ settings, saved, update, onError }: SequencesSectionProps) {
  const { projects } = useProjects();
  const [name, setName] = useState("");
  const [editingName, setEditingName] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  const projectsById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const sequences = settings.sequences ?? {};
  const names = Object.keys(sequences).sort();

  const runSequence = async (seqName: string) => {
    try {
      await invoke("run_sequence", { name: seqName });
    } catch (err) {
      onError(`Failed to run sequence: ${err}`);
    }
  };

  const addSequence = () => {
    const trimmed = name.trim();
    if (!trimmed || selected.length === 0) return;
    if (sequences[trimmed]) {
      onError(`A sequence named "${trimmed}" already exists.`);
      return;
    }
    update((s) => ({ ...s, sequences: { ...(s.sequences ?? {}), [trimmed]: selected } }));
    setName("");
    setSelected([]);
  };

  const removeSequence = (seqName: string) => {
    update((s) => {
      const next = { ...(s.sequences ?? {}) };
      delete next[seqName];
      return { ...s, sequences: next };
    });
  };

  const saveSelection = () => {
    if (!editingName) return;
    update((s) => ({
      ...s,
      sequences: { ...(s.sequences ?? {}), [editingName]: selected },
    }));
    setEditingName(null);
    setSelected([]);
  };

  const toggleSelect = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const memberPicker = (
    <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto no-scrollbar">
      {projects
        .filter((p) => p.kind === "service")
        .map((p) => {
          const active = selected.includes(p.id);
          return (
            <button
              key={p.id}
              onClick={() => toggleSelect(p.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition-all ${
                active
                  ? "bg-primary/10 border-primary/40 text-primary"
                  : "bg-surface-container-lowest border-outline-variant/40 text-on-surface-variant hover:border-outline-variant/70"
              }`}
            >
              {p.name}
            </button>
          );
        })}
    </div>
  );

  return (
    <SettingsSection
      icon={Layers}
      iconTone="text-tertiary"
      title="Run Sequences"
      description="Group projects into named bundles you can start together in one click."
    >
      {names.length > 0 && (
        <div className="flex flex-col gap-xs">
          {names.map((seqName) => {
            const ids = sequences[seqName] ?? [];
            const isSaved = ids.length > 0 && saved[seqName]?.join() === ids.join();
            const running = ids.filter((id) => projectsById.get(id)?.status === "running").length;
            return (
              <div
                key={seqName}
                className="flex items-center gap-sm bg-surface-container-lowest px-md py-2 rounded-xl border border-outline-variant/40"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-tertiary shrink-0" />
                <div className="flex flex-col min-w-0 flex-1 leading-tight">
                  <span className="font-body-md font-medium text-on-surface truncate">{seqName}</span>
                  <span className="font-code-sm text-code-sm text-on-surface-variant/70 truncate">
                    {ids.length} project{ids.length === 1 ? "" : "s"} · {running} running
                  </span>
                </div>
                <button
                  onClick={() => {
                    setEditingName(seqName);
                    setSelected(ids);
                  }}
                  className="p-1 text-on-surface-variant hover:text-primary hover:bg-primary/10 rounded-lg transition-colors shrink-0"
                  title="Edit members"
                >
                  <Layers className="w-4 h-4" />
                </button>
                <button
                  onClick={() => runSequence(seqName)}
                  disabled={!isSaved}
                  title={isSaved ? "Start these projects" : "Save changes to run this sequence"}
                  className="disabled:opacity-40 disabled:pointer-events-none flex items-center gap-1 px-2 py-1 rounded-lg bg-tertiary/10 text-tertiary text-[11px] font-semibold hover:bg-tertiary/20 transition-all"
                >
                  <Play className="w-3 h-3" />
                  Run
                </button>
                <button
                  onClick={() => removeSequence(seqName)}
                  className="p-1 text-on-surface-variant hover:text-error hover:bg-error/10 rounded-lg transition-colors shrink-0"
                  title="Delete sequence"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {names.length === 0 && !editingName && (
        <EmptyHint>No sequences yet. Create one below to launch a group of projects together.</EmptyHint>
      )}

      {editingName ? (
        <div className="mt-md border-t border-outline-variant/30 pt-md flex flex-col gap-sm">
          <div className="flex items-center justify-between">
            <span className="font-body-md font-medium text-on-surface">Editing “{editingName}”</span>
            <button
              onClick={() => {
                setEditingName(null);
                setSelected([]);
              }}
              className="p-1 text-on-surface-variant hover:text-on-surface rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {memberPicker}
          <div>
            <SettingsButton icon={Save} onClick={saveSelection} disabled={selected.length === 0}>
              Save Members
            </SettingsButton>
          </div>
        </div>
      ) : (
        <div className="mt-md pt-xs">
          <div className="flex gap-xs">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addSequence()}
              placeholder="Sequence name (e.g. full-stack-stack)"
              className="flex-1 bg-surface-container-lowest border border-outline-variant/50 rounded-lg px-md py-1.5 text-sm font-code-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all"
            />
            <SettingsButton icon={Plus} onClick={addSequence} disabled={!name.trim() || selected.length === 0}>
              Create
            </SettingsButton>
          </div>
          <p className="mt-2 mb-1.5 font-body-sm text-body-sm text-on-surface-variant">
            Choose the projects to start, in order.
            {selected.length > 0 && ` ${selected.length} selected.`}
          </p>
          {memberPicker}
        </div>
      )}
    </SettingsSection>
  );
}