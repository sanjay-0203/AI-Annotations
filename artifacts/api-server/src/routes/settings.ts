import { Router } from "express";
import { db, platformSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

const DEFAULTS: Record<string, string> = {
  platform_name: "AnnotateIQ",
  primary_color: "#7C3AED",
  logo_url: "",
};

// GET /api/settings
router.get("/settings", async (_req, res) => {
  const rows = await db.select().from(platformSettingsTable);
  const merged = { ...DEFAULTS };
  for (const row of rows) merged[row.key] = row.value;
  return res.json(merged);
});

// PATCH /api/settings
router.patch("/settings", async (req, res) => {
  const allowed = ["platform_name", "primary_color", "logo_url"];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      await db.insert(platformSettingsTable)
        .values({ key, value: String(req.body[key]) })
        .onConflictDoUpdate({ target: platformSettingsTable.key, set: { value: String(req.body[key]), updatedAt: new Date() } });
    }
  }
  const rows = await db.select().from(platformSettingsTable);
  const merged = { ...DEFAULTS };
  for (const row of rows) merged[row.key] = row.value;
  return res.json(merged);
});

export default router;
