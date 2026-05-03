import { useEffect, useState, useCallback } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useListProjects, useListTasks } from "@workspace/api-client-react";
import {
  LayoutDashboard, FolderOpen, Users, Building2, Download,
  ListTodo, Search, ChevronRight, Zap, Settings, Shield,
  Webhook, ArrowRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Command {
  id: string;
  label: string;
  sublabel?: string;
  icon: React.ReactNode;
  action: () => void;
  group: string;
  keywords?: string;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [, setLocation] = useLocation();
  const { user } = useAuth();

  const projects = useListProjects({}, { query: { queryKey: ["cmd-projects"], enabled: open && user?.role === "admin" } });
  const tasks = useListTasks({ limit: 20, status: "submitted" as any }, { query: { queryKey: ["cmd-tasks"], enabled: open && user?.role === "admin" } });

  const navigate = useCallback((path: string) => {
    setLocation(path);
    onClose();
  }, [setLocation, onClose]);

  const adminPages: Command[] = [
    { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard className="w-4 h-4" />, action: () => navigate("/"), group: "Pages", keywords: "home overview" },
    { id: "projects", label: "Projects", icon: <FolderOpen className="w-4 h-4" />, action: () => navigate("/projects"), group: "Pages", keywords: "project list" },
    { id: "tasks", label: "Tasks", icon: <ListTodo className="w-4 h-4" />, action: () => navigate("/tasks"), group: "Pages", keywords: "queue annotation" },
    { id: "clients", label: "Clients", icon: <Building2 className="w-4 h-4" />, action: () => navigate("/clients"), group: "Pages", keywords: "customer company" },
    { id: "workforce", label: "Workforce", icon: <Users className="w-4 h-4" />, action: () => navigate("/workforce"), group: "Pages", keywords: "annotators team" },
    { id: "exports", label: "Exports", icon: <Download className="w-4 h-4" />, action: () => navigate("/exports"), group: "Pages", keywords: "download dataset" },
    { id: "audit", label: "Audit Log", icon: <Shield className="w-4 h-4" />, action: () => navigate("/audit"), group: "Pages", keywords: "history log security" },
    { id: "webhooks", label: "Webhooks", icon: <Webhook className="w-4 h-4" />, action: () => navigate("/webhooks"), group: "Pages", keywords: "integrations api" },
    { id: "settings", label: "Platform Settings", icon: <Settings className="w-4 h-4" />, action: () => navigate("/settings"), group: "Pages", keywords: "branding logo color" },
  ];

  const projectCommands: Command[] = (projects.data ?? []).slice(0, 6).map((p) => ({
    id: `project-${p.id}`,
    label: p.name,
    sublabel: `${p.status} · ${p.priority} priority`,
    icon: <FolderOpen className="w-4 h-4" />,
    action: () => navigate(`/projects/${p.id}`),
    group: "Recent Projects",
    keywords: p.name.toLowerCase(),
  }));

  const taskCommands: Command[] = (tasks.data?.tasks ?? []).slice(0, 5).map((t) => ({
    id: `task-${t.id}`,
    label: `Task #${t.id}`,
    sublabel: t.projectName ?? "Unknown project",
    icon: <ListTodo className="w-4 h-4" />,
    action: () => navigate(`/tasks`),
    group: "Tasks for Review",
    keywords: `task ${t.id}`,
  }));

  const allCommands = user?.role === "admin"
    ? [...adminPages, ...projectCommands, ...taskCommands]
    : [];

  const filtered = query.trim()
    ? allCommands.filter((c) =>
        c.label.toLowerCase().includes(query.toLowerCase()) ||
        c.sublabel?.toLowerCase().includes(query.toLowerCase()) ||
        c.keywords?.toLowerCase().includes(query.toLowerCase())
      )
    : allCommands;

  const groups = filtered.reduce<Record<string, Command[]>>((acc, cmd) => {
    if (!acc[cmd.group]) acc[cmd.group] = [];
    acc[cmd.group].push(cmd);
    return acc;
  }, {});

  const flatFiltered = Object.values(groups).flat();

  useEffect(() => { setSelected(0); }, [query]);
  useEffect(() => { if (!open) { setQuery(""); setSelected(0); } }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowDown") { e.preventDefault(); setSelected((s) => Math.min(s + 1, flatFiltered.length - 1)); }
      if (e.key === "ArrowUp") { e.preventDefault(); setSelected((s) => Math.max(s - 1, 0)); }
      if (e.key === "Enter" && flatFiltered[selected]) { flatFiltered[selected].action(); }
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, flatFiltered, selected, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh]">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-[#09071A]/80 backdrop-blur-sm" onClick={onClose} />

      {/* Palette */}
      <div className="relative w-full max-w-xl mx-4 bg-[#120E22] border border-[#7C3AED]/25 rounded-2xl shadow-2xl shadow-[#7C3AED]/20 overflow-hidden">
        {/* Search bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#7C3AED]/10">
          <Search className="w-4 h-4 text-[#7C3AED]/60 flex-shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, projects, tasks…"
            className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 outline-none"
          />
          <kbd className="text-[10px] text-slate-600 bg-[#1C1730] px-1.5 py-0.5 rounded border border-[#7C3AED]/10">ESC</kbd>
        </div>

        {/* Results */}
        <div className="max-h-80 overflow-y-auto py-2">
          {flatFiltered.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">No results for "{query}"</div>
          ) : (
            Object.entries(groups).map(([group, cmds]) => (
              <div key={group}>
                <p className="px-4 py-1.5 text-[10px] font-semibold text-slate-600 uppercase tracking-wider">{group}</p>
                {cmds.map((cmd) => {
                  const idx = flatFiltered.indexOf(cmd);
                  return (
                    <button
                      key={cmd.id}
                      onClick={cmd.action}
                      onMouseEnter={() => setSelected(idx)}
                      className={cn(
                        "w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors",
                        selected === idx ? "bg-[#7C3AED]/15 text-white" : "text-slate-400 hover:bg-[#7C3AED]/8"
                      )}
                    >
                      <span className={cn("flex-shrink-0", selected === idx ? "text-[#A78BFA]" : "text-slate-500")}>
                        {cmd.icon}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="text-sm block">{cmd.label}</span>
                        {cmd.sublabel && <span className="text-[11px] text-slate-500 truncate block">{cmd.sublabel}</span>}
                      </span>
                      {selected === idx && <ArrowRight className="w-3.5 h-3.5 text-[#7C3AED]/60 flex-shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-[#7C3AED]/10 flex items-center gap-4 text-[10px] text-slate-600">
          <span className="flex items-center gap-1"><kbd className="bg-[#1C1730] px-1 py-0.5 rounded border border-[#7C3AED]/10">↑↓</kbd> navigate</span>
          <span className="flex items-center gap-1"><kbd className="bg-[#1C1730] px-1 py-0.5 rounded border border-[#7C3AED]/10">↵</kbd> open</span>
          <span className="flex items-center gap-1"><kbd className="bg-[#1C1730] px-1 py-0.5 rounded border border-[#7C3AED]/10">⌘K</kbd> toggle</span>
          <span className="ml-auto flex items-center gap-1 text-[#7C3AED]/40"><Zap className="w-3 h-3" /> AnnotateIQ</span>
        </div>
      </div>
    </div>
  );
}
