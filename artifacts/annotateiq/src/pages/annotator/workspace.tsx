import { useParams, useLocation } from "wouter";
import {
  useGetTask, getGetTaskQueryKey,
  useSaveAnnotations,
  useUpdateTask, useSubmitTask, useFlagTask,
} from "@workspace/api-client-react";
import { Loader2 } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface Box {
  id: string;
  x: number; y: number; w: number; h: number;
  label: string;
  color: string;
  seq: number;
}

type Tool = "bbox" | "pan";
type RightTab = "objects" | "classes" | "guide";

function genId() { return Math.random().toString(36).slice(2, 9); }

export default function AnnotationWorkspace() {
  const { id } = useParams<{ id: string }>();
  const taskId = parseInt(id!);
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const task = useGetTask(taskId, { query: { queryKey: getGetTaskQueryKey(taskId) } });
  const updateTask = useUpdateTask();
  const saveAnnotations = useSaveAnnotations();
  const submitTask = useSubmitTask();
  const flagTask = useFlagTask();

  const [boxes, setBoxes] = useState<Box[]>([]);
  const [seq, setSeq] = useState(1);
  const [selectedBox, setSelectedBox] = useState<string | null>(null);
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<Tool>("bbox");
  const [drawing, setDrawing] = useState(false);
  const [startPt, setStartPt] = useState({ x: 0, y: 0 });
  const [currentBox, setCurrentBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rightTab, setRightTab] = useState<RightTab>("objects");
  const [showFlag, setShowFlag] = useState(false);
  const [flagReason, setFlagReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [imgSize, setImgSize] = useState({ w: 0, h: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const t = task.data;
  const labelClasses: { id: number; name: string; color: string }[] = (t as any)?.labelClasses ?? [];
  const guidelines: string | null = (t as any)?.guidelines ?? null;

  useEffect(() => {
    if (t && (t.status === "assigned" || t.status === "rejected")) {
      updateTask.mutateAsync({ id: taskId, data: { status: "in_progress" } }).catch(() => {});
    }
  }, [t?.status]);

  useEffect(() => {
    if (selectedLabel === null && labelClasses.length > 0) {
      setSelectedLabel(labelClasses[0].name);
    }
  }, [labelClasses.length]);

  function getPos(e: React.MouseEvent) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    };
  }

  function onMouseDown(e: React.MouseEvent) {
    if (activeTool !== "bbox" || !selectedLabel) return;
    e.preventDefault();
    const pos = getPos(e);
    setDrawing(true);
    setStartPt(pos);
    setSelectedBox(null);
  }

  function onMouseMove(e: React.MouseEvent) {
    if (!drawing) return;
    const pos = getPos(e);
    setCurrentBox({
      x: Math.min(startPt.x, pos.x),
      y: Math.min(startPt.y, pos.y),
      w: Math.abs(pos.x - startPt.x),
      h: Math.abs(pos.y - startPt.y),
    });
  }

  function onMouseUp(e: React.MouseEvent) {
    if (!drawing || !selectedLabel) return;
    setDrawing(false);
    const pos = getPos(e);
    const box = {
      x: Math.min(startPt.x, pos.x),
      y: Math.min(startPt.y, pos.y),
      w: Math.abs(pos.x - startPt.x),
      h: Math.abs(pos.y - startPt.y),
    };
    if (box.w < 1 || box.h < 1) { setCurrentBox(null); return; }
    const lc = labelClasses.find((l) => l.name === selectedLabel);
    const newBox: Box = { id: genId(), label: selectedLabel, color: lc?.color ?? "#4f8ef7", seq, ...box };
    setBoxes((prev) => [...prev, newBox]);
    setSeq((s) => s + 1);
    setCurrentBox(null);
    setSelectedBox(newBox.id);
  }

  function deleteBox(boxId: string) {
    setBoxes((prev) => prev.filter((b) => b.id !== boxId));
    if (selectedBox === boxId) setSelectedBox(null);
  }

  function classCounts() {
    const counts: Record<string, number> = {};
    boxes.forEach((b) => { counts[b.label] = (counts[b.label] ?? 0) + 1; });
    return counts;
  }

  async function handleSaveDraft() {
    try {
      await saveAnnotations.mutateAsync({
        id: taskId,
        data: {
          annotations: boxes.map((box) => ({
            labelClass: box.label,
            type: "bounding_box" as const,
            coordinates: { x: box.x, y: box.y, w: box.w, h: box.h },
            confidence: 1,
          })),
        },
      });
      toast({ title: "Draft saved" });
    } catch {
      toast({ title: "Failed to save draft", variant: "destructive" });
    }
  }

  async function handleSubmit() {
    if (boxes.length === 0) {
      toast({ title: "Add at least one annotation before submitting", variant: "destructive" }); return;
    }
    setSubmitting(true);
    try {
      await saveAnnotations.mutateAsync({
        id: taskId,
        data: {
          annotations: boxes.map((box) => ({
            labelClass: box.label,
            type: "bounding_box" as const,
            coordinates: { x: box.x, y: box.y, w: box.w, h: box.h },
            confidence: 1,
          })),
        },
      });
      await submitTask.mutateAsync({ id: taskId });
      toast({ title: "Task submitted for review!" });
      setLocation("/annotator");
    } catch {
      toast({ title: "Failed to submit", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFlag() {
    if (!flagReason.trim()) return;
    await flagTask.mutateAsync({ id: taskId, data: { reason: flagReason } });
    toast({ title: "Task flagged" });
    setShowFlag(false);
    setLocation("/annotator");
  }

  if (task.isLoading) {
    return (
      <div className="h-screen bg-[#0d0f14] flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-[#4f8ef7]" />
      </div>
    );
  }
  if (!t) {
    return <div className="h-screen bg-[#0d0f14] flex items-center justify-center text-slate-500">Task not found</div>;
  }

  const counts = classCounts();

  return (
    <div className="h-screen bg-[#0d0f14] text-[#e2e6f0] flex flex-col overflow-hidden" style={{ fontFamily: "'DM Sans', sans-serif", fontSize: 13 }}>

      {/* ── TOP BAR ── */}
      <div className="h-11 bg-[#161920] border-b border-[#272b38] flex items-center px-3 gap-0 flex-shrink-0 z-10">
        <span className="font-mono text-sm font-medium text-[#4f8ef7] tracking-wide mr-5 whitespace-nowrap">
          Annotate<span className="text-[#6b7490]">IQ</span>
        </span>
        <div className="flex items-center gap-1.5 text-[#6b7490] text-xs">
          <span>{t.projectName}</span>
          <span className="text-[#404660]">›</span>
          <span className="font-medium text-[#e2e6f0]">Task #{taskId}</span>
          <span className="text-[#404660]">›</span>
          <span className="bg-[#1c1f28] border border-[#272b38] rounded px-2 py-0.5 font-mono text-[11px] text-[#4f8ef7]">TASK-{taskId}</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {/* progress pill */}
          <div className="flex items-center gap-2 bg-[#1c1f28] border border-[#272b38] rounded-full px-3 py-1 text-xs">
            <div className="w-20 h-1 bg-[#272b38] rounded-full overflow-hidden">
              <div className="h-full w-1/3 rounded-full" style={{ background: "linear-gradient(90deg,#4f8ef7,#2dd4bf)" }} />
            </div>
            <span className="text-[#6b7490] text-[11px]"><b className="text-[#e2e6f0]">{boxes.length}</b> annotations</span>
          </div>
          {/* nav arrows */}
          <button onClick={() => setLocation("/annotator")} className="w-7 h-7 bg-[#1c1f28] border border-[#272b38] rounded flex items-center justify-center text-[#6b7490] hover:bg-[#272b38] hover:text-[#e2e6f0] transition-colors text-sm">‹</button>
          <button className="w-7 h-7 bg-[#1c1f28] border border-[#272b38] rounded flex items-center justify-center text-[#6b7490] hover:bg-[#272b38] hover:text-[#e2e6f0] transition-colors text-sm">›</button>
          <button
            onClick={() => setShowFlag(true)}
            className="text-[#f5a623] border border-[rgba(245,166,35,0.25)] bg-[rgba(245,166,35,0.12)] hover:bg-[rgba(245,166,35,0.2)] rounded-md px-3 py-1.5 text-xs font-medium transition-colors"
          >⚑ Flag</button>
          <button
            onClick={handleSaveDraft}
            className="bg-[#1c1f28] border border-[#272b38] text-[#6b7490] hover:bg-[#272b38] hover:text-[#e2e6f0] rounded-md px-3 py-1.5 text-xs font-medium transition-colors"
          >Save Draft</button>
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="bg-[#4f8ef7] text-white hover:bg-[#6ba3ff] rounded-md px-3 py-1.5 text-xs font-medium transition-all hover:shadow-[0_0_16px_rgba(79,142,247,0.4)] disabled:opacity-50"
          >{submitting ? "Submitting…" : "Submit Task"}</button>
        </div>
      </div>

      {/* ── MAIN BODY ── */}
      <div className="flex flex-1 overflow-hidden">

        {/* ── LEFT TOOLBAR ── */}
        <div className="w-12 bg-[#161920] border-r border-[#272b38] flex flex-col items-center py-2 gap-0.5 flex-shrink-0">
          {[
            { key: "bbox", icon: <rect x="2" y="2" width="12" height="12" rx="1"/>, label: "Bounding Box", hotkey: "B" },
          ].map(({ key, icon, label, hotkey }) => (
            <button
              key={key}
              onClick={() => setActiveTool(key as Tool)}
              className={cn(
                "w-9 h-9 rounded-lg flex items-center justify-center relative group border transition-all",
                activeTool === key
                  ? "bg-[rgba(79,142,247,0.18)] border-[rgba(79,142,247,0.4)] text-[#4f8ef7]"
                  : "border-transparent text-[#6b7490] hover:bg-[#1c1f28] hover:text-[#e2e6f0]"
              )}
            >
              <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 16 16">{icon}</svg>
              <span className="absolute left-11 bg-[#1c1f28] border border-[#272b38] rounded px-2 py-1 text-[11px] whitespace-nowrap text-[#e2e6f0] pointer-events-none opacity-0 group-hover:opacity-100 z-50 transition-opacity">
                {label} <span className="font-mono bg-[#272b38] rounded px-1 text-[10px] text-[#6b7490] ml-1">{hotkey}</span>
              </span>
            </button>
          ))}
          {/* polygon */}
          <ToolBtn label="Polygon" hotkey="P" active={false} onClick={() => toast({ title: "Polygon tool coming soon" })}>
            <polygon points="8,1 15,6 13,14 3,14 1,6"/>
          </ToolBtn>
          {/* polyline */}
          <ToolBtn label="Polyline" hotkey="L" active={false} onClick={() => toast({ title: "Polyline tool coming soon" })}>
            <polyline points="1,13 5,4 10,9 15,3"/>
          </ToolBtn>
          {/* keypoint */}
          <ToolBtn label="Keypoint" hotkey="K" active={false} onClick={() => toast({ title: "Keypoint tool coming soon" })}>
            <circle cx="8" cy="8" r="2.5"/><line x1="8" y1="1" x2="8" y2="4.5"/><line x1="8" y1="11.5" x2="8" y2="15"/><line x1="1" y1="8" x2="4.5" y2="8"/><line x1="11.5" y1="8" x2="15" y2="8"/>
          </ToolBtn>
          <div className="w-6 h-px bg-[#272b38] my-1.5" />
          {/* segmentation */}
          <ToolBtn label="Segmentation" hotkey="S" active={false} onClick={() => toast({ title: "Segmentation coming soon" })}>
            <path d="M2 14c2-2 3-5 6-6s5-1 6-3-2-4-5-3-6 3-7 6 0 4 0 6z"/>
          </ToolBtn>
          {/* ai auto */}
          <ToolBtn label="AI Auto-Segment" hotkey="A" active={false} onClick={() => toast({ title: "AI segment coming soon" })}>
            <circle cx="8" cy="8" r="6"/><path d="M5 8l2 2 4-4" strokeLinecap="round" strokeLinejoin="round"/>
          </ToolBtn>
          <div className="w-6 h-px bg-[#272b38] my-1.5" />
          {/* pan */}
          <ToolBtn label="Pan" hotkey="Space" active={activeTool === "pan"} onClick={() => setActiveTool(activeTool === "pan" ? "bbox" : "pan")}>
            <path d="M8 1v14M1 8h14" strokeLinecap="round"/><path d="M5 4L8 1l3 3M5 12l3 3 3-3M4 5L1 8l3 3M12 5l3 3-3 3" strokeLinecap="round" strokeLinejoin="round"/>
          </ToolBtn>
          <div className="w-6 h-px bg-[#272b38] my-1.5" />
          {/* undo */}
          <ToolBtn label="Undo" hotkey="⌘Z" active={false} onClick={() => { setBoxes((prev) => prev.slice(0, -1)); setSeq((s) => Math.max(1, s - 1)); }}>
            <path d="M2 7s1-5 6-5 6 4 6 4" strokeLinecap="round"/><polyline points="2,4 2,8 6,8" strokeLinecap="round" strokeLinejoin="round"/>
          </ToolBtn>
          {/* guidelines */}
          <ToolBtn label="Guidelines" hotkey="G" active={rightTab === "guide"} onClick={() => setRightTab("guide")}>
            <rect x="2" y="1" width="12" height="14" rx="1.5"/><line x1="5" y1="5" x2="11" y2="5" strokeLinecap="round"/><line x1="5" y1="8" x2="11" y2="8" strokeLinecap="round"/><line x1="5" y1="11" x2="8" y2="11" strokeLinecap="round"/>
          </ToolBtn>
        </div>

        {/* ── CANVAS ── */}
        <div className="flex-1 relative overflow-hidden flex items-center justify-center" style={{ background: "#0a0c10" }}>
          {/* grid bg */}
          <div className="absolute inset-0" style={{
            backgroundImage: "linear-gradient(rgba(39,43,56,0.4) 1px,transparent 1px),linear-gradient(90deg,rgba(39,43,56,0.4) 1px,transparent 1px)",
            backgroundSize: "32px 32px",
          }} />

          {/* image + annotation container */}
          <div
            ref={canvasRef}
            className="relative z-10 select-none"
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: "center center",
              cursor: activeTool === "bbox" && selectedLabel ? "crosshair" : activeTool === "pan" ? "grab" : "default",
              boxShadow: "0 8px 60px rgba(0,0,0,0.8)",
              border: "1px solid #353a4a",
            }}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
          >
            <img
              ref={imgRef}
              src={t.imageUrl}
              alt="Annotation target"
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                setImgSize({ w: el.naturalWidth, h: el.naturalHeight });
              }}
              style={{ display: "block", width: 560, height: 360, objectFit: "cover" }}
            />
            {/* SVG annotation overlay */}
            <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
              {boxes.map((box) => {
                const isSelected = selectedBox === box.id;
                return (
                  <g key={box.id} onClick={(e) => { e.stopPropagation(); setSelectedBox(box.id); }} style={{ cursor: "pointer" }}>
                    <rect
                      x={box.x} y={box.y} width={box.w} height={box.h}
                      fill={isSelected ? `${box.color}18` : `${box.color}10`}
                      stroke={box.color}
                      strokeWidth={isSelected ? 0.4 : 0.3}
                      rx="0.3"
                      filter={isSelected ? `drop-shadow(0 0 0.8px ${box.color})` : undefined}
                    />
                    {/* label chip */}
                    <rect
                      x={box.x} y={Math.max(0, box.y - 4.5)}
                      width={box.label.length * 1.55 + 3} height={4}
                      rx="0.5" fill={box.color}
                    />
                    <text
                      x={box.x + 1.5} y={Math.max(0, box.y - 4.5) + 2.8}
                      fontSize="2.5" fill="white"
                      fontFamily="'IBM Plex Mono', monospace"
                    >{box.label.toLowerCase()} #{String(box.seq).padStart(2, "0")}</text>
                    {/* corner handles when selected */}
                    {isSelected && [
                      [box.x, box.y], [box.x + box.w, box.y],
                      [box.x, box.y + box.h], [box.x + box.w, box.y + box.h],
                    ].map(([hx, hy], i) => (
                      <rect key={i} x={hx - 0.8} y={hy - 0.8} width={1.6} height={1.6} rx="0.2"
                        fill="white" stroke={box.color} strokeWidth="0.3" />
                    ))}
                  </g>
                );
              })}
              {/* in-progress box */}
              {currentBox && selectedLabel && (() => {
                const lc = labelClasses.find((l) => l.name === selectedLabel);
                const col = lc?.color ?? "#4f8ef7";
                return (
                  <rect
                    x={currentBox.x} y={currentBox.y} width={currentBox.w} height={currentBox.h}
                    fill={`${col}12`} stroke={col} strokeWidth="0.4" strokeDasharray="2 1.5" rx="0.3"
                  />
                );
              })()}
            </svg>
          </div>

          {/* image metadata overlay */}
          <div className="absolute top-3 left-3 bg-[rgba(13,15,20,0.85)] backdrop-blur border border-[#272b38] rounded-md px-2.5 py-1.5 font-mono text-[10px] text-[#6b7490] z-20" style={{ lineHeight: 1.6 }}>
            <div className="text-[#e2e6f0]">task_{String(taskId).padStart(4, "0")}.jpg</div>
            {imgSize.w > 0 && <div>{imgSize.w} × {imgSize.h}</div>}
            <div style={{ color: "#a78bfa" }}>{boxes.length} annotation{boxes.length !== 1 ? "s" : ""}</div>
          </div>

          {/* task stats top-right */}
          <div className="absolute top-3 right-3 bg-[rgba(13,15,20,0.85)] backdrop-blur border border-[#272b38] rounded-lg px-3 py-2 z-20 flex flex-col gap-1 min-w-[130px]">
            {[
              { label: "Task", val: `#${taskId}`, color: undefined },
              { label: "Project", val: t.projectName?.split(" ")[0] ?? "—", color: undefined },
              { label: "Status", val: t.status.replace(/_/g, " "), color: "#34d27b" },
              { label: "Annotations", val: String(boxes.length), color: boxes.length > 0 ? "#4f8ef7" : "#6b7490" },
            ].map(({ label, val, color }) => (
              <div key={label} className="flex items-center justify-between gap-3 font-mono text-[10px]">
                <span className="text-[#404660]">{label}</span>
                <span className="font-medium" style={{ color: color ?? "#e2e6f0" }}>{val}</span>
              </div>
            ))}
          </div>

          {/* canvas controls bottom */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-[rgba(22,25,32,0.9)] backdrop-blur border border-[#272b38] rounded-full px-3.5 py-1.5 z-20">
            <button onClick={() => setZoom((z) => Math.max(0.25, z - 0.25))} className="w-6 h-6 flex items-center justify-center text-[#6b7490] hover:bg-[#272b38] hover:text-[#e2e6f0] rounded transition-colors text-sm">−</button>
            <span className="font-mono text-[11px] text-[#6b7490] min-w-[36px] text-center">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(4, z + 0.25))} className="w-6 h-6 flex items-center justify-center text-[#6b7490] hover:bg-[#272b38] hover:text-[#e2e6f0] rounded transition-colors text-sm">+</button>
            <div className="w-px h-3.5 bg-[#272b38] mx-1" />
            <button onClick={() => setZoom(1)} className="w-6 h-6 flex items-center justify-center text-[#6b7490] hover:bg-[#272b38] hover:text-[#e2e6f0] rounded transition-colors text-xs" title="Reset zoom">⊡</button>
            <div className="w-px h-3.5 bg-[#272b38] mx-1" />
            <button onClick={() => { setBoxes([]); setSeq(1); setSelectedBox(null); }} className="w-6 h-6 flex items-center justify-center text-[#6b7490] hover:bg-[rgba(245,96,96,0.2)] hover:text-[#f56060] rounded transition-colors text-xs" title="Clear all">✕</button>
          </div>
        </div>

        {/* ── RIGHT PANEL ── */}
        <div className="w-[260px] bg-[#161920] border-l border-[#272b38] flex flex-col flex-shrink-0 overflow-hidden">
          {/* tabs */}
          <div className="flex border-b border-[#272b38] flex-shrink-0">
            {(["objects", "classes", "guide"] as RightTab[]).map((tab) => (
              <button
                key={tab}
                onClick={() => setRightTab(tab)}
                className={cn(
                  "flex-1 py-2.5 text-center text-[11px] font-medium tracking-wider uppercase border-b-2 transition-all",
                  rightTab === tab
                    ? "text-[#4f8ef7] border-[#4f8ef7]"
                    : "text-[#6b7490] border-transparent hover:text-[#e2e6f0]"
                )}
              >
                {tab === "objects" ? "Objects" : tab === "classes" ? "Classes" : "Guide"}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3" style={{ scrollbarWidth: "thin", scrollbarColor: "#272b38 transparent" }}>

            {/* OBJECTS TAB */}
            {rightTab === "objects" && (
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-widest text-[#6b7490]">Annotations</span>
                  <span className="bg-[rgba(79,142,247,0.18)] border border-[rgba(79,142,247,0.3)] rounded-full px-2 py-0.5 font-mono text-[10px] text-[#4f8ef7]">{boxes.length}</span>
                </div>
                {boxes.length === 0 && (
                  <div className="text-[11px] text-[#404660] text-center py-8">
                    <div className="mb-1 text-2xl opacity-30">⬚</div>
                    Draw bounding boxes on the image
                  </div>
                )}
                <div className="space-y-1.5">
                  {boxes.map((box) => (
                    <div
                      key={box.id}
                      onClick={() => setSelectedBox(selectedBox === box.id ? null : box.id)}
                      className={cn(
                        "bg-[#1c1f28] border rounded-lg p-2.5 cursor-pointer transition-all flex flex-col gap-1.5",
                        selectedBox === box.id
                          ? "border-[#4f8ef7] bg-[rgba(79,142,247,0.08)]"
                          : "border-[#272b38] hover:border-[#353a4a] hover:bg-[#212430]"
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: box.color }} />
                        <span className="font-mono text-[10px] text-[#6b7490]">#{String(box.seq).padStart(2, "0")}</span>
                        <span className="text-xs font-medium text-[#e2e6f0] flex-1">{box.label}</span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[rgba(52,210,123,0.12)] border border-[rgba(52,210,123,0.2)] text-[#34d27b]">✓</span>
                      </div>
                      <div className="flex gap-1.5 mt-0.5">
                        <button
                          onClick={(e) => { e.stopPropagation(); deleteBox(box.id); }}
                          className="text-[10px] px-2 py-0.5 rounded border border-[#272b38] text-[#6b7490] hover:bg-[rgba(245,96,96,0.15)] hover:border-[rgba(245,96,96,0.3)] hover:text-[#f56060] transition-all"
                        >✕ Delete</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CLASSES TAB */}
            {rightTab === "classes" && (
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-widest text-[#404660] mb-2">Label Classes</p>
                <div className="grid grid-cols-2 gap-1.5 mb-3">
                  {labelClasses.map((lc) => (
                    <button
                      key={lc.id}
                      onClick={() => { setSelectedLabel(lc.name); setActiveTool("bbox"); setRightTab("objects"); }}
                      className={cn(
                        "bg-[#1c1f28] border rounded-md px-2 py-2 flex items-center gap-1.5 transition-all text-left",
                        selectedLabel === lc.name
                          ? "border-[#4f8ef7] bg-[rgba(79,142,247,0.08)]"
                          : "border-[#272b38] hover:bg-[#212430] hover:border-[#353a4a]"
                      )}
                    >
                      <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: lc.color }} />
                      <span className="text-[11px] font-medium text-[#e2e6f0] flex-1 truncate">{lc.name}</span>
                      <span className="font-mono text-[10px] text-[#404660] ml-auto">{counts[lc.name] ?? 0}</span>
                    </button>
                  ))}
                </div>
                {labelClasses.length === 0 && (
                  <p className="text-[11px] text-[#404660] text-center py-6">No label classes defined</p>
                )}
              </div>
            )}

            {/* GUIDE TAB */}
            {rightTab === "guide" && (
              <div className="space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-[#404660] mb-2">Guidelines</p>
                {guidelines ? (
                  <div className="bg-[#1c1f28] border border-[#272b38] rounded-lg p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e2e6f0] mb-2">
                      <span style={{ color: "#4f8ef7" }}>📋</span> Annotation Guidelines
                    </div>
                    <p className="text-[11px] text-[#6b7490] leading-relaxed">{guidelines}</p>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#404660] text-center py-6">No guidelines available</p>
                )}

                {/* rejection note */}
                {t.rejectionNote && (
                  <div className="bg-[rgba(245,96,96,0.08)] border border-[rgba(245,96,96,0.25)] rounded-lg p-3">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <span className="text-[#f56060] text-xs">⚠</span>
                      <span className="text-[11px] font-semibold text-[#f56060]">Rejection Note</span>
                    </div>
                    <p className="text-[11px] text-[#f56060]/80 leading-relaxed">{t.rejectionNote}</p>
                  </div>
                )}

                {/* instructions */}
                <div className="bg-[#1c1f28] border border-[#272b38] rounded-lg p-3">
                  <div className="text-[11px] font-semibold text-[#e2e6f0] mb-2">How to annotate</div>
                  <ol className="space-y-1.5 text-[11px] text-[#6b7490]">
                    {["Select a label class from the Classes tab", "Click and drag on the image to draw a bounding box", "Click an annotation to select or delete it", "Add notes and save as draft any time", "Submit when all objects are labeled"].map((step, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="text-[#4f8ef7] font-bold font-mono">{i + 1}.</span>
                        {step}
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            )}
          </div>

          {/* active label indicator */}
          {selectedLabel && (() => {
            const lc = labelClasses.find((l) => l.name === selectedLabel);
            return (
              <div className="flex-shrink-0 border-t border-[#272b38] px-3 py-2 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: lc?.color ?? "#4f8ef7" }} />
                <span className="text-[11px] text-[#6b7490]">Active:</span>
                <span className="text-[11px] font-medium text-[#e2e6f0]">{selectedLabel}</span>
              </div>
            );
          })()}
        </div>
      </div>

      {/* ── BOTTOM STRIP ── */}
      <div className="h-7 bg-[#161920] border-t border-[#272b38] flex items-center px-3 gap-4 flex-shrink-0 font-mono text-[10px] text-[#404660]">
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-[#34d27b]" style={{ boxShadow: "0 0 6px #34d27b" }} />
          <span className="text-[#6b7490]">Ready</span>
        </div>
        <span>Task #{taskId}</span>
        <span>{t.projectName}</span>
        <span>{boxes.length} annotation{boxes.length !== 1 ? "s" : ""}</span>
        <span className="ml-auto">Bounding Box · {Math.round(zoom * 100)}% zoom</span>
      </div>

      {/* ── FLAG MODAL ── */}
      {showFlag && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center" onClick={() => setShowFlag(false)}>
          <div className="bg-[#161920] border border-[#353a4a] rounded-xl w-[340px] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.7)]" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-[15px] font-semibold text-[#e2e6f0] mb-3">Flag Task #{taskId}</h3>
            <div className="flex flex-col gap-1.5 mb-3">
              {["Corrupted or unreadable image", "Ambiguous or unclear content", "Wrong task assignment", "Technical issue"].map((opt) => (
                <button
                  key={opt}
                  onClick={() => setFlagReason(flagReason === opt ? "" : opt)}
                  className={cn(
                    "bg-[#1c1f28] border rounded-lg px-3 py-2.5 text-xs text-[#6b7490] transition-all text-left flex items-center gap-2",
                    flagReason === opt
                      ? "border-[#f5a623] text-[#f5a623] bg-[rgba(245,166,35,0.1)]"
                      : "border-[#272b38] hover:border-[#f5a623]/50 hover:text-[#e2e6f0] hover:bg-[rgba(245,166,35,0.07)]"
                  )}
                >
                  <span>{flagReason === opt ? "◉" : "○"}</span> {opt}
                </button>
              ))}
            </div>
            <textarea
              value={flagReason.startsWith("Corrupted") || flagReason.startsWith("Ambiguous") || flagReason.startsWith("Wrong") || flagReason.startsWith("Technical") ? "" : flagReason}
              onChange={(e) => setFlagReason(e.target.value)}
              placeholder="Or describe the issue..."
              className="w-full bg-[#1c1f28] border border-[#272b38] rounded-lg px-3 py-2.5 text-xs text-[#e2e6f0] resize-none h-16 mb-3 outline-none focus:border-[#353a4a] placeholder-[#404660] font-sans"
            />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setShowFlag(false)} className="px-3 py-1.5 text-xs text-[#6b7490] border border-[#272b38] rounded-md hover:bg-[#1c1f28] hover:text-[#e2e6f0] transition-colors">Cancel</button>
              <button
                onClick={handleFlag}
                disabled={!flagReason.trim()}
                className="px-3 py-1.5 text-xs bg-[rgba(245,166,35,0.9)] hover:bg-[#f5a623] text-[#0f1a2e] font-semibold rounded-md transition-colors disabled:opacity-40"
              >Flag Task</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ToolBtn({
  children, label, hotkey, active, onClick,
}: {
  children: React.ReactNode;
  label: string;
  hotkey: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-9 h-9 rounded-lg flex items-center justify-center relative group border transition-all",
        active
          ? "bg-[rgba(79,142,247,0.18)] border-[rgba(79,142,247,0.4)] text-[#4f8ef7]"
          : "border-transparent text-[#6b7490] hover:bg-[#1c1f28] hover:text-[#e2e6f0]"
      )}
    >
      <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 16 16">
        {children}
      </svg>
      <span className="absolute left-11 bg-[#1c1f28] border border-[#272b38] rounded px-2 py-1 text-[11px] whitespace-nowrap text-[#e2e6f0] pointer-events-none opacity-0 group-hover:opacity-100 z-50 transition-opacity">
        {label} <span className="font-mono bg-[#272b38] rounded px-1 text-[10px] text-[#6b7490] ml-1">{hotkey}</span>
      </span>
    </button>
  );
}
