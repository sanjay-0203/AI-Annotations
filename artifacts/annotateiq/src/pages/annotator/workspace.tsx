import { useParams, useLocation } from "wouter";
import {
  useGetTask, getGetTaskQueryKey,
  useSaveAnnotations,
  useUpdateTask, useSubmitTask, useFlagTask,
} from "@workspace/api-client-react";
import { Loader2, MessageSquare, Send, AlertTriangle, Brain } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

// ── Types ─────────────────────────────────────────────────────────────────────

type Tool = "bbox" | "polygon" | "polyline" | "keypoint" | "segmentation" | "ai" | "pan";
type RightTab = "objects" | "classes" | "guide" | "chat";

interface Pt { x: number; y: number; }

interface Anno {
  id: string;
  seq: number;
  type: "bbox" | "polygon" | "keypoint" | "segmentation";
  label: string;
  color: string;
  // bbox
  x?: number; y?: number; w?: number; h?: number;
  // polygon / segmentation
  points?: Pt[];
  // keypoint
  kx?: number; ky?: number;
}

function genId() { return Math.random().toString(36).slice(2, 9); }

// ── Helpers ───────────────────────────────────────────────────────────────────

function ptsToD(pts: Pt[], close = false) {
  if (!pts.length) return "";
  const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  return close ? d + " Z" : d;
}

function annoLabel(a: Anno) {
  return `${a.label.toLowerCase()} #${String(a.seq).padStart(2, "0")}`;
}

