import { AppLayout } from "@/components/app-layout";
import {
  useGetDashboardSummary, getGetDashboardSummaryQueryKey,
  useGetActivityFeed, getGetActivityFeedQueryKey,
  useGetSlaStatus, getGetSlaStatusQueryKey,
} from "@workspace/api-client-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Loader2, FolderOpen, ListTodo, Users, Building2, TrendingUp, AlertTriangle, CheckCircle2, Clock, Download } from "lucide-react";
import { cn } from "@/lib/utils";

function StatCard({ label, value, icon: Icon, color }: { label: string; value: string | number; icon: React.ElementType; color: string }) {
  return (
    <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs text-slate-500 font-medium">{label}</p>
        <div className={cn("w-8 h-8 rounded-xl flex items-center justify-center", color)}>
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>
      <p className="text-2xl font-bold text-white">{value}</p>
    </div>
  );
}

function SlaBadge({ status }: { status: string }) {
  const cfg = {
    on_track: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
    at_risk: "bg-amber-500/15 text-amber-400 border-amber-500/20",
    overdue: "bg-red-500/15 text-red-400 border-red-500/20",
  }[status] ?? "bg-slate-500/15 text-slate-400 border-slate-500/20";
  const label = { on_track: "On Track", at_risk: "At Risk", overdue: "Overdue" }[status] ?? status;
  return <span className={cn("text-[10px] px-1.5 py-0.5 rounded border font-semibold uppercase tracking-wide", cfg)}>{label}</span>;
}

function ActivityIcon({ type }: { type: string }) {
  if (type === "task_approved") return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />;
  if (type === "task_rejected") return <AlertTriangle className="w-3.5 h-3.5 text-red-400" />;
  if (type === "export_ready") return <Download className="w-3.5 h-3.5 text-blue-400" />;
  if (type === "task_submitted") return <Clock className="w-3.5 h-3.5 text-amber-400" />;
  return <FolderOpen className="w-3.5 h-3.5 text-violet-400" />;
}

export default function AdminDashboard() {
  const summary = useGetDashboardSummary({ query: { queryKey: getGetDashboardSummaryQueryKey() } });
  const activity = useGetActivityFeed({ limit: 12 }, { query: { queryKey: getGetActivityFeedQueryKey({ limit: 12 }) } });
  const sla = useGetSlaStatus({ query: { queryKey: getGetSlaStatusQueryKey() } });

  const s = summary.data;

  const statCards = s ? [
    { label: "Total Tasks", value: s.totalTasks.toLocaleString(), icon: ListTodo, color: "bg-[#7C3AED]/20 text-[#A78BFA]" },
    { label: "Tasks Today", value: s.tasksToday, icon: TrendingUp, color: "bg-emerald-500/15 text-emerald-400" },
    { label: "In Review", value: s.tasksInReview, icon: Clock, color: "bg-amber-500/15 text-amber-400" },
    { label: "Approval Rate", value: `${s.approvalRate}%`, icon: CheckCircle2, color: "bg-fuchsia-500/15 text-fuchsia-400" },
    { label: "Active Annotators", value: s.activeAnnotators, icon: Users, color: "bg-pink-500/15 text-pink-400" },
    { label: "Active Projects", value: s.activeProjects, icon: FolderOpen, color: "bg-blue-500/15 text-blue-400" },
    { label: "Total Clients", value: s.totalClients, icon: Building2, color: "bg-indigo-500/15 text-indigo-400" },
    { label: "Exports (30d)", value: s.exportsThisMonth, icon: Download, color: "bg-violet-500/15 text-violet-400" },
  ] : [];

  const slaChartData = (sla.data ?? []).map((p) => ({
    name: p.projectName.length > 18 ? p.projectName.slice(0, 18) + "…" : p.projectName,
    progress: p.progressPercent,
    fill: p.status === "on_track" ? "#10B981" : p.status === "at_risk" ? "#F59E0B" : "#EF4444",
  }));

  return (
    <AppLayout title="Dashboard">
      <div className="p-6 space-y-6">
        {summary.isLoading ? (
          <div className="flex items-center gap-2 text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading metrics...
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {statCards.map((c) => <StatCard key={c.label} {...c} />)}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* SLA Chart */}
          <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">Project Progress & SLA</h3>
              {s?.overdueProjects ? (
                <span className="text-xs text-red-400 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> {s.overdueProjects} overdue
                </span>
              ) : null}
            </div>
            {sla.isLoading ? (
              <div className="h-48 flex items-center justify-center"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>
            ) : (
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={slaChartData} layout="vertical" barSize={12}>
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: "#94a3b8" }} axisLine={false} tickLine={false} width={120} />
                  <Tooltip
                    contentStyle={{ background: "#1C1730", border: "1px solid rgba(124,58,237,0.2)", borderRadius: 10, fontSize: 12 }}
                    labelStyle={{ color: "#fff" }}
                    formatter={(v) => [`${v}%`, "Progress"]}
                  />
                  <Bar dataKey="progress" radius={[0, 6, 6, 0]}>
                    {slaChartData.map((entry, i) => <Cell key={i} fill={entry.fill} fillOpacity={0.85} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* SLA table */}
          <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl p-5">
            <h3 className="text-sm font-semibold text-white mb-4">SLA Health Monitor</h3>
            {sla.isLoading ? (
              <div className="flex items-center justify-center h-40"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>
            ) : (
              <div className="space-y-2.5">
                {(sla.data ?? []).slice(0, 5).map((p) => (
                  <div key={p.projectId} className="flex items-center gap-3 py-2 border-b border-[#7C3AED]/8 last:border-0">
                    <SlaBadge status={p.status} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-white truncate">{p.projectName}</p>
                      <p className="text-[10px] text-slate-500">{p.clientName}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold text-white">{p.progressPercent}%</p>
                      {p.daysRemaining !== null && p.daysRemaining !== undefined && (
                        <p className="text-[10px] text-slate-500">{p.daysRemaining}d left</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Activity feed */}
        <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Recent Activity</h3>
          {activity.isLoading ? (
            <div className="flex items-center justify-center h-24"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>
          ) : (
            <div className="space-y-2">
              {(activity.data ?? []).map((ev) => (
                <div key={ev.id} className="flex items-start gap-3 py-2 border-b border-[#7C3AED]/8 last:border-0">
                  <div className="w-6 h-6 rounded-full bg-[#7C3AED]/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <ActivityIcon type={ev.type} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-slate-300">{ev.message}</p>
                    <p className="text-[10px] text-slate-600 mt-0.5">
                      {ev.timestamp ? new Date(ev.timestamp as string).toLocaleString() : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
