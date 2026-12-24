import { createHash, timingSafeEqual } from "node:crypto";
import { DeckInputError } from "@rf/facebook-deck.mjs";
import { dayView, moreCards, notifyDue, saveNotifyHour, saveSubscription, sendToAll, setOutcome } from "@rf/follow-app.mjs";
import { db } from "@/lib/db";
import { leadIndex, NoSnapshotError, overlayChanged } from "@/lib/leads";
import { pushPublicKey, sendPush } from "@/lib/push";
import { currentEmail, unauthorized } from "@/lib/session";

// The API of Segui, the owner's phone app for the Facebook deck (public/segui/; rules in
// PROCESS.md → "Segui, the follow app").
//   GET  day         the day's list, and the push public key
//   POST outcome     { venue_id, outcome | null, facebook?, instagram? }; safe to send twice
//   POST more        adds up to ten to today's list
//   POST subscribe   the phone's push subscription
//   POST test        a trial notification
//   POST settings    { notify_hour }
//   GET  cron        Vercel's hourly call (web/vercel.json), with CRON_SECRET as bearer

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Params = { params: Promise<{ path: string[] }> };
const NO_STORE = { headers: { "Cache-Control": "no-store" } };

export async function GET(request: Request, { params }: Params) {
  const route = (await params).path.join("/");
  if (route === "cron") {
    if (!fromCron(request)) return unauthorized();
    return answer(() => notifyDue(db(), leadIndex, sendPush));
  }
  if (!(await currentEmail())) return unauthorized();
  if (route === "day") return answer(async () => withKey(await dayView(db(), leadIndex)));
  return Response.json({ error: "not found" }, { status: 404 });
}

export async function POST(request: Request, { params }: Params) {
  const email = await currentEmail();
  if (!email) return unauthorized();
  const route = (await params).path.join("/");
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return Response.json({ error: "invalid JSON" }, { status: 400 });
  if (route === "outcome") {
    return answer(async () => {
      const result = await setOutcome(db(), body, email);
      overlayChanged();
      return result;
    });
  }
  if (route === "more") return answer(async () => withKey(await moreCards(db(), leadIndex)));
  if (route === "subscribe") return answer(() => saveSubscription(db(), body, email));
  if (route === "test") {
    return answer(() => sendToAll(db(), sendPush, { title: "Segui", body: "Le notifiche funzionano." }));
  }
  if (route === "settings") return answer(() => saveNotifyHour(db(), body.notify_hour, email));
  return Response.json({ error: "not found" }, { status: 404 });
}

const withKey = (day: object) => ({ ...day, push_key: pushPublicKey() });

async function answer(handler: () => Promise<unknown>) {
  try {
    return Response.json(await handler(), NO_STORE);
  } catch (error) {
    if (error instanceof DeckInputError) return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof NoSnapshotError) return Response.json({ error: error.message }, { status: 503 });
    throw error;
  }
}

function fromCron(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`));
}
