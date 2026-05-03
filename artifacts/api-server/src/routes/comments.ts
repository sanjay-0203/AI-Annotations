import { Router } from "express";
import { db, taskCommentsTable, usersTable, auditLogsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

// GET /api/tasks/:id/comments
router.get("/tasks/:id/comments", async (req, res) => {
  const taskId = parseInt(req.params.id);
  const comments = await db.select().from(taskCommentsTable)
    .where(eq(taskCommentsTable.taskId, taskId))
    .orderBy(taskCommentsTable.createdAt);
  return res.json(comments.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })));
});

// POST /api/tasks/:id/comments
router.post("/tasks/:id/comments", async (req, res) => {
  const taskId = parseInt(req.params.id);
  const { userId, message } = req.body;
  if (!userId || !message?.trim()) return res.status(400).json({ error: "userId and message required" });
  const [user] = await db.select({ name: usersTable.name, role: usersTable.role }).from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });
  const [comment] = await db.insert(taskCommentsTable).values({
    taskId,
    userId,
    userName: user.name,
    userRole: user.role,
    message: message.trim(),
  }).returning();
  await db.insert(auditLogsTable).values({
    action: "task_comment_added",
    entityType: "task",
    entityId: taskId,
    userId,
    userName: user.name,
    userRole: user.role,
    details: { message: message.trim() },
  });
  return res.status(201).json({ ...comment, createdAt: comment.createdAt.toISOString() });
});

export default router;
