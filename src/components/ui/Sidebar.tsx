import { useMemo, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import { useProjects } from "../../context/ProjectsContext";
import { useWorkspaces } from "../../context/WorkspacesContext";
import { buildCovers, type Cover } from "../../utils/workspaces";
import WorkspaceDialog from "../project/WorkspaceDialog";
import { useToast } from "./Toast";
import { LayoutDashboard, Folder, Terminal, Settings, Plus, FileText, HelpCircle } from "./icons";

const DOCS_URL = "https://github.com/Sri20112001/dev-manager#readme";
const SUPPORT_URL = "https://github.com/Sri20112001/dev-manager/issues";

const NAV = [
  { to: "/", end: true, icon: LayoutDashboard, label: "Home" },
  { to: "/project", icon: Folder, label: "Projects" },
  { to: "/logs", icon: Terminal, label: "Logs" },
  { to: "/settings", icon: Settings, label: "Settings" },
];

const GRADIENTS = [
  ["#2F7F99", "#17394A"],
  ["#B4583B", "#3A1F2A"],
  ["#5563B8", "#232A55"],
  ["#2E7D5B", "#14352B"],
  ["#8A4F9E", "#2F1D3E"],
];

/** A cover keeps its colour however the list around it changes. */
function gradientFor(cover: Cover) {
  if (cover.kind === "all") return ["#2E6FBF", "#1B2F55"];
  let hash = 0;
  for (const char of cover.name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return GRADIENTS[hash % GRADIENTS.length];
}

function CoverTile({ cover, active }: { cover: Cover; active: boolean }) {
  const [from, to] = gradientFor(cover);
  const running = cover.services.filter((p) => p.status === "running").length;
  return (
    <Link
      to={cover.key ? `/project?ws=${encodeURIComponent(cover.key)}` : "/project"}
      aria-current={active ? "page" : undefined}
      title={`${cover.name}: ${running} of ${cover.services.length} running`}
      className={`relative block shrink-0 overflow-hidden rounded-xl text-white ${
        cover.kind === "all" ? "h-24" : "h-14"
      } ${active ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : ""}`}
      style={{ background: `linear-gradient(160deg, ${from}, ${to})` }}
    >
      <svg viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 w-full h-full">
        <path d="M0 70C40 30 70 80 110 62S170 40 200 55V100H0Z" fill="#101a30" opacity=".55" />
      </svg>
      <span className="absolute left-2.5 bottom-2 right-9 truncate text-[13px] font-semibold">{cover.name}</span>
      <span className="absolute right-2.5 bottom-2 text-[11px]">{cover.services.length}</span>
    </Link>
  );
}

export default function Sidebar({ collapsed }: { collapsed: boolean }) {
  const { projects } = useProjects();
  const { workspaces, save } = useWorkspaces();
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);

  const covers = useMemo(() => buildCovers(projects, workspaces), [projects, workspaces]);
  const activeKey =
    location.pathname === "/project" ? new URLSearchParams(location.search).get("ws") ?? "" : null;

  return (
    <aside
      className="fixed left-0 top-9 bottom-0 z-40 flex flex-col gap-2 px-2 py-2 w-[var(--sidebar-width)] bg-background"
    >
      <nav aria-label="Main" className={`flex ${collapsed ? "flex-col items-center gap-1" : "justify-between"}`}>
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            aria-label={item.label}
            title={item.label}
            className={({ isActive }) =>
              `flex items-center justify-center w-9 h-9 rounded-[9px] transition-colors ${
                isActive ? "bg-primary/15 text-primary" : "text-on-surface-variant hover:bg-surface-container"
              }`
            }
          >
            <item.icon className="w-4 h-4" />
          </NavLink>
        ))}
      </nav>

      {!collapsed && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-1.5 p-1">
          {covers.map((cover) => (
            <CoverTile key={cover.key} cover={cover} active={cover.key === activeKey} />
          ))}
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex items-center justify-center gap-1.5 h-9 shrink-0 rounded-[10px] border border-dashed border-outline-variant text-[13px] text-on-surface-variant hover:text-on-surface hover:border-outline"
          >
            <Plus className="w-3.5 h-3.5" />
            Add workspace
          </button>
        </div>
      )}

      <div className={`mt-auto flex ${collapsed ? "flex-col items-center" : "justify-center"} gap-1`}>
        <button type="button" className="icon-btn" aria-label="Documentation" title="Documentation (opens in your browser)" onClick={() => invoke("open_url", { url: DOCS_URL })}>
          <FileText className="w-4 h-4" />
        </button>
        <button type="button" className="icon-btn" aria-label="Support" title="Support (opens in your browser)" onClick={() => invoke("open_url", { url: SUPPORT_URL })}>
          <HelpCircle className="w-4 h-4" />
        </button>
      </div>

      {adding && (
        <WorkspaceDialog
          editing={null}
          initialIds={[]}
          projects={projects.filter((p) => p.kind === "service")}
          takenNames={Object.keys(workspaces)}
          onClose={() => setAdding(false)}
          onSave={async (name, ids) => {
            try {
              await save(name, ids);
              setAdding(false);
              navigate(`/project?ws=${encodeURIComponent(`ws:${name}`)}`);
            } catch (e) {
              toast("error", `Couldn't save the workspace: ${e}`);
            }
          }}
        />
      )}
    </aside>
  );
}
