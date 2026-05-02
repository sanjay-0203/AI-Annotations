import { Router } from "express";
import { db, annotationsTable, labelClassesTable, tasksTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

// GET /api/tasks/:id/annotations
router.get("/tasks/:id/annotations", async (req, res) => {
  const taskId = parseInt(req.params.id);
  const annotations = await db.select().from(annotationsTable).where(eq(annotationsTable.taskId, taskId));
  const result = await Promise.all(annotations.map(async (a) => {
    let labelClassName: string | null = null;
    let labelClassColor: string | null = null;
    if (a.labelClassId) {
      const [lc] = await db.select().from(labelClassesTable).where(eq(labelClassesTable.id, a.labelClassId)).limit(1);
      labelClassName = lc?.name ?? null;
      labelClassColor = lc?.color ?? null;
    }
    return {
      ...a,
      labelClassName,
      labelClassColor,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
    };
  }));
  return res.json(result);
});

// POST /api/tasks/:id/annotations
router.post("/tasks/:id/annotations", async (req, res) => {
  const taskId = parseInt(req.params.id);
  const { annotations } = req.body as {
    annotations: Array<{ id?: number; labelClassId?: number; type: string; coordinates: object }>;
  };

  // Delete existing annotations for this task and replace
  await db.delete(annotationsTable).where(eq(annotationsTable.taskId, taskId));

  if (annotations.length === 0) return res.json([]);

  const inserted = await db.insert(annotationsTable).values(
    annotations.map((a) => ({
      taskId,
      labelClassId: a.labelClassId ?? null,
      type: a.type as "bounding_box" | "polygon" | "polyline" | "point" | "ellipse",
      coordinates: a.coordinates,
      annotatorId: null,
    }))
  ).returning();

  // Update task status to in_progress if it was assigned
  const [task] = await db.select().from(tasksTable).where(eq(tasksTable.id, taskId)).limit(1);
  if (task?.status === "assigned") {
    await db.update(tasksTable).set({ status: "in_progress" }).where(eq(tasksTable.id, taskId));
  }

  const result = await Promise.all(inserted.map(async (a) => {
    let labelClassName: string | null = null;
    let labelClassColor: string | null = null;
    if (a.labelClassId) {
      const [lc] = await db.select().from(labelClassesTable).where(eq(labelClassesTable.id, a.labelClassId)).limit(1);
      labelClassName = lc?.name ?? null;
      labelClassColor = lc?.color ?? null;
    }
    return { ...a, labelClassName, labelClassColor, createdAt: a.createdAt.toISOString(), updatedAt: a.updatedAt.toISOString() };
  }));
  return res.json(result);
});

export default router;
