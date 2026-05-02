import { useParams } from "wouter";
import { AppLayout } from "@/components/app-layout";
import { useGetAnnotatorPerformance, getGetAnnotatorPerformanceQueryKey, useListAnnotators, getListAnnotatorsQueryKey } from "@workspace/api-client-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid } from "recharts";
import { Loader2, TrendingUp, Target, Flame, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

export default function WorkforceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const userId = parseInt(id!);
  const perf = useGetAnnotatorPerformance(userId, { query: { queryKey: getGetAnnotatorPerformanceQueryKey(userId) } });
  const annotators = useListAnnotators({ query: { queryKey: getListAnnotatorsQueryKey() } });

  const p = perf.data;
  const annotator = (annotators.data ?? []).find((a) => a.id === userId);

  if (perf.isLoading) {
    return <AppLayout><div className="p-6 flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div></AppLayout>;
  }

  return (
    <AppLayout
      title={p?.name ?? "Annotator"}
      breadcrumb={[{ label: "Workforce", href: "/workforce" }, { label: p?.name ?? "Annotator" }]}
    >
      <div className="p-6 space-y-5">
        {/* Profile header */}
        {annotator && (
          <div className="bg-[#13151C] border border-white/5 rounded-xl p-5">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#06B6D4]/30 to-[#8B5CF6]/30 flex items-center justify-center text-2xl font-bold text-white">
                {annotator.name.charAt(0)}
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">{annotator.name}</h2>
                <p className="text-sm text-slate-400">{annotator.email}</p>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-400 font-semibold mt-1 inline-block">{annotator.tier}</span>
              </div>
              <div className={cn("ml-auto w-2.5 h-2.5 rounded-full", annotator.isActive ? "bg-emerald-400" : "bg-slate-600")} />
            </div>
            <div className="grid grid-cols-5 gap-4 mt-5 pt-5 border-t border-white/5">
              {[
                { label: "Accuracy", value: `${annotator.accuracyScore.toFixed(1)}%`, icon: Target, color: "text-emerald-400" },
                { label: "Tasks Done", value: annotator.tasksCompleted.toLocaleString(), icon: TrendingUp, color: "text-[#06B6D4]" },
                { label: "Active Tasks", value: annotator.tasksInProgress, icon: Clock, color: "text-amber-400" },
                { label: "Rejection Rate", value: `${annotator.rejectionRate}%`, icon: Target, color: annotator.rejectionRate > 10 ? "text-red-400" : "text-white" },
                { label: "Streak", value: `${annotator.streakDays}d`, icon: Flame, color: "text-orange-400" },
              ].map((stat) => (
                <div key={stat.label} className="text-center">
                  <p className={cn("text-2xl font-bold", stat.color)}>{stat.value}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{stat.label}</p>
                </div>
              ))}
            </div>
            {p && (
              <div className="mt-3 pt-3 border-t border-white/5">
                <p className="text-xs text-slate-500">Total Earnings: <span className="text-white font-semibold">${p.totalEarnings.toFixed(2)}</span></p>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Throughput chart */}
          <div className="bg-[#13151C] border border-white/5 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-white mb-4">Tasks per Day (14d)</h3>
            {p && (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={p.tasksPerDay} barSize={12}>
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={(v) => v.slice(5)} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ background: "#1C1E26", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8, fontSize: 11 }}
                    labelStyle={{ color: "#94a3b8" }}
                  />
                  <Bar dataKey="count" fill="#06B6D4" fillOpacity={0.8} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Accuracy trend */}
          <div className="bg-[#13151C] border border-white/5 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-white mb-4">Accuracy Trend (14d)</h3>
            {p && (
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={p.accuracyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#64748b" }} tickFormatter={(v) => v.slice(5)} axisLine={false} tickLine={false} />
                  <YAxis domain={[0.7, 1]} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={(v) => `${(v * 100).toFixed(0)}%`} />
                  <Tooltip
                    contentStyle={{ background: "#1C1E26", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8, fontSize: 11 }}
                    formatter={(v: number) => [`${(v * 100).toFixed(1)}%`, "Accuracy"]}
                  />
                  <Line type="monotone" dataKey="score" stroke="#10B981" strokeWidth={2} dot={{ fill: "#10B981", r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
