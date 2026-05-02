import { useParams } from "wouter";
import { AppLayout } from "@/components/app-layout";
import {
  useGetProject, getGetProjectQueryKey,
  useGetProjectStats, getGetProjectStatsQueryKey,
  useListExports, getListExportsQueryKey,
} from "@workspace/api-client-react";
import { Loader2, Download, CheckCircle2, Clock, AlertCircle, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";

const FORMAT_COLORS: Record<string, string> = {
  coco_json: "bg-blue-500/15 text-blue-400",
  yolo_txt: "bg-violet-500/15 text-violet-400",
  pascal_voc: "bg-amber-500/15 text-amber-400",
  csv: "bg-emerald-500/15 text-emerald-400",
};

function formatBytes(bytes: number | null): string {
  if (!bytes) return "—";
  if (bytes > 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${(bytes / 1_000).toFixed(0)} KB`;
}

export default function ClientProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const projectId = parseInt(id!);
  const project = useGetProject(projectId, { query: { queryKey: getGetProjectQueryKey(projectId) } });
  const stats = useGetProjectStats(projectId, { query: { queryKey: getGetProjectStatsQueryKey(projectId) } });
  const exports = useListExports({ projectId }, { query: { queryKey: getListExportsQueryKey({ projectId }) } });

  const p = project.data;
  const s = stats.data;

  const pieData = s ? [
    { name: "Approved", value: s.approved, fill: "#10B981" },
    { name: "In Review", value: s.inReview, fill: "#06B6D4" },
    { name: "In Progress", value: s.inProgress + s.assigned + s.submitted, fill: "#8B5CF6" },
    { name: "Pending", value: s.pending, fill: "#374151" },
    { name: "Rejected", value: s.rejected, fill: "#EF4444" },
  ].filter((d) => d.value > 0) : [];

  if (project.isLoading) {
    return <AppLayout><div className="p-6 flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div></AppLayout>;
  }

  return (
    <AppLayout
      title={p?.name ?? "Project"}
      breadcrumb={[{ label: "My Projects", href: "/client" }, { label: p?.name ?? "Project" }]}
    >
      <div className="p-6 space-y-5">
        {/* Progress hero */}
        {s && (
          <div className="bg-[#13151C] border border-white/5 rounded-xl p-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-center">
              <div className="lg:col-span-2">
                <div className="flex items-center gap-3 mb-4">
                  <p className="text-4xl font-bold text-white">{s.progressPercent}%</p>
                  <div>
                    <p className="text-sm text-slate-300">complete</p>
                    <p className="text-xs text-slate-500">{s.approved.toLocaleString()} of {s.totalTasks.toLocaleString()} tasks approved</p>
                  </div>
                </div>
                <div className="h-3 bg-white/5 rounded-full overflow-hidden mb-4">
                  <div className="h-full bg-gradient-to-r from-[#06B6D4] to-[#8B5CF6] rounded-full transition-all" style={{ width: `${s.progressPercent}%` }} />
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-white">{s.approved}</p>
                      <p className="text-[10px] text-slate-500">Approved</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-400 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-white">{s.inReview + s.submitted}</p>
                      <p className="text-[10px] text-slate-500">In Review</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-slate-400 flex-shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-white">{s.pending + s.assigned + s.inProgress}</p>
                      <p className="text-[10px] text-slate-500">Remaining</p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="lg:col-span-1">
                <ResponsiveContainer width="100%" height={160}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={40} outerRadius={70} dataKey="value" paddingAngle={2}>
                      {pieData.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: "#1C1E26", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8, fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* Project info */}
        {p && (
          <div className="bg-[#13151C] border border-white/5 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-white mb-3">Project Details</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><p className="text-[10px] text-slate-500 mb-0.5">Status</p><p className="text-slate-300 capitalize">{p.status.replace("_", " ")}</p></div>
              <div><p className="text-[10px] text-slate-500 mb-0.5">Priority</p><p className="text-slate-300 capitalize">{p.priority}</p></div>
              <div><p className="text-[10px] text-slate-500 mb-0.5">Deadline</p><p className="text-slate-300">{p.deadline ? new Date(p.deadline).toLocaleDateString() : "—"}</p></div>
              <div><p className="text-[10px] text-slate-500 mb-0.5">SLA Status</p><p className={cn("capitalize font-medium", { on_track: "text-emerald-400", at_risk: "text-amber-400", overdue: "text-red-400" }[p.slaStatus])}>{p.slaStatus.replace("_", " ")}</p></div>
            </div>
            {p.description && <p className="text-xs text-slate-400 mt-3 pt-3 border-t border-white/5">{p.description}</p>}
          </div>
        )}

        {/* Exports */}
        <div className="bg-[#13151C] border border-white/5 rounded-xl">
          <div className="px-5 py-4 border-b border-white/5">
            <h3 className="text-sm font-semibold text-white">Available Exports</h3>
          </div>
          {exports.isLoading ? (
            <div className="py-8 flex justify-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /></div>
          ) : (exports.data ?? []).length === 0 ? (
            <div className="py-10 text-center text-slate-500">
              <FileText className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No exports ready yet</p>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {(exports.data ?? []).filter((e) => e.status === "ready").map((exp) => (
                <div key={exp.id} className="flex items-center gap-4 px-5 py-3.5">
                  <div className="flex-1">
                    <span className={cn("text-[10px] px-2 py-0.5 rounded font-semibold uppercase", FORMAT_COLORS[exp.format])}>
                      {exp.format.replace("_", " ")}
                    </span>
                    <p className="text-xs text-slate-400 mt-1">{exp.taskCount} tasks · {formatBytes(exp.fileSizeBytes ?? null)} · {new Date(exp.createdAt).toLocaleDateString()}</p>
                  </div>
                  {exp.downloadUrl && (
                    <a href={exp.downloadUrl} className="flex items-center gap-1.5 text-xs text-[#06B6D4] hover:text-[#0891B2] font-medium transition-colors">
                      <Download className="w-3.5 h-3.5" /> Download
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
