import { Router } from "express";
import { db, projectsTable, clientsTable, tasksTable, labelClassesTable, activityEventsTable } from "@workspace/db";
import { eq, and, count, sql } from "drizzle-orm";

const router = Router();

async function enrichProject(project: typeof projectsTable.$inferSelect) {
  const [client] = await db.select().from(clientsTable).where(eq(clientsTable.id, project.clientId)).limit(1);
  const tasks = await db.select().from(tasksTable).where(eq(tasksTable.projectId, project.id));
  const total = tasks.length;
  const approved = tasks.filter((t) => t.status === "approved").length;
  const completed = tasks.filter((t) => ["submitted", "in_review", "approved"].includes(t.status)).length;
  const progressPercent = total > 0 ? Math.round((approved / total) * 100) : 0;
  return {
    ...project,
    clientName: client?.name ?? "Unknown",
    totalTasks: total,
    completedTasks: completed,
    approvedTasks: approved,
    progressPercent,
    deadline: project.deadline?.toISOString() ?? null,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}

// GET /api/projects
router.get("/projects", async (req, res) => {
  const { status, clientId, search } = req.query as { status?: string; clientId?: string; search?: string };
  let projects = await db.select().from(projectsTable);
  if (status) projects = projects.filter((p) => p.status === status);
  if (clientId) projects = projects.filter((p) => p.clientId === parseInt(clientId));
  if (search) projects = projects.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));
  const result = await Promise.all(projects.map(enrichProject));
  return res.json(result);
});

// POST /api/projects
router.post("/projects", async (req, res) => {
  const { name, description, clientId, priority, deadline, guidelines, labelClasses } = req.body;
  const [project] = await db.insert(projectsTable).values({
    name,
    description,
    clientId,
    priority,
    deadline: deadline ? new Date(deadline) : undefined,
    guidelines,
    status: "pending",
    slaStatus: "on_track",
  }).returning();

  if (labelClasses?.length) {
    await db.insert(labelClassesTable).values(
      labelClasses.map((lc: { name: string; color: string; parentId?: number }) => ({
        projectId: project.id,
        name: lc.name,
        color: lc.color,
        parentId: lc.parentId ?? null,
      }))
    );
  }

  const [client] = await db.select().from(clientsTable).where(eq(clientsTable.id, clientId)).limit(1);
  await db.insert(activityEventsTable).values({
    type: "project_created",
    message: `New project "${name}" created for ${client?.company ?? "Unknown"}`,
    projectId: project.id,
    projectName: name,
  });

  const enriched = await enrichProject(project);
  return res.status(201).json(enriched);
});

// GET /api/projects/:id
router.get("/projects/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, id)).limit(1);
  if (!project) return res.status(404).json({ error: "Not found" });
  const enriched = await enrichProject(project);
  const labelClasses = await db.select().from(labelClassesTable).where(eq(labelClassesTable.projectId, id));
  return res.json({
    ...enriched,
    guidelines: project.guidelines ?? null,
    labelClasses: labelClasses.map((lc) => ({ ...lc, createdAt: lc.createdAt.toISOString() })),
  });
});

// PUT /api/projects/:id
router.put("/projects/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, description, status, priority, deadline, guidelines } = req.body;
  const [project] = await db.update(projectsTable).set({
    name,
    description,
    status,
    priority,
    deadline: deadline ? new Date(deadline) : undefined,
    guidelines,
  }).where(eq(projectsTable.id, id)).returning();
  if (!project) return res.status(404).json({ error: "Not found" });
  const enriched = await enrichProject(project);
  return res.json(enriched);
});

// DELETE /api/projects/:id
router.delete("/projects/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  await db.delete(projectsTable).where(eq(projectsTable.id, id));
  return res.status(204).send();
});

// GET /api/projects/:id/stats
router.get("/projects/:id/stats", async (req, res) => {
  const id = parseInt(req.params.id);
  const tasks = await db.select().from(tasksTable).where(eq(tasksTable.projectId, id));
  const total = tasks.length;
  const statusCounts = {
    pending: 0, assigned: 0, inProgress: 0, submitted: 0,
    inReview: 0, approved: 0, rejected: 0, flagged: 0,
  };
  for (const t of tasks) {
    if (t.status === "pending") statusCounts.pending++;
    else if (t.status === "assigned") statusCounts.assigned++;
    else if (t.status === "in_progress") statusCounts.inProgress++;
    else if (t.status === "submitted") statusCounts.submitted++;
    else if (t.status === "in_review") statusCounts.inReview++;
    else if (t.status === "approved") statusCounts.approved++;
    else if (t.status === "rejected") statusCounts.rejected++;
    else if (t.status === "flagged") statusCounts.flagged++;
  }
  const progressPercent = total > 0 ? Math.round((statusCounts.approved / total) * 100) : 0;
  const reviewable = statusCounts.approved + statusCounts.rejected;
  const approvalRate = reviewable > 0 ? Math.round((statusCounts.approved / reviewable) * 100) : 0;
  const activeAnnotatorIds = new Set(tasks.filter((t) => t.assignedTo && ["assigned", "in_progress"].includes(t.status)).map((t) => t.assignedTo));
  const deadline = await db.select({ deadline: projectsTable.deadline }).from(projectsTable).where(eq(projectsTable.id, id)).limit(1);
  const dl = deadline[0]?.deadline;
  let estimatedCompletionDate: string | null = null;
  if (dl) estimatedCompletionDate = dl.toISOString();

  return res.json({
    projectId: id,
    totalTasks: total,
    ...statusCounts,
    progressPercent,
    approvalRate,
    activeAnnotators: activeAnnotatorIds.size,
    estimatedCompletionDate,
  });
});

export default router;
