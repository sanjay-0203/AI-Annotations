import { Router } from "express";
import { db, auditLogsTable } from "@workspace/db";
import { desc } from "drizzle-orm";

const router = Router();

// GET /api/audit-logs
router.get("/audit-logs", async (req, res) => {
  const { limit = "100", offset = "0" } = req.query as Record<string, string>;
  const lim = Math.min(parseInt(limit), 500);
  const off = parseInt(offset);
  const logs = await db.select().from(auditLogsTable)
    .orderBy(desc(auditLogsTable.createdAt))
    .limit(lim)
    .offset(off);
  const total = (await db.select().from(auditLogsTable)).length;
  return res.json({
    logs: logs.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })),
    total,
    limit: lim,
    offset: off,
  });
});

export default router;
