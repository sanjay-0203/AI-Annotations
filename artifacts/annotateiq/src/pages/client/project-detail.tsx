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
  FileText, UploadCloud, X, Image, CheckCheck, Link2,
  FileSpreadsheet, Archive, ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import JSZip from "jszip";

const FORMAT_COLORS: Record<string, string> = {
  coco_json: "bg-blue-500/15 text-blue-400",
  yolo_txt: "bg-violet-500/15 text-violet-400",
  pascal_voc: "bg-amber-500/15 text-amber-400",
  csv: "bg-emerald-500/15 text-emerald-400",
};

const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "webp", "gif", "bmp", "tiff"]);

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

type UploadTab = "images" | "zip" | "urls" | "csv";

const TABS: { id: UploadTab; label: string; icon: React.ReactNode; desc: string }[] = [
  { id: "images", label: "Images", icon: <Image className="w-4 h-4" />, desc: "Drag & drop image files" },
  { id: "zip",    label: "ZIP Archive", icon: <Archive className="w-4 h-4" />, desc: "Upload a .zip of images" },
  { id: "urls",   label: "Image URLs", icon: <Link2 className="w-4 h-4" />, desc: "Paste hosted image URLs" },
  { id: "csv",    label: "CSV File", icon: <FileSpreadsheet className="w-4 h-4" />, desc: "Spreadsheet with URL column" },
];

