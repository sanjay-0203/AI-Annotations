import { useState } from "react";
import { AppLayout } from "@/components/app-layout";
import {
  useListTasks, getListTasksQueryKey,
  useListProjects, getListProjectsQueryKey,
  useListUsers, getListUsersQueryKey,
  useAssignTask, useApproveTask, useRejectTask,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Check, X, ListTodo } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const STATUS_BADGE: Record<string, string> = {
  pending: "bg-slate-500/15 text-slate-400",
  assigned: "bg-blue-500/15 text-blue-400",
  in_progress: "bg-violet-500/15 text-violet-400",
  submitted: "bg-amber-500/15 text-amber-400",
  in_review: "bg-[#7C3AED]/15 text-[#A78BFA]",
  approved: "bg-emerald-500/15 text-emerald-400",
  rejected: "bg-red-500/15 text-red-400",
  flagged: "bg-pink-500/15 text-pink-400",
};

export default function TasksPage() {
  const [projectId, setProjectId] = useState("");
  const [status, setStatus] = useState("all");
  const [rejectTaskId, setRejectTaskId] = useState<number | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [assignTaskId, setAssignTaskId] = useState<number | null>(null);
  const [annotatorId, setAnnotatorId] = useState("");
  const qc = useQueryClient();
  const { toast } = useToast();

  const queryParams = {
    ...(projectId && projectId !== "_all" ? { projectId: parseInt(projectId) } : {}),
    ...(status !== "all" ? { status: status as any } : {}),
    limit: 50,
  };
  const tasks = useListTasks(queryParams, { query: { queryKey: getListTasksQueryKey(queryParams) } });
  const projects = useListProjects({}, { query: { queryKey: getListProjectsQueryKey({}) } });
  const users = useListUsers({ role: "annotator" }, { query: { queryKey: getListUsersQueryKey({ role: "annotator" }) } });
  const assignTask = useAssignTask();
  const approveTask = useApproveTask();
  const rejectTask = useRejectTask();

  async function handleApprove(taskId: number) {
    await approveTask.mutateAsync({ id: taskId });
    qc.invalidateQueries({ queryKey: getListTasksQueryKey(queryParams) });
    toast({ title: "Task approved" });
  }

  async function handleReject() {
    if (!rejectTaskId) return;
    await rejectTask.mutateAsync({ id: rejectTaskId, data: { note: rejectNote } });
    qc.invalidateQueries({ queryKey: getListTasksQueryKey(queryParams) });
    setRejectTaskId(null);
    setRejectNote("");
    toast({ title: "Task rejected" });
  }

  async function handleAssign() {
    if (!assignTaskId || !annotatorId) return;
    await assignTask.mutateAsync({ id: assignTaskId, data: { annotatorId: parseInt(annotatorId) } });
    qc.invalidateQueries({ queryKey: getListTasksQueryKey(queryParams) });
    setAssignTaskId(null);
    setAnnotatorId("");
    toast({ title: "Task assigned" });
  }

  return (
    <AppLayout title="Tasks">
      <div className="p-6">
        <div className="flex items-center gap-3 mb-6">
          <Select value={projectId} onValueChange={setProjectId}>
            <SelectTrigger className="bg-[#120E22] border-[#7C3AED]/15 text-slate-300 text-sm h-8 w-48">
              <SelectValue placeholder="All Projects" />
            </SelectTrigger>
            <SelectContent className="bg-[#1C1730] border-[#7C3AED]/20">
              <SelectItem value="_all">All Projects</SelectItem>
              {(projects.data ?? []).map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="bg-[#120E22] border-[#7C3AED]/15 text-slate-300 text-sm h-8 w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-[#1C1730] border-[#7C3AED]/20">
              <SelectItem value="all">All Status</SelectItem>
              {["pending", "assigned", "in_progress", "submitted", "in_review", "approved", "rejected", "flagged"].map((s) => (
                <SelectItem key={s} value={s}>{s.replace(/_/g, " ")}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-xs text-slate-500 ml-auto">{tasks.data?.total ?? 0} tasks</span>
        </div>

        {tasks.isLoading ? (
          <div className="flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>
        ) : (tasks.data?.tasks ?? []).length === 0 ? (
          <div className="text-center py-16 text-slate-500">
            <ListTodo className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No tasks found</p>
          </div>
        ) : (
          <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl divide-y divide-[#7C3AED]/8">
            <div className="grid grid-cols-12 gap-3 px-5 py-2.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
              <div className="col-span-1">ID</div>
              <div className="col-span-1">Preview</div>
              <div className="col-span-3">Project</div>
              <div className="col-span-2">Assignee</div>
              <div className="col-span-2">Status</div>
              <div className="col-span-3">Actions</div>
            </div>
            {(tasks.data?.tasks ?? []).map((task) => (
              <div key={task.id} className="grid grid-cols-12 gap-3 items-center px-5 py-3 hover:bg-[#7C3AED]/5 transition-colors">
                <div className="col-span-1">
                  <p className="text-xs text-slate-500">#{task.id}</p>
                </div>
                <div className="col-span-1">
                  <div className="w-10 h-8 rounded-lg overflow-hidden bg-[#7C3AED]/10">
                    <img src={task.imageUrl} alt="" className="w-full h-full object-cover" />
                  </div>
                </div>
                <div className="col-span-3 min-w-0">
                  <p className="text-xs font-medium text-white truncate">{task.projectName}</p>
                  {task.rejectionNote && <p className="text-[10px] text-red-400 truncate">{task.rejectionNote}</p>}
                  {task.flagReason && <p className="text-[10px] text-pink-400">Flagged: {task.flagReason}</p>}
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-slate-400">{task.assignedToName ?? "—"}</p>
                </div>
                <div className="col-span-2">
                  <span className={cn("text-[10px] px-1.5 py-0.5 rounded-lg font-semibold", STATUS_BADGE[task.status])}>
                    {task.status.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="col-span-3 flex items-center gap-1.5">
                  {task.status === "pending" && (
                    <Button size="sm" variant="ghost" onClick={() => setAssignTaskId(task.id)} className="text-xs text-blue-400 hover:text-blue-300 h-7 px-2">Assign</Button>
                  )}
                  {(task.status === "submitted" || task.status === "in_review") && (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => handleApprove(task.id)} className="text-emerald-400 hover:text-emerald-300 h-7 px-2"><Check className="w-3.5 h-3.5" /></Button>
                      <Button size="sm" variant="ghost" onClick={() => setRejectTaskId(task.id)} className="text-red-400 hover:text-red-300 h-7 px-2"><X className="w-3.5 h-3.5" /></Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={!!rejectTaskId} onOpenChange={() => setRejectTaskId(null)}>
        <DialogContent className="bg-[#120E22] border-[#7C3AED]/20 text-white">
          <DialogHeader><DialogTitle>Reject Task</DialogTitle></DialogHeader>
          <Textarea value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} placeholder="Reason..." className="bg-[#1C1730] border-[#7C3AED]/20 text-white resize-none" rows={3} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRejectTaskId(null)} className="text-slate-400">Cancel</Button>
            <Button onClick={handleReject} disabled={!rejectNote} className="bg-red-500 hover:bg-red-600 text-white rounded-xl">Reject</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!assignTaskId} onOpenChange={() => setAssignTaskId(null)}>
        <DialogContent className="bg-[#120E22] border-[#7C3AED]/20 text-white">
          <DialogHeader><DialogTitle>Assign Task</DialogTitle></DialogHeader>
          <Select value={annotatorId} onValueChange={setAnnotatorId}>
            <SelectTrigger className="bg-[#1C1730] border-[#7C3AED]/20 text-white"><SelectValue placeholder="Select annotator" /></SelectTrigger>
            <SelectContent className="bg-[#1C1730] border-[#7C3AED]/20">
              {(users.data ?? []).map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAssignTaskId(null)} className="text-slate-400">Cancel</Button>
            <Button onClick={handleAssign} disabled={!annotatorId} className="bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold rounded-xl">Assign</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
