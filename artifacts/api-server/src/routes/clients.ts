import { Router } from "express";
import { db, clientsTable, projectsTable, tasksTable, activityEventsTable } from "@workspace/db";
import { eq, count, and } from "drizzle-orm";

const router = Router();

// GET /api/clients
router.get("/clients", async (_req, res) => {
  const clients = await db.select().from(clientsTable);
  const result = await Promise.all(clients.map(async (c) => {
    const [{ count: activeProjects }] = await db.select({ count: count() }).from(projectsTable).where(
      and(eq(projectsTable.clientId, c.id))
    );
    const [{ count: totalTasks }] = await db.select({ count: count() }).from(tasksTable)
      .innerJoin(projectsTable, eq(tasksTable.projectId, projectsTable.id))
      .where(eq(projectsTable.clientId, c.id));
    return { ...c, activeProjects: Number(activeProjects), totalTasks: Number(totalTasks) };
  }));
  return res.json(result);
});

// POST /api/clients
router.post("/clients", async (req, res) => {
  const { name, email, company, billingPlan } = req.body;
  const [client] = await db.insert(clientsTable).values({ name, email, company, billingPlan }).returning();
  await db.insert(activityEventsTable).values({
    type: "client_added",
    message: `New client ${company} was added to the platform`,
    userName: name,
  });
  const result = { ...client, activeProjects: 0, totalTasks: 0 };
  return res.status(201).json(result);
});

// GET /api/clients/:id
router.get("/clients/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const [client] = await db.select().from(clientsTable).where(eq(clientsTable.id, id)).limit(1);
  if (!client) return res.status(404).json({ error: "Not found" });
  const [{ count: activeProjects }] = await db.select({ count: count() }).from(projectsTable).where(eq(projectsTable.clientId, id));
  const [{ count: totalTasks }] = await db.select({ count: count() }).from(tasksTable)
    .innerJoin(projectsTable, eq(tasksTable.projectId, projectsTable.id))
    .where(eq(projectsTable.clientId, id));
  return res.json({ ...client, activeProjects: Number(activeProjects), totalTasks: Number(totalTasks) });
});

// PUT /api/clients/:id
router.put("/clients/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, email, company, billingPlan } = req.body;
  const [client] = await db.update(clientsTable).set({ name, email, company, billingPlan }).where(eq(clientsTable.id, id)).returning();
  if (!client) return res.status(404).json({ error: "Not found" });
  const [{ count: activeProjects }] = await db.select({ count: count() }).from(projectsTable).where(eq(projectsTable.clientId, id));
  const [{ count: totalTasks }] = await db.select({ count: count() }).from(tasksTable)
    .innerJoin(projectsTable, eq(tasksTable.projectId, projectsTable.id))
    .where(eq(projectsTable.clientId, id));
  return res.json({ ...client, activeProjects: Number(activeProjects), totalTasks: Number(totalTasks) });
});

// DELETE /api/clients/:id
router.delete("/clients/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  await db.delete(clientsTable).where(eq(clientsTable.id, id));
  return res.status(204).send();
});

export default router;
