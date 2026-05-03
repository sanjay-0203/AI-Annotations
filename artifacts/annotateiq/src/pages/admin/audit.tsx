import { useState } from "react";
import { AppLayout } from "@/components/app-layout";
import { Loader2, Shield, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";

interface AuditLog {
  id: number;
  action: string;
  entityType: string;
  entityId: number | null;
  userId: number | null;
  userName: string | null;
  userRole: string | null;
  details: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
}

const ACTION_COLORS: Record<string, string> = {
  task_comment_added: "bg-blue-500/15 text-blue-400",
  task_approved: "bg-emerald-500/15 text-emerald-400",
  task_rejected: "bg-red-500/15 text-red-400",
  task_submitted: "bg-amber-500/15 text-amber-400",
  task_assigned: "bg-violet-500/15 text-violet-400",
  pre_annotation_run: "bg-fuchsia-500/15 text-fuchsia-400",
  pre_annotation_stub: "bg-slate-500/15 text-slate-400",
  annotation_saved: "bg-indigo-500/15 text-indigo-400",
};

function actionColor(action: string) {
  return ACTION_COLORS[action] ?? "bg-slate-500/15 text-slate-400";
}

function actionLabel(action: string) {
  return action.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const PAGE_SIZE = 25;

export default function AuditLogPage() {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["audit-logs", page],
    queryFn: async () => {
      const res = await fetch(`/api/audit-logs?limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("auth_token")}` },
      });
      return res.json() as Promise<{ logs: AuditLog[]; total: number }>;
    },
  });

  const filtered = (data?.logs ?? []).filter((l) =>
    !search ||
    l.action.includes(search.toLowerCase()) ||
    l.userName?.toLowerCase().includes(search.toLowerCase()) ||
    l.entityType.includes(search.toLowerCase())
  );

  const totalPages = Math.ceil((data?.total ?? 0) / PAGE_SIZE);

  return (
    <AppLayout title="Audit Log" breadcrumb={[{ label: "Audit Log" }]}>
      <div className="p-6 space-y-5">
        {/* Header */}
        <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/15 flex items-center justify-center flex-shrink-0">
            <Shield className="w-5 h-5 text-[#A78BFA]" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-white">Immutable Audit Trail</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Every action that changes data is logged here — who did what, and when.</p>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter logs…"
              className="bg-[#1C1730] border border-[#7C3AED]/15 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-300 placeholder-slate-600 outline-none focus:border-[#7C3AED]/40 w-48"
            />
          </div>
        </div>

        {/* Table */}
        <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-[1fr_1fr_1fr_auto_auto] gap-0 text-[10px] font-semibold text-slate-600 uppercase tracking-wider px-5 py-3 border-b border-[#7C3AED]/8">
            <span>Action</span>
            <span>Entity</span>
            <span>User</span>
            <span>Details</span>
            <span className="text-right">Time</span>
          </div>

          {isLoading ? (
            <div className="py-12 flex justify-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /></div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <Shield className="w-8 h-8 mx-auto mb-2 opacity-20" />
              <p className="text-sm">No audit logs yet</p>
            </div>
          ) : (
            <div className="divide-y divide-[#7C3AED]/8">
              {filtered.map((log) => (
                <div key={log.id} className="grid grid-cols-[1fr_1fr_1fr_auto_auto] gap-4 items-center px-5 py-3 hover:bg-[#7C3AED]/5 transition-colors">
                  <span className={cn("text-[10px] px-2 py-0.5 rounded-lg font-semibold w-fit", actionColor(log.action))}>
                    {actionLabel(log.action)}
                  </span>
                  <span className="text-xs text-slate-400">
                    {log.entityType}{log.entityId ? ` #${log.entityId}` : ""}
                  </span>
                  <div>
                    <p className="text-xs text-slate-300">{log.userName ?? "System"}</p>
                    {log.userRole && <p className="text-[10px] text-slate-600 capitalize">{log.userRole}</p>}
                  </div>
                  <div className="max-w-[180px]">
                    {log.details && (
                      <p className="text-[10px] text-slate-500 truncate font-mono">
                        {JSON.stringify(log.details).slice(0, 60)}
                      </p>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-600 text-right whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-slate-500">{data?.total ?? 0} total entries</p>
            <div className="flex items-center gap-2">
              <button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}
                className="w-8 h-8 flex items-center justify-center rounded-lg border border-[#7C3AED]/15 text-slate-400 hover:border-[#7C3AED]/30 disabled:opacity-30 transition-all">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-400">Page {page + 1} of {totalPages}</span>
              <button onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}
                className="w-8 h-8 flex items-center justify-center rounded-lg border border-[#7C3AED]/15 text-slate-400 hover:border-[#7C3AED]/30 disabled:opacity-30 transition-all">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
