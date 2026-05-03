import { Router } from "express";
import { db, webhooksTable, webhookDeliveriesTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";

const router = Router();

const fmt = (w: typeof webhooksTable.$inferSelect) => ({
  ...w,
  createdAt: w.createdAt.toISOString(),
  lastTriggeredAt: w.lastTriggeredAt?.toISOString() ?? null,
});

// GET /api/webhooks
router.get("/webhooks", async (_req, res) => {
  const hooks = await db.select().from(webhooksTable).orderBy(desc(webhooksTable.createdAt));
  return res.json(hooks.map(fmt));
});

// POST /api/webhooks
router.post("/webhooks", async (req, res) => {
  const { name, url, events, secret } = req.body;
  if (!name || !url || !events) return res.status(400).json({ error: "name, url, events required" });
  const [hook] = await db.insert(webhooksTable).values({ name, url, events, secret: secret || null }).returning();
  return res.status(201).json(fmt(hook));
});

// PATCH /api/webhooks/:id
router.patch("/webhooks/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, url, events, secret, isActive } = req.body;
  const [hook] = await db.update(webhooksTable).set({ name, url, events, secret, isActive }).where(eq(webhooksTable.id, id)).returning();
  if (!hook) return res.status(404).json({ error: "Not found" });
  return res.json(fmt(hook));
});

// DELETE /api/webhooks/:id
router.delete("/webhooks/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  await db.delete(webhooksTable).where(eq(webhooksTable.id, id));
  return res.json({ ok: true });
});

// GET /api/webhooks/:id/deliveries
router.get("/webhooks/:id/deliveries", async (req, res) => {
  const webhookId = parseInt(req.params.id);
  const deliveries = await db.select().from(webhookDeliveriesTable)
    .where(eq(webhookDeliveriesTable.webhookId, webhookId))
    .orderBy(desc(webhookDeliveriesTable.createdAt))
    .limit(50);
  return res.json(deliveries.map((d) => ({ ...d, createdAt: d.createdAt.toISOString() })));
});

export default router;
