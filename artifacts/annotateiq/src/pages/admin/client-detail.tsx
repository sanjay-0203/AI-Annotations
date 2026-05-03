import { useParams, Link } from "wouter";
import { AppLayout } from "@/components/app-layout";
import { useGetClient, getGetClientQueryKey, useListProjects, getListProjectsQueryKey } from "@workspace/api-client-react";
import { Loader2, Building2, Mail, FolderOpen, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

const PLAN_COLORS: Record<string, string> = {
  starter: "bg-slate-500/15 text-slate-400",
  growth: "bg-blue-500/15 text-blue-400",
  scale: "bg-violet-500/15 text-violet-400",
  enterprise: "bg-amber-500/15 text-amber-400",
};

const SLA_COLORS: Record<string, string> = {
  on_track: "text-emerald-400",
  at_risk: "text-amber-400",
  overdue: "text-red-400",
};

export default function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const clientId = parseInt(id!);
  const client = useGetClient(clientId, { query: { queryKey: getGetClientQueryKey(clientId) } });
  const projects = useListProjects({ clientId }, { query: { queryKey: getListProjectsQueryKey({ clientId }) } });

  const c = client.data;

  if (client.isLoading) {
    return <AppLayout><div className="p-6 flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div></AppLayout>;
  }

  return (
    <AppLayout
      title={c?.company ?? "Client"}
      breadcrumb={[{ label: "Clients", href: "/clients" }, { label: c?.company ?? "Client" }]}
    >
      <div className="p-6 space-y-5">
        {c && (
          <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl p-5">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#7C3AED]/30 to-[#4C1D95]/30 flex items-center justify-center text-2xl font-bold text-white">
                {c.company.charAt(0)}
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">{c.company}</h2>
                <div className="flex items-center gap-3 mt-1">
                  <span className="flex items-center gap-1 text-xs text-slate-400"><Building2 className="w-3 h-3" />{c.name}</span>
                  <span className="flex items-center gap-1 text-xs text-slate-400"><Mail className="w-3 h-3" />{c.email}</span>
                </div>
              </div>
              <span className={cn("ml-auto text-xs px-3 py-1 rounded-xl font-semibold capitalize", PLAN_COLORS[c.billingPlan])}>
                {c.billingPlan} Plan
              </span>
            </div>
            <div className="grid grid-cols-3 gap-4 mt-5 pt-5 border-t border-[#7C3AED]/10">
              <div className="text-center">
                <p className="text-2xl font-bold text-white">{c.activeProjects}</p>
                <p className="text-xs text-slate-500 mt-0.5">Active Projects</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-white">{c.totalTasks.toLocaleString()}</p>
                <p className="text-xs text-slate-500 mt-0.5">Total Tasks</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-white">{new Date(c.createdAt).toLocaleDateString()}</p>
                <p className="text-xs text-slate-500 mt-0.5">Member Since</p>
              </div>
            </div>
          </div>
        )}

        <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl">
          <div className="px-5 py-4 border-b border-[#7C3AED]/8">
            <h3 className="text-sm font-semibold text-white">Projects</h3>
          </div>
          {projects.isLoading ? (
            <div className="py-8 flex items-center justify-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /></div>
          ) : (projects.data ?? []).length === 0 ? (
            <div className="py-10 text-center text-slate-500">
              <FolderOpen className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No projects yet</p>
            </div>
          ) : (
            <div className="divide-y divide-[#7C3AED]/8">
              {(projects.data ?? []).map((p) => (
                <Link key={p.id} href={`/projects/${p.id}`}>
                  <div className="flex items-center gap-4 px-5 py-3.5 hover:bg-[#7C3AED]/5 transition-colors cursor-pointer group">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white group-hover:text-[#A78BFA] transition-colors">{p.name}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] text-slate-500">{p.totalTasks} tasks</span>
                        <span className={cn("text-[10px] font-semibold", SLA_COLORS[p.slaStatus])}>{p.slaStatus.replace("_", " ")}</span>
                      </div>
                    </div>
                    <div className="w-24">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] text-slate-500">{p.progressPercent}%</span>
                      </div>
                      <div className="h-1.5 bg-[#7C3AED]/10 rounded-full">
                        <div className="h-full bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] rounded-full" style={{ width: `${p.progressPercent}%` }} />
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-[#A78BFA]" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
