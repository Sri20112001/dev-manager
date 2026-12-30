import { useEffect, useRef, useState } from "react";
import type { Project } from "../../types";

interface WorkspaceDialogProps {
  /** Name being edited, or null for a new workspace. */
  editing: string | null;
  initialIds: string[];
  projects: Project[];
  takenNames: string[];
  onSave: (name: string, ids: string[]) => void;
  onDelete?: () => void;
  onClose: () => void;
}

export default function WorkspaceDialog({
  editing,
  initialIds,
  projects,
  takenNames,
  onSave,
  onDelete,
  onClose,
}: WorkspaceDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(editing ?? "");
  const [ids, setIds] = useState(() => new Set(initialIds));

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const trimmed = name.trim();
  const taken = trimmed !== editing && takenNames.includes(trimmed);

  const toggle = (id: string) =>
    setIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="workspace-dialog-title"
      className="w-[420px] max-w-[90vw] rounded-xl border border-outline-variant bg-surface-container-low p-0 text-on-surface backdrop:bg-black/50"
    >
      <form
        className="flex flex-col gap-3 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (trimmed && !taken && ids.size > 0) onSave(trimmed, [...ids]);
        }}
      >
        <h2 id="workspace-dialog-title" className="text-base font-semibold">
          {editing ? "Edit workspace" : "New workspace"}
        </h2>
        <label className="flex flex-col gap-1 text-xs text-on-surface-variant">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} className="field" maxLength={40} />
        </label>
        {taken && <p className="text-xs text-error">A workspace with this name already exists.</p>}
        <fieldset className="max-h-64 overflow-auto rounded-lg border border-outline-variant">
          <legend className="sr-only">Projects in this workspace</legend>
          {projects.map((p) => (
            <label key={p.id} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-surface-container">
              <input type="checkbox" checked={ids.has(p.id)} onChange={() => toggle(p.id)} className="accent-primary" />
              <span className="truncate">{p.name}</span>
              <span className="ml-auto text-xs text-on-surface-variant">{p.framework}</span>
            </label>
          ))}
        </fieldset>
        <div className="flex items-center gap-2">
          {onDelete && (
            <button type="button" onClick={onDelete} className="btn text-error">
              Delete
            </button>
          )}
          <button type="button" onClick={onClose} className="btn ml-auto">
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={!trimmed || taken || ids.size === 0}>
            Save
          </button>
        </div>
      </form>
    </dialog>
  );
}
