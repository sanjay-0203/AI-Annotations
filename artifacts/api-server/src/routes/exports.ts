import { Router } from "express";
import { db, exportsTable, projectsTable, usersTable, tasksTable, activityEventsTable } from "@workspace/db";
import { eq, and, count } from "drizzle-orm";

const router = Router();

// GET /api/exports
router.get("/exports", async (req, res) => {
  const { projectId } = req.query as { projectId?: string };
  let exports = await db.select().from(exportsTable);
  if (projectId) exports = exports.filter((e) => e.projectId === parseInt(projectId));

  const result = await Promise.all(exports.map(async (e) => {
    const [project] = await db.select({ name: projectsTable.name }).from(projectsTable).where(eq(projectsTable.id, e.projectId)).limit(1);
    const [creator] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, e.createdBy)).limit(1);
    return {
      ...e,
      projectName: project?.name ?? "Unknown",
      createdByName: creator?.name ?? "Unknown",
      createdAt: e.createdAt.toISOString(),
      updatedAt: e.updatedAt.toISOString(),
    };
  }));
  return res.json(result);
});

// POST /api/exports
router.post("/exports", async (req, res) => {
  const { projectId, format } = req.body;
  const [{ count: taskCount }] = await db.select({ count: count() }).from(tasksTable)
    .where(and(eq(tasksTable.projectId, projectId), eq(tasksTable.status, "approved")));

  const [project] = await db.select({ name: projectsTable.name }).from(projectsTable).where(eq(projectsTable.id, projectId)).limit(1);

  // Default to admin user (id=1) as creator if no auth
  const [exp] = await db.insert(exportsTable).values({
    projectId,
    format,
    status: "ready",
    taskCount: Number(taskCount),
    fileSizeBytes: Number(taskCount) * 2048,
    downloadUrl: `/api/exports/download/${projectId}_${format}_${Date.now()}.zip`,
    createdBy: 1,
  }).returning();

  await db.insert(activityEventsTable).values({
    type: "export_ready",
    message: `Export ready for "${project?.name ?? "Unknown"}" in ${format.toUpperCase()} format`,
    projectId,
    projectName: project?.name,
  });

  const [creator] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, 1)).limit(1);
  return res.status(201).json({
    ...exp,
    projectName: project?.name ?? "Unknown",
    createdByName: creator?.name ?? "Admin",
    createdAt: exp.createdAt.toISOString(),
    updatedAt: exp.updatedAt.toISOString(),
  });
});

export default router;
