import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import { NavLink } from "react-router-dom";
import type { Project } from "../../types";
import {
  LayoutDashboard,
  Network,
  Terminal,
  Settings,
  Menu,
  PanelLeftClose,
  RefreshCw,
  Server,
  FileText,
  HelpCircle,
  type LucideIcon,
} from "./icons";

const DOCS_URL = "https://github.com/Sri20112001/dev-manager#readme";
const SUPPORT_URL = "https://github.com/Sri20112001/dev-manager/issues";

interface SidebarProps {
  runningCount: number;
  running: Project[];
  open: boolean;
  onToggle: () => void;
  onRefresh: () => void;
}

const navItems: { to: string; end?: boolean; icon: LucideIcon; label: string }[] = [
  { to: "/", end: true, icon: LayoutDashboard, label: "Dashboard" },
  { to: "/project", icon: Network, label: "Projects" },
  { to: "/logs", icon: Terminal, label: "Logs" },
  { to: "/settings", icon: Settings, label: "Settings" },
];

function NavTooltip({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const [show, setShow] = useState(false);
  return (
    <div
      className="relative flex justify-center"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
    >
      {children}
      {show && (
        <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 z-50 pointer-events-none">
          <div className="bg-surface-container-highest text-on-surface text-[13px] font-body-sm px-3 py-1.5 rounded-lg border border-outline-variant shadow-lg whitespace-nowrap">
            {label}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Sidebar({
  runningCount,
  running,
  open,
  onToggle,
  onRefresh,
}: SidebarProps) {
  return (
    <nav
      className={`fixed left-0 top-9 bottom-0 flex flex-col z-40 bg-surface-container-low border-r border-outline-variant transition-all duration-300 ease-out ${
        open ? "w-60" : "w-16"
      }`}
    >
      {/* Header: toggle + logo + refresh + active indicator */}
      <div
        className={`flex flex-col border-b border-outline-variant/50 ${open ? "px-4 pt-4 pb-3" : "px-0 pt-3 pb-2 items-center"}`}
      >
        <div
          className={`flex items-center ${open ? "justify-between w-full" : "flex-col gap-3"}`}
        >
          <div
            className={`flex items-center ${open ? "gap-3" : "flex-col gap-3"}`}
          >
            <button
              onClick={onToggle}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-highest transition-all shrink-0"
              title={open ? "Collapse" : "Expand"}
            >
              {open ? <PanelLeftClose className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            {!open && (
              <button
                onClick={onRefresh}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-highest transition-all"
                title="Refresh"
              >
                <RefreshCw className="w-5 h-5" />
              </button>
            )}
          </div>
          {open && (
            <button
              onClick={onRefresh}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-highest transition-all"
              title="Refresh"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
          )}
        </div>

        {open && (
          <>
            <div className="flex items-center gap-2 mt-3 overflow-hidden">
              <div className="w-7 h-7 rounded-md bg-primary-container flex items-center justify-center text-on-primary-container shrink-0">
                <Server className="w-4 h-4" />
              </div>
              <div className="leading-tight">
                <p className="font-headline-md text-headline-md text-primary leading-none">
                  DevDock
                </p>
                <p className="text-[11px] text-on-surface-variant font-label-caps">
                  {runningCount} running
                </p>
              </div>
            </div>

            {running.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {running.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-tertiary-container/15 border border-tertiary/20"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-tertiary status-pulse shrink-0" />
                    <span className="text-[10px] font-label-caps text-tertiary">
                      {p.name}
                      {p.port ? `:${p.port}` : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Nav links */}
      <div
        className={`flex flex-col flex-1 ${open ? "p-2 gap-0.5" : "py-3 gap-1 items-center"}`}
      >
        {navItems.map((item) => {
          const link = (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center rounded-lg transition-all duration-200 group ${
                  open ? "gap-3 px-3 py-2.5" : "gap-0 w-9 h-9 justify-center"
                } ${
                  isActive
                    ? "bg-primary-container/20 text-primary"
                    : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className="relative shrink-0">
                    {isActive && (
                      <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-0.5 h-4 rounded-full bg-primary" />
                    )}
                    <item.icon className="w-5 h-5" />
                  </div>
                  {open && (
                    <span className="text-sm font-medium tracking-wide">
                      {item.label}
                    </span>
                  )}
                  {open && isActive && (
                    <span className="ml-auto w-1.5 h-1.5 rounded-full bg-primary" />
                  )}
                </>
              )}
            </NavLink>
          );

          if (!open) {
            return (
              <NavTooltip key={item.to} label={item.label}>
                {link}
              </NavTooltip>
            );
          }
          return link;
        })}
      </div>

      {/* Bottom section */}
      {open && (
        <div className="p-3 border-t border-outline-variant/50">
          <div className="flex flex-col gap-0.5">
            <button
              type="button"
              onClick={() => invoke("open_url", { url: DOCS_URL })}
              title="Opens in your browser"
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all"
            >
              <FileText className="w-[18px] h-[18px] shrink-0" />
              <span className="text-xs font-medium">Documentation</span>
            </button>
            <button
              type="button"
              onClick={() => invoke("open_url", { url: SUPPORT_URL })}
              title="Opens in your browser"
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-all"
            >
              <HelpCircle className="w-[18px] h-[18px] shrink-0" />
              <span className="text-xs font-medium">Support</span>
            </button>
          </div>
        </div>
      )}

      {/* Collapsed running badge */}
      {!open && (
        <div className="flex justify-center pb-4">
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[11px] font-bold font-label-caps text-on-surface-variant border border-outline-variant/50"
            title={`${runningCount} running`}
          >
            {runningCount}
          </div>
        </div>
      )}
    </nav>
  );
}
