import { db, webhooksTable, webhookDeliveriesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import * as crypto from "crypto";

export type WebhookEvent =
  | "task.submitted"
  | "task.approved"
  | "task.rejected"
  | "task.flagged"
  | "project.completed"
  | "export.ready";

export async function fireWebhook(event: WebhookEvent, payload: Record<string, unknown>) {
  const hooks = await db.select().from(webhooksTable).where(eq(webhooksTable.isActive, true));
  for (const hook of hooks) {
    const events = hook.events as string[];
    if (!events.includes(event) && !events.includes("*")) continue;
    const body = JSON.stringify({ event, timestamp: new Date().toISOString(), data: payload });
    const sig = hook.secret
      ? "sha256=" + crypto.createHmac("sha256", hook.secret).update(body).digest("hex")
      : undefined;
    let statusCode: number | null = null;
    let success = false;
    let error: string | null = null;
    try {
      const res = await fetch(hook.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(sig ? { "X-AnnotateIQ-Signature": sig } : {}),
        },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      statusCode = res.status;
      success = res.ok;
    } catch (err) {
      error = err instanceof Error ? err.message : "Network error";
    }
    await db.insert(webhookDeliveriesTable).values({
      webhookId: hook.id,
      event,
      payload: payload as any,
      statusCode,
      success,
      error,
    });
    await db.update(webhooksTable).set({ lastTriggeredAt: new Date() }).where(eq(webhooksTable.id, hook.id));
  }
}
