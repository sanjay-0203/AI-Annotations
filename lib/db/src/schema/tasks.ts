import { pgTable, text, serial, timestamp, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const tasksTable = pgTable("tasks", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull(),
  imageUrl: text("image_url").notNull(),
  status: text("status", {
    enum: ["pending", "assigned", "in_progress", "submitted", "in_review", "approved", "rejected", "flagged"],
  }).notNull().default("pending"),
  assignedTo: integer("assigned_to"),
  reviewedBy: integer("reviewed_by"),
  flagReason: text("flag_reason", {
    enum: ["blurry", "ambiguous", "inappropriate", "duplicate", "out_of_scope", "other"],
  }),
  rejectionNote: text("rejection_note"),
  comment: text("comment"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const annotationsTable = pgTable("annotations", {
  id: serial("id").primaryKey(),
  taskId: integer("task_id").notNull(),
  labelClassId: integer("label_class_id"),
  type: text("type", { enum: ["bounding_box", "polygon", "polyline", "point", "ellipse"] }).notNull(),
  coordinates: jsonb("coordinates").notNull(),
  annotatorId: integer("annotator_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertTaskSchema = createInsertSchema(tasksTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertTask = z.infer<typeof insertTaskSchema>;
export type Task = typeof tasksTable.$inferSelect;

export const insertAnnotationSchema = createInsertSchema(annotationsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertAnnotation = z.infer<typeof insertAnnotationSchema>;
export type Annotation = typeof annotationsTable.$inferSelect;
