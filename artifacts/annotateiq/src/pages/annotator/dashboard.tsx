import { AppLayout } from "@/components/app-layout";
import { useAuth } from "@/hooks/use-auth";
import {
  useListTasks, getListTasksQueryKey,
  useGetAnnotatorPerformance, getGetAnnotatorPerformanceQueryKey,
} from "@workspace/api-client-react";
import { Link } from "wouter";
import { Loader2, Flame, Target, Clock, TrendingUp, ChevronRight, CheckCircle2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

const STATUS_BADGE: Record<string, string> = {
  assigned: "bg-blue-500/15 text-blue-400",
  in_progress: "bg-violet-500/15 text-violet-400",
  submitted: "bg-amber-500/15 text-amber-400",
  in_review: "bg-[#06B6D4]/15 text-[#06B6D4]",
  approved: "bg-emerald-500/15 text-emerald-400",
  rejected: "bg-red-500/15 text-red-400",
  flagged: "bg-pink-500/15 text-pink-400",
};

const STATUS_PRIORITY = ["rejected", "assigned", "in_progress", "submitted", "in_review", "approved", "flagged"];

export default function AnnotatorDashboard() {
  const { user } = useAuth();
  const myTasks = useListTasks(
    { assignedTo: user?.id, limit: 50 },
    { query: { queryKey: getListTasksQueryKey({ assignedTo: user?.id, limit: 50 }), enabled: !!user } }
  );
  const perf = useGetAnnotatorPerformance(
    user?.id ?? 0,
    { query: { queryKey: getGetAnnotatorPerformanceQueryKey(user?.id ?? 0), enabled: !!user } }
  );

  const tasks = myTasks.data?.tasks ?? [];
  const queuedTasks = tasks.filter((t) => ["assigned", "in_progress", "rejected"].includes(t.status));
  const completedTasks = tasks.filter((t) => ["submitted", "in_review", "approved"].includes(t.status));
  const p = perf.data;

  return (
    <AppLayout title="My Queue">
      <div className="p-6 space-y-5">
        {/* Stats row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Accuracy Score", value: user?.accuracyScore ? `${user.accuracyScore.toFixed(1)}%` : "—", icon: Target, color: "text-emerald-400", bg: "bg-emerald-500/10" },
            { label: "Tasks Completed", value: (user?.tasksCompleted ?? 0).toLocaleString(), icon: TrendingUp, color: "text-[#06B6D4]", bg: "bg-[#06B6D4]/10" },
            { label: "In Queue", value: queuedTasks.length, icon: Clock, color: "text-amber-400", bg: "bg-amber-500/10" },
            { label: "Day Streak", value: `${user?.streakDays ?? 0}d`, icon: Flame, color: "text-orange-400", bg: "bg-orange-500/10" },
          ].map((s) => (
            <div key={s.label} className="bg-[#13151C] border border-white/5 rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs text-slate-500">{s.label}</p>
                <div className={cn("w-7 h-7 rounded-lg flex items-center justify-center", s.bg)}>
                  <s.icon className={cn("w-3.5 h-3.5", s.color)} />
                </div>
              </div>
              <p className={cn("text-2xl font-bold", s.color)}>{s.value}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Task queue */}
          <div className="lg:col-span-2 bg-[#13151C] border border-white/5 rounded-xl">
            <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Active Queue ({queuedTasks.length})</h3>
              {queuedTasks.length > 0 && (
                <Link href={`/annotator/tasks/${queuedTasks[0].id}`}>
                  <button className="text-xs text-[#06B6D4] hover:text-[#0891B2] font-medium">Start Next →</button>
                </Link>
              )}
            </div>
            {myTasks.isLoading ? (
              <div className="py-10 flex justify-center"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>
            ) : queuedTasks.length === 0 ? (
              <div className="py-10 text-center">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-400/50" />
                <p className="text-sm text-slate-500">Queue is empty. Great work!</p>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {queuedTasks.slice(0, 10).map((task) => (
                  <Link key={task.id} href={`/annotator/tasks/${task.id}`}>
                    <div className="flex items-center gap-3 px-5 py-3.5 hover:bg-white/5 transition-colors cursor-pointer group">
                      <div className="w-10 h-10 rounded-md overflow-hidden flex-shrink-0 bg-white/5">
                        <img src={task.imageUrl} alt="" className="w-full h-full object-cover" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-white">Task #{task.id}</p>
                        <p className="text-[10px] text-slate-500">{task.projectName}</p>
                        {task.rejectionNote && (
                          <div className="flex items-center gap-1 mt-0.5">
                            <AlertCircle className="w-3 h-3 text-red-400" />
                            <p className="text-[10px] text-red-400">{task.rejectionNote}</p>
                          </div>
                        )}
                      </div>
                      <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-semibold", STATUS_BADGE[task.status])}>
                        {task.status.replace(/_/g, " ")}
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-[#06B6D4] transition-colors" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Throughput chart */}
          <div className="bg-[#13151C] border border-white/5 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-white mb-4">Throughput (14d)</h3>
            {p && p.tasksPerDay.length > 0 ? (
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={p.tasksPerDay} barSize={8}>
                  <XAxis dataKey="date" tick={{ fontSize: 9, fill: "#64748b" }} tickFormatter={(v) => v.slice(8)} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: "#1C1E26", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8, fontSize: 11 }} />
                  <Bar dataKey="count" fill="#06B6D4" fillOpacity={0.8} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-40 flex items-center justify-center text-slate-600 text-xs">No data yet</div>
            )}

            <div className="mt-4 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500">Approved</span>
                <span className="text-emerald-400 font-semibold">{completedTasks.filter(t => t.status === "approved").length}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500">Submitted</span>
                <span className="text-amber-400 font-semibold">{completedTasks.filter(t => t.status === "submitted" || t.status === "in_review").length}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500">Earnings</span>
                <span className="text-white font-semibold">${p ? p.totalEarnings.toFixed(2) : "0.00"}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