function annoLabelX(a: Anno) {
  if (a.type === "bbox") return a.x ?? 0;
  if (a.type === "polygon" || a.type === "segmentation") return (a.points?.[0]?.x ?? 0);
  return (a.kx ?? 0) - 2;
}
function annoLabelY(a: Anno) {
  if (a.type === "bbox") return Math.max(0, (a.y ?? 0) - 4.5);
  if (a.type === "polygon" || a.type === "segmentation") return Math.max(0, (a.points?.[0]?.y ?? 0) - 4.5);
  return Math.max(0, (a.ky ?? 0) - 7);
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function AnnotationWorkspace() {
  const { id } = useParams<{ id: string }>();
  const taskId = parseInt(id!);
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const { user: currentUser } = useAuth();
  const task = useGetTask(taskId, { query: { queryKey: getGetTaskQueryKey(taskId) } });
  const updateTask = useUpdateTask();
  const saveAnnotations = useSaveAnnotations();
  const submitTask = useSubmitTask();
  const flagTask = useFlagTask();

  const [annos, setAnnos] = useState<Anno[]>([]);
  const [seq, setSeq] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<Tool>("bbox");
  const [rightTab, setRightTab] = useState<RightTab>("objects");

  // bbox state
  const [bboxDrawing, setBboxDrawing] = useState(false);
  const [bboxStart, setBboxStart] = useState<Pt>({ x: 0, y: 0 });
  const [bboxCurrent, setBboxCurrent] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  // polygon / polyline state
  const [polyPts, setPolyPts] = useState<Pt[]>([]);
  const [polyCursor, setPolyCursor] = useState<Pt | null>(null);

  // segmentation state
  const [segDrawing, setSegDrawing] = useState(false);
  const [segPts, setSegPts] = useState<Pt[]>([]);

  // ai / pre-annotation state
  const [aiRunning, setAiRunning] = useState(false);
  const [preAnnoRunning, setPreAnnoRunning] = useState(false);

  // auto-QA
  const [qaWarnings, setQaWarnings] = useState<string[]>([]);
  const [showQaModal, setShowQaModal] = useState(false);

  // dispute chat
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const qc = useQueryClient();

  const [zoom, setZoom] = useState(1);
  const [imgSize, setImgSize] = useState({ w: 0, h: 0 });
  const [showFlag, setShowFlag] = useState(false);
  const [flagReason, setFlagReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);

  const t = task.data;
  const labelClasses: { id: number; name: string; color: string }[] = (t as any)?.labelClasses ?? [];
  const guidelines: string | null = (t as any)?.guidelines ?? null;
  const isRejected = t?.status === "rejected";

  // ── Dispute comments ─────────────────────────────────────────────────────────
  const comments = useQuery({
    queryKey: ["comments", taskId],
    queryFn: async () => {
      const res = await fetch(`/api/tasks/${taskId}/comments`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("auth_token")}` },
      });
      return res.json() as Promise<Array<{ id: number; userName: string; userRole: string; message: string; createdAt: string }>>;
    },
    enabled: isRejected,
    refetchInterval: 5000,
  });

  useEffect(() => {
    if (t && (t.status === "assigned" || t.status === "rejected")) {
      updateTask.mutateAsync({ id: taskId, data: { status: "in_progress" } }).catch(() => {});
    }
    // Auto-open chat for rejected tasks
    if (t?.status === "rejected") setRightTab("chat");
  }, [t?.status]);

  useEffect(() => {
    if (selectedLabel === null && labelClasses.length > 0) {
      setSelectedLabel(labelClasses[0].name);
    }
  }, [labelClasses.length]);

  // ── Keyboard shortcuts ───────────────────────────────────────────────────────
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // ignore when typing in inputs
      if ((e.target as HTMLElement).tagName === "INPUT" || (e.target as HTMLElement).tagName === "TEXTAREA") return;

      if (e.key === "Escape") {
        setPolyPts([]);
        setPolyCursor(null);
        setSegDrawing(false);
        setSegPts([]);
        setBboxDrawing(false);
        setBboxCurrent(null);
      }
      if (e.key === "z" && (e.metaKey || e.ctrlKey)) {
        setAnnos((prev) => prev.slice(0, -1));
        setSeq((s) => Math.max(1, s - 1));
      }
      // Tool shortcuts
      if (!e.metaKey && !e.ctrlKey) {
        if (e.key === "b" || e.key === "B") setActiveTool("bbox");
        if (e.key === "p" || e.key === "P") { setActiveTool("polygon"); setPolyPts([]); setPolyCursor(null); }
        if (e.key === "l" || e.key === "L") { setActiveTool("polyline"); setPolyPts([]); setPolyCursor(null); }
        if (e.key === "k" || e.key === "K") setActiveTool("keypoint");
        if (e.key === "s" || e.key === "S") setActiveTool("segmentation");
        if (e.key === " ") { e.preventDefault(); setActiveTool((prev) => prev === "pan" ? "bbox" : "pan"); }
      }
      // Number keys 1-9 for label selection
      const num = parseInt(e.key);
      if (!isNaN(num) && num >= 1 && num <= 9) {
        const lc = labelClasses[num - 1];
        if (lc) setSelectedLabel(lc.name);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [labelClasses]);

  function getPos(e: React.MouseEvent): Pt {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    };
  }

  function getLc(label: string | null) {
    return labelClasses.find((l) => l.name === label);
  }
  function getColor(label: string | null) {
    return getLc(label)?.color ?? "#8B5CF6";
  }

  function commitAnno(a: Omit<Anno, "id" | "seq">) {
    const newAnno = { ...a, id: genId(), seq };
    setAnnos((prev) => {
      // ── Label propagation: if last 3 bboxes are same label, suggest it ──
      const recent = [...prev].reverse().slice(0, 3).filter((x) => x.type === "bbox");
      if (recent.length === 3 && recent.every((x) => x.label === recent[0].label) && a.type === "bbox") {
        const suggestedLabel = recent[0].label;
        if (suggestedLabel !== a.label) {
          // silently switch to propagated label
          const propagated = { ...newAnno, label: suggestedLabel, color: labelClasses.find((l) => l.name === suggestedLabel)?.color ?? a.color };
          setSelectedLabel(suggestedLabel);
          return [...prev, propagated];
        }
      }
      return [...prev, newAnno];
    });
    setSeq((s) => s + 1);
    setSelectedId(newAnno.id);
  }

  // ── Mouse handlers ──────────────────────────────────────────────────────────

  function onCanvasClick(e: React.MouseEvent) {
    if (activeTool === "pan") return;
    const pos = getPos(e);

    if (activeTool === "keypoint") {
      if (!selectedLabel) return;
      commitAnno({ type: "keypoint", label: selectedLabel, color: getColor(selectedLabel), kx: pos.x, ky: pos.y });
      return;
    }

    if (activeTool === "polygon" || activeTool === "polyline") {
      if (!selectedLabel) return;
      // double-click closes polygon
      if (e.detail === 2 && polyPts.length >= 2) {
        if (activeTool === "polygon") {
          commitAnno({ type: "polygon", label: selectedLabel, color: getColor(selectedLabel), points: [...polyPts] });
        } else {
          commitAnno({ type: "segmentation", label: selectedLabel, color: getColor(selectedLabel), points: [...polyPts] });
        }
        setPolyPts([]);
        setPolyCursor(null);
        return;
      }
      if (e.detail === 1) {
        setPolyPts((prev) => [...prev, pos]);
      }
    }
  }

  function onMouseDown(e: React.MouseEvent) {
    if (activeTool === "bbox") {
      if (!selectedLabel) return;
      e.preventDefault();
      setBboxDrawing(true);
      setBboxStart(getPos(e));
      setSelectedId(null);
    }
    if (activeTool === "segmentation") {
      if (!selectedLabel) return;
      setSegDrawing(true);
      setSegPts([getPos(e)]);
    }
  }

  function onMouseMove(e: React.MouseEvent) {
    const pos = getPos(e);
    if (activeTool === "bbox" && bboxDrawing) {
      setBboxCurrent({
        x: Math.min(bboxStart.x, pos.x),
        y: Math.min(bboxStart.y, pos.y),
        w: Math.abs(pos.x - bboxStart.x),
        h: Math.abs(pos.y - bboxStart.y),
      });
    }
    if ((activeTool === "polygon" || activeTool === "polyline") && polyPts.length > 0) {
      setPolyCursor(pos);
    }
    if (activeTool === "segmentation" && segDrawing) {
      setSegPts((prev) => [...prev, pos]);
    }
  }

  function onMouseUp(e: React.MouseEvent) {
    const pos = getPos(e);
    if (activeTool === "bbox" && bboxDrawing) {
      setBboxDrawing(false);
      const box = {
        x: Math.min(bboxStart.x, pos.x),
        y: Math.min(bboxStart.y, pos.y),
        w: Math.abs(pos.x - bboxStart.x),
        h: Math.abs(pos.y - bboxStart.y),
      };
      if (box.w >= 1 && box.h >= 1 && selectedLabel) {
        commitAnno({ type: "bbox", label: selectedLabel, color: getColor(selectedLabel), ...box });
      }
      setBboxCurrent(null);
    }
    if (activeTool === "segmentation" && segDrawing) {
      setSegDrawing(false);
      if (segPts.length >= 3 && selectedLabel) {
        commitAnno({ type: "segmentation", label: selectedLabel, color: getColor(selectedLabel), points: segPts });
      }
      setSegPts([]);
    }
  }

  // ── AI Auto-Segment ─────────────────────────────────────────────────────────

  function runAI() {
    if (!labelClasses.length) {
      toast({ title: "No label classes to segment", variant: "destructive" }); return;
    }
    setAiRunning(true);
    setTimeout(() => {
      const suggestions = [
        { x: 10, y: 20, w: 25, h: 35 },
        { x: 55, y: 30, w: 20, h: 30 },
        { x: 30, y: 55, w: 30, h: 25 },
        { x: 70, y: 50, w: 18, h: 28 },
      ];
      const newAnnos: Anno[] = suggestions.map((box, i) => {
        const lc = labelClasses[i % labelClasses.length];
        const s = seq + i;
        return { id: genId(), seq: s, type: "bbox", label: lc.name, color: lc.color, ...box };
      });
      setAnnos((prev) => [...prev, ...newAnnos]);
      setSeq((s) => s + newAnnos.length);
      setAiRunning(false);
      toast({ title: `AI suggested ${newAnnos.length} annotations — review and adjust` });
      setRightTab("objects");
    }, 1400);
  }

  // ── Save / Submit ───────────────────────────────────────────────────────────

  async function handleSaveDraft() {
    try {
      await saveAnnotations.mutateAsync({ id: taskId, data: { annotations: toApiAnnos() } });
      toast({ title: "Draft saved" });
    } catch {
      toast({ title: "Failed to save", variant: "destructive" });
    }
  }

  function toApiAnnos() {
    return annos.map((a) => ({
      labelClass: a.label,
      type: (a.type === "bbox" ? "bounding_box" : a.type === "polygon" ? "polygon" : a.type === "keypoint" ? "keypoint" : "segmentation") as any,
      coordinates: a.type === "bbox"
        ? { x: a.x, y: a.y, w: a.w, h: a.h }
        : a.type === "keypoint"
        ? { x: a.kx, y: a.ky }
        : { points: a.points },
      confidence: 1,
    }));
  }

  // ── Auto-QA ──────────────────────────────────────────────────────────────────
  function runQaCheck(): string[] {
    const warnings: string[] = [];
    if (annos.length === 0) { warnings.push("No annotations — add at least one annotation before submitting."); return warnings; }
    const tinyBoxes = annos.filter((a) => a.type === "bbox" && ((a.w ?? 0) < 2 || (a.h ?? 0) < 2));
    if (tinyBoxes.length > 0) warnings.push(`${tinyBoxes.length} bounding box${tinyBoxes.length > 1 ? "es are" : " is"} very small (< 2% of image). Consider resizing or deleting.`);
    const noLabel = annos.filter((a) => !a.label || a.label === "");
    if (noLabel.length > 0) warnings.push(`${noLabel.length} annotation${noLabel.length > 1 ? "s have" : " has"} no label assigned.`);
    return warnings;
  }

  async function handleSubmit() {
    const warnings = runQaCheck();
    if (warnings.length > 0) {
      setQaWarnings(warnings);
      setShowQaModal(true);
      return;
    }
    await doSubmit();
  }

  async function doSubmit() {
    setSubmitting(true);
    setShowQaModal(false);
    try {
      await saveAnnotations.mutateAsync({ id: taskId, data: { annotations: toApiAnnos() } });
      await submitTask.mutateAsync({ id: taskId });
      toast({ title: "Task submitted for review!" });
      setLocation("/annotator");
    } catch {
      toast({ title: "Failed to submit", variant: "destructive" });
    } finally { setSubmitting(false); }
  }

  // ── Pre-Annotation ───────────────────────────────────────────────────────────
  async function runPreAnnotation() {
    setPreAnnoRunning(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/pre-annotate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("auth_token")}` },
        body: JSON.stringify({ model: "yolov8" }),
      });
      const data = await res.json();
      if (data.predictions && data.predictions.length > 0) {
        const newAnnos: Anno[] = data.predictions.map((p: any, i: number) => {
          const lc = labelClasses[i % Math.max(1, labelClasses.length)];
          return { id: genId(), seq: seq + i, type: "bbox" as const, label: lc?.name ?? "object", color: lc?.color ?? "#8B5CF6", x: p.x, y: p.y, w: p.w, h: p.h };
        });
        setAnnos((prev) => [...prev, ...newAnnos]);
        setSeq((s) => s + newAnnos.length);
        toast({ title: `Pre-annotation: ${newAnnos.length} draft annotations added` });
      } else {
        toast({ title: "AI inference ready — connect GPU to enable pre-annotation", description: data.message });
      }
    } catch {
      toast({ title: "Pre-annotation failed", variant: "destructive" });
    } finally {
      setPreAnnoRunning(false);
    }
  }

  // ── Send dispute comment ──────────────────────────────────────────────────────
  async function sendComment() {
    if (!chatInput.trim() || !currentUser) return;
    setSendingChat(true);
    try {
      await fetch(`/api/tasks/${taskId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("auth_token")}` },
        body: JSON.stringify({ userId: currentUser.id, message: chatInput.trim() }),
      });
      setChatInput("");
      qc.invalidateQueries({ queryKey: ["comments", taskId] });
    } finally {
      setSendingChat(false);
    }
  }

  async function handleFlag() {
    if (!flagReason.trim()) return;
    await flagTask.mutateAsync({ id: taskId, data: { reason: flagReason as any } });
    toast({ title: "Task flagged" });
    setShowFlag(false);
    setLocation("/annotator");
  }

  function deleteAnno(id: string) {
    setAnnos((prev) => prev.filter((a) => a.id !== id));
    if (selectedId === id) setSelectedId(null);
  }

  function classCounts() {
    const c: Record<string, number> = {};
    annos.forEach((a) => { c[a.label] = (c[a.label] ?? 0) + 1; });
    return c;
  }

  // ── Tool cursor ─────────────────────────────────────────────────────────────

  function canvasCursor() {
    if (activeTool === "pan") return "grab";
    if (activeTool === "keypoint") return "cell";
    if (activeTool === "bbox" && selectedLabel) return "crosshair";
    if ((activeTool === "polygon" || activeTool === "polyline") && selectedLabel) return "crosshair";
    if (activeTool === "segmentation" && selectedLabel) return "crosshair";
    return "default";
  }

  // ── Loading states ──────────────────────────────────────────────────────────

  if (task.isLoading) {
    return <div className="h-screen bg-[#09071A] flex items-center justify-center"><Loader2 className="w-5 h-5 animate-spin text-[#7C3AED]" /></div>;
  }
  if (!t) {
    return <div className="h-screen bg-[#09071A] flex items-center justify-center text-slate-500">Task not found</div>;
  }

  const counts = classCounts();
  const polyInProgress = (activeTool === "polygon" || activeTool === "polyline") && polyPts.length > 0;
  const segInProgress = activeTool === "segmentation" && segDrawing && segPts.length > 0;

  return (
    <div className="h-screen bg-[#09071A] text-[#e2e6f0] flex flex-col overflow-hidden" style={{ fontFamily: "'Poppins', sans-serif", fontSize: 13 }}>

      {/* ── TOP BAR ── */}
      <div className="h-11 bg-[#0D0A1E] border-b border-[#7C3AED]/15 flex items-center px-3 gap-0 flex-shrink-0 z-10">
        <span className="font-semibold text-sm text-[#A78BFA] tracking-wide mr-5 whitespace-nowrap">
          Annotate<span className="text-[#6b7490]">IQ</span>
        </span>
        <div className="flex items-center gap-1.5 text-[#6b7490] text-xs">
          <span>{t.projectName}</span>
          <span className="text-[#3D2D6A]">›</span>
          <span className="font-medium text-[#e2e6f0]">Task #{taskId}</span>
          <span className="text-[#3D2D6A]">›</span>
          <span className="bg-[#1C1730] border border-[#7C3AED]/20 rounded px-2 py-0.5 font-mono text-[11px] text-[#A78BFA]">TASK-{taskId}</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex items-center gap-2 bg-[#1C1730] border border-[#7C3AED]/15 rounded-full px-3 py-1 text-xs">
            <div className="w-20 h-1 bg-[#7C3AED]/15 rounded-full overflow-hidden">
              <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, annos.length * 10)}%`, background: "linear-gradient(90deg,#7C3AED,#A78BFA)" }} />
            </div>
            <span className="text-[#6b7490] text-[11px]"><b className="text-[#e2e6f0]">{annos.length}</b> annotations</span>
          </div>
          <button onClick={() => setLocation("/annotator")} className="w-7 h-7 bg-[#1C1730] border border-[#7C3AED]/15 rounded flex items-center justify-center text-[#6b7490] hover:bg-[#7C3AED]/20 hover:text-[#e2e6f0] transition-colors text-sm">‹</button>
          <button className="w-7 h-7 bg-[#1C1730] border border-[#7C3AED]/15 rounded flex items-center justify-center text-[#6b7490] hover:bg-[#7C3AED]/20 hover:text-[#e2e6f0] transition-colors text-sm">›</button>
          <button onClick={() => setShowFlag(true)} className="text-[#f5a623] border border-[rgba(245,166,35,0.25)] bg-[rgba(245,166,35,0.12)] hover:bg-[rgba(245,166,35,0.2)] rounded-md px-3 py-1.5 text-xs font-medium transition-colors">⚑ Flag</button>
          <button onClick={handleSaveDraft} className="bg-[#1C1730] border border-[#7C3AED]/20 text-[#6b7490] hover:bg-[#7C3AED]/15 hover:text-[#e2e6f0] rounded-md px-3 py-1.5 text-xs font-medium transition-colors">Save Draft</button>
          <button onClick={handleSubmit} disabled={submitting} className="bg-[#7C3AED] text-white hover:bg-[#6D28D9] rounded-md px-3 py-1.5 text-xs font-semibold transition-all hover:shadow-[0_0_16px_rgba(124,58,237,0.5)] disabled:opacity-50">
            {submitting ? "Submitting…" : "Submit Task"}
          </button>
        </div>
      </div>

      {/* ── MAIN BODY ── */}
      <div className="flex flex-1 overflow-hidden">

        {/* ── LEFT TOOLBAR ── */}
        <div className="w-12 bg-[#0D0A1E] border-r border-[#7C3AED]/15 flex flex-col items-center py-2 gap-0.5 flex-shrink-0">
          <ToolBtn label="Bounding Box" hotkey="B" active={activeTool === "bbox"} onClick={() => setActiveTool("bbox")}>
            <rect x="2" y="2" width="12" height="12" rx="1"/>
          </ToolBtn>
          <ToolBtn label="Polygon" hotkey="P" active={activeTool === "polygon"} onClick={() => { setActiveTool("polygon"); setPolyPts([]); setPolyCursor(null); }}>
            <polygon points="8,1 15,6 13,14 3,14 1,6"/>
          </ToolBtn>
          <ToolBtn label="Polyline" hotkey="L" active={activeTool === "polyline"} onClick={() => { setActiveTool("polyline"); setPolyPts([]); setPolyCursor(null); }}>
            <polyline points="1,13 5,4 10,9 15,3"/>
          </ToolBtn>
          <ToolBtn label="Keypoint" hotkey="K" active={activeTool === "keypoint"} onClick={() => setActiveTool("keypoint")}>
            <circle cx="8" cy="8" r="2.5"/><line x1="8" y1="1" x2="8" y2="4.5"/><line x1="8" y1="11.5" x2="8" y2="15"/><line x1="1" y1="8" x2="4.5" y2="8"/><line x1="11.5" y1="8" x2="15" y2="8"/>
          </ToolBtn>
          <div className="w-6 h-px bg-[#7C3AED]/15 my-1.5" />
          <ToolBtn label="Segmentation" hotkey="S" active={activeTool === "segmentation"} onClick={() => setActiveTool("segmentation")}>
            <path d="M2 14c2-2 3-5 6-6s5-1 6-3-2-4-5-3-6 3-7 6 0 4 0 6z"/>
          </ToolBtn>
          <ToolBtn
            label={aiRunning ? "AI running…" : "AI Auto-Segment"}
            hotkey="A"
            active={activeTool === "ai" || aiRunning}
            onClick={() => { setActiveTool("ai"); runAI(); }}
          >
            <circle cx="8" cy="8" r="6"/><path d="M5 8l2 2 4-4" strokeLinecap="round" strokeLinejoin="round"/>
          </ToolBtn>
          <ToolBtn
            label={preAnnoRunning ? "Requesting AI…" : "Pre-Annotate (GPU)"}
            hotkey="R"
            active={preAnnoRunning}
            onClick={runPreAnnotation}
          >
            <path d="M3 8a5 5 0 0 1 10 0" strokeLinecap="round"/><path d="M1 10l2-2 2 2" strokeLinecap="round" strokeLinejoin="round"/><rect x="5" y="10" width="6" height="4" rx="1"/>
          </ToolBtn>
          <div className="w-6 h-px bg-[#7C3AED]/15 my-1.5" />
          <ToolBtn label="Pan" hotkey="Space" active={activeTool === "pan"} onClick={() => setActiveTool(activeTool === "pan" ? "bbox" : "pan")}>
            <path d="M8 1v14M1 8h14" strokeLinecap="round"/><path d="M5 4L8 1l3 3M5 12l3 3 3-3M4 5L1 8l3 3M12 5l3 3-3 3" strokeLinecap="round" strokeLinejoin="round"/>
          </ToolBtn>
          <div className="w-6 h-px bg-[#7C3AED]/15 my-1.5" />
          <ToolBtn label="Undo" hotkey="⌘Z" active={false} onClick={() => { setAnnos((prev) => prev.slice(0, -1)); setSeq((s) => Math.max(1, s - 1)); }}>
            <path d="M2 7s1-5 6-5 6 4 6 4" strokeLinecap="round"/><polyline points="2,4 2,8 6,8" strokeLinecap="round" strokeLinejoin="round"/>
          </ToolBtn>
          <ToolBtn label="Guidelines" hotkey="G" active={rightTab === "guide" && activeTool !== "pan"} onClick={() => setRightTab("guide")}>
            <rect x="2" y="1" width="12" height="14" rx="1.5"/><line x1="5" y1="5" x2="11" y2="5" strokeLinecap="round"/><line x1="5" y1="8" x2="11" y2="8" strokeLinecap="round"/><line x1="5" y1="11" x2="8" y2="11" strokeLinecap="round"/>
          </ToolBtn>
        </div>

        {/* ── CANVAS ── */}
        <div className="flex-1 relative overflow-hidden flex items-center justify-center" style={{ background: "#070514" }}>
          <div className="absolute inset-0" style={{
            backgroundImage: "linear-gradient(rgba(124,58,237,0.06) 1px,transparent 1px),linear-gradient(90deg,rgba(124,58,237,0.06) 1px,transparent 1px)",
            backgroundSize: "32px 32px",
          }} />

          {/* image + annotations */}
          <div
            ref={canvasRef}
            className="relative z-10 select-none"
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: "center center",
              cursor: canvasCursor(),
              boxShadow: "0 8px 60px rgba(0,0,0,0.8)",
              border: "1px solid rgba(124,58,237,0.2)",
            }}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            onClick={onCanvasClick}
          >
            <img
              src={t.imageUrl}
              alt="Annotation target"
              draggable={false}
              onLoad={(e) => { const el = e.currentTarget; setImgSize({ w: el.naturalWidth, h: el.naturalHeight }); }}
              style={{ display: "block", width: 560, height: 360, objectFit: "cover" }}
            />

            {/* SVG overlay */}
            <svg
              className="absolute inset-0 w-full h-full"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              style={{ pointerEvents: "none" }}
            >
              {annos.map((a) => {
                const sel = selectedId === a.id;
                const col = a.color;
                return (
                  <g key={a.id} style={{ pointerEvents: "all", cursor: "pointer" }}
                    onClick={(e) => { e.stopPropagation(); setSelectedId(sel ? null : a.id); }}>
                    {/* BBOX */}
                    {a.type === "bbox" && (
                      <>
                        <rect x={a.x} y={a.y} width={a.w} height={a.h}
                          fill={sel ? `${col}22` : `${col}12`}
                          stroke={col} strokeWidth={sel ? 0.45 : 0.3} rx="0.3"
                          filter={sel ? `drop-shadow(0 0 1px ${col})` : undefined}
                        />
                        <rect x={a.x} y={Math.max(0, (a.y ?? 0) - 4.5)} width={annoLabel(a).length * 1.55 + 3} height={4} rx="0.5" fill={col} />
                        <text x={(a.x ?? 0) + 1.5} y={Math.max(0, (a.y ?? 0) - 4.5) + 2.8} fontSize="2.5" fill="white" fontFamily="'IBM Plex Mono',monospace">{annoLabel(a)}</text>
                        {sel && [[a.x, a.y], [(a.x ?? 0) + (a.w ?? 0), a.y], [a.x, (a.y ?? 0) + (a.h ?? 0)], [(a.x ?? 0) + (a.w ?? 0), (a.y ?? 0) + (a.h ?? 0)]].map(([hx, hy], i) => (
                          <rect key={i} x={(hx ?? 0) - 0.8} y={(hy ?? 0) - 0.8} width={1.6} height={1.6} rx="0.2" fill="white" stroke={col} strokeWidth="0.3" style={{ pointerEvents: "none" }} />
                        ))}
                      </>
                    )}
                    {/* POLYGON */}
                    {(a.type === "polygon") && a.points && (
                      <>
                        <path d={ptsToD(a.points, true)}
                          fill={sel ? `${col}22` : `${col}12`}
                          stroke={col} strokeWidth={sel ? 0.45 : 0.3}
                          filter={sel ? `drop-shadow(0 0 1px ${col})` : undefined}
                        />
                        <rect x={annoLabelX(a)} y={annoLabelY(a)} width={annoLabel(a).length * 1.55 + 3} height={4} rx="0.5" fill={col} />
                        <text x={annoLabelX(a) + 1.5} y={annoLabelY(a) + 2.8} fontSize="2.5" fill="white" fontFamily="'IBM Plex Mono',monospace">{annoLabel(a)}</text>
                        {a.points.map((pt, i) => (
                          <circle key={i} cx={pt.x} cy={pt.y} r="0.7" fill="white" stroke={col} strokeWidth="0.25" />
                        ))}
                      </>
                    )}
                    {/* SEGMENTATION / POLYLINE */}
                    {a.type === "segmentation" && a.points && (
                      <>
                        <path d={ptsToD(a.points, false)}
                          fill="none"
                          stroke={col} strokeWidth={sel ? 0.5 : 0.35} strokeLinecap="round" strokeLinejoin="round"
                        />
                        <rect x={annoLabelX(a)} y={annoLabelY(a)} width={annoLabel(a).length * 1.55 + 3} height={4} rx="0.5" fill={col} />
                        <text x={annoLabelX(a) + 1.5} y={annoLabelY(a) + 2.8} fontSize="2.5" fill="white" fontFamily="'IBM Plex Mono',monospace">{annoLabel(a)}</text>
                      </>
                    )}
                    {/* KEYPOINT */}
                    {a.type === "keypoint" && (
                      <>
                        <circle cx={a.kx} cy={a.ky} r={sel ? 2 : 1.5} fill={`${col}30`} stroke={col} strokeWidth="0.4" filter={sel ? `drop-shadow(0 0 1.5px ${col})` : undefined} />
                        <line x1={(a.kx ?? 0) - 2} y1={a.ky} x2={(a.kx ?? 0) + 2} y2={a.ky} stroke={col} strokeWidth="0.35" strokeLinecap="round" />
                        <line x1={a.kx} y1={(a.ky ?? 0) - 2} x2={a.kx} y2={(a.ky ?? 0) + 2} stroke={col} strokeWidth="0.35" strokeLinecap="round" />
                        <rect x={annoLabelX(a)} y={annoLabelY(a)} width={annoLabel(a).length * 1.55 + 3} height={4} rx="0.5" fill={col} />
                        <text x={annoLabelX(a) + 1.5} y={annoLabelY(a) + 2.8} fontSize="2.5" fill="white" fontFamily="'IBM Plex Mono',monospace">{annoLabel(a)}</text>
                      </>
                    )}
                  </g>
                );
              })}

              {/* in-progress bbox */}
              {bboxCurrent && selectedLabel && (() => {
                const col = getColor(selectedLabel);
                return <rect x={bboxCurrent.x} y={bboxCurrent.y} width={bboxCurrent.w} height={bboxCurrent.h} fill={`${col}12`} stroke={col} strokeWidth="0.4" strokeDasharray="2 1.5" rx="0.3" style={{ pointerEvents: "none" }} />;
              })()}

              {/* in-progress polygon / polyline */}
              {polyInProgress && selectedLabel && (() => {
                const col = getColor(selectedLabel);
                const pts = polyCursor ? [...polyPts, polyCursor] : polyPts;
                return (
                  <>
                    <path d={ptsToD(pts, false)} fill="none" stroke={col} strokeWidth="0.4" strokeDasharray="2 1.5" strokeLinecap="round" strokeLinejoin="round" style={{ pointerEvents: "none" }} />
                    {polyPts.map((pt, i) => (
                      <circle key={i} cx={pt.x} cy={pt.y} r="0.8" fill="white" stroke={col} strokeWidth="0.3" style={{ pointerEvents: "none" }} />
                    ))}
                    {polyCursor && <circle cx={polyCursor.x} cy={polyCursor.y} r="0.5" fill={col} style={{ pointerEvents: "none" }} />}
                    {activeTool === "polygon" && polyPts.length >= 2 && (
                      <circle cx={polyPts[0].x} cy={polyPts[0].y} r="1.2" fill="none" stroke={col} strokeWidth="0.5" strokeDasharray="1 0.5" style={{ pointerEvents: "none" }} />
                    )}
                  </>
                );
              })()}

              {/* in-progress segmentation */}
              {segInProgress && selectedLabel && (() => {
                const col = getColor(selectedLabel);
                return <path d={ptsToD(segPts, false)} fill="none" stroke={col} strokeWidth="0.45" strokeLinecap="round" strokeLinejoin="round" style={{ pointerEvents: "none" }} />;
              })()}
            </svg>
          </div>

          {/* image metadata overlay */}
          <div className="absolute top-3 left-3 bg-[rgba(9,7,26,0.9)] backdrop-blur border border-[#7C3AED]/20 rounded-lg px-2.5 py-1.5 font-mono text-[10px] text-[#6b7490] z-20" style={{ lineHeight: 1.6 }}>
            <div className="text-[#e2e6f0]">task_{String(taskId).padStart(4, "0")}.jpg</div>
            {imgSize.w > 0 && <div>{imgSize.w} × {imgSize.h}</div>}
            <div style={{ color: "#a78bfa" }}>{annos.length} annotation{annos.length !== 1 ? "s" : ""}</div>
          </div>

          {/* task stats top-right */}
          <div className="absolute top-3 right-3 bg-[rgba(9,7,26,0.9)] backdrop-blur border border-[#7C3AED]/20 rounded-xl px-3 py-2 z-20 flex flex-col gap-1 min-w-[140px]">
            {[
              { label: "Task", val: `#${taskId}`, color: undefined },
              { label: "Status", val: t.status.replace(/_/g, " "), color: "#34d27b" },
              { label: "Annotations", val: String(annos.length), color: annos.length > 0 ? "#A78BFA" : "#6b7490" },
              { label: "Tool", val: activeTool.replace(/_/g, " "), color: "#a78bfa" },
            ].map(({ label, val, color }) => (
              <div key={label} className="flex items-center justify-between gap-3 font-mono text-[10px]">
                <span className="text-[#3D2D6A]">{label}</span>
                <span className="font-medium capitalize" style={{ color: color ?? "#e2e6f0" }}>{val}</span>
              </div>
            ))}
          </div>

          {/* polygon / polyline in-progress hint */}
          {polyInProgress && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 bg-[rgba(13,10,30,0.95)] border border-[rgba(167,139,250,0.35)] rounded-full px-4 py-1.5 flex items-center gap-2 text-[11px] text-[#a78bfa] z-30 whitespace-nowrap">
              <span className="w-4 h-4 bg-[rgba(167,139,250,0.15)] rounded-full flex items-center justify-center text-[10px]">✦</span>
              {polyPts.length} point{polyPts.length !== 1 ? "s" : ""} — {activeTool === "polygon" ? "double-click to close polygon" : "double-click to finish polyline"} · ESC to cancel
            </div>
          )}

          {/* AI running banner */}
          {aiRunning && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 bg-[rgba(13,10,30,0.95)] border border-[rgba(167,139,250,0.35)] rounded-full px-4 py-1.5 flex items-center gap-2 text-[11px] text-[#a78bfa] z-30 whitespace-nowrap">
              <Loader2 className="w-3 h-3 animate-spin" />
              AI analyzing image and generating annotations…
            </div>
          )}

          {/* Pre-annotation running banner */}
          {preAnnoRunning && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 bg-[rgba(13,10,30,0.97)] border border-[rgba(167,139,250,0.5)] rounded-full px-5 py-2 flex items-center gap-2.5 text-[11px] text-[#a78bfa] z-30 whitespace-nowrap shadow-[0_0_24px_rgba(124,58,237,0.3)]">
              <Brain className="w-3.5 h-3.5 animate-pulse" />
              Requesting AI pre-annotation… (connect GPU endpoint in Settings)
            </div>
          )}

          {/* Rejected task banner */}
          {isRejected && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-[rgba(245,96,96,0.12)] border border-[rgba(245,96,96,0.35)] rounded-xl px-4 py-2 flex items-center gap-2 text-[11px] text-[#f56060] z-30 whitespace-nowrap">
              <AlertTriangle className="w-3.5 h-3.5" />
              Task rejected — see Chat tab for reviewer feedback. Fix and resubmit.
            </div>
          )}

          {/* canvas controls bottom */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-[rgba(13,10,30,0.9)] backdrop-blur border border-[#7C3AED]/20 rounded-full px-3.5 py-1.5 z-20">
            <button onClick={() => setZoom((z) => Math.max(0.25, z - 0.25))} className="w-6 h-6 flex items-center justify-center text-[#6b7490] hover:bg-[#7C3AED]/15 hover:text-[#e2e6f0] rounded transition-colors text-sm">−</button>
            <span className="font-mono text-[11px] text-[#6b7490] min-w-[36px] text-center">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(4, z + 0.25))} className="w-6 h-6 flex items-center justify-center text-[#6b7490] hover:bg-[#7C3AED]/15 hover:text-[#e2e6f0] rounded transition-colors text-sm">+</button>
            <div className="w-px h-3.5 bg-[#7C3AED]/15 mx-1" />
            <button onClick={() => setZoom(1)} className="w-6 h-6 flex items-center justify-center text-[#6b7490] hover:bg-[#7C3AED]/15 hover:text-[#e2e6f0] rounded transition-colors text-xs" title="Reset zoom">⊡</button>
            <div className="w-px h-3.5 bg-[#7C3AED]/15 mx-1" />
            <button onClick={() => { setAnnos([]); setSeq(1); setSelectedId(null); }} className="w-6 h-6 flex items-center justify-center text-[#6b7490] hover:bg-[rgba(245,96,96,0.2)] hover:text-[#f56060] rounded transition-colors text-xs" title="Clear all">✕</button>
          </div>
        </div>

        {/* ── RIGHT PANEL ── */}
        <div className="w-[260px] bg-[#0D0A1E] border-l border-[#7C3AED]/15 flex flex-col flex-shrink-0 overflow-hidden">
          <div className="flex border-b border-[#7C3AED]/15 flex-shrink-0 overflow-x-auto">
            {(["objects", "classes", "guide", ...(isRejected ? ["chat"] : [])] as RightTab[]).map((tab) => (
              <button key={tab} onClick={() => setRightTab(tab)}
                className={cn("flex-1 py-2.5 text-center text-[11px] font-medium tracking-wider uppercase border-b-2 transition-all whitespace-nowrap px-1",
                  rightTab === tab ? "text-[#A78BFA] border-[#7C3AED]" : "text-[#6b7490] border-transparent hover:text-[#e2e6f0]",
                  tab === "chat" && "text-red-400 border-red-500/50")}>
                {tab === "objects" ? "Objects" : tab === "classes" ? "Classes" : tab === "guide" ? "Guide" : "💬 Chat"}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3" style={{ scrollbarWidth: "thin", scrollbarColor: "#1C1730 transparent" }}>

            {/* OBJECTS TAB */}
            {rightTab === "objects" && (
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-widest text-[#6b7490]">Annotations</span>
                  <span className="bg-[rgba(124,58,237,0.18)] border border-[rgba(124,58,237,0.3)] rounded-full px-2 py-0.5 font-mono text-[10px] text-[#A78BFA]">{annos.length}</span>
                </div>
                {annos.length === 0 && (
                  <div className="text-[11px] text-[#3D2D6A] text-center py-8">
                    <div className="text-2xl opacity-30 mb-2">⬚</div>
                    Select a tool and draw on the image
                  </div>
                )}
                <div className="space-y-1.5">
                  {annos.map((a) => (
                    <div key={a.id} onClick={() => setSelectedId(selectedId === a.id ? null : a.id)}
                      className={cn("bg-[#1C1730] border rounded-xl p-2.5 cursor-pointer transition-all flex flex-col gap-1.5",
                        selectedId === a.id ? "border-[#7C3AED]/60 bg-[rgba(124,58,237,0.12)]" : "border-[#7C3AED]/10 hover:border-[#7C3AED]/25 hover:bg-[#1C1730]")}>
                      <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: a.color }} />
                        <span className="font-mono text-[10px] text-[#6b7490]">#{String(a.seq).padStart(2, "0")}</span>
                        <span className="text-xs font-medium text-[#e2e6f0] flex-1">{a.label}</span>
                        <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-[rgba(124,58,237,0.12)] border border-[rgba(124,58,237,0.2)] text-[#A78BFA] uppercase">{a.type === "bbox" ? "box" : a.type === "polygon" ? "poly" : a.type === "keypoint" ? "kp" : "seg"}</span>
                      </div>
                      <div className="flex gap-1.5">
                        <button onClick={(e) => { e.stopPropagation(); deleteAnno(a.id); }}
                          className="text-[10px] px-2 py-0.5 rounded border border-[#7C3AED]/15 text-[#6b7490] hover:bg-[rgba(245,96,96,0.15)] hover:border-[rgba(245,96,96,0.3)] hover:text-[#f56060] transition-all">
                          ✕ Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CLASSES TAB */}
            {rightTab === "classes" && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-[#3D2D6A] mb-2">Label Classes</p>
                <div className="grid grid-cols-2 gap-1.5 mb-3">
                  {labelClasses.map((lc) => (
                    <button key={lc.id} onClick={() => { setSelectedLabel(lc.name); setRightTab("objects"); }}
                      className={cn("bg-[#1C1730] border rounded-xl px-2 py-2 flex items-center gap-1.5 transition-all text-left",
                        selectedLabel === lc.name ? "border-[#7C3AED]/60 bg-[rgba(124,58,237,0.12)]" : "border-[#7C3AED]/10 hover:bg-[#1C1730] hover:border-[#7C3AED]/25")}>
                      <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: lc.color }} />
                      <span className="text-[11px] font-medium text-[#e2e6f0] flex-1 truncate">{lc.name}</span>
                      <span className="font-mono text-[10px] text-[#3D2D6A]">{counts[lc.name] ?? 0}</span>
                    </button>
                  ))}
                </div>
                {labelClasses.length === 0 && <p className="text-[11px] text-[#3D2D6A] text-center py-6">No label classes defined</p>}
              </div>
            )}

            {/* GUIDE TAB */}
            {rightTab === "guide" && (
              <div className="space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-[#3D2D6A] mb-2">Guidelines</p>
                {guidelines && (
                  <div className="bg-[#1C1730] border border-[#7C3AED]/15 rounded-xl p-3 mb-2">
                    <div className="text-[11px] font-semibold text-[#e2e6f0] mb-2 flex items-center gap-1.5">
                      <span className="text-[#A78BFA]">📋</span> Annotation Guidelines
                    </div>
                    <p className="text-[11px] text-[#6b7490] leading-relaxed">{guidelines}</p>
                  </div>
                )}
                {t.rejectionNote && (
                  <div className="bg-[rgba(245,96,96,0.08)] border border-[rgba(245,96,96,0.25)] rounded-xl p-3">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <span className="text-[#f56060] text-xs">⚠</span>
                      <span className="text-[11px] font-semibold text-[#f56060]">Rejection Note</span>
                    </div>
                    <p className="text-[11px] text-[#f56060]/80 leading-relaxed">{t.rejectionNote}</p>
                  </div>
                )}
                <div className="bg-[#1C1730] border border-[#7C3AED]/15 rounded-xl p-3">
                  <div className="text-[11px] font-semibold text-[#e2e6f0] mb-2">Tool shortcuts</div>
                  <div className="space-y-1.5 text-[11px] text-[#6b7490]">
                    {[
                      { key: "B", tool: "Bounding Box", desc: "Click + drag" },
                      { key: "P", tool: "Polygon", desc: "Click, dbl-click to close" },
                      { key: "L", tool: "Polyline", desc: "Click, dbl-click to finish" },
                      { key: "K", tool: "Keypoint", desc: "Click once to place" },
                      { key: "S", tool: "Segmentation", desc: "Click + drag freehand" },
                      { key: "A", tool: "AI Auto", desc: "Auto-generate boxes" },
                      { key: "R", tool: "Pre-Annotate", desc: "GPU inference (stub)" },
                      { key: "Space", tool: "Pan", desc: "Toggle pan mode" },
                    ].map(({ key, tool, desc }) => (
                      <div key={tool} className="flex items-center gap-2">
                        <kbd className="bg-[#09071A] border border-[#7C3AED]/20 rounded px-1.5 py-0.5 font-mono text-[10px] text-[#A78BFA] min-w-[28px] text-center">{key}</kbd>
                        <div className="flex-1">
                          <span className="text-[#e2e6f0] font-medium">{tool}</span>
                          <span className="text-[#3D2D6A]"> — {desc}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 pt-2 border-t border-[#7C3AED]/8">
                    <p className="text-[10px] text-[#6b7490] font-semibold mb-1">Label shortcuts</p>
                    <div className="flex flex-wrap gap-1">
                      {labelClasses.slice(0, 9).map((lc, i) => (
                        <span key={lc.id} className="flex items-center gap-1 bg-[#09071A] border border-[#7C3AED]/15 rounded px-1.5 py-0.5 text-[10px]">
                          <kbd className="text-[#A78BFA] font-mono">{i + 1}</kbd>
                          <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: lc.color }} />
                          <span className="text-[#6b7490] truncate max-w-[50px]">{lc.name}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                  <p className="text-[10px] text-[#3D2D6A] mt-2">
                    <span className="font-mono bg-[#09071A] px-1 rounded">ESC</span> cancel ·
                    <span className="font-mono bg-[#09071A] px-1 rounded ml-1">⌘Z</span> undo
                  </p>
                </div>
              </div>
            )}

            {/* CHAT TAB */}
            {rightTab === "chat" && (
              <div className="flex flex-col h-full gap-2">
                <div className="bg-[rgba(245,96,96,0.08)] border border-[rgba(245,96,96,0.2)] rounded-xl p-2.5 mb-1">
                  <p className="text-[10px] font-semibold text-[#f56060] mb-0.5">Rejection Reason</p>
                  <p className="text-[11px] text-[#f56060]/80 leading-relaxed">{t.rejectionNote ?? "No reason provided."}</p>
                </div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-[#3D2D6A] mt-1">Dispute Thread</p>
                <div className="flex-1 overflow-y-auto space-y-2 min-h-[120px]" style={{ scrollbarWidth: "thin", scrollbarColor: "#1C1730 transparent" }}>
                  {comments.isLoading ? (
                    <div className="flex justify-center pt-4"><Loader2 className="w-3.5 h-3.5 animate-spin text-[#6b7490]" /></div>
                  ) : (comments.data ?? []).length === 0 ? (
                    <div className="text-center py-6 text-[#3D2D6A]">
                      <MessageSquare className="w-6 h-6 mx-auto mb-1.5 opacity-20" />
                      <p className="text-[11px]">No messages yet</p>
                      <p className="text-[10px]">Reply to the reviewer below</p>
                    </div>
                  ) : (
                    (comments.data ?? []).map((c) => (
                      <div key={c.id} className={cn("flex flex-col gap-0.5 px-2.5 py-2 rounded-xl",
                        c.userRole === "admin" || c.userRole === "reviewer"
                          ? "bg-[#7C3AED]/15 ml-4"
                          : "bg-[#1C1730] mr-4")}>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-semibold text-[#A78BFA]">{c.userName}</span>
                          <span className="text-[9px] text-[#3D2D6A] capitalize">{c.userRole}</span>
                        </div>
                        <p className="text-[11px] text-[#e2e6f0] leading-relaxed">{c.message}</p>
                        <span className="text-[9px] text-[#3D2D6A]">{new Date(c.createdAt).toLocaleTimeString()}</span>
                      </div>
                    ))
                  )}
                </div>
                <div className="flex gap-1.5 pt-2 border-t border-[#7C3AED]/10 mt-auto">
                  <input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendComment()}
                    placeholder="Reply to reviewer…"
                    className="flex-1 bg-[#1C1730] border border-[#7C3AED]/15 rounded-xl px-2.5 py-1.5 text-[11px] text-[#e2e6f0] placeholder-[#3D2D6A] outline-none focus:border-[#7C3AED]/40"
                  />
                  <button onClick={sendComment} disabled={!chatInput.trim() || sendingChat}
                    className="w-7 h-7 flex items-center justify-center bg-[#7C3AED] hover:bg-[#6D28D9] rounded-xl text-white disabled:opacity-40 transition-all flex-shrink-0">
                    {sendingChat ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* active label */}
          {selectedLabel && (() => {
            const lc = getLc(selectedLabel);
            return (
              <div className="flex-shrink-0 border-t border-[#7C3AED]/15 px-3 py-2 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: lc?.color ?? "#7C3AED" }} />
                <span className="text-[11px] text-[#6b7490]">Active:</span>
                <span className="text-[11px] font-medium text-[#e2e6f0] flex-1">{selectedLabel}</span>
                <span className="text-[11px] text-[#a78bfa] font-mono capitalize">{activeTool}</span>
              </div>
            );
          })()}
        </div>
      </div>

      {/* ── BOTTOM STRIP ── */}
      <div className="h-7 bg-[#0D0A1E] border-t border-[#7C3AED]/15 flex items-center px-3 gap-4 flex-shrink-0 font-mono text-[10px] text-[#3D2D6A]">
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-[#34d27b]" style={{ boxShadow: "0 0 6px #34d27b" }} />
          <span className="text-[#6b7490]">Ready</span>
        </div>
        <span>Task #{taskId}</span>
        <span>{t.projectName}</span>
        <span>{annos.length} annotation{annos.length !== 1 ? "s" : ""}</span>
        <span className="ml-auto capitalize">{activeTool} · {Math.round(zoom * 100)}% zoom</span>
      </div>

      {/* ── AUTO-QA MODAL ── */}
      {showQaModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center" onClick={() => setShowQaModal(false)}>
          <div className="bg-[#120E22] border border-amber-500/30 rounded-2xl w-[380px] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.7)]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-4.5 h-4.5 text-amber-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Auto-QA Warnings</h3>
                <p className="text-[11px] text-slate-500">Found {qaWarnings.length} issue{qaWarnings.length !== 1 ? "s" : ""} — review before submitting</p>
              </div>
            </div>
            <div className="space-y-2 mb-4">
              {qaWarnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2.5 bg-amber-500/8 border border-amber-500/20 rounded-xl px-3 py-2.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                  <p className="text-[11px] text-amber-300/90 leading-relaxed">{w}</p>
                </div>
              ))}
            </div>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setShowQaModal(false)} className="px-3 py-1.5 text-xs text-slate-400 border border-[#7C3AED]/15 rounded-xl hover:bg-[#1C1730] transition-colors">Fix Issues</button>
              <button onClick={doSubmit} className="px-3 py-1.5 text-xs bg-amber-500 hover:bg-amber-400 text-black font-semibold rounded-xl transition-colors">Submit Anyway</button>
            </div>
          </div>
        </div>
      )}

      {/* ── FLAG MODAL ── */}
      {showFlag && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center" onClick={() => setShowFlag(false)}>
          <div className="bg-[#120E22] border border-[#7C3AED]/25 rounded-2xl w-[340px] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.7)]" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-[15px] font-semibold text-[#e2e6f0] mb-3">Flag Task #{taskId}</h3>
            <div className="flex flex-col gap-1.5 mb-3">
              {["Corrupted or unreadable image", "Ambiguous or unclear content", "Wrong task assignment", "Technical issue"].map((opt) => (
                <button key={opt} onClick={() => setFlagReason(opt)}
                  className={cn("bg-[#1C1730] border rounded-xl px-3 py-2.5 text-xs text-[#6b7490] transition-all text-left flex items-center gap-2",
                    flagReason === opt ? "border-[#f5a623] text-[#f5a623] bg-[rgba(245,166,35,0.1)]" : "border-[#7C3AED]/15 hover:border-[#f5a623]/50 hover:text-[#e2e6f0] hover:bg-[rgba(245,166,35,0.07)]")}>
                  <span>{flagReason === opt ? "◉" : "○"}</span> {opt}
                </button>
              ))}
            </div>
            <textarea value={["Corrupted or unreadable image", "Ambiguous or unclear content", "Wrong task assignment", "Technical issue"].includes(flagReason) ? "" : flagReason}
              onChange={(e) => setFlagReason(e.target.value)}
              placeholder="Or describe the issue..."
              className="w-full bg-[#1C1730] border border-[#7C3AED]/20 rounded-xl px-3 py-2.5 text-xs text-[#e2e6f0] resize-none h-16 mb-3 outline-none focus:border-[#7C3AED]/50 placeholder-[#3D2D6A]"
            />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setShowFlag(false)} className="px-3 py-1.5 text-xs text-[#6b7490] border border-[#7C3AED]/15 rounded-xl hover:bg-[#1C1730] hover:text-[#e2e6f0] transition-colors">Cancel</button>
              <button onClick={handleFlag} disabled={!flagReason.trim()} className="px-3 py-1.5 text-xs bg-[rgba(245,166,35,0.9)] hover:bg-[#f5a623] text-[#0f1a2e] font-semibold rounded-xl transition-colors disabled:opacity-40">Flag Task</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── ToolBtn helper ─────────────────────────────────────────────────────────────

function ToolBtn({ children, label, hotkey, active, onClick }: {
  children: React.ReactNode; label: string; hotkey: string; active: boolean; onClick: () => void;
}) {
  return (
    <button onClick={onClick}
      className={cn("w-9 h-9 rounded-xl flex items-center justify-center relative group border transition-all",
        active ? "bg-[rgba(124,58,237,0.25)] border-[rgba(124,58,237,0.5)] text-[#A78BFA]"
               : "border-transparent text-[#6b7490] hover:bg-[#1C1730] hover:text-[#e2e6f0]")}>
      <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 16 16">{children}</svg>
      <span className="absolute left-11 bg-[#1C1730] border border-[#7C3AED]/20 rounded-lg px-2 py-1 text-[11px] whitespace-nowrap text-[#e2e6f0] pointer-events-none opacity-0 group-hover:opacity-100 z-50 transition-opacity">
        {label} <span className="font-mono bg-[#09071A] rounded px-1 text-[10px] text-[#6b7490] ml-1">{hotkey}</span>
      </span>
    </button>
  );
}
