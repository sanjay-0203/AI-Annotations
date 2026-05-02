import { useParams, useLocation } from "wouter";
import { AppLayout } from "@/components/app-layout";
import {
  useGetTask, getGetTaskQueryKey,
  useSaveAnnotations,
  useUpdateTask, useSubmitTask, useFlagTask,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Loader2, ZoomIn, ZoomOut, RotateCcw, Flag, Send, ChevronLeft, Tag, AlertTriangle } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";

interface Box {
  id: string;
  x: number; y: number; w: number; h: number;
  label: string;
  color: string;
}

function generateId() {
  return Math.random().toString(36).slice(2, 9);
}

export default function AnnotationWorkspace() {
  const { id } = useParams<{ id: string }>();
  const taskId = parseInt(id!);
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();

  const task = useGetTask(taskId, { query: { queryKey: getGetTaskQueryKey(taskId) } });
  const updateTask = useUpdateTask();
  const saveAnnotations = useSaveAnnotations();
  const submitTask = useSubmitTask();
  const flagTask = useFlagTask();

  const [boxes, setBoxes] = useState<Box[]>([]);
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [startPt, setStartPt] = useState({ x: 0, y: 0 });
  const [currentBox, setCurrentBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [notes, setNotes] = useState("");
  const [showFlag, setShowFlag] = useState(false);
  const [flagReason, setFlagReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  const t = task.data;
  const labelClasses = (t as any)?.labelClasses ?? [];

  useEffect(() => {
    if (t && (t.status === "assigned" || t.status === "rejected")) {
      updateTask.mutateAsync({ id: taskId, data: { status: "in_progress" } }).catch(() => {});
    }
  }, [t?.status]);

  useEffect(() => {
    if (selectedLabel === null && labelClasses.length > 0) {
      setSelectedLabel(labelClasses[0].name);
    }
  }, [labelClasses]);

  function getCanvasPos(e: React.MouseEvent) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    };
  }

  function onMouseDown(e: React.MouseEvent) {
    if (!selectedLabel) return;
    const pos = getCanvasPos(e);
    setDrawing(true);
    setStartPt(pos);
  }

  function onMouseMove(e: React.MouseEvent) {
    if (!drawing) return;
    const pos = getCanvasPos(e);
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
    const pos = getCanvasPos(e);
    const box = {
      x: Math.min(startPt.x, pos.x),
      y: Math.min(startPt.y, pos.y),
      w: Math.abs(pos.x - startPt.x),
      h: Math.abs(pos.y - startPt.y),
    };
    if (box.w < 1 || box.h < 1) { setCurrentBox(null); return; }
    const lc = labelClasses.find((l: any) => l.name === selectedLabel);
    setBoxes((prev) => [...prev, { id: generateId(), label: selectedLabel, color: lc?.color ?? "#06B6D4", ...box }]);
    setCurrentBox(null);
  }

  async function handleSubmit() {
    if (boxes.length === 0 && !notes) {
      toast({ title: "Add at least one annotation", variant: "destructive" }); return;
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
            notes: notes || undefined,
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
    await flagTask.mutateAsync({ id: taskId, data: { reason: flagReason } });
    toast({ title: "Task flagged" });
    setShowFlag(false);
    setLocation("/annotator");
  }

  if (task.isLoading) {
    return <AppLayout><div className="p-6 flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading task...</div></AppLayout>;
  }

  if (!t) {
    return <AppLayout><div className="p-6 text-slate-500">Task not found</div></AppLayout>;
  }

  return (
    <AppLayout
      breadcrumb={[{ label: "My Queue", href: "/annotator" }, { label: `Task #${taskId}` }]}
    >
      <div className="flex h-[calc(100vh-57px)] overflow-hidden">
        {/* Left panel: tools */}
        <div className="w-[220px] flex-shrink-0 bg-[#13151C] border-r border-white/5 flex flex-col">
          <div className="p-3 border-b border-white/5">
            <p className="text-xs text-slate-500 mb-2 font-semibold uppercase tracking-wide">Label Classes</p>
            <div className="space-y-1">
              {labelClasses.map((lc: any) => (
                <button
                  key={lc.id}
                  onClick={() => setSelectedLabel(lc.name)}
                  className={cn(
                    "w-full text-left flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition-all",
                    selectedLabel === lc.name
                      ? "bg-white/10 text-white"
                      : "text-slate-400 hover:bg-white/5 hover:text-white"
                  )}
                >
                  <span className="w-3 h-3 rounded-sm flex-shrink-0" style={{ backgroundColor: lc.color }} />
                  {lc.name}
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 border-b border-white/5">
            <p className="text-xs text-slate-500 mb-2 font-semibold uppercase tracking-wide">Annotations ({boxes.length})</p>
            <div className="space-y-1 max-h-36 overflow-y-auto">
              {boxes.map((box) => (
                <div key={box.id} className="flex items-center gap-2 text-xs text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ backgroundColor: box.color }} />
                  <span className="flex-1 truncate">{box.label}</span>
                  <button onClick={() => setBoxes((prev) => prev.filter((b) => b.id !== box.id))} className="text-slate-600 hover:text-red-400 text-[10px]">×</button>
                </div>
              ))}
              {boxes.length === 0 && <p className="text-[10px] text-slate-600">Draw boxes on the image</p>}
            </div>
          </div>

          <div className="p-3 flex-1">
            <p className="text-xs text-slate-500 mb-1.5 font-semibold uppercase tracking-wide">Notes</p>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes..."
              className="bg-[#0F1117] border-white/10 text-white resize-none text-xs"
              rows={4}
            />
          </div>

          <div className="p-3 border-t border-white/5 space-y-2">
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setZoom((z) => Math.min(z + 0.25, 3))} className="flex-1 text-slate-400 hover:text-white h-8">
                <ZoomIn className="w-3.5 h-3.5" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setZoom((z) => Math.max(z - 0.25, 0.5))} className="flex-1 text-slate-400 hover:text-white h-8">
                <ZoomOut className="w-3.5 h-3.5" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => { setBoxes([]); setNotes(""); }} className="flex-1 text-slate-400 hover:text-red-400 h-8">
                <RotateCcw className="w-3.5 h-3.5" />
              </Button>
            </div>
            <Button
              onClick={() => setShowFlag(true)}
              variant="ghost"
              size="sm"
              className="w-full text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 h-8 text-xs"
            >
              <Flag className="w-3.5 h-3.5 mr-1.5" /> Flag Task
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitting}
              size="sm"
              className="w-full bg-[#06B6D4] hover:bg-[#0891B2] text-[#0F1117] font-semibold h-8 text-xs"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><Send className="w-3.5 h-3.5 mr-1.5" /> Submit</>}
            </Button>
          </div>
        </div>

        {/* Canvas area */}
        <div className="flex-1 bg-[#0A0B0F] flex items-center justify-center overflow-auto p-6">
          <div
            className="relative select-none"
            style={{ transform: `scale(${zoom})`, transformOrigin: "center center", cursor: selectedLabel ? "crosshair" : "default" }}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            ref={canvasRef}
          >
            <img
              ref={imageRef}
              src={t.imageUrl}
              alt="Annotation target"
              className="block max-w-[700px] max-h-[600px] w-auto h-auto rounded-lg"
              draggable={false}
            />
            {/* Overlay boxes */}
            <div className="absolute inset-0">
              {boxes.map((box) => (
                <div
                  key={box.id}
                  className="absolute"
                  style={{
                    left: `${box.x}%`, top: `${box.y}%`,
                    width: `${box.w}%`, height: `${box.h}%`,
                    border: `2px solid ${box.color}`,
                    backgroundColor: `${box.color}20`,
                  }}
                >
                  <span className="absolute -top-5 left-0 text-[9px] font-semibold px-1 py-0.5 rounded text-white" style={{ backgroundColor: box.color }}>
                    {box.label}
                  </span>
                </div>
              ))}
              {currentBox && selectedLabel && (() => {
                const lc = labelClasses.find((l: any) => l.name === selectedLabel);
                return (
                  <div
                    className="absolute pointer-events-none"
                    style={{
                      left: `${currentBox.x}%`, top: `${currentBox.y}%`,
                      width: `${currentBox.w}%`, height: `${currentBox.h}%`,
                      border: `2px dashed ${lc?.color ?? "#06B6D4"}`,
                      backgroundColor: `${lc?.color ?? "#06B6D4"}15`,
                    }}
                  />
                );
              })()}
            </div>
          </div>
        </div>

        {/* Right panel: task info */}
        <div className="w-[220px] flex-shrink-0 bg-[#13151C] border-l border-white/5 p-4 space-y-4 overflow-y-auto">
          <div>
            <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wide mb-1">Task</p>
            <p className="text-sm text-white font-medium">#{taskId}</p>
            <p className="text-xs text-slate-400">{t.projectName}</p>
          </div>

          {(t as any).guidelines && (
            <div>
              <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wide mb-1.5">Guidelines</p>
              <p className="text-[10px] text-slate-400 leading-relaxed">{(t as any).guidelines}</p>
            </div>
          )}

          {t.rejectionNote && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <AlertTriangle className="w-3 h-3 text-red-400" />
                <p className="text-[10px] text-red-400 font-semibold">Rejection Note</p>
              </div>
              <p className="text-[10px] text-red-300 leading-relaxed">{t.rejectionNote}</p>
            </div>
          )}

          <div>
            <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wide mb-1">Status</p>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#06B6D4]/15 text-[#06B6D4] font-semibold">
              {t.status.replace(/_/g, " ")}
            </span>
          </div>

          <div>
            <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wide mb-1.5">Instructions</p>
            <ol className="space-y-1.5 text-[10px] text-slate-400 list-none">
              <li className="flex gap-1.5"><span className="text-[#06B6D4] font-bold">1.</span> Select a label class</li>
              <li className="flex gap-1.5"><span className="text-[#06B6D4] font-bold">2.</span> Click & drag to draw bounding boxes</li>
              <li className="flex gap-1.5"><span className="text-[#06B6D4] font-bold">3.</span> Review annotations</li>
              <li className="flex gap-1.5"><span className="text-[#06B6D4] font-bold">4.</span> Add notes if needed</li>
              <li className="flex gap-1.5"><span className="text-[#06B6D4] font-bold">5.</span> Submit for review</li>
            </ol>
          </div>
        </div>
      </div>

      <Dialog open={showFlag} onOpenChange={setShowFlag}>
        <DialogContent className="bg-[#13151C] border-white/10 text-white">
          <DialogHeader><DialogTitle>Flag Task #{taskId}</DialogTitle></DialogHeader>
          <Textarea value={flagReason} onChange={(e) => setFlagReason(e.target.value)} placeholder="Reason for flagging (e.g., corrupted image, ambiguous content)..." className="bg-[#0F1117] border-white/10 text-white resize-none" rows={3} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowFlag(false)} className="text-slate-400">Cancel</Button>
            <Button onClick={handleFlag} disabled={!flagReason} className="bg-amber-500 hover:bg-amber-600 text-white">Flag Task</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
