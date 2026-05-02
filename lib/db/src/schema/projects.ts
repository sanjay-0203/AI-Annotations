import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const projectsTable = pgTable("projects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  clientId: integer("client_id").notNull(),
  status: text("status", { enum: ["pending", "in_progress", "in_review", "completed", "on_hold"] }).notNull().default("pending"),
  priority: text("priority", { enum: ["low", "medium", "high", "critical"] }).notNull().default("medium"),
  deadline: timestamp("deadline", { withTimezone: true }),
  guidelines: text("guidelines"),
  slaStatus: text("sla_status", { enum: ["on_track", "at_risk", "overdue"] }).notNull().default("on_track"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const labelClassesTable = pgTable("label_classes", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  parentId: integer("parent_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertProjectSchema = createInsertSchema(projectsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertProject = z.infer<typeof insertProjectSchema>;
export type Project = typeof projectsTable.$inferSelect;

export const insertLabelClassSchema = createInsertSchema(labelClassesTable).omit({ id: true, createdAt: true });
export type InsertLabelClass = z.infer<typeof insertLabelClassSchema>;
export type LabelClass = typeof labelClassesTable.$inferSelect;
