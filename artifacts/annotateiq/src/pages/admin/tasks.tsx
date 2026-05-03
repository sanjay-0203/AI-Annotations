import { useState, useMemo } from "react";
import { AppLayout } from "@/components/app-layout";
import {
  useListTasks, getListTasksQueryKey,
  useListProjects, getListProjectsQueryKey,
  useListUsers, getListUsersQueryKey,
  useAssignTask, useApproveTask, useRejectTask,
} from "@workspace/api-client-react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Check, X, ListTodo, Zap, Copy, MessageSquare, Send, ScanSearch, AlertTriangle } from "lucide-react";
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

function authHeader() {
  return { Authorization: `Bearer ${localStorage.getItem("auth_token")}`, "Content-Type": "application/json" };
}

function smartScore(task: { status: string; submittedAt?: string | null; reviewedAt?: string | null }) {
  let score = 0;
  if (task.status === "pending") score += 100;
  if (task.status === "rejected") score += 80;
  if (task.status === "flagged") score += 60;
  if (task.status === "submitted") score += 40;
  if (task.status === "in_review") score += 30;
  return score;
}

interface Comment { id: number; userName: string; userRole: string; message: string; createdAt: string; }

export default function TasksPage() {
  const [projectId, setProjectId] = useState("");
  const [status, setStatus] = useState("all");
  const [smartSort, setSmartSort] = useState(false);
  const [rejectTaskId, setRejectTaskId] = useState<number | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [assignTaskId, setAssignTaskId] = useState<number | null>(null);
  const [annotatorId, setAnnotatorId] = useState("");
  const [chatTaskId, setChatTaskId] = useState<number | null>(null);
  const [chatMsg, setChatMsg] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [showDuplicates, setShowDuplicates] = useState(false);
  const qc = useQueryClient();
  const { toast } = useToast();

  const queryParams = {
    ...(projectId && projectId !== "_all" ? { projectId: parseInt(projectId) } : {}),
    ...(status !== "all" ? { status: status as any } : {}),
    limit: 100,
  };
  const tasks = useListTasks(queryParams, { query: { queryKey: getListTasksQueryKey(queryParams) } });
  const projects = useListProjects({}, { query: { queryKey: getListProjectsQueryKey({}) } });
  const users = useListUsers({ role: "annotator" }, { query: { queryKey: getListUsersQueryKey({ role: "annotator" }) } });
  const assignTask = useAssignTask();
  const approveTask = useApproveTask();
  const rejectTask = useRejectTask();

  const comments = useQuery<Comment[]>({
    queryKey: ["comments", chatTaskId],
    queryFn: async () => (await fetch(`/api/tasks/${chatTaskId}/comments`, { headers: authHeader() })).json(),
    enabled: !!chatTaskId,
    refetchInterval: 3000,
  });

  const displayTasks = useMemo(() => {
    const list = tasks.data?.tasks ?? [];
    if (!smartSort) return list;
    return [...list].sort((a, b) => smartScore(b as any) - smartScore(a as any));
  }, [tasks.data, smartSort]);

  // ── Duplicate detection ───────────────────────────────────────────────────────
  // Group tasks by exact image URL (definite duplicate) and by filename (near-duplicate)
  const duplicateGroups = useMemo(() => {
    const all = tasks.data?.tasks ?? [];
    if (all.length === 0) return [];

    // Group by exact URL first
    const byUrl = new Map<string, typeof all>();
    for (const t of all) {
      const url = (t as any).imageUrl ?? "";
      if (!byUrl.has(url)) byUrl.set(url, []);
      byUrl.get(url)!.push(t);
    }

    // Also group by extracted filename (last path segment without query string)
    const byFilename = new Map<string, typeof all>();
    for (const t of all) {
      const url = (t as any).imageUrl ?? "";
      try {
        const u = new URL(url.startsWith("http") ? url : `https://x.com/${url}`);
        const filename = u.pathname.split("/").filter(Boolean).pop() ?? "";
        if (filename.length < 3) continue;
        if (!byFilename.has(filename)) byFilename.set(filename, []);
        byFilename.get(filename)!.push(t);
      } catch {
        // skip unparseable URLs
      }
    }

    const groups: Array<{ key: string; type: "exact" | "near"; tasks: typeof all }> = [];
    const seen = new Set<number>();

    // Exact duplicates (same full URL)
    for (const [url, grp] of byUrl.entries()) {
      if (grp.length < 2) continue;
      const taskIds = grp.map((t) => t.id);
      if (taskIds.some((id) => seen.has(id))) continue;
      taskIds.forEach((id) => seen.add(id));
      groups.push({ key: url, type: "exact", tasks: grp });
    }

    // Near-duplicates (same filename, different full URL)
    for (const [filename, grp] of byFilename.entries()) {
      if (grp.length < 2) continue;
      const taskIds = grp.map((t) => t.id);
      if (taskIds.every((id) => seen.has(id))) continue; // already captured as exact
      taskIds.forEach((id) => seen.add(id));
      const uniqueUrls = new Set(grp.map((t) => (t as any).imageUrl ?? ""));
      if (uniqueUrls.size === 1) continue; // same URL = already exact
      groups.push({ key: filename, type: "near", tasks: grp });
    }

    return groups;
  }, [tasks.data]);

  async function handleApprove(taskId: number) {
    await approveTask.mutateAsync({ id: taskId });
    qc.invalidateQueries({ queryKey: getListTasksQueryKey(queryParams) });
    toast({ title: "Task approved" });
  }

  async function handleReject() {
    if (!rejectTaskId) return;
    await rejectTask.mutateAsync({ id: rejectTaskId, data: { note: rejectNote } });
    qc.invalidateQueries({ queryKey: getListTasksQueryKey(queryParams) });
    setRejectTaskId(null); setRejectNote("");
    toast({ title: "Task rejected" });
  }

  async function handleAssign() {
    if (!assignTaskId || !annotatorId) return;
    await assignTask.mutateAsync({ id: assignTaskId, data: { annotatorId: parseInt(annotatorId) } });
    qc.invalidateQueries({ queryKey: getListTasksQueryKey(queryParams) });
    setAssignTaskId(null); setAnnotatorId("");
    toast({ title: "Task assigned" });
  }

  async function sendComment() {
    if (!chatMsg.trim() || !chatTaskId) return;
    setSendingChat(true);
    const me = JSON.parse(localStorage.getItem("auth_user") ?? "{}");
    await fetch(`/api/tasks/${chatTaskId}/comments`, {
      method: "POST",
      headers: authHeader(),
      body: JSON.stringify({ userId: me.id, message: chatMsg.trim() }),
    });
    setChatMsg("");
    qc.invalidateQueries({ queryKey: ["comments", chatTaskId] });
    setSendingChat(false);
  }

  return (
    <AppLayout title="Tasks">
      <div className="p-6">
        {/* Filters + Smart Queue */}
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

          {/* Smart Queue toggle */}
          <button
            onClick={() => setSmartSort((s) => !s)}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all",
              smartSort
                ? "bg-[#7C3AED]/20 border-[#7C3AED]/40 text-[#A78BFA]"
                : "bg-[#120E22] border-[#7C3AED]/15 text-slate-400 hover:border-[#7C3AED]/30"
            )}
          >
            <Zap className="w-3.5 h-3.5" />
            Smart Queue {smartSort ? "ON" : "OFF"}
          </button>
          {smartSort && (
            <span className="text-[10px] text-slate-500 bg-[#1C1730] px-2 py-1 rounded-lg">
              Sorting by: rejected → pending → flagged → submitted
            </span>
          )}

          <button
            onClick={() => setShowDuplicates((v) => !v)}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all",
              showDuplicates
                ? "bg-amber-500/20 border-amber-500/40 text-amber-400"
                : "bg-[#120E22] border-[#7C3AED]/15 text-slate-400 hover:border-[#7C3AED]/30"
            )}
          >
            <ScanSearch className="w-3.5 h-3.5" />
            Duplicates
            {duplicateGroups.length > 0 && (
              <span className={cn("text-[10px] rounded-full px-1.5 py-0.5 font-bold ml-0.5",
                showDuplicates ? "bg-amber-500/30 text-amber-300" : "bg-red-500/20 text-red-400")}>
                {duplicateGroups.length}
              </span>
            )}
          </button>

          <span className="text-xs text-slate-500 ml-auto">{tasks.data?.total ?? 0} tasks</span>
        </div>

        {/* ── Duplicate Report Panel ── */}
        {showDuplicates && (
          <div className="mb-6 bg-[#120E22] border border-amber-500/20 rounded-2xl p-4">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-8 h-8 rounded-xl bg-amber-500/15 flex items-center justify-center flex-shrink-0">
                <ScanSearch className="w-4 h-4 text-amber-400" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-white">Duplicate Image Report</h3>
                <p className="text-[11px] text-slate-500">
                  {duplicateGroups.length === 0
                    ? "No duplicate images detected across all tasks"
                    : `${duplicateGroups.length} duplicate group${duplicateGroups.length !== 1 ? "s" : ""} found — review and remove redundant tasks`}
                </p>
              </div>
              {duplicateGroups.length === 0 && (
                <span className="text-[10px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded-lg font-semibold">✓ Clean</span>
              )}
            </div>

            {duplicateGroups.length === 0 ? (
              <div className="text-center py-6 text-slate-600">
                <Copy className="w-8 h-8 mx-auto mb-2 opacity-20" />
                <p className="text-xs">All task images are unique</p>
              </div>
            ) : (
              <div className="space-y-3">
                {duplicateGroups.map((group, gi) => (
                  <div key={gi} className={cn(
                    "border rounded-xl p-3",
                    group.type === "exact"
                      ? "bg-red-500/5 border-red-500/20"
                      : "bg-amber-500/5 border-amber-500/15"
                  )}>
                    <div className="flex items-center gap-2 mb-2.5">
                      <AlertTriangle className={cn("w-3.5 h-3.5 flex-shrink-0", group.type === "exact" ? "text-red-400" : "text-amber-400")} />
                      <span className={cn("text-[11px] font-semibold", group.type === "exact" ? "text-red-400" : "text-amber-400")}>
                        {group.type === "exact" ? "Exact Duplicate" : "Near-Duplicate"} · {group.tasks.length} tasks
                      </span>
                      <span className="text-[10px] text-slate-600 truncate ml-auto max-w-[180px]" title={group.key}>
                        {group.type === "exact"
                          ? group.key.length > 40 ? "…" + group.key.slice(-40) : group.key
                          : `filename: ${group.key}`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {group.tasks.map((t) => (
                        <div key={t.id} className="flex items-center gap-2 bg-[#1C1730] border border-[#7C3AED]/10 rounded-xl px-2.5 py-1.5">
                          <div className="w-8 h-6 rounded-lg overflow-hidden bg-[#7C3AED]/10 flex-shrink-0">
                            <img src={(t as any).imageUrl} alt="" className="w-full h-full object-cover" />
                          </div>
                          <div>
                            <p className="text-[10px] font-semibold text-slate-300">#{t.id}</p>
                            <p className="text-[9px] text-slate-600">{(t as any).projectName}</p>
                          </div>
                          <span className={cn("text-[9px] px-1.5 py-0.5 rounded-md font-semibold ml-1", STATUS_BADGE[t.status])}>
                            {t.status.replace(/_/g, " ")}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tasks.isLoading ? (
          <div className="flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>
        ) : displayTasks.length === 0 ? (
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
            {displayTasks.map((task) => (
              <div key={task.id} className="grid grid-cols-12 gap-3 items-center px-5 py-3 hover:bg-[#7C3AED]/5 transition-colors">
                <div className="col-span-1">
                  <p className="text-xs text-slate-500">#{task.id}</p>
                  {smartSort && (
                    <p className="text-[9px] text-[#7C3AED]/50 font-mono">score:{smartScore(task as any)}</p>
                  )}
                </div>
                <div className="col-span-1">
                  <div className="w-10 h-8 rounded-lg overflow-hidden bg-[#7C3AED]/10 relative">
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
                <div className="col-span-3 flex items-center gap-1">
                  {task.status === "pending" && (
                    <Button size="sm" variant="ghost" onClick={() => setAssignTaskId(task.id)} className="text-xs text-blue-400 hover:text-blue-300 h-7 px-2">Assign</Button>
                  )}
                  {(task.status === "submitted" || task.status === "in_review") && (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => handleApprove(task.id)} className="text-emerald-400 hover:text-emerald-300 h-7 px-2"><Check className="w-3.5 h-3.5" /></Button>
                      <Button size="sm" variant="ghost" onClick={() => setRejectTaskId(task.id)} className="text-red-400 hover:text-red-300 h-7 px-2"><X className="w-3.5 h-3.5" /></Button>
                    </>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setChatTaskId(task.id)} className="text-slate-500 hover:text-[#A78BFA] h-7 px-2" title="View dispute thread">
                    <MessageSquare className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reject dialog */}
      <Dialog open={!!rejectTaskId} onOpenChange={() => setRejectTaskId(null)}>
        <DialogContent className="bg-[#120E22] border-[#7C3AED]/20 text-white">
          <DialogHeader><DialogTitle>Reject Task #{rejectTaskId}</DialogTitle></DialogHeader>
          <Textarea value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} placeholder="Rejection reason — annotator will see this..." className="bg-[#1C1730] border-[#7C3AED]/20 text-white resize-none" rows={3} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRejectTaskId(null)} className="text-slate-400">Cancel</Button>
            <Button onClick={handleReject} disabled={!rejectNote} className="bg-red-500 hover:bg-red-600 text-white rounded-xl">Reject</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Assign dialog */}
      <Dialog open={!!assignTaskId} onOpenChange={() => setAssignTaskId(null)}>
        <DialogContent className="bg-[#120E22] border-[#7C3AED]/20 text-white">
          <DialogHeader><DialogTitle>Assign Task #{assignTaskId}</DialogTitle></DialogHeader>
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

      {/* Dispute Chat dialog */}
      <Dialog open={!!chatTaskId} onOpenChange={() => setChatTaskId(null)}>
        <DialogContent className="bg-[#120E22] border-[#7C3AED]/20 text-white max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#A78BFA]" /> Dispute Thread — Task #{chatTaskId}
            </DialogTitle>
          </DialogHeader>
          <div className="h-64 overflow-y-auto space-y-2 py-2 pr-1">
            {comments.isLoading ? (
              <div className="flex justify-center pt-8"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>
            ) : (comments.data ?? []).length === 0 ? (
              <p className="text-center text-slate-500 text-xs pt-8">No messages yet. Start the conversation.</p>
            ) : (
              (comments.data ?? []).map((c) => (
                <div key={c.id} className={cn("flex flex-col gap-0.5 px-3 py-2 rounded-xl max-w-[90%]",
                  c.userRole === "admin" ? "bg-[#7C3AED]/20 ml-auto items-end" : "bg-[#1C1730] mr-auto items-start")}>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-semibold text-[#A78BFA]">{c.userName}</span>
                    <span className="text-[9px] text-slate-600 capitalize">{c.userRole}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{c.message}</p>
                  <span className="text-[9px] text-slate-600">{new Date(c.createdAt).toLocaleTimeString()}</span>
                </div>
              ))
            )}
          </div>
          <div className="flex gap-2 pt-2 border-t border-[#7C3AED]/10">
            <input
              value={chatMsg}
              onChange={(e) => setChatMsg(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendComment()}
              placeholder="Reply to annotator…"
              className="flex-1 bg-[#1C1730] border border-[#7C3AED]/20 rounded-xl px-3 py-2 text-xs text-slate-300 placeholder-slate-600 outline-none focus:border-[#7C3AED]/40"
            />
            <Button onClick={sendComment} disabled={!chatMsg.trim() || sendingChat} className="bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-xl px-3">
              {sendingChat ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
