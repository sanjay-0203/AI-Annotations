import { Router } from "express";
import { db, tasksTable, projectsTable, usersTable, activityEventsTable, labelClassesTable, auditLogsTable } from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";
import { fireWebhook } from "../lib/webhooks";

const router = Router();

async function enrichTask(task: typeof tasksTable.$inferSelect) {
  const [project] = await db.select({ name: projectsTable.name }).from(projectsTable).where(eq(projectsTable.id, task.projectId)).limit(1);
  let assignedToName: string | null = null;
  if (task.assignedTo) {
    const [user] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, task.assignedTo)).limit(1);
    assignedToName = user?.name ?? null;
  }
  return {
    ...task,
    projectName: project?.name ?? "Unknown",
    assignedToName,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
    submittedAt: task.submittedAt?.toISOString() ?? null,
    reviewedAt: task.reviewedAt?.toISOString() ?? null,
  };
}

// GET /api/tasks
router.get("/tasks", async (req, res) => {
  const { projectId, assignedTo, status, limit = "50", offset = "0" } = req.query as Record<string, string>;
  let tasks = await db.select().from(tasksTable);
  if (projectId) tasks = tasks.filter((t) => t.projectId === parseInt(projectId));
  if (assignedTo) tasks = tasks.filter((t) => t.assignedTo === parseInt(assignedTo));
  if (status) tasks = tasks.filter((t) => t.status === status);
  const total = tasks.length;
  const lim = parseInt(limit);
  const off = parseInt(offset);
  const paginated = tasks.slice(off, off + lim);
  const enriched = await Promise.all(paginated.map(enrichTask));
  return res.json({ tasks: enriched, total, limit: lim, offset: off });
});

// POST /api/tasks
router.post("/tasks", async (req, res) => {
  const { projectId, imageUrl } = req.body;
  const [task] = await db.insert(tasksTable).values({ projectId, imageUrl, status: "pending" }).returning();
  const enriched = await enrichTask(task);
  return res.status(201).json(enriched);
});

// POST /api/tasks/batch
router.post("/tasks/batch", async (req, res) => {
  const { projectId, imageUrls } = req.body as { projectId: number; imageUrls: string[] };
  if (!projectId || !Array.isArray(imageUrls) || imageUrls.length === 0) {
    return res.status(400).json({ error: "projectId and imageUrls[] are required" });
  }
  const rows = imageUrls.map((imageUrl: string) => ({ projectId, imageUrl, status: "pending" as const }));
  await db.insert(tasksTable).values(rows);
  return res.status(201).json({ created: rows.length });
});

// GET /api/tasks/:id
router.get("/tasks/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const [task] = await db.select().from(tasksTable).where(eq(tasksTable.id, id)).limit(1);
  if (!task) return res.status(404).json({ error: "Not found" });
  const enriched = await enrichTask(task);
  const [project] = await db
    .select({ guidelines: projectsTable.guidelines })
    .from(projectsTable)
    .where(eq(projectsTable.id, task.projectId))
    .limit(1);
  const labelClasses = await db
    .select()
    .from(labelClassesTable)
    .where(eq(labelClassesTable.projectId, task.projectId));
  return res.json({
    ...enriched,
    guidelines: project?.guidelines ?? null,
    labelClasses: labelClasses.map((lc) => ({ ...lc, createdAt: lc.createdAt.toISOString() })),
  });
});

// PUT /api/tasks/:id
router.put("/tasks/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const { status, assignedTo, comment } = req.body;
  const [task] = await db.update(tasksTable).set({ status, assignedTo, comment }).where(eq(tasksTable.id, id)).returning();
  if (!task) return res.status(404).json({ error: "Not found" });
  const enriched = await enrichTask(task);
  return res.json(enriched);
});

// POST /api/tasks/:id/assign
router.post("/tasks/:id/assign", async (req, res) => {
  const id = parseInt(req.params.id);
  const { annotatorId } = req.body;
  const [task] = await db.update(tasksTable)
    .set({ assignedTo: annotatorId, status: "assigned" })
    .where(eq(tasksTable.id, id))
    .returning();
  if (!task) return res.status(404).json({ error: "Not found" });
  const [user] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, annotatorId)).limit(1);
  const [project] = await db.select({ name: projectsTable.name }).from(projectsTable).where(eq(projectsTable.id, task.projectId)).limit(1);
  await db.insert(activityEventsTable).values({
    type: "task_assigned",
    message: `Task #${id} assigned to ${user?.name ?? "annotator"} in "${project?.name ?? "Unknown"}"`,
    projectId: task.projectId,
    projectName: project?.name,
    userId: annotatorId,
    userName: user?.name,
  });
  const enriched = await enrichTask(task);
  return res.json(enriched);
});

