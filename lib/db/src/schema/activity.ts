import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const activityEventsTable = pgTable("activity_events", {
  id: serial("id").primaryKey(),
  type: text("type", {
    enum: ["task_submitted", "task_approved", "task_rejected", "task_assigned", "project_created", "export_ready", "client_added", "annotator_joined"],
  }).notNull(),
  message: text("message").notNull(),
  projectId: integer("project_id"),
  userId: integer("user_id"),
  projectName: text("project_name"),
  userName: text("user_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertActivityEventSchema = createInsertSchema(activityEventsTable).omit({ id: true, createdAt: true });
export type InsertActivityEvent = z.infer<typeof insertActivityEventSchema>;
export type ActivityEvent = typeof activityEventsTable.$inferSelect;
