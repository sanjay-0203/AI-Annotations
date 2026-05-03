import { Router } from "express";
import { db, tasksTable, auditLogsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

/**
 * POST /api/tasks/:id/pre-annotate
 *
 * Stub endpoint for AI pre-annotation.
 * When a GPU inference service is connected, this will:
 *   1. Send the image URL to the inference microservice (YOLOv8 / SAM 2)
 *   2. Receive draft bounding boxes / polygons
 *   3. Store them as draft annotations
 *
 * Currently returns a simulated response with empty predictions.
 */
router.post("/tasks/:id/pre-annotate", async (req, res) => {
  const id = parseInt(req.params.id);
  const [task] = await db.select().from(tasksTable).where(eq(tasksTable.id, id)).limit(1);
  if (!task) return res.status(404).json({ error: "Task not found" });

  const { model = "yolov8", inferenceUrl } = req.body as { model?: string; inferenceUrl?: string };

  // Stub: when GPU is connected, replace with real inference call
  if (inferenceUrl) {
    try {
      const response = await fetch(inferenceUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_url: task.imageUrl, model }),
        signal: AbortSignal.timeout(30_000),
      });
      const predictions = await response.json();
      await db.insert(auditLogsTable).values({
        action: "pre_annotation_run",
        entityType: "task",
        entityId: id,
        details: { model, predictionCount: predictions?.length ?? 0 },
      });
      return res.json({ status: "complete", model, predictions });
    } catch (err) {
      return res.status(502).json({ error: "Inference service unavailable", detail: err instanceof Error ? err.message : "Unknown error" });
    }
  }

  // No GPU yet — return stub
  await db.insert(auditLogsTable).values({
    action: "pre_annotation_stub",
    entityType: "task",
    entityId: id,
    details: { model, note: "GPU not connected" },
  });

  return res.json({
    status: "pending_gpu",
    model,
    message: "AI inference service not yet connected. Connect a GPU endpoint in Platform Settings to enable pre-annotation.",
    predictions: [],
  });
});

export default router;
