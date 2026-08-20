import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { AppSettings } from "../../types";
import { useToast } from "../ui/Toast";
import { FileText, Zap, Plus, X, Loader2, Save } from "../ui/icons";

interface NotesAndQuickCommandsProps {
  projectId: string;
  projectName: string;
}

export default function NotesAndQuickCommands({ projectId, projectName }: NotesAndQuickCommandsProps) {
  const { toast } = useToast();
  const [notes, setNotes] = useState("");
  const [commands, setCommands] = useState<string[]>([""]);
  const [running, setRunning] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    invoke<AppSettings>("get_settings")
      .then((settings) => {
        if (cancelled) return;
        setNotes(settings.notes?.[projectId] ?? "");
        setCommands(settings.quick_commands?.[projectId]?.length ? [...settings.quick_commands[projectId]] : [""]);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const saveAll = async () => {
    try {
      const settings = await invoke<AppSettings>("get_settings");
      const notesMap = { ...(settings.notes ?? {}) };
      const commandsMap = { ...(settings.quick_commands ?? {}) };
      const cleanedNotes = notes.trim();
      const cleanedCommands = commands.map((c) => c.trim()).filter(Boolean);

      if (cleanedNotes) notesMap[projectId] = cleanedNotes;
      else delete notesMap[projectId];

      if (cleanedCommands.length > 0) commandsMap[projectId] = cleanedCommands;
      else delete commandsMap[projectId];

      await invoke("save_settings", {
        settings: { ...settings, notes: notesMap, quick_commands: commandsMap },
      });
      toast("success", "Notes & quick commands saved");
    } catch (err) {
      toast("error", `Failed to save: ${err}`);
    }
  };

  const runCommand = async (cmd: string) => {
    setRunning(cmd);
    try {
      await invoke("run_quick_command", { id: projectId, commandStr: cmd });
      toast("info", `Running command in ${projectName}...`);
    } catch (err) {
      toast("error", `Failed to run command: ${err}`);
    } finally {
      setRunning(null);
    }
  };

  if (!loaded) {
    return (
      <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/60 p-6 flex items-center gap-2 text-on-surface-variant font-body-sm">
        <Loader2 className="w-4 h-4 animate-spin" />
        Loading notes & commands...
      </section>
    );
  }

  const setCmdAt = (i: number, value: string) =>
    setCommands((list) => list.map((c, idx) => (idx === i ? value : c)));

  const addCmd = () => setCommands((list) => [...list, ""]);
  const removeCmd = (i: number) =>
    setCommands((list) => (list.length === 1 ? [""] : list.filter((_, idx) => idx !== i)));

  return (
    <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/60 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-label-caps text-sm font-bold tracking-wider text-on-surface">Notes & Quick Commands</h3>
            <p className="font-body-sm text-xs text-on-surface-variant/80">
              Personal notes and one-click commands for this project.
            </p>
          </div>
        </div>
        <button
          onClick={saveAll}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold hover:opacity-90 transition-all"
        >
          <Save className="w-3.5 h-3.5" />
          Save
        </button>
      </div>

      <div className="flex flex-col gap-4">
        <div>
          <label className="font-label-caps text-label-caps text-on-surface-variant uppercase tracking-widest mb-1.5 block">
            Notes
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="Context, TODOs, deployment reminders..."
            className="w-full bg-surface-container-lowest border border-outline-variant/50 rounded-xl px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all resize-none"
          />
        </div>

        <div>
          <label className="font-label-caps text-label-caps text-on-surface-variant uppercase tracking-widest mb-1.5 block">
            Quick commands
          </label>
          <div className="flex flex-col gap-1.5">
            {commands.map((cmd, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={cmd}
                  onChange={(e) => setCmdAt(i, e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && runCommand(cmd)}
                  placeholder="e.g. npm run lint"
                  className="flex-1 bg-surface-container-lowest border border-outline-variant/50 rounded-lg px-3 py-1.5 text-sm font-code-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all"
                />
                <button
                  onClick={() => runCommand(cmd)}
                  disabled={!cmd.trim() || running !== null}
                  title="Run command"
                  className="p-2 rounded-lg text-primary hover:bg-primary/10 disabled:opacity-30 transition-all"
                >
                  {running === cmd ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Zap className="w-4 h-4" />
                  )}
                </button>
                <button
                  onClick={() => removeCmd(i)}
                  className="p-2 rounded-lg text-on-surface-variant hover:text-error hover:bg-error/10 transition-all"
                  title="Remove"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
          <button
            onClick={addCmd}
            className="mt-2 flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add command
          </button>
        </div>
      </div>
    </section>
  );
}