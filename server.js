import express from "express";
import { spawn } from "child_process";
import { readFileSync, readdirSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { createServer } from "http";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECTS_DIR = join(__dirname, "..");
const PORT = 3456;

const app = express();
app.use(express.json());
app.use(express.static(join(__dirname, "public")));

const runningProcesses = new Map();

function scanProjects() {
  const projects = [];
  const entries = readdirSync(PROJECTS_DIR, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "dev-manager") continue;

    const dirPath = join(PROJECTS_DIR, entry.name);
    const pkgPath = join(dirPath, "package.json");

    if (existsSync(pkgPath)) {
      addProject(projects, entry.name, dirPath, pkgPath);
    } else {
      const subEntries = readdirSync(dirPath, { withFileTypes: true });
      for (const sub of subEntries) {
        if (!sub.isDirectory() || sub.name.startsWith(".") || sub.name === "node_modules") continue;
        const subPkgPath = join(dirPath, sub.name, "package.json");
        if (existsSync(subPkgPath)) {
          addProject(projects, `${entry.name}/${sub.name}`, join(dirPath, sub.name), subPkgPath);
        }
      }
    }
  }
  return projects;
}

function addProject(projects, name, path, pkgPath) {
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, "utf-8"));
    const scripts = pkg.scripts || {};
    const devScript = scripts.dev || scripts.start || scripts["dev:client"] || null;
    if (devScript) {
      projects.push({
        name,
        path,
        devScript,
        port: detectPort(devScript, pkg.name),
        framework: detectFramework(pkg),
        status: "stopped",
        pid: null,
      });
    }
  } catch {}
}

function detectPort(script, name) {
  const portMatch = script.match(/--port\s*(\d+)/);
  if (portMatch) return parseInt(portMatch[1]);
  const knownPorts = {
    "manhwa-client": 5173,
    "manhwa-server": 5000,
    "manhwa-analytics": 5174,
    "manhwa-desktop": 5175,
  };
  return knownPorts[name] || null;
}

function detectFramework(pkg) {
  const deps = { ...pkg.dependencies, ...pkg.devDependencies } || {};
  if (deps.next) return "Next.js";
  if (deps.vite) return "Vite";
  if (deps["react-scripts"]) return "CRA";
  return "React";
}

app.get("/api/projects", (req, res) => {
  const projects = scanProjects();
  for (const p of projects) {
    const proc = runningProcesses.get(p.name);
    if (proc) {
      p.status = "running";
      p.pid = proc.pid;
    }
  }
  res.json(projects);
});

app.post("/api/projects/:name/start", async (req, res) => {
  const { name } = req.params;
  if (runningProcesses.has(name)) {
    return res.json({ success: true, message: "Already running" });
  }

  const projects = scanProjects();
  const project = projects.find((p) => p.name === name);
  if (!project) return res.status(404).json({ error: "Project not found" });

  const npmCmd = project.devScript === "npm start" || project.devScript === "start" ? "start" : "run";
  const scriptArg = npmCmd === "run" ? project.devScript.replace("npm run ", "") : null;
  const args = scriptArg ? ["/c", "npm", "run", scriptArg] : ["/c", "npm", "start"];

  const proc = spawn("cmd", args, {
    cwd: project.path,
    stdio: ["ignore", "pipe", "pipe"],
    shell: true,
    windowsHide: true,
  });

  runningProcesses.set(name, { process: proc, port: project.port, startTime: Date.now() });

  proc.stdout.on("data", (data) => {
    const log = data.toString();
    const portMatch = log.match(/localhost:(\d+)/);
    if (portMatch) {
      runningProcesses.get(name).port = parseInt(portMatch[1]);
    }
  });

  proc.on("exit", () => {
    runningProcesses.delete(name);
  });

  res.json({ success: true, message: `${name} started` });
});

app.post("/api/projects/:name/stop", (req, res) => {
  const { name } = req.params;
  const proc = runningProcesses.get(name);
  if (!proc) return res.status(404).json({ error: "Not running" });

  try {
    process.kill(proc.process.pid, "SIGTERM");
    setTimeout(() => {
      try { process.kill(proc.process.pid, "SIGKILL"); } catch {}
    }, 3000);
  } catch {}
  runningProcesses.delete(name);
  res.json({ success: true, message: `${name} stopped` });
});

app.get("/api/projects/:name/logs", (req, res) => {
  const { name } = req.params;
  const proc = runningProcesses.get(name);
  if (!proc) return res.json({ logs: [] });
  res.json({ logs: proc.logs.slice(-100) });
});

app.get("/api/status", (req, res) => {
  const running = [];
  for (const [name, proc] of runningProcesses) {
    running.push({
      name,
      port: proc.port,
      pid: proc.process.pid,
      uptime: Date.now() - proc.startTime,
    });
  }
  res.json({ running });
});

app.listen(PORT, () => {
  console.log(`Dev Manager running at http://localhost:${PORT}`);
});
