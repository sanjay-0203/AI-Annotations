import { useState } from "react";
import { AppLayout } from "@/components/app-layout";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Webhook, Plus, Trash2, CheckCircle2, XCircle, ToggleLeft, ToggleRight,
  ChevronDown, ChevronUp, Loader2, Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const ALL_EVENTS = [
  { id: "task.submitted", label: "Task Submitted" },
  { id: "task.approved", label: "Task Approved" },
  { id: "task.rejected", label: "Task Rejected" },
  { id: "task.flagged", label: "Task Flagged" },
  { id: "project.completed", label: "Project Completed" },
  { id: "export.ready", label: "Export Ready" },
];

interface WebhookRecord {
  id: number; name: string; url: string; events: string[]; secret: string | null;
  isActive: boolean; lastTriggeredAt: string | null; createdAt: string;
}
interface Delivery {
  id: number; event: string; statusCode: number | null; success: boolean; error: string | null; createdAt: string;
}

function authHeader() {
  return { Authorization: `Bearer ${localStorage.getItem("auth_token")}`, "Content-Type": "application/json" };
}

export default function WebhooksPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [showCreate, setShowCreate] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [form, setForm] = useState({ name: "", url: "", secret: "", events: [] as string[] });

  const hooks = useQuery<WebhookRecord[]>({
    queryKey: ["webhooks"],
    queryFn: async () => (await fetch("/api/webhooks", { headers: authHeader() })).json(),
  });

  const deliveries = useQuery<Delivery[]>({
    queryKey: ["webhook-deliveries", expandedId],
    queryFn: async () => (await fetch(`/api/webhooks/${expandedId}/deliveries`, { headers: authHeader() })).json(),
    enabled: !!expandedId,
  });

  const createHook = useMutation({
    mutationFn: async (body: typeof form) => {
      const res = await fetch("/api/webhooks", { method: "POST", headers: authHeader(), body: JSON.stringify(body) });
      return res.json();
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["webhooks"] }); setShowCreate(false); setForm({ name: "", url: "", secret: "", events: [] }); toast({ title: "Webhook created" }); },
  });

  const toggleHook = useMutation({
    mutationFn: async ({ id, isActive }: { id: number; isActive: boolean }) => {
      await fetch(`/api/webhooks/${id}`, { method: "PATCH", headers: authHeader(), body: JSON.stringify({ isActive }) });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["webhooks"] }),
  });

  const deleteHook = useMutation({
    mutationFn: async (id: number) => { await fetch(`/api/webhooks/${id}`, { method: "DELETE", headers: authHeader() }); },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["webhooks"] }); toast({ title: "Webhook deleted" }); },
  });

  const toggleEvent = (ev: string) => {
    setForm((f) => ({ ...f, events: f.events.includes(ev) ? f.events.filter((e) => e !== ev) : [...f.events, ev] }));
  };

  return (
    <AppLayout title="Webhooks" breadcrumb={[{ label: "Webhooks" }]}>
      <div className="p-6 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl p-5 flex items-center gap-4 flex-1 mr-4">
            <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/15 flex items-center justify-center flex-shrink-0">
              <Webhook className="w-5 h-5 text-[#A78BFA]" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Webhook Integrations</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Fire POST requests to your systems when events happen on AnnotateIQ.</p>
            </div>
          </div>
          <button onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-semibold transition-all flex-shrink-0">
            <Plus className="w-4 h-4" /> New Webhook
          </button>
        </div>

        {/* Create form */}
        {showCreate && (
          <div className="bg-[#120E22] border border-[#7C3AED]/20 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">New Webhook</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-[11px] text-slate-400">Name</label>
                <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="My Pipeline" className="w-full bg-[#1C1730] border border-[#7C3AED]/15 rounded-xl px-3 py-2 text-sm text-slate-300 placeholder-slate-600 outline-none focus:border-[#7C3AED]/40" />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] text-slate-400">Endpoint URL</label>
                <input value={form.url} onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
                  placeholder="https://your-server.com/hook" className="w-full bg-[#1C1730] border border-[#7C3AED]/15 rounded-xl px-3 py-2 text-sm text-slate-300 placeholder-slate-600 outline-none focus:border-[#7C3AED]/40" />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] text-slate-400">Secret (optional)</label>
                <input value={form.secret} onChange={(e) => setForm((f) => ({ ...f, secret: e.target.value }))}
                  placeholder="Used to sign payloads" type="password" className="w-full bg-[#1C1730] border border-[#7C3AED]/15 rounded-xl px-3 py-2 text-sm text-slate-300 placeholder-slate-600 outline-none focus:border-[#7C3AED]/40" />
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-[11px] text-slate-400">Events to trigger on</label>
              <div className="flex flex-wrap gap-2">
                {ALL_EVENTS.map((ev) => (
                  <button key={ev.id} onClick={() => toggleEvent(ev.id)}
                    className={cn("px-3 py-1 rounded-lg text-xs font-medium border transition-all", form.events.includes(ev.id)
                      ? "bg-[#7C3AED]/20 border-[#7C3AED]/40 text-[#A78BFA]"
                      : "bg-transparent border-[#7C3AED]/15 text-slate-500 hover:border-[#7C3AED]/30")}>
                    {ev.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={() => createHook.mutate(form)} disabled={!form.name || !form.url || !form.events.length || createHook.isPending}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-sm font-semibold disabled:opacity-50 transition-all">
                {createHook.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Create
              </button>
              <button onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl text-sm text-slate-400 hover:text-slate-300 transition-colors">Cancel</button>
            </div>
          </div>
        )}

        {/* Webhook list */}
        {hooks.isLoading ? (
          <div className="py-12 flex justify-center text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /></div>
        ) : (hooks.data ?? []).length === 0 ? (
          <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl py-12 text-center text-slate-500">
            <Webhook className="w-8 h-8 mx-auto mb-2 opacity-20" />
            <p className="text-sm">No webhooks configured yet</p>
          </div>
        ) : (
          <div className="space-y-3">
            {(hooks.data ?? []).map((hook) => (
              <div key={hook.id} className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl overflow-hidden">
                <div className="flex items-center gap-4 px-5 py-4">
                  <div className={cn("w-2 h-2 rounded-full flex-shrink-0", hook.isActive ? "bg-emerald-400" : "bg-slate-600")} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white">{hook.name}</p>
                    <p className="text-[11px] text-slate-500 truncate font-mono">{hook.url}</p>
                  </div>
                  <div className="flex flex-wrap gap-1 max-w-xs">
                    {(hook.events as string[]).map((e) => (
                      <span key={e} className="text-[10px] bg-[#7C3AED]/10 text-[#A78BFA] px-1.5 py-0.5 rounded">{e}</span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => toggleHook.mutate({ id: hook.id, isActive: !hook.isActive })}
                      className="text-slate-500 hover:text-slate-300 transition-colors">
                      {hook.isActive ? <ToggleRight className="w-5 h-5 text-emerald-400" /> : <ToggleLeft className="w-5 h-5" />}
                    </button>
                    <button onClick={() => setExpandedId(expandedId === hook.id ? null : hook.id)}
                      className="text-slate-500 hover:text-slate-300 transition-colors">
                      {expandedId === hook.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                    <button onClick={() => deleteHook.mutate(hook.id)} className="text-slate-600 hover:text-red-400 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {expandedId === hook.id && (
                  <div className="border-t border-[#7C3AED]/8 px-5 py-4">
                    <p className="text-[11px] font-semibold text-slate-500 mb-3">Recent Deliveries</p>
                    {deliveries.isLoading ? (
                      <div className="flex items-center gap-2 text-slate-500 text-xs"><Loader2 className="w-3 h-3 animate-spin" /> Loading…</div>
                    ) : (deliveries.data ?? []).length === 0 ? (
                      <p className="text-xs text-slate-600">No deliveries yet</p>
                    ) : (
                      <div className="space-y-2">
                        {(deliveries.data ?? []).map((d) => (
                          <div key={d.id} className="flex items-center gap-3 text-xs">
                            {d.success ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" /> : <XCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />}
                            <span className="text-[#A78BFA] font-mono">{d.event}</span>
                            <span className={cn("ml-1", d.success ? "text-emerald-400" : "text-red-400")}>{d.statusCode ?? "—"}</span>
                            {d.error && <span className="text-red-400 truncate">{d.error}</span>}
                            <span className="ml-auto text-slate-600">{new Date(d.createdAt).toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Payload format */}
        <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4 text-[#A78BFA]" />
            <p className="text-sm font-semibold text-white">Payload Format</p>
          </div>
          <pre className="bg-[#09071A] rounded-xl p-4 text-[11px] text-slate-400 font-mono overflow-x-auto">{`{
  "event": "task.approved",
  "timestamp": "2026-05-03T10:00:00.000Z",
  "data": {
    "taskId": 42,
    "projectId": 7,
    "projectName": "Autonomous Vehicle Dataset"
  }
}`}</pre>
          <p className="text-[11px] text-slate-500 mt-3">If a secret is set, each request includes an <code className="text-[#A78BFA]">X-AnnotateIQ-Signature</code> header (HMAC-SHA256).</p>
        </div>
      </div>
    </AppLayout>
  );
}
