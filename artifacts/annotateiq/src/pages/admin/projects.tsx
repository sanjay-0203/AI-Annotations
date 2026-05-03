import { useState } from "react";
import { Link } from "wouter";
import { AppLayout } from "@/components/app-layout";
import {
  useListProjects, getListProjectsQueryKey,
  useListClients, getListClientsQueryKey,
  useCreateProject,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Search, Loader2, ChevronRight, Calendar, FolderOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-slate-500/15 text-slate-400 border-slate-500/20",
  in_progress: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  in_review: "bg-amber-500/15 text-amber-400 border-amber-500/20",
  completed: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
  on_hold: "bg-red-500/15 text-red-400 border-red-500/20",
};

const PRIORITY_COLORS: Record<string, string> = {
  low: "bg-slate-500/15 text-slate-400",
  medium: "bg-blue-500/15 text-blue-400",
  high: "bg-amber-500/15 text-amber-400",
  critical: "bg-red-500/15 text-red-400",
};

const SLA_COLORS: Record<string, string> = {
  on_track: "text-emerald-400",
  at_risk: "text-amber-400",
  overdue: "text-red-400",
};

export default function ProjectsPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", clientId: "", priority: "medium", deadline: "", guidelines: "" });
  const qc = useQueryClient();
  const { toast } = useToast();

  const projects = useListProjects({ search, status: statusFilter !== "all" ? (statusFilter as any) : undefined }, { query: { queryKey: getListProjectsQueryKey({ search, status: statusFilter !== "all" ? (statusFilter as any) : undefined }) } });
  const clients = useListClients({ query: { queryKey: getListClientsQueryKey() } });
  const createProject = useCreateProject();

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createProject.mutateAsync({
        data: {
          name: form.name,
          description: form.description,
          clientId: parseInt(form.clientId),
          priority: form.priority as any,
          deadline: form.deadline || undefined,
          guidelines: form.guidelines || undefined,
        },
      });
      await qc.invalidateQueries({ queryKey: getListProjectsQueryKey() });
      setShowCreate(false);
      setForm({ name: "", description: "", clientId: "", priority: "medium", deadline: "", guidelines: "" });
      toast({ title: "Project created" });
    } catch {
      toast({ title: "Failed to create project", variant: "destructive" });
    }
  }

  const filtered = (projects.data ?? []).filter((p) =>
    !search || p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AppLayout title="Projects">
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
              <Input
                placeholder="Search projects..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 bg-[#120E22] border-[#7C3AED]/15 text-white text-sm h-8 w-56 placeholder:text-slate-600"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="bg-[#120E22] border-[#7C3AED]/15 text-slate-300 text-sm h-8 w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#1C1730] border-[#7C3AED]/20">
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="in_review">In Review</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="on_hold">On Hold</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button onClick={() => setShowCreate(true)} size="sm" className="bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold rounded-xl">
            <Plus className="w-3.5 h-3.5 mr-1.5" /> New Project
          </Button>
        </div>

        {projects.isLoading ? (
          <div className="flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-slate-500">
            <FolderOpen className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No projects found</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((p) => (
              <Link key={p.id} href={`/projects/${p.id}`}>
                <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl p-4 hover:border-[#7C3AED]/30 hover:bg-[#1C1730]/60 transition-all cursor-pointer group">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white truncate group-hover:text-[#A78BFA] transition-colors">{p.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{p.clientName}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-[#A78BFA] flex-shrink-0 ml-2 transition-colors" />
                  </div>

                  <div className="flex items-center gap-2 mb-3 flex-wrap">
                    <span className={cn("text-[10px] px-1.5 py-0.5 rounded-lg border font-semibold uppercase tracking-wide", STATUS_COLORS[p.status])}>
                      {p.status.replace("_", " ")}
                    </span>
                    <span className={cn("text-[10px] px-1.5 py-0.5 rounded-lg font-semibold uppercase tracking-wide", PRIORITY_COLORS[p.priority])}>
                      {p.priority}
                    </span>
                    <span className={cn("text-[10px] font-semibold ml-auto", SLA_COLORS[p.slaStatus])}>
                      {p.slaStatus.replace("_", " ")}
                    </span>
                  </div>

                  <div className="mb-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] text-slate-500">{p.approvedTasks}/{p.totalTasks} approved</span>
                      <span className="text-[10px] font-semibold text-white">{p.progressPercent}%</span>
                    </div>
                    <div className="h-1.5 bg-[#7C3AED]/10 rounded-full overflow-hidden">
                      <div
                        className={cn("h-full rounded-full transition-all", p.slaStatus === "overdue" ? "bg-red-500" : p.slaStatus === "at_risk" ? "bg-amber-500" : "bg-gradient-to-r from-[#7C3AED] to-[#A78BFA]")}
                        style={{ width: `${p.progressPercent}%` }}
                      />
                    </div>
                  </div>

                  {p.deadline && (
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                      <Calendar className="w-3 h-3" />
                      Due {new Date(p.deadline).toLocaleDateString()}
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="bg-[#120E22] border-[#7C3AED]/20 text-white max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-white">Create Project</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4 mt-2">
            <div>
              <Label className="text-xs text-slate-400 font-medium">Project Name *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className="bg-[#1C1730] border-[#7C3AED]/20 text-white mt-1" />
            </div>
            <div>
              <Label className="text-xs text-slate-400 font-medium">Client *</Label>
              <Select value={form.clientId} onValueChange={(v) => setForm({ ...form, clientId: v })}>
                <SelectTrigger className="bg-[#1C1730] border-[#7C3AED]/20 text-white mt-1">
                  <SelectValue placeholder="Select client" />
                </SelectTrigger>
                <SelectContent className="bg-[#1C1730] border-[#7C3AED]/20">
                  {(clients.data ?? []).map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.company}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-slate-400 font-medium">Priority</Label>
                <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                  <SelectTrigger className="bg-[#1C1730] border-[#7C3AED]/20 text-white mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#1C1730] border-[#7C3AED]/20">
                    {["low", "medium", "high", "critical"].map((p) => (
                      <SelectItem key={p} value={p}>{p}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-slate-400 font-medium">Deadline</Label>
                <Input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className="bg-[#1C1730] border-[#7C3AED]/20 text-white mt-1" />
              </div>
            </div>
            <div>
              <Label className="text-xs text-slate-400 font-medium">Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="bg-[#1C1730] border-[#7C3AED]/20 text-white mt-1 resize-none" rows={2} />
            </div>
            <div>
              <Label className="text-xs text-slate-400 font-medium">Annotation Guidelines</Label>
              <Textarea value={form.guidelines} onChange={(e) => setForm({ ...form, guidelines: e.target.value })} className="bg-[#1C1730] border-[#7C3AED]/20 text-white mt-1 resize-none" rows={3} />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setShowCreate(false)} className="text-slate-400">Cancel</Button>
              <Button type="submit" disabled={createProject.isPending} className="bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold rounded-xl">
                {createProject.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create Project"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
