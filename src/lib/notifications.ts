import "server-only";
import { db } from "@/lib/supabase/server";
import { getSender, type Channel, type OutgoingMessage } from "@/lib/messaging";

const MAX_ATTEMPTS = 3;
const BACKOFF_MINUTES = [1, 5, 25];
/** A send that has not finished after this long is treated as stuck and may be resent. */
const CLAIM_MINUTES = 2;

/**
 * Prepare a message when the order is created. It is not sent until released
 * (for the confirmation, by the verified payment webhook). Unique per
 * (order, template), so it can never be sent twice.
 */
export async function holdMessage(orderId: string, message: OutgoingMessage): Promise<void> {
  const { error } = await db()
    .from("notification")
    .upsert(
      {
        order_id: orderId,
        channel: message.channel,
        template: message.template,
        recipient: message.to,
        payload: { params: message.params, text: message.text },
        status: "held",
      },
      { onConflict: "order_id,template", ignoreDuplicates: true },
    );
  if (error) throw new Error(`holdMessage: ${error.message}`);
}

/** Move a held message to the queue. Returns its id if one was released. */
export async function releaseMessage(orderId: string, template: string): Promise<string | null> {
  const { data, error } = await db()
    .from("notification")
    .update({ status: "queued", next_attempt_at: new Date().toISOString() })
    .eq("order_id", orderId)
    .eq("template", template)
    .eq("status", "held")
    .select("id")
    .maybeSingle();
  if (error) throw new Error(`releaseMessage: ${error.message}`);
  return data?.id ?? null;
}

/**
 * Queue a message again because staff asked to resend it, with fresh wording. Returns null
 * while another send is still in progress, so two people can't text a customer twice.
 */
export async function requeueMessage(orderId: string, message: OutgoingMessage): Promise<string | null> {
  const now = new Date().toISOString();
  const { data, error } = await db()
    .from("notification")
    .update({
      status: "queued",
      channel: message.channel,
      recipient: message.to,
      payload: { params: message.params, text: message.text },
      attempts: 0,
      error: null,
      next_attempt_at: now,
    })
    .eq("order_id", orderId)
    .eq("template", message.template)
    .or(`status.neq.sending,next_attempt_at.lte.${now}`)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(`requeueMessage: ${error.message}`);
  return data?.id ?? null;
}

interface NotificationRow {
  id: string;
  channel: Channel;
  template: OutgoingMessage["template"];
  recipient: string;
  payload: { params: Record<string, string>; text: string };
  attempts: number;
}

/** Claim one queued message (queued -> sending) so two workers never send it twice. */
async function claim(id: string): Promise<NotificationRow | null> {
  const { data, error } = await db()
    .from("notification")
    .update({ status: "sending", next_attempt_at: new Date(Date.now() + CLAIM_MINUTES * 60_000).toISOString() })
    .eq("id", id)
    .eq("status", "queued")
    .select("id, channel, template, recipient, payload, attempts")
    .maybeSingle();
  if (error) throw new Error(`claim: ${error.message}`);
  return (data as NotificationRow | null) ?? null;
}

/** Send one queued message now, with retry bookkeeping. Never throws. */
export async function sendNotification(id: string): Promise<"sent" | "retry" | "failed" | "skipped"> {
  try {
    const row = await claim(id);
    if (!row) return "skipped";
    const attempts = row.attempts + 1;
    try {
      const sender = getSender(row.channel, row.template);
      if (!sender) throw new Error("Sending is not set up");
      const result = await sender.send({
        to: row.recipient,
        channel: row.channel,
        template: row.template,
        params: row.payload.params,
        text: row.payload.text,
      });
      await db()
        .from("notification")
        .update({
          status: "sent",
          attempts,
          provider_ref: result.providerRef ?? null,
          sent_at: new Date().toISOString(),
          error: null,
        })
        .eq("id", id);
      return "sent";
    } catch (err) {
      // "Ready" messages are about today's pick-up, so they are never retried hours later:
      // they fail at once and staff see it on the pick-up day board.
      const failed = row.template === "order_ready" || attempts >= MAX_ATTEMPTS;
      const next = new Date(Date.now() + BACKOFF_MINUTES[Math.min(attempts - 1, 2)] * 60_000);
      await db()
        .from("notification")
        .update({
          status: failed ? "failed" : "queued",
          attempts,
          error: String(err instanceof Error ? err.message : err).slice(0, 500),
          next_attempt_at: next.toISOString(),
        })
        .eq("id", id);
      if (failed) console.error(`[notifications] ${id} failed after ${attempts} attempts`, err);
      return failed ? "failed" : "retry";
    }
  } catch (err) {
    console.error(`[notifications] ${id} could not be processed`, err);
    return "skipped";
  }
}

/** Send every order confirmation due. Called by the cron route at midnight, so never "ready" messages. */
export async function processQueue(limit = 50): Promise<Record<string, number>> {
  const { data, error } = await db()
    .from("notification")
    .select("id")
    .eq("status", "queued")
    .eq("template", "order_confirmed")
    .lte("next_attempt_at", new Date().toISOString())
    .order("next_attempt_at")
    .limit(limit);
  if (error) throw new Error(`processQueue: ${error.message}`);
  const counts: Record<string, number> = { sent: 0, retry: 0, failed: 0, skipped: 0 };
  for (const { id } of data ?? []) counts[await sendNotification(id)]++;
  return counts;
}
