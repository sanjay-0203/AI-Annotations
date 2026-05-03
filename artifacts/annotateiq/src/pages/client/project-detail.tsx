import { useRef, useState, useCallback } from "react";
import { useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { AppLayout } from "@/components/app-layout";
import {
  useGetProject, getGetProjectQueryKey,
  useGetProjectStats, getGetProjectStatsQueryKey,
  useListExports, getListExportsQueryKey,
  useRequestUploadUrl,
  useCreateTasksBatch,
} from "@workspace/api-client-react";
import {
  Loader2, Download, CheckCircle2, Clock, AlertCircle,
  FileText, UploadCloud, X, Image, CheckCheck,
} from "lucide-react";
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

interface FileEntry {
  file: File;
  preview: string;
  status: "pending" | "uploading" | "done" | "error";
  objectPath?: string;
}

export default function ClientProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const projectId = parseInt(id!);
  const queryClient = useQueryClient();

  const project = useGetProject(projectId, { query: { queryKey: getGetProjectQueryKey(projectId) } });
  const stats = useGetProjectStats(projectId, { query: { queryKey: getGetProjectStatsQueryKey(projectId) } });
  const exports = useListExports({ projectId }, { query: { queryKey: getListExportsQueryKey({ projectId }) } });

  const requestUploadUrl = useRequestUploadUrl();
  const createTasksBatch = useCreateTasksBatch();

  const [files, setFiles] = useState<FileEntry[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadDone, setUploadDone] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((incoming: FileList | File[]) => {
    const imageFiles = Array.from(incoming).filter((f) => f.type.startsWith("image/"));
    if (!imageFiles.length) return;
    const entries: FileEntry[] = imageFiles.map((file) => ({
      file,
      preview: URL.createObjectURL(file),
      status: "pending",
    }));
    setFiles((prev) => [...prev, ...entries]);
    setUploadDone(false);
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      addFiles(e.dataTransfer.files);
    },
    [addFiles]
  );

  const removeFile = (idx: number) => {
    setFiles((prev) => {
      URL.revokeObjectURL(prev[idx].preview);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const uploadAll = async () => {
    if (!files.length || isUploading) return;
    setIsUploading(true);
    setUploadDone(false);

    const updated = [...files];
    const successPaths: string[] = [];

    for (let i = 0; i < updated.length; i++) {
      if (updated[i].status === "done") {
        if (updated[i].objectPath) successPaths.push(updated[i].objectPath!);
        continue;
      }
      updated[i] = { ...updated[i], status: "uploading" };
      setFiles([...updated]);

      try {
        const res = await requestUploadUrl.mutateAsync({
          data: {
            name: updated[i].file.name,
            size: updated[i].file.size,
            contentType: updated[i].file.type || "image/jpeg",
          },
        });

        await fetch(res.uploadURL, {
          method: "PUT",
          body: updated[i].file,
          headers: { "Content-Type": updated[i].file.type || "image/jpeg" },
        });

        const serveUrl = `/api/storage${res.objectPath}`;
        updated[i] = { ...updated[i], status: "done", objectPath: serveUrl };
        successPaths.push(serveUrl);
      } catch {
        updated[i] = { ...updated[i], status: "error" };
      }
      setFiles([...updated]);
    }

    if (successPaths.length > 0) {
      await createTasksBatch.mutateAsync({
        data: { projectId, imageUrls: successPaths },
      });
      await queryClient.invalidateQueries({ queryKey: getGetProjectStatsQueryKey(projectId) });
    }

    setIsUploading(false);
    setUploadDone(true);
  };

  const p = project.data;
  const s = stats.data;

  const pieData = s ? [
    { name: "Approved", value: s.approved, fill: "#10B981" },
    { name: "In Review", value: s.inReview, fill: "#A78BFA" },
    { name: "In Progress", value: s.inProgress + s.assigned + s.submitted, fill: "#7C3AED" },
    { name: "Pending", value: s.pending, fill: "#374151" },
    { name: "Rejected", value: s.rejected, fill: "#EF4444" },
  ].filter((d) => d.value > 0) : [];

  const pendingFiles = files.filter((f) => f.status === "pending").length;
  const doneFiles = files.filter((f) => f.status === "done").length;
  const errorFiles = files.filter((f) => f.status === "error").length;

  if (project.isLoading) {
    return <AppLayout><div className="p-6 flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div></AppLayout>;
  }

  return (
    <AppLayout
      title={p?.name ?? "Project"}
      breadcrumb={[{ label: "My Projects", href: "/client" }, { label: p?.name ?? "Project" }]}
    >
      <div className="p-6 space-y-5">

        {/* Progress Stats */}
        {s && (
          <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl p-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-center">
              <div className="lg:col-span-2">
                <div className="flex items-center gap-3 mb-4">
                  <p className="text-4xl font-bold text-white">{s.progressPercent}%</p>
                  <div>
                    <p className="text-sm text-slate-300">complete</p>
                    <p className="text-xs text-slate-500">{s.approved.toLocaleString()} of {s.totalTasks.toLocaleString()} tasks approved</p>
                  </div>
                </div>
                <div className="h-3 bg-[#7C3AED]/10 rounded-full overflow-hidden mb-4">
                  <div className="h-full bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] rounded-full transition-all" style={{ width: `${s.progressPercent}%` }} />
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
                    <Tooltip contentStyle={{ background: "#1C1730", border: "1px solid rgba(124,58,237,0.2)", borderRadius: 10, fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* Upload Dataset */}
        <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#7C3AED]/8 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Upload Image Dataset</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Upload your images — each image becomes an annotation task</p>
            </div>
            {files.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400">{files.length} file{files.length !== 1 ? "s" : ""} selected</span>
                <button
                  onClick={() => { setFiles([]); setUploadDone(false); }}
                  className="text-[11px] text-slate-500 hover:text-slate-300 transition-colors"
                  disabled={isUploading}
                >
                  Clear all
                </button>
              </div>
            )}
          </div>

          <div className="p-5 space-y-4">
            {/* Drop zone */}
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={onDrop}
              onClick={() => inputRef.current?.click()}
              className={cn(
                "border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all",
                isDragging
                  ? "border-[#7C3AED] bg-[#7C3AED]/10"
                  : "border-[#7C3AED]/20 hover:border-[#7C3AED]/40 hover:bg-[#7C3AED]/5"
              )}
            >
              <UploadCloud className={cn("w-8 h-8 mx-auto mb-3 transition-colors", isDragging ? "text-[#A78BFA]" : "text-[#7C3AED]/50")} />
              <p className="text-sm font-medium text-slate-300">Drag & drop images here</p>
              <p className="text-[11px] text-slate-500 mt-1">or click to browse · PNG, JPG, WEBP supported</p>
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => e.target.files && addFiles(e.target.files)}
              />
            </div>

            {/* File list */}
            {files.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {files.map((entry, idx) => (
                  <div key={idx} className="relative group rounded-xl overflow-hidden bg-[#1C1730] border border-[#7C3AED]/10 aspect-square">
                    <img
                      src={entry.preview}
                      alt={entry.file.name}
                      className="w-full h-full object-cover"
                    />
                    {/* Status overlay */}
                    {entry.status === "uploading" && (
                      <div className="absolute inset-0 bg-[#09071A]/70 flex items-center justify-center">
                        <Loader2 className="w-5 h-5 text-[#A78BFA] animate-spin" />
                      </div>
                    )}
                    {entry.status === "done" && (
                      <div className="absolute inset-0 bg-emerald-900/40 flex items-center justify-center">
                        <CheckCheck className="w-5 h-5 text-emerald-400" />
                      </div>
                    )}
                    {entry.status === "error" && (
                      <div className="absolute inset-0 bg-red-900/40 flex items-center justify-center">
                        <X className="w-5 h-5 text-red-400" />
                      </div>
                    )}
                    {/* Remove button */}
                    {!isUploading && entry.status !== "done" && (
                      <button
                        onClick={(e) => { e.stopPropagation(); removeFile(idx); }}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#09071A]/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3 text-slate-300" />
                      </button>
                    )}
                    {/* File name tooltip */}
                    <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-[#09071A]/90 to-transparent px-1.5 py-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <p className="text-[9px] text-slate-300 truncate">{entry.file.name}</p>
                    </div>
                  </div>
                ))}

                {/* Add more */}
                {!isUploading && (
                  <div
                    onClick={() => inputRef.current?.click()}
                    className="aspect-square rounded-xl border-2 border-dashed border-[#7C3AED]/20 hover:border-[#7C3AED]/40 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Image className="w-5 h-5 text-[#7C3AED]/40" />
                  </div>
                )}
              </div>
            )}

            {/* Upload success banner */}
            {uploadDone && doneFiles > 0 && (
              <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-emerald-300">
                    {doneFiles} image{doneFiles !== 1 ? "s" : ""} uploaded successfully
                  </p>
                  <p className="text-[11px] text-emerald-400/70">
                    {doneFiles} annotation task{doneFiles !== 1 ? "s" : ""} created and queued for your annotators
                    {errorFiles > 0 && ` · ${errorFiles} failed`}
                  </p>
                </div>
              </div>
            )}

            {/* Upload button */}
            {files.length > 0 && (
              <div className="flex items-center justify-between pt-1">
                <p className="text-[11px] text-slate-500">
                  {isUploading
                    ? `Uploading ${files.filter(f => f.status === "uploading").length > 0 ? "..." : ""}…`
                    : uploadDone
                    ? `${doneFiles} uploaded${errorFiles > 0 ? `, ${errorFiles} failed` : ""}`
                    : `${pendingFiles + errorFiles} ready to upload`}
                </p>
                <button
                  onClick={uploadAll}
                  disabled={isUploading || (pendingFiles === 0 && errorFiles === 0)}
                  className={cn(
                    "flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-all",
                    isUploading || (pendingFiles === 0 && errorFiles === 0)
                      ? "bg-[#7C3AED]/30 text-[#A78BFA]/50 cursor-not-allowed"
                      : "bg-[#7C3AED] hover:bg-[#6D28D9] text-white"
                  )}
                >
                  {isUploading ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Uploading…</>
                  ) : (
                    <><UploadCloud className="w-4 h-4" /> Upload {pendingFiles + errorFiles > 0 ? `${pendingFiles + errorFiles} Image${pendingFiles + errorFiles !== 1 ? "s" : ""}` : "Done"}</>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Project Details */}
        {p && (
          <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl p-5">
            <h3 className="text-sm font-semibold text-white mb-3">Project Details</h3>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><p className="text-[10px] text-slate-500 mb-0.5">Status</p><p className="text-slate-300 capitalize">{p.status.replace("_", " ")}</p></div>
              <div><p className="text-[10px] text-slate-500 mb-0.5">Priority</p><p className="text-slate-300 capitalize">{p.priority}</p></div>
              <div><p className="text-[10px] text-slate-500 mb-0.5">Deadline</p><p className="text-slate-300">{p.deadline ? new Date(p.deadline).toLocaleDateString() : "—"}</p></div>
              <div><p className="text-[10px] text-slate-500 mb-0.5">SLA Status</p><p className={cn("capitalize font-medium", { on_track: "text-emerald-400", at_risk: "text-amber-400", overdue: "text-red-400" }[p.slaStatus])}>{p.slaStatus.replace("_", " ")}</p></div>
            </div>
            {p.description && <p className="text-xs text-slate-400 mt-3 pt-3 border-t border-[#7C3AED]/8">{p.description}</p>}
          </div>
        )}

        {/* Exports */}
        <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl">
          <div className="px-5 py-4 border-b border-[#7C3AED]/8">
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
            <div className="divide-y divide-[#7C3AED]/8">
              {(exports.data ?? []).filter((e) => e.status === "ready").map((exp) => (
                <div key={exp.id} className="flex items-center gap-4 px-5 py-3.5">
                  <div className="flex-1">
                    <span className={cn("text-[10px] px-2 py-0.5 rounded-lg font-semibold uppercase", FORMAT_COLORS[exp.format])}>
                      {exp.format.replace("_", " ")}
                    </span>
                    <p className="text-xs text-slate-400 mt-1">{exp.taskCount} tasks · {formatBytes(exp.fileSizeBytes ?? null)} · {new Date(exp.createdAt).toLocaleDateString()}</p>
                  </div>
                  {exp.downloadUrl && (
                    <a href={exp.downloadUrl} className="flex items-center gap-1.5 text-xs text-[#A78BFA] hover:text-[#7C3AED] font-medium transition-colors">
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
