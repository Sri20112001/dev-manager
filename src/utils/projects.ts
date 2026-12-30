import type { Project } from "../types";

/** Count the services inside a workspace, at any depth. */
export function countServices(workspace: Project, byId: Map<string, Project>) {
  let running = 0;
  let total = 0;
  for (const id of workspace.children ?? []) {
    const child = byId.get(id);
    if (!child) continue;
    if (child.kind === "workspace") {
      const nested = countServices(child, byId);
      running += nested.running;
      total += nested.total;
    } else {
      total += 1;
      if (child.status === "running") running += 1;
    }
  }
  return { running, total };
}
