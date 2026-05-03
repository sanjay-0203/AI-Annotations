import { useState } from "react";
import { Link } from "wouter";
import { AppLayout } from "@/components/app-layout";
import { useListClients, getListClientsQueryKey, useCreateClient } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, Loader2, Building2, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const PLAN_COLORS: Record<string, string> = {
  starter: "bg-slate-500/15 text-slate-400",
  growth: "bg-blue-500/15 text-blue-400",
  scale: "bg-violet-500/15 text-violet-400",
  enterprise: "bg-amber-500/15 text-amber-400",
};

export default function ClientsPage() {
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", company: "", billingPlan: "starter" });
  const qc = useQueryClient();
  const { toast } = useToast();

  const clients = useListClients({ query: { queryKey: getListClientsQueryKey() } });
  const createClient = useCreateClient();

  const filtered = (clients.data ?? []).filter((c) =>
    !search || c.company.toLowerCase().includes(search.toLowerCase()) || c.name.toLowerCase().includes(search.toLowerCase())
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createClient.mutateAsync({ data: { name: form.name, email: form.email, company: form.company, billingPlan: form.billingPlan as any } });
      await qc.invalidateQueries({ queryKey: getListClientsQueryKey() });
      setShowCreate(false);
      setForm({ name: "", email: "", company: "", billingPlan: "starter" });
      toast({ title: "Client created" });
    } catch {
      toast({ title: "Failed to create client", variant: "destructive" });
    }
  }

  return (
    <AppLayout title="Clients">
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500" />
            <Input placeholder="Search clients..." value={search} onChange={(e) => setSearch(e.target.value)}
              className="pl-8 bg-[#120E22] border-[#7C3AED]/15 text-white text-sm h-8 w-56 placeholder:text-slate-600" />
          </div>
          <Button onClick={() => setShowCreate(true)} size="sm" className="bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold rounded-xl">
            <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Client
          </Button>
        </div>

        {clients.isLoading ? (
          <div className="flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-slate-500">
            <Building2 className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No clients found</p>
          </div>
        ) : (
          <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl divide-y divide-[#7C3AED]/8">
            {filtered.map((c) => (
              <Link key={c.id} href={`/clients/${c.id}`}>
                <div className="flex items-center gap-4 px-5 py-4 hover:bg-[#7C3AED]/5 transition-colors cursor-pointer group">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#7C3AED]/30 to-[#4C1D95]/30 flex items-center justify-center text-sm font-bold text-white flex-shrink-0">
                    {c.company.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white">{c.company}</p>
                    <p className="text-xs text-slate-500">{c.name} · {c.email}</p>
                  </div>
                  <span className={cn("text-[10px] px-2 py-0.5 rounded-lg font-semibold capitalize", PLAN_COLORS[c.billingPlan])}>
                    {c.billingPlan}
                  </span>
                  <div className="text-right">
                    <p className="text-sm font-bold text-white">{c.activeProjects}</p>
                    <p className="text-[10px] text-slate-500">projects</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-white">{c.totalTasks.toLocaleString()}</p>
                    <p className="text-[10px] text-slate-500">tasks</p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-[#A78BFA] transition-colors" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="bg-[#120E22] border-[#7C3AED]/20 text-white">
          <DialogHeader><DialogTitle>Add Client</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4 mt-2">
            <div><Label className="text-xs text-slate-400 font-medium">Company Name *</Label>
              <Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} required className="bg-[#1C1730] border-[#7C3AED]/20 text-white mt-1" /></div>
            <div><Label className="text-xs text-slate-400 font-medium">Contact Name *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className="bg-[#1C1730] border-[#7C3AED]/20 text-white mt-1" /></div>
            <div><Label className="text-xs text-slate-400 font-medium">Email *</Label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required className="bg-[#1C1730] border-[#7C3AED]/20 text-white mt-1" /></div>
            <div><Label className="text-xs text-slate-400 font-medium">Billing Plan</Label>
              <Select value={form.billingPlan} onValueChange={(v) => setForm({ ...form, billingPlan: v })}>
                <SelectTrigger className="bg-[#1C1730] border-[#7C3AED]/20 text-white mt-1"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-[#1C1730] border-[#7C3AED]/20">
                  {["starter", "growth", "scale", "enterprise"].map((p) => (
                    <SelectItem key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setShowCreate(false)} className="text-slate-400">Cancel</Button>
              <Button type="submit" disabled={createClient.isPending} className="bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold rounded-xl">
                {createClient.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Add Client"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
