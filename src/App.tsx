import { useState, useEffect } from "react";
import { Routes, Route, useNavigate } from "react-router-dom";
import { ProjectsProvider, useProjects } from "./context/ProjectsContext";
import { ThemeProvider, useTheme } from "./context/ThemeContext";
import { ToastProvider } from "./components/Toast";
import TitleBar from "./components/TitleBar";
import Sidebar from "./components/Sidebar";
import Home from "./pages/Home";
import Dashboard from "./pages/Dashboard";
import ProjectDetail from "./pages/ProjectDetail";
import Logs from "./pages/Logs";
import Settings from "./pages/Settings";

function Shell() {
  const { projects, loadProjects } = useProjects();
  const { toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const running = projects.filter((p) => p.status === "running");
  const margin = sidebarOpen ? "ml-60" : "ml-16";

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey && e.shiftKey)) return;
      const key = e.key.toLowerCase();
      if (key === "r") {
        e.preventDefault();
        loadProjects();
      } else if (key === "1") {
        e.preventDefault();
        navigate("/");
      } else if (key === "2") {
        e.preventDefault();
        navigate("/logs");
      } else if (key === "3") {
        e.preventDefault();
        navigate("/settings");
      } else if (key === "t") {
        e.preventDefault();
        toggleTheme();
      } else if (key === "b") {
        e.preventDefault();
        setSidebarOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [loadProjects, navigate, toggleTheme]);

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      <TitleBar />
      <Sidebar
        runningCount={running.length}
        running={running}
        open={sidebarOpen}
        onToggle={() => setSidebarOpen(!sidebarOpen)}
        onRefresh={loadProjects}
      />
      <main className={`${margin} flex-1 flex flex-col gap-lg px-lg pb-lg pt-9 transition-all duration-200`}>
<Routes>
          <Route path="/" element={<Home />} />
          <Route path="/project" element={<Dashboard />} />
          <Route path="/project/:name" element={<ProjectDetail />} />
          <Route path="/logs" element={<Logs />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ProjectsProvider>
        <ToastProvider>
          <Shell />
        </ToastProvider>
      </ProjectsProvider>
    </ThemeProvider>
  );
}
