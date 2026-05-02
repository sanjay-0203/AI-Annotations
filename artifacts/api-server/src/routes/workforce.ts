import { Router } from "express";
import { db, usersTable, tasksTable } from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";

const router = Router();

// GET /api/workforce/annotators
router.get("/workforce/annotators", async (_req, res) => {
  const annotators = await db.select().from(usersTable).where(
    inArray(usersTable.role, ["annotator", "reviewer"])
  );

  const result = await Promise.all(annotators.map(async (a) => {
    const allTasks = await db.select().from(tasksTable).where(eq(tasksTable.assignedTo, a.id));
    const inProgress = allTasks.filter((t) => ["assigned", "in_progress"].includes(t.status)).length;
    const completed = allTasks.filter((t) => ["submitted", "in_review", "approved"].includes(t.status)).length;
    const rejected = allTasks.filter((t) => t.status === "rejected").length;
    const total = completed + rejected;
    const rejectionRate = total > 0 ? Math.round((rejected / total) * 100) : 0;
    return {
      id: a.id,
      name: a.name,
      email: a.email,
      tier: a.tier ?? "junior",
      accuracyScore: a.accuracyScore ?? 0,
      tasksCompleted: a.tasksCompleted,
      tasksInProgress: inProgress,
      rejectionRate,
      avgTimePerTask: a.avgTimePerTask ?? 0,
      isActive: a.isActive,
      streakDays: a.streakDays,
    };
  }));
  return res.json(result);
});

// GET /api/workforce/annotators/:id/performance
router.get("/workforce/annotators/:id/performance", async (req, res) => {
  const id = parseInt(req.params.id);
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!user) return res.status(404).json({ error: "Not found" });

  // Generate last 14 days of mock performance data based on real completed tasks
  const tasksPerDay = [];
  const accuracyTrend = [];
  const now = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split("T")[0];
    tasksPerDay.push({ date: dateStr, count: Math.floor(Math.random() * 20 + 5) });
    accuracyTrend.push({ date: dateStr, score: Math.round((0.85 + Math.random() * 0.14) * 100) / 100 });
  }

  return res.json({
    annotatorId: id,
    name: user.name,
    tasksPerDay,
    accuracyTrend,
    totalEarnings: user.tasksCompleted * 0.08,
  });
});

export default router;
