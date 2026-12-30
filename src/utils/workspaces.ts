import type { Project } from "../types";

export interface Cover {
  /** Value of the `ws` query parameter; empty for all projects. */
  key: string;
  name: string;
  kind: "all" | "monorepo" | "group" | "custom";
  /** Services shown under this cover. */
  services: Project[];
  /** The monorepo's own project id, for its detail page. */
  projectId?: string;
}

export function buildCovers(projects: Project[], custom: Record<string, string[]>): Cover[] {
  const services = projects.filter((p) => p.kind === "service");
  const byId = new Map(projects.map((p) => [p.id, p]));

  /** True when the project or a workspace above it is in `ids`. */
  const within = (project: Project, ids: Set<string>) => {
    for (let p: Project | undefined = project; p; p = p.parent_id ? byId.get(p.parent_id) : undefined) {
      if (ids.has(p.id)) return true;
    }
    return false;
  };

  const covers: Cover[] = [{ key: "", name: "All projects", kind: "all", services }];

  for (const root of projects) {
    if (root.kind !== "workspace" || (root.parent_id && byId.has(root.parent_id))) continue;
    const ids = new Set([root.id]);
    covers.push({
      key: `mono:${root.id}`,
      name: root.name,
      kind: "monorepo",
      projectId: root.id,
      services: services.filter((p) => within(p, ids)),
    });
  }

  const groups = [...new Set(services.map((p) => p.group))].sort((a, b) => a.localeCompare(b));
  if (groups.length > 1) {
    for (const group of groups) {
      covers.push({
        key: `group:${group}`,
        name: group,
        kind: "group",
        services: services.filter((p) => p.group === group),
      });
    }
  }

  for (const name of Object.keys(custom).sort((a, b) => a.localeCompare(b))) {
    const ids = new Set(custom[name]);
    covers.push({ key: `ws:${name}`, name, kind: "custom", services: services.filter((p) => within(p, ids)) });
  }

  return covers;
}
