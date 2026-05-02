import { useParams } from "wouter";
import { AppLayout } from "@/components/app-layout";
import {
  useGetProject, getGetProjectQueryKey,
  useGetProjectStats, getGetProjectStatsQueryKey,
  useListTasks, getListTasksQueryKey,
  useListUsers, getListUsersQueryKey,
  useAssignTask, useApproveTask, useRejectTask,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Check, X, Tag } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const STATUS_COLORS_MAP: Record<string, string> = {
  pending: "#64748b", assigned: "#3B82F6", in_progress: "#8B5CF6",
  submitted: "#F59E0B", in_review: "#06B6D4", approved: "#10B981",
  rejected: "#EF4444", flagged: "#EC4899",
};

const TASK_STATUS_BADGE: Record<string, string> = {
  pending: "bg-slate-500/15 text-slate-400",
  assigned: "bg-blue-500/15 text-blue-400",
  in_progress: "bg-violet-500/15 text-violet-400",
  submitted: "bg-amber-500/15 text-amber-400",
  in_review: "bg-[#06B6D4]/15 text-[#06B6D4]",
  approved: "bg-emerald-500/15 text-emerald-400",
  rejected: "bg-red-500/15 text-red-400",
  flagged: "bg-pink-500/15 text-pink-400",
};

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const projectId = parseInt(id!);
  const qc = useQueryClient();
  const { toast } = useToast();
  const [rejectTaskId, setRejectTaskId] = useState<number | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [assignTaskId, setAssignTaskId] = useState<number | null>(null);
  const [annotatorId, setAnnotatorId] = useState("");
  const [taskStatusFilter, setTaskStatusFilter] = useState("all");

  const project = useGetProject(projectId, { query: { queryKey: getGetProjectQueryKey(projectId) } });
  const stats = useGetProjectStats(projectId, { query: { queryKey: getGetProjectStatsQueryKey(projectId) } });
  const tasks = useListTasks({ projectId }, { query: { queryKey: getListTasksQueryKey({ projectId }) } });
  const users = useListUsers({ role: "annotator" }, { query: { queryKey: getListUsersQueryKey({ role: "annotator" }) } });
  const assignTask = useAssignTask();
  const approveTask = useApproveTask();
  const rejectTask = useRejectTask();

  const p = project.data;
  const s = stats.data;

  const pieData = s ? [
    { name: "Approved", value: s.approved, fill: "#10B981" },
    { name: "Rejected", value: s.rejected, fill: "#EF4444" },
    { name: "In Review", value: s.inReview, fill: "#06B6D4" },
    { name: "Submitted", value: s.submitted, fill: "#F59E0B" },
    { name: "In Progress", value: s.inProgress, fill: "#8B5CF6" },
    { name: "Assigned", value: s.assigned, fill: "#3B82F6" },
    { name: "Pending", value: s.pending, fill: "#64748b" },
    { name: "Flagged", value: s.flagged, fill: "#EC4899" },
  ].filter((d) => d.value > 0) : [];

  const filteredTasks = (tasks.data?.tasks ?? []).filter((t) =>
    taskStatusFilter === "all" || t.status === taskStatusFilter
  );

  async function handleApprove(taskId: number) {
    await approveTask.mutateAsync({ id: taskId });
    qc.invalidateQueries({ queryKey: getListTasksQueryKey({ projectId }) });
    qc.invalidateQueries({ queryKey: getGetProjectStatsQueryKey(projectId) });
    toast({ title: "Task approved" });
  }

  async function handleReject() {
    if (!rejectTaskId) return;
    await rejectTask.mutateAsync({ id: rejectTaskId, data: { note: rejectNote } });
    qc.invalidateQueries({ queryKey: getListTasksQueryKey({ projectId }) });
    setRejectTaskId(null);
    setRejectNote("");
    toast({ title: "Task rejected" });
  }

  async function handleAssign() {
    if (!assignTaskId || !annotatorId) return;
    await assignTask.mutateAsync({ id: assignTaskId, data: { annotatorId: parseInt(annotatorId) } });
    qc.invalidateQueries({ queryKey: getListTasksQueryKey({ projectId }) });
    setAssignTaskId(null);
    setAnnotatorId("");
    toast({ title: "Task assigned" });
  }

  if (project.isLoading) return <AppLayout><div className="p-6 flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div></AppLayout>;

  return (
    <AppLayout
      title={p?.name ?? "Project"}
      breadcrumb={[{ label: "Projects", href: "/projects" }, { label: p?.name ?? "Project" }]}
    >
      <div className="p-6 space-y-5">
        {/* Project meta */}
        {p && (
          <div className="bg-[#13151C] border border-white/5 rounded-xl p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-slate-400">{p.clientName}</p>
                {p.description && <p className="text-xs text-slate-500 mt-1 max-w-lg">{p.description}</p>}
              </div>
              <div className="flex gap-2">
                <span className="text-[10px] px-2 py-1 rounded bg-blue-500/15 text-blue-400 font-semibold uppercase">{p.status.replace("_", " ")}</span>
                <span className="text-[10px] px-2 py-1 rounded bg-amber-500/15 text-amber-400 font-semibold uppercase">{p.priority}</span>
              </div>
            </div>
          </div>
        )}

        {/* Stats + Chart */}
        {s && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-[#13151C] border border-white/5 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-white mb-4">Task Breakdown</h3>
              <div className="grid grid-cols-4 gap-3">
                {[
                  { label: "Total", value: s.totalTasks, color: "text-white" },
                  { label: "Approved", value: s.approved, color: "text-emerald-400" },
                  { label: "In Review", value: s.inReview, color: "text-[#06B6D4]" },
                  { label: "Pending", value: s.pending, color: "text-slate-400" },
                  { label: "Assigned", value: s.assigned, color: "text-blue-400" },
                  { label: "In Progress", value: s.inProgress, color: "text-violet-400" },
                  { label: "Submitted", value: s.submitted, color: "text-amber-400" },
                  { label: "Rejected", value: s.rejected, color: "text-red-400" },
                ].map((stat) => (
                  <div key={stat.label} className="bg-[#0F1117] rounded-lg p-3">
                    <p className={cn("text-xl font-bold", stat.color)}>{stat.value}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">{stat.label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs text-slate-500">Overall Progress</span>
                  <span className="text-xs font-bold text-white">{s.progressPercent}%</span>
                </div>
                <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                  <div className="h-full bg-[#06B6D4] rounded-full" style={{ width: `${s.progressPercent}%` }} />
                </div>
                <div className="flex justify-between text-[10px] text-slate-600 mt-1.5">
                  <span>Approval rate: {s.approvalRate}%</span>
                  <span>{s.activeAnnotators} active annotators</span>
                </div>
              </div>
            </div>

            <div className="bg-[#13151C] border border-white/5 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-white mb-2">Distribution</h3>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value" paddingAngle={2}>
                    {pieData.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#1C1E26", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8, fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Label Classes */}
        {p && (p as any).labelClasses?.length > 0 && (
          <div className="bg-[#13151C] border border-white/5 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Tag className="w-4 h-4 text-slate-400" />
              <h3 className="text-sm font-semibold text-white">Label Taxonomy</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {(p as any).labelClasses.map((lc: any) => (
                <div key={lc.id} className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 text-xs text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: lc.color }} />
                  {lc.name}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tasks */}
        <div className="bg-[#13151C] border border-white/5 rounded-xl">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
            <h3 className="text-sm font-semibold text-white">Tasks ({tasks.data?.total ?? 0})</h3>
            <Select value={taskStatusFilter} onValueChange={setTaskStatusFilter}>
              <SelectTrigger className="bg-[#0F1117] border-white/10 text-slate-300 text-xs h-7 w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-[#1C1E26] border-white/10">
                <SelectItem value="all">All</SelectItem>
                {["pending", "assigned", "in_progress", "submitted", "in_review", "approved", "rejected", "flagged"].map((s) => (
                  <SelectItem key={s} value={s}>{s.replace("_", " ")}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="divide-y divide-white/5">
            {tasks.isLoading ? (
              <div className="py-8 flex items-center justify-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /></div>
            ) : filteredTasks.slice(0, 20).map((task) => (
              <div key={task.id} className="flex items-center gap-3 px-5 py-3 hover:bg-white/5 transition-colors">
                <div className="w-10 h-10 rounded-md overflow-hidden flex-shrink-0 bg-white/5">
                  <img src={task.imageUrl} alt="" className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-white">Task #{task.id}</p>
                  {task.assignedToName && <p className="text-[10px] text-slate-500">{task.assignedToName}</p>}
                  {task.rejectionNote && <p className="text-[10px] text-red-400 truncate">{task.rejectionNote}</p>}
                </div>
                <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-semibold", TASK_STATUS_BADGE[task.status])}>
                  {task.status.replace(/_/g, " ")}
                </span>
                <div className="flex items-center gap-1.5">
                  {task.status === "pending" && (
                    <Button size="sm" variant="ghost" onClick={() => setAssignTaskId(task.id)} className="text-xs text-blue-400 hover:text-blue-300 h-7 px-2">
                      Assign
                    </Button>
                  )}
                  {(task.status === "submitted" || task.status === "in_review") && (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => handleApprove(task.id)} className="text-emerald-400 hover:text-emerald-300 h-7 px-2">
                        <Check className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setRejectTaskId(task.id)} className="text-red-400 hover:text-red-300 h-7 px-2">
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Reject dialog */}
      <Dialog open={!!rejectTaskId} onOpenChange={() => setRejectTaskId(null)}>
        <DialogContent className="bg-[#13151C] border-white/10 text-white">
          <DialogHeader><DialogTitle>Reject Task #{rejectTaskId}</DialogTitle></DialogHeader>
          <Textarea value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} placeholder="Reason for rejection..." className="bg-[#0F1117] border-white/10 text-white resize-none" rows={3} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRejectTaskId(null)} className="text-slate-400">Cancel</Button>
            <Button onClick={handleReject} disabled={!rejectNote} className="bg-red-500 hover:bg-red-600 text-white">Reject</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Assign dialog */}
      <Dialog open={!!assignTaskId} onOpenChange={() => setAssignTaskId(null)}>
        <DialogContent className="bg-[#13151C] border-white/10 text-white">
          <DialogHeader><DialogTitle>Assign Task #{assignTaskId}</DialogTitle></DialogHeader>
          <Select value={annotatorId} onValueChange={setAnnotatorId}>
            <SelectTrigger className="bg-[#0F1117] border-white/10 text-white"><SelectValue placeholder="Select annotator" /></SelectTrigger>
            <SelectContent className="bg-[#1C1E26] border-white/10">
              {(users.data ?? []).map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAssignTaskId(null)} className="text-slate-400">Cancel</Button>
            <Button onClick={handleAssign} disabled={!annotatorId} className="bg-[#06B6D4] hover:bg-[#0891B2] text-[#0F1117] font-semibold">Assign</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
