import { AppLayout } from "@/components/app-layout";
import { Link } from "wouter";
import { useListProjects, getListProjectsQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { Loader2, FolderOpen, ChevronRight, Calendar, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

const SLA_COLORS: Record<string, string> = {
  on_track: "text-emerald-400",
  at_risk: "text-amber-400",
  overdue: "text-red-400",
};

const SLA_BG: Record<string, string> = {
  on_track: "bg-emerald-500/15 border-emerald-500/20",
  at_risk: "bg-amber-500/15 border-amber-500/20",
  overdue: "bg-red-500/15 border-red-500/20",
};

export default function ClientPortal() {
  const { user } = useAuth();
  const projects = useListProjects(
    {},
    { query: { queryKey: getListProjectsQueryKey({}) } }
  );

  const data = projects.data ?? [];
  const totalTasks = data.reduce((a, p) => a + p.totalTasks, 0);
  const avgProgress = data.length ? Math.round(data.reduce((a, p) => a + p.progressPercent, 0) / data.length) : 0;
  const atRisk = data.filter((p) => p.slaStatus !== "on_track").length;

  return (
    <AppLayout title="My Projects">
      <div className="p-6 space-y-5">
        {/* Welcome banner */}
        <div className="bg-gradient-to-r from-[#06B6D4]/15 to-[#8B5CF6]/15 border border-[#06B6D4]/20 rounded-xl p-5">
          <h2 className="text-lg font-bold text-white mb-1">Welcome back{user?.name ? `, ${user.name.split(" ")[0]}` : ""}!</h2>
          <p className="text-sm text-slate-400">Here's a real-time overview of your annotation projects.</p>
          <div className="grid grid-cols-3 gap-4 mt-4">
            <div>
              <p className="text-2xl font-bold text-white">{data.length}</p>
              <p className="text-xs text-slate-400">Active Projects</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{totalTasks.toLocaleString()}</p>
              <p className="text-xs text-slate-400">Total Tasks</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{avgProgress}%</p>
              <p className="text-xs text-slate-400">Average Progress</p>
            </div>
          </div>
        </div>

        {/* SLA alert */}
        {atRisk > 0 && (
          <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-amber-500/20 flex items-center justify-center flex-shrink-0">
              <TrendingUp className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-sm text-amber-300">
              <span className="font-semibold">{atRisk} project{atRisk > 1 ? "s" : ""}</span> {atRisk > 1 ? "are" : "is"} at risk of SLA breach. Contact your account manager for details.
            </p>
          </div>
        )}

        {/* Projects */}
        {projects.isLoading ? (
          <div className="flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading projects...</div>
        ) : data.length === 0 ? (
          <div className="text-center py-16 text-slate-500">
            <FolderOpen className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No projects yet. Contact your account manager to get started.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.map((p) => (
              <Link key={p.id} href={`/client/projects/${p.id}`}>
                <div className="bg-[#13151C] border border-white/5 rounded-xl p-5 hover:border-white/10 transition-all cursor-pointer group">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex-1">
                      <h3 className="text-sm font-semibold text-white group-hover:text-[#06B6D4] transition-colors">{p.name}</h3>
                      {p.deadline && (
                        <div className="flex items-center gap-1 mt-1 text-xs text-slate-500">
                          <Calendar className="w-3 h-3" />
                          Due {new Date(p.deadline).toLocaleDateString()}
                        </div>
                      )}
                    </div>
                    <span className={cn("text-[10px] px-2 py-1 rounded-lg border font-semibold uppercase ml-2", SLA_BG[p.slaStatus], SLA_COLORS[p.slaStatus])}>
                      {p.slaStatus.replace("_", " ")}
                    </span>
                  </div>

                  <div className="mb-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs text-slate-500">{p.approvedTasks.toLocaleString()} / {p.totalTasks.toLocaleString()} approved</span>
                      <span className="text-sm font-bold text-white">{p.progressPercent}%</span>
                    </div>
                    <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                      <div
                        className={cn("h-full rounded-full transition-all", p.slaStatus === "overdue" ? "bg-red-500" : p.slaStatus === "at_risk" ? "bg-amber-500" : "bg-[#06B6D4]")}
                        style={{ width: `${p.progressPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-600 capitalize">{p.status.replace("_", " ")}</span>
                    <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-[#06B6D4] transition-colors" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