// POST /api/tasks/:id/submit
router.post("/tasks/:id/submit", async (req, res) => {
  const id = parseInt(req.params.id);
  const [task] = await db.update(tasksTable)
    .set({ status: "submitted", submittedAt: new Date() })
    .where(eq(tasksTable.id, id))
    .returning();
  if (!task) return res.status(404).json({ error: "Not found" });
  const [project] = await db.select({ name: projectsTable.name }).from(projectsTable).where(eq(projectsTable.id, task.projectId)).limit(1);
  await db.insert(activityEventsTable).values({
    type: "task_submitted",
    message: `Task #${id} submitted for review in "${project?.name ?? "Unknown"}"`,
    projectId: task.projectId,
    projectName: project?.name,
  });
  await db.insert(auditLogsTable).values({ action: "task_submitted", entityType: "task", entityId: id, details: { projectId: task.projectId } });
  fireWebhook("task.submitted", { taskId: id, projectId: task.projectId, projectName: project?.name }).catch(() => {});
  const enriched = await enrichTask(task);
  return res.json(enriched);
});

// POST /api/tasks/:id/approve
router.post("/tasks/:id/approve", async (req, res) => {
  const id = parseInt(req.params.id);
  const [task] = await db.update(tasksTable)
    .set({ status: "approved", reviewedAt: new Date() })
    .where(eq(tasksTable.id, id))
    .returning();
  if (!task) return res.status(404).json({ error: "Not found" });
  const [project] = await db.select({ name: projectsTable.name }).from(projectsTable).where(eq(projectsTable.id, task.projectId)).limit(1);
  await db.insert(activityEventsTable).values({
    type: "task_approved",
    message: `Task #${id} approved in "${project?.name ?? "Unknown"}"`,
    projectId: task.projectId,
    projectName: project?.name,
  });
  await db.insert(auditLogsTable).values({ action: "task_approved", entityType: "task", entityId: id, details: { projectId: task.projectId } });
  fireWebhook("task.approved", { taskId: id, projectId: task.projectId, projectName: project?.name }).catch(() => {});
  const enriched = await enrichTask(task);
  return res.json(enriched);
});

// POST /api/tasks/:id/reject
router.post("/tasks/:id/reject", async (req, res) => {
  const id = parseInt(req.params.id);
  const { note } = req.body;
  const [task] = await db.update(tasksTable)
    .set({ status: "rejected", rejectionNote: note, reviewedAt: new Date() })
    .where(eq(tasksTable.id, id))
    .returning();
  if (!task) return res.status(404).json({ error: "Not found" });
  const [project] = await db.select({ name: projectsTable.name }).from(projectsTable).where(eq(projectsTable.id, task.projectId)).limit(1);
  await db.insert(activityEventsTable).values({
    type: "task_rejected",
    message: `Task #${id} rejected in "${project?.name ?? "Unknown"}" — ${note}`,
    projectId: task.projectId,
    projectName: project?.name,
  });
  await db.insert(auditLogsTable).values({ action: "task_rejected", entityType: "task", entityId: id, details: { note, projectId: task.projectId } });
  fireWebhook("task.rejected", { taskId: id, projectId: task.projectId, projectName: project?.name, note }).catch(() => {});
  const enriched = await enrichTask(task);
  return res.json(enriched);
});

// POST /api/tasks/:id/flag
router.post("/tasks/:id/flag", async (req, res) => {
  const id = parseInt(req.params.id);
  const { reason, comment } = req.body;
  const [task] = await db.update(tasksTable)
    .set({ status: "flagged", flagReason: reason, comment })
    .where(eq(tasksTable.id, id))
    .returning();
  if (!task) return res.status(404).json({ error: "Not found" });
  const enriched = await enrichTask(task);
  return res.json(enriched);
});

export default router;
