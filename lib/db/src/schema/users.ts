import { pgTable, text, serial, timestamp, boolean, real, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "annotator", "reviewer", "client"] }).notNull().default("annotator"),
  tier: text("tier", { enum: ["junior", "senior", "lead"] }),
  accuracyScore: real("accuracy_score").default(0),
  tasksCompleted: integer("tasks_completed").notNull().default(0),
  streakDays: integer("streak_days").notNull().default(0),
  avgTimePerTask: real("avg_time_per_task").default(0),
  isActive: boolean("is_active").notNull().default(true),
  clientId: integer("client_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;
