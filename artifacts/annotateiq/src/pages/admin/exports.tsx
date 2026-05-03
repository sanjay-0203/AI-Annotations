import { useState } from "react";
import { AppLayout } from "@/components/app-layout";
import {
  useListExports, getListExportsQueryKey,
  useListProjects, getListProjectsQueryKey,
  useCreateExport,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Plus, Download, Loader2, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const FORMAT_COLORS: Record<string, string> = {
  coco_json: "bg-blue-500/15 text-blue-400",
  yolo_txt: "bg-violet-500/15 text-violet-400",
  pascal_voc: "bg-amber-500/15 text-amber-400",
  csv: "bg-emerald-500/15 text-emerald-400",
};

const STATUS_COLORS: Record<string, string> = {
  pending: "text-slate-400",
  processing: "text-amber-400",
  ready: "text-emerald-400",
  failed: "text-red-400",
};

function formatBytes(bytes: number | null): string {
  if (!bytes) return "—";
  if (bytes > 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${(bytes / 1_000).toFixed(0)} KB`;
}

export default function ExportsPage() {
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ projectId: "", format: "coco_json" });
  const qc = useQueryClient();
  const { toast } = useToast();

  const exports = useListExports({}, { query: { queryKey: getListExportsQueryKey({}) } });
  const projects = useListProjects({}, { query: { queryKey: getListProjectsQueryKey({}) } });
  const createExport = useCreateExport();

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createExport.mutateAsync({ data: { projectId: parseInt(form.projectId), format: form.format as any } });
      await qc.invalidateQueries({ queryKey: getListExportsQueryKey({}) });
      setShowCreate(false);
      setForm({ projectId: "", format: "coco_json" });
      toast({ title: "Export triggered" });
    } catch {
      toast({ title: "Failed to create export", variant: "destructive" });
    }
  }

  return (
    <AppLayout title="Exports">
      <div className="p-6">
        <div className="flex justify-end mb-6">
          <Button onClick={() => setShowCreate(true)} size="sm" className="bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold rounded-xl">
            <Plus className="w-3.5 h-3.5 mr-1.5" /> New Export
          </Button>
        </div>

        {exports.isLoading ? (
          <div className="flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>
        ) : (exports.data ?? []).length === 0 ? (
          <div className="text-center py-16 text-slate-500">
            <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No exports yet</p>
          </div>
        ) : (
          <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl divide-y divide-[#7C3AED]/8">
            <div className="grid grid-cols-12 gap-3 px-5 py-2.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
              <div className="col-span-3">Project</div>
              <div className="col-span-2">Format</div>
              <div className="col-span-1 text-center">Tasks</div>
              <div className="col-span-2 text-center">Size</div>
              <div className="col-span-1 text-center">Status</div>
              <div className="col-span-2">Created</div>
              <div className="col-span-1" />
            </div>
            {(exports.data ?? []).map((exp) => (
              <div key={exp.id} className="grid grid-cols-12 gap-3 items-center px-5 py-3.5 hover:bg-[#7C3AED]/5 transition-colors">
                <div className="col-span-3">
                  <p className="text-sm font-medium text-white">{exp.projectName}</p>
                  <p className="text-[10px] text-slate-500">by {exp.createdByName}</p>
                </div>
                <div className="col-span-2">
                  <span className={cn("text-[10px] px-2 py-0.5 rounded-lg font-semibold uppercase", FORMAT_COLORS[exp.format])}>
                    {exp.format.replace("_", " ")}
                  </span>
                </div>
                <div className="col-span-1 text-center">
                  <p className="text-sm font-semibold text-white">{exp.taskCount}</p>
                </div>
                <div className="col-span-2 text-center">
                  <p className="text-sm text-slate-300">{formatBytes(exp.fileSizeBytes ?? null)}</p>
                </div>
                <div className="col-span-1 text-center">
                  <span className={cn("text-xs font-semibold capitalize", STATUS_COLORS[exp.status])}>
                    {exp.status}
                  </span>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-slate-400">{new Date(exp.createdAt).toLocaleDateString()}</p>
                </div>
                <div className="col-span-1 flex justify-end">
                  {exp.status === "ready" && exp.downloadUrl && (
                    <a href={exp.downloadUrl} className="text-[#A78BFA] hover:text-[#7C3AED] transition-colors">
                      <Download className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="bg-[#120E22] border-[#7C3AED]/20 text-white">
          <DialogHeader><DialogTitle>New Export</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4 mt-2">
            <div>
              <Label className="text-xs text-slate-400 font-medium">Project *</Label>
              <Select value={form.projectId} onValueChange={(v) => setForm({ ...form, projectId: v })}>
                <SelectTrigger className="bg-[#1C1730] border-[#7C3AED]/20 text-white mt-1"><SelectValue placeholder="Select project" /></SelectTrigger>
                <SelectContent className="bg-[#1C1730] border-[#7C3AED]/20">
                  {(projects.data ?? []).map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-slate-400 font-medium">Format *</Label>
              <Select value={form.format} onValueChange={(v) => setForm({ ...form, format: v })}>
                <SelectTrigger className="bg-[#1C1730] border-[#7C3AED]/20 text-white mt-1"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-[#1C1730] border-[#7C3AED]/20">
                  {[["coco_json", "COCO JSON"], ["yolo_txt", "YOLO TXT"], ["pascal_voc", "Pascal VOC"], ["csv", "CSV"]].map(([v, l]) => (
                    <SelectItem key={v} value={v}>{l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setShowCreate(false)} className="text-slate-400">Cancel</Button>
              <Button type="submit" disabled={!form.projectId || createExport.isPending} className="bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold rounded-xl">
                {createExport.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Export"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
