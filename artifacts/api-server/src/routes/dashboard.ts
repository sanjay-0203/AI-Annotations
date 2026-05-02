import { Router } from "express";
import { db, projectsTable, tasksTable, usersTable, clientsTable, exportsTable, activityEventsTable } from "@workspace/db";
import { eq, count, and, gte, inArray } from "drizzle-orm";
import { sql } from "drizzle-orm";

const router = Router();

// GET /api/dashboard/summary
router.get("/dashboard/summary", async (_req, res) => {
  const [{ count: totalProjects }] = await db.select({ count: count() }).from(projectsTable);
  const [{ count: activeProjects }] = await db.select({ count: count() }).from(projectsTable)
    .where(eq(projectsTable.status, "in_progress"));
  const [{ count: totalTasks }] = await db.select({ count: count() }).from(tasksTable);
  const [{ count: tasksInReview }] = await db.select({ count: count() }).from(tasksTable)
    .where(eq(tasksTable.status, "in_review"));
  const [{ count: overdueProjects }] = await db.select({ count: count() }).from(projectsTable)
    .where(eq(projectsTable.slaStatus, "overdue"));
  const [{ count: totalClients }] = await db.select({ count: count() }).from(clientsTable);

  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const [{ count: exportsThisMonth }] = await db.select({ count: count() }).from(exportsTable)
    .where(gte(exportsTable.createdAt, thirtyDaysAgo));

  const allTasks = await db.select().from(tasksTable);
  const approved = allTasks.filter((t) => t.status === "approved").length;
  const reviewed = allTasks.filter((t) => ["approved", "rejected"].includes(t.status)).length;
  const approvalRate = reviewed > 0 ? Math.round((approved / reviewed) * 100) : 0;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayTasks = allTasks.filter((t) => new Date(t.updatedAt) >= today &&
    ["submitted", "in_review", "approved"].includes(t.status)).length;

  const activeAnnotatorIds = new Set(
    allTasks.filter((t) => ["assigned", "in_progress"].includes(t.status) && t.assignedTo).map((t) => t.assignedTo)
  );

  return res.json({
    totalProjects: Number(totalProjects),
    activeProjects: Number(activeProjects),
    totalTasks: Number(totalTasks),
    tasksToday: todayTasks,
    tasksInReview: Number(tasksInReview),
    approvalRate,
    activeAnnotators: activeAnnotatorIds.size,
    overdueProjects: Number(overdueProjects),
    totalClients: Number(totalClients),
    exportsThisMonth: Number(exportsThisMonth),
  });
});

// GET /api/dashboard/activity
router.get("/dashboard/activity", async (req, res) => {
  const limit = parseInt((req.query.limit as string) ?? "20");
  const events = await db.select().from(activityEventsTable)
    .orderBy(sql`${activityEventsTable.createdAt} DESC`)
    .limit(limit);
  return res.json(events.map((e) => ({
    ...e,
    timestamp: e.createdAt.toISOString(),
  })));
});

// GET /api/dashboard/sla
router.get("/dashboard/sla", async (_req, res) => {
  const projects = await db.select().from(projectsTable);
  const result = await Promise.all(projects.map(async (p) => {
    const [client] = await db.select({ name: clientsTable.name }).from(clientsTable).where(eq(clientsTable.id, p.clientId)).limit(1);
    const tasks = await db.select().from(tasksTable).where(eq(tasksTable.projectId, p.id));
    const total = tasks.length;
    const approved = tasks.filter((t) => t.status === "approved").length;
    const progressPercent = total > 0 ? Math.round((approved / total) * 100) : 0;
    let daysRemaining: number | null = null;
    if (p.deadline) {
      const msRemaining = new Date(p.deadline).getTime() - Date.now();
      daysRemaining = Math.ceil(msRemaining / (1000 * 60 * 60 * 24));
    }
    return {
      projectId: p.id,
      projectName: p.name,
      clientName: client?.name ?? "Unknown",
      deadline: p.deadline?.toISOString() ?? null,
      progressPercent,
      status: p.slaStatus,
      daysRemaining,
    };
  }));
  return res.json(result);
});

export default router;