export default function ClientProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const projectId = parseInt(id!);
  const queryClient = useQueryClient();

  const project = useGetProject(projectId, { query: { queryKey: getGetProjectQueryKey(projectId) } });
  const stats = useGetProjectStats(projectId, { query: { queryKey: getGetProjectStatsQueryKey(projectId) } });
  const exports = useListExports({ projectId }, { query: { queryKey: getListExportsQueryKey({ projectId }) } });

  const requestUploadUrl = useRequestUploadUrl();
  const createTasksBatch = useCreateTasksBatch();

  /* ── shared state ── */
  const [tab, setTab] = useState<UploadTab>("images");
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState<{ created: number; failed: number } | null>(null);

  /* ── images tab ── */
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const imgInputRef = useRef<HTMLInputElement>(null);

  /* ── zip tab ── */
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [zipPreview, setZipPreview] = useState<string[]>([]);
  const zipInputRef = useRef<HTMLInputElement>(null);

  /* ── urls tab ── */
  const [urlText, setUrlText] = useState("");

  /* ── csv tab ── */
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvUrls, setCsvUrls] = useState<string[]>([]);
  const [csvError, setCsvError] = useState("");
  const csvInputRef = useRef<HTMLInputElement>(null);

  /* ── helpers ── */
  const reset = () => {
    setFiles([]);
    setZipFile(null);
    setZipPreview([]);
    setUrlText("");
    setCsvFile(null);
    setCsvUrls([]);
    setCsvError("");
    setResult(null);
  };

  const uploadFileToStorage = async (file: File): Promise<string | null> => {
    try {
      const res = await requestUploadUrl.mutateAsync({
        data: { name: file.name, size: file.size, contentType: file.type || "image/jpeg" },
      });
      await fetch(res.uploadURL, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type || "image/jpeg" },
      });
      return `/api/storage${res.objectPath}`;
    } catch {
      return null;
    }
  };

  const finalize = async (imageUrls: string[]) => {
    if (!imageUrls.length) return;
    await createTasksBatch.mutateAsync({ data: { projectId, imageUrls } });
    await queryClient.invalidateQueries({ queryKey: getGetProjectStatsQueryKey(projectId) });
  };

  /* ── images tab ── */
  const addFiles = useCallback((incoming: FileList | File[]) => {
    const imageFiles = Array.from(incoming).filter((f) => f.type.startsWith("image/"));
    if (!imageFiles.length) return;
    setFiles((prev) => [
      ...prev,
      ...imageFiles.map((file) => ({
        file, preview: URL.createObjectURL(file), status: "pending" as const,
      })),
    ]);
    setResult(null);
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    addFiles(e.dataTransfer.files);
  }, [addFiles]);

  const uploadImages = async () => {
    setIsUploading(true);
    setResult(null);
    const updated = [...files];
    const successUrls: string[] = [];

    for (let i = 0; i < updated.length; i++) {
      if (updated[i].status === "done") { if (updated[i].objectPath) successUrls.push(updated[i].objectPath!); continue; }
      updated[i] = { ...updated[i], status: "uploading" };
      setFiles([...updated]);
      const url = await uploadFileToStorage(updated[i].file);
      if (url) {
        updated[i] = { ...updated[i], status: "done", objectPath: url };
        successUrls.push(url);
      } else {
        updated[i] = { ...updated[i], status: "error" };
      }
      setFiles([...updated]);
    }

    await finalize(successUrls);
    setIsUploading(false);
    setResult({ created: successUrls.length, failed: updated.filter((f) => f.status === "error").length });
  };

  /* ── zip tab ── */
  const handleZipSelect = async (file: File) => {
    setZipFile(file);
    setZipPreview([]);
    setResult(null);
    const zip = await JSZip.loadAsync(file);
    const names: string[] = [];
    zip.forEach((relPath, entry) => {
      if (entry.dir) return;
      const ext = relPath.split(".").pop()?.toLowerCase() ?? "";
      if (IMAGE_EXTS.has(ext)) names.push(relPath);
    });
    setZipPreview(names);
  };

  const uploadZip = async () => {
    if (!zipFile || !zipPreview.length) return;
    setIsUploading(true);
    setResult(null);
    const zip = await JSZip.loadAsync(zipFile);
    const successUrls: string[] = [];
    let failed = 0;

    for (const name of zipPreview) {
      const entry = zip.file(name);
      if (!entry) { failed++; continue; }
      const ext = name.split(".").pop()?.toLowerCase() ?? "jpg";
      const mimeMap: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
      const mime = mimeMap[ext] ?? "image/jpeg";
      const blob = await entry.async("blob");
      const file = new File([blob], name.split("/").pop() ?? name, { type: mime });
      const url = await uploadFileToStorage(file);
      if (url) successUrls.push(url);
      else failed++;
    }

    await finalize(successUrls);
    setIsUploading(false);
    setResult({ created: successUrls.length, failed });
  };

  /* ── urls tab ── */
  const parsedUrls = urlText
    .split(/\n|,/)
    .map((s) => s.trim())
    .filter((s) => s.startsWith("http"));

  const uploadUrls = async () => {
    if (!parsedUrls.length) return;
    setIsUploading(true);
    setResult(null);
    await finalize(parsedUrls);
    setIsUploading(false);
    setResult({ created: parsedUrls.length, failed: 0 });
    setUrlText("");
  };

  /* ── csv tab ── */
  const handleCsvSelect = async (file: File) => {
    setCsvFile(file);
    setCsvUrls([]);
    setCsvError("");
    setResult(null);
    const text = await file.text();
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) { setCsvError("CSV file appears to be empty."); return; }

    const header = lines[0].split(",").map((h) => h.trim().toLowerCase().replace(/["']/g, ""));
    const urlColIdx = header.findIndex((h) => ["url", "image_url", "image", "link", "src", "path"].includes(h));

    const dataLines = urlColIdx >= 0 ? lines.slice(1) : lines;
    const colIdx = urlColIdx >= 0 ? urlColIdx : 0;

    const urls = dataLines
      .map((l) => l.split(",")[colIdx]?.trim().replace(/["']/g, "") ?? "")
      .filter((u) => u.startsWith("http"));

    if (!urls.length) {
      setCsvError("No valid image URLs found. Make sure a column contains full URLs starting with http.");
      return;
    }
    setCsvUrls(urls);
  };

  const uploadCsv = async () => {
    if (!csvUrls.length) return;
    setIsUploading(true);
    setResult(null);
    await finalize(csvUrls);
    setIsUploading(false);
    setResult({ created: csvUrls.length, failed: 0 });
    setCsvFile(null);
    setCsvUrls([]);
  };

  /* ── computed ── */
  const p = project.data;
  const s = stats.data;
  const pieData = s ? [
    { name: "Approved", value: s.approved, fill: "#10B981" },
    { name: "In Review", value: s.inReview, fill: "#A78BFA" },
    { name: "In Progress", value: s.inProgress + s.assigned + s.submitted, fill: "#7C3AED" },
    { name: "Pending", value: s.pending, fill: "#374151" },
    { name: "Rejected", value: s.rejected, fill: "#EF4444" },
  ].filter((d) => d.value > 0) : [];

  const pendingImgFiles = files.filter((f) => f.status === "pending" || f.status === "error").length;
  const doneImgFiles = files.filter((f) => f.status === "done").length;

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
                  {[
                    { icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />, value: s.approved, label: "Approved" },
                    { icon: <Clock className="w-4 h-4 text-amber-400" />, value: s.inReview + s.submitted, label: "In Review" },
                    { icon: <AlertCircle className="w-4 h-4 text-slate-400" />, value: s.pending + s.assigned + s.inProgress, label: "Remaining" },
                  ].map(({ icon, value, label }) => (
                    <div key={label} className="flex items-center gap-2">
                      <div className="flex-shrink-0">{icon}</div>
                      <div>
                        <p className="text-sm font-bold text-white">{value}</p>
                        <p className="text-[10px] text-slate-500">{label}</p>
                      </div>
                    </div>
                  ))}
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

        {/* Upload Dataset Panel */}
        <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#7C3AED]/8 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Upload Image Dataset</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Each image becomes one annotation task for your project</p>
            </div>
            {(files.length > 0 || zipFile || urlText || csvFile) && !isUploading && (
              <button onClick={reset} className="text-[11px] text-slate-500 hover:text-slate-300 transition-colors">
                Reset
              </button>
            )}
          </div>

          {/* Tab bar */}
          <div className="flex border-b border-[#7C3AED]/8 overflow-x-auto">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => { setTab(t.id); setResult(null); }}
                className={cn(
                  "flex items-center gap-2 px-4 py-3 text-xs font-medium whitespace-nowrap transition-all border-b-2",
                  tab === t.id
                    ? "border-[#7C3AED] text-[#A78BFA] bg-[#7C3AED]/5"
                    : "border-transparent text-slate-500 hover:text-slate-300"
                )}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-5">
            {/* ── Success banner ── */}
            {result && (
              <div className={cn(
                "flex items-start gap-3 px-4 py-3 rounded-xl border mb-4",
                result.created > 0
                  ? "bg-emerald-500/10 border-emerald-500/20"
                  : "bg-red-500/10 border-red-500/20"
              )}>
                <CheckCircle2 className={cn("w-4 h-4 mt-0.5 flex-shrink-0", result.created > 0 ? "text-emerald-400" : "text-red-400")} />
                <div>
                  <p className={cn("text-sm font-medium", result.created > 0 ? "text-emerald-300" : "text-red-300")}>
                    {result.created > 0
                      ? `${result.created} task${result.created !== 1 ? "s" : ""} created successfully`
                      : "No tasks could be created"}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {result.created > 0
                      ? `${result.created} image${result.created !== 1 ? "s" : ""} queued for annotation`
                      : "Check your input and try again"}
                    {result.failed > 0 && ` · ${result.failed} failed`}
                  </p>
                </div>
              </div>
            )}

            {/* ════ TAB: Images ════ */}
            {tab === "images" && (
              <div className="space-y-4">
                <div
                  onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={onDrop}
                  onClick={() => imgInputRef.current?.click()}
                  className={cn(
                    "border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all",
                    isDragging ? "border-[#7C3AED] bg-[#7C3AED]/10" : "border-[#7C3AED]/20 hover:border-[#7C3AED]/40 hover:bg-[#7C3AED]/5"
                  )}
                >
                  <UploadCloud className={cn("w-8 h-8 mx-auto mb-3 transition-colors", isDragging ? "text-[#A78BFA]" : "text-[#7C3AED]/50")} />
                  <p className="text-sm font-medium text-slate-300">Drag & drop images here</p>
                  <p className="text-[11px] text-slate-500 mt-1">PNG · JPG · WEBP · GIF · BMP supported</p>
                  <input ref={imgInputRef} type="file" accept="image/*" multiple className="hidden"
                    onChange={(e) => e.target.files && addFiles(e.target.files)} />
                </div>

                {files.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
                    {files.map((entry, idx) => (
                      <div key={idx} className="relative group rounded-lg overflow-hidden bg-[#1C1730] border border-[#7C3AED]/10 aspect-square">
                        <img src={entry.preview} alt={entry.file.name} className="w-full h-full object-cover" />
                        {entry.status === "uploading" && (
                          <div className="absolute inset-0 bg-[#09071A]/70 flex items-center justify-center">
                            <Loader2 className="w-4 h-4 text-[#A78BFA] animate-spin" />
                          </div>
                        )}
                        {entry.status === "done" && (
                          <div className="absolute inset-0 bg-emerald-900/40 flex items-center justify-center">
                            <CheckCheck className="w-4 h-4 text-emerald-400" />
                          </div>
                        )}
                        {entry.status === "error" && (
                          <div className="absolute inset-0 bg-red-900/40 flex items-center justify-center">
                            <X className="w-4 h-4 text-red-400" />
                          </div>
                        )}
                        {!isUploading && entry.status !== "done" && (
                          <button
                            onClick={(e) => { e.stopPropagation(); setFiles((p) => { URL.revokeObjectURL(p[idx].preview); return p.filter((_, i) => i !== idx); }); }}
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-[#09071A]/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X className="w-2.5 h-2.5 text-slate-300" />
                          </button>
                        )}
                      </div>
                    ))}
                    {!isUploading && (
                      <div onClick={() => imgInputRef.current?.click()}
                        className="aspect-square rounded-lg border-2 border-dashed border-[#7C3AED]/20 hover:border-[#7C3AED]/40 flex items-center justify-center cursor-pointer transition-colors">
                        <Image className="w-4 h-4 text-[#7C3AED]/40" />
                      </div>
                    )}
                  </div>
                )}

                {files.length > 0 && (
                  <div className="flex items-center justify-between pt-1">
                    <p className="text-[11px] text-slate-500">
                      {isUploading ? "Uploading…" : `${pendingImgFiles} to upload · ${doneImgFiles} done`}
                    </p>
                    <button onClick={uploadImages} disabled={isUploading || pendingImgFiles === 0}
                      className={cn("flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-all",
                        isUploading || pendingImgFiles === 0
                          ? "bg-[#7C3AED]/30 text-[#A78BFA]/50 cursor-not-allowed"
                          : "bg-[#7C3AED] hover:bg-[#6D28D9] text-white")}>
                      {isUploading ? <><Loader2 className="w-4 h-4 animate-spin" /> Uploading…</> : <><UploadCloud className="w-4 h-4" /> Upload {pendingImgFiles} Image{pendingImgFiles !== 1 ? "s" : ""}</>}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ════ TAB: ZIP ════ */}
            {tab === "zip" && (
              <div className="space-y-4">
                <div
                  onClick={() => zipInputRef.current?.click()}
                  className="border-2 border-dashed border-[#7C3AED]/20 hover:border-[#7C3AED]/40 hover:bg-[#7C3AED]/5 rounded-xl p-8 text-center cursor-pointer transition-all"
                >
                  <Archive className="w-8 h-8 mx-auto mb-3 text-[#7C3AED]/50" />
                  <p className="text-sm font-medium text-slate-300">Click to select a ZIP file</p>
                  <p className="text-[11px] text-slate-500 mt-1">Images inside the archive are automatically extracted</p>
                  <input ref={zipInputRef} type="file" accept=".zip,application/zip" className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleZipSelect(f); }} />
                </div>

                {zipFile && (
                  <div className="bg-[#1C1730] border border-[#7C3AED]/10 rounded-xl p-4">
                    <div className="flex items-center gap-3 mb-3">
                      <Archive className="w-5 h-5 text-[#A78BFA] flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white truncate">{zipFile.name}</p>
                        <p className="text-[11px] text-slate-500">{formatBytes(zipFile.size)} · {zipPreview.length} image{zipPreview.length !== 1 ? "s" : ""} detected</p>
                      </div>
                      {!isUploading && (
                        <button onClick={() => { setZipFile(null); setZipPreview([]); }} className="text-slate-500 hover:text-slate-300 transition-colors">
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {zipPreview.length > 0 && (
                      <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                        {zipPreview.slice(0, 20).map((name) => (
                          <div key={name} className="flex items-center gap-2 text-[11px] text-slate-400">
                            <ChevronRight className="w-3 h-3 text-[#7C3AED]/50 flex-shrink-0" />
                            <span className="truncate">{name}</span>
                          </div>
                        ))}
                        {zipPreview.length > 20 && (
                          <p className="text-[11px] text-slate-500 pl-5">…and {zipPreview.length - 20} more</p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {zipPreview.length > 0 && (
                  <div className="flex justify-end">
                    <button onClick={uploadZip} disabled={isUploading}
                      className={cn("flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-all",
                        isUploading ? "bg-[#7C3AED]/30 text-[#A78BFA]/50 cursor-not-allowed" : "bg-[#7C3AED] hover:bg-[#6D28D9] text-white")}>
                      {isUploading ? <><Loader2 className="w-4 h-4 animate-spin" /> Extracting & uploading…</> : <><UploadCloud className="w-4 h-4" /> Upload {zipPreview.length} Image{zipPreview.length !== 1 ? "s" : ""}</>}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ════ TAB: URLs ════ */}
            {tab === "urls" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-medium text-slate-400">Paste image URLs — one per line or comma-separated</label>
                  <textarea
                    value={urlText}
                    onChange={(e) => { setUrlText(e.target.value); setResult(null); }}
                    placeholder={"https://example.com/images/photo1.jpg\nhttps://example.com/images/photo2.png\nhttps://cdn.example.com/dataset/img003.webp"}
                    rows={8}
                    className="w-full bg-[#1C1730] border border-[#7C3AED]/15 rounded-xl px-4 py-3 text-xs text-slate-300 placeholder-slate-600 resize-none focus:outline-none focus:border-[#7C3AED]/40 font-mono leading-relaxed"
                  />
                </div>

                {parsedUrls.length > 0 && (
                  <div className="flex items-center justify-between px-3 py-2 bg-[#7C3AED]/8 rounded-lg">
                    <p className="text-[11px] text-[#A78BFA]">
                      {parsedUrls.length} valid URL{parsedUrls.length !== 1 ? "s" : ""} detected
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {urlText.split(/\n|,/).filter((s) => s.trim() && !s.trim().startsWith("http")).length > 0
                        ? `${urlText.split(/\n|,/).filter((s) => s.trim() && !s.trim().startsWith("http")).length} skipped (not a URL)`
                        : "All lines valid"}
                    </p>
                  </div>
                )}

                <div className="bg-[#1C1730] border border-[#7C3AED]/10 rounded-xl p-4 text-[11px] text-slate-500 space-y-1">
                  <p className="text-slate-400 font-medium mb-2">Supported sources</p>
                  {["Amazon S3 / Google Cloud Storage public URLs", "CDN URLs (Cloudflare, Fastly, etc.)", "Direct image links from any public server", "Presigned URLs from your own storage"].map((s) => (
                    <div key={s} className="flex items-center gap-2"><ChevronRight className="w-3 h-3 text-[#7C3AED]/50" />{s}</div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <button onClick={uploadUrls} disabled={isUploading || parsedUrls.length === 0}
                    className={cn("flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-all",
                      isUploading || parsedUrls.length === 0
                        ? "bg-[#7C3AED]/30 text-[#A78BFA]/50 cursor-not-allowed"
                        : "bg-[#7C3AED] hover:bg-[#6D28D9] text-white")}>
                    {isUploading ? <><Loader2 className="w-4 h-4 animate-spin" /> Creating tasks…</> : <><CheckCheck className="w-4 h-4" /> Create {parsedUrls.length} Task{parsedUrls.length !== 1 ? "s" : ""}</>}
                  </button>
                </div>
              </div>
            )}

            {/* ════ TAB: CSV ════ */}
            {tab === "csv" && (
              <div className="space-y-4">
                {!csvFile ? (
                  <div
                    onClick={() => csvInputRef.current?.click()}
                    className="border-2 border-dashed border-[#7C3AED]/20 hover:border-[#7C3AED]/40 hover:bg-[#7C3AED]/5 rounded-xl p-8 text-center cursor-pointer transition-all"
                  >
                    <FileSpreadsheet className="w-8 h-8 mx-auto mb-3 text-[#7C3AED]/50" />
                    <p className="text-sm font-medium text-slate-300">Click to select a CSV file</p>
                    <p className="text-[11px] text-slate-500 mt-1">We'll auto-detect the URL column</p>
                    <input ref={csvInputRef} type="file" accept=".csv,text/csv" className="hidden"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) handleCsvSelect(f); }} />
                  </div>
                ) : (
                  <div className="bg-[#1C1730] border border-[#7C3AED]/10 rounded-xl p-4">
                    <div className="flex items-center gap-3 mb-3">
                      <FileSpreadsheet className="w-5 h-5 text-[#A78BFA] flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white truncate">{csvFile.name}</p>
                        <p className="text-[11px] text-slate-500">{formatBytes(csvFile.size)}</p>
                      </div>
                      {!isUploading && (
                        <button onClick={() => { setCsvFile(null); setCsvUrls([]); setCsvError(""); }} className="text-slate-500 hover:text-slate-300 transition-colors">
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {csvError && <p className="text-xs text-red-400 mt-1">{csvError}</p>}

                    {csvUrls.length > 0 && (
                      <>
                        <p className="text-[11px] text-emerald-400 mb-2">{csvUrls.length} URL{csvUrls.length !== 1 ? "s" : ""} found</p>
                        <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                          {csvUrls.slice(0, 15).map((url, i) => (
                            <div key={i} className="flex items-center gap-2 text-[11px] text-slate-400">
                              <ChevronRight className="w-3 h-3 text-[#7C3AED]/50 flex-shrink-0" />
                              <span className="truncate font-mono">{url}</span>
                            </div>
                          ))}
                          {csvUrls.length > 15 && <p className="text-[11px] text-slate-500 pl-5">…and {csvUrls.length - 15} more</p>}
                        </div>
                      </>
                    )}
                  </div>
                )}

                <div className="bg-[#1C1730] border border-[#7C3AED]/10 rounded-xl p-4 text-[11px] text-slate-500 space-y-1">
                  <p className="text-slate-400 font-medium mb-2">Expected CSV format</p>
                  <div className="font-mono bg-[#09071A] rounded-lg p-3 text-[10px] text-slate-400 space-y-0.5">
                    <p className="text-[#A78BFA]">image_url,label,split</p>
                    <p>https://example.com/img1.jpg,cat,train</p>
                    <p>https://example.com/img2.png,dog,val</p>
                  </div>
                  <p className="mt-2">Column named <span className="text-slate-300">url</span>, <span className="text-slate-300">image_url</span>, <span className="text-slate-300">image</span>, or <span className="text-slate-300">link</span> is auto-detected. Other columns are ignored.</p>
                </div>

                {csvUrls.length > 0 && (
                  <div className="flex justify-end">
                    <button onClick={uploadCsv} disabled={isUploading}
                      className={cn("flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold transition-all",
                        isUploading ? "bg-[#7C3AED]/30 text-[#A78BFA]/50 cursor-not-allowed" : "bg-[#7C3AED] hover:bg-[#6D28D9] text-white")}>
                      {isUploading ? <><Loader2 className="w-4 h-4 animate-spin" /> Creating tasks…</> : <><CheckCheck className="w-4 h-4" /> Create {csvUrls.length} Task{csvUrls.length !== 1 ? "s" : ""}</>}
                    </button>
                  </div>
                )}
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
              <div><p className="text-[10px] text-slate-500 mb-0.5">SLA Status</p>
                <p className={cn("capitalize font-medium", { on_track: "text-emerald-400", at_risk: "text-amber-400", overdue: "text-red-400" }[p.slaStatus])}>
                  {p.slaStatus.replace("_", " ")}
                </p>
              </div>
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
          ) : (exports.data ?? []).filter((e) => e.status === "ready").length === 0 ? (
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
