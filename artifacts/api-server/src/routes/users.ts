import { Router } from "express";
import { db, usersTable } from "@workspace/db";
import { eq, ilike, or } from "drizzle-orm";
import { hashPassword } from "./auth";

const router = Router();

function safeUser(user: typeof usersTable.$inferSelect) {
  const { passwordHash: _, ...rest } = user;
  return rest;
}

// GET /api/users
router.get("/users", async (req, res) => {
  const { role, search } = req.query as { role?: string; search?: string };
  let query = db.select().from(usersTable);
  const users = await query;
  let filtered = users;
  if (role) filtered = filtered.filter((u) => u.role === role);
  if (search) {
    const s = search.toLowerCase();
    filtered = filtered.filter((u) => u.name.toLowerCase().includes(s) || u.email.toLowerCase().includes(s));
  }
  return res.json(filtered.map(safeUser));
});

// POST /api/users
router.post("/users", async (req, res) => {
  const { name, email, password, role, tier } = req.body;
  if (!name || !email || !password || !role) {
    return res.status(400).json({ error: "Missing required fields" });
  }
  const [user] = await db.insert(usersTable).values({
    name,
    email,
    passwordHash: hashPassword(password),
    role,
    tier,
    isActive: true,
    tasksCompleted: 0,
    streakDays: 0,
  }).returning();
  return res.status(201).json(safeUser(user));
});

// GET /api/users/:id
router.get("/users/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!user) return res.status(404).json({ error: "Not found" });
  return res.json(safeUser(user));
});

// PUT /api/users/:id
router.put("/users/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, email, role, tier, isActive } = req.body;
  const [user] = await db.update(usersTable).set({ name, email, role, tier, isActive }).where(eq(usersTable.id, id)).returning();
  if (!user) return res.status(404).json({ error: "Not found" });
  return res.json(safeUser(user));
});

// DELETE /api/users/:id
router.delete("/users/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  await db.delete(usersTable).where(eq(usersTable.id, id));
  return res.status(204).send();
});

export default router;
