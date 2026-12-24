// "Segui" (PROCESS.md, "Segui, the follow app"): what the owner's phone app needs from
// the Facebook deck. lib/facebook-deck.mjs keeps the rules (who is offered, the limits,
// what an outcome is); this file fixes the day's list, takes outcomes in a form a phone
// can safely send twice, and decides when the day's notification goes out.
//
// `loadIndex` is a function because the lead index is the slow part (a 7 MB snapshot on
// a cold server): only building a day's list calls it, never opening the app or
// recording an outcome.

import { buildDeck, DeckInputError, deckSettings, recordOutcome, romeDay, undoOutcome } from "./facebook-deck.mjs";

// "Altri 10": while he is there he can go on past the day's pace, up to this many in one
// day. A new page following much faster is what Meta takes for spam.
export const DAY_MAX = 30;
export const MORE = 10;
export const NOTIFY_HOURS = { min: 8, max: 19 };
// Italy's fixed national holidays: the list is there, but nothing rings.
const HOLIDAYS = new Set(["01-01", "01-06", "04-25", "05-01", "06-02", "08-15", "10-04", "11-01", "12-08", "12-25", "12-26"]);

export function romeHour(date = new Date()) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", hour: "2-digit", hourCycle: "h23" }).format(date));
}

/**
 * The day as the app shows it: { day, weekday, needs_area, area, notify_hour, more, cards };
 * `more` is how many he can still ask for on top.
 * Cards are the deck's, unfollows first, each with its `mode` and today's `outcome`
 * (null until it has one). A venue that became a customer, or was marked do not
 * contact, after the list was built leaves it, unless it is there to be unfollowed.
 */
export async function dayView(sql, loadIndex, { now = new Date() } = {}) {
  const { day, weekday } = romeDay(now);
  const settings = await deckSettings(sql);
  const view = { day, weekday, needs_area: !settings.municipality,
    area: settings.municipality ? { municipality: settings.municipality, province: settings.province } : null,
    notify_hour: settings.notify_hour, more: 0, cards: [] };
  if (view.needs_area) return view;
  const cards = await dayCards(sql, loadIndex, day, now, weekday);
  view.more = Math.max(0, Math.min(MORE, DAY_MAX - cards.length));
  const ids = cards.map((card) => card.venue_id);
  const [events, closed] = await Promise.all([
    sql`SELECT DISTINCT ON (venue_id) venue_id, outcome FROM pipeline_events
      WHERE kind = 'facebook' AND happened_on = ${day}::text::date AND venue_id = ANY(${ids}::text[])
      ORDER BY venue_id, id DESC`,
    sql`SELECT venue_id FROM pipeline WHERE venue_id = ANY(${ids}::text[])
      AND (stage IN ('won', 'do_not_contact') OR pomovi_status = 'active')`,
  ]);
  const outcomes = new Map(events.map((row) => [row.venue_id, row.outcome]));
  const off = new Set(closed.map((row) => row.venue_id));
  view.cards = cards.map((card) => ({ ...card, outcome: outcomes.get(card.venue_id) ?? null }))
    .filter((card) => card.outcome || card.mode === "unfollow" || !off.has(card.venue_id));
  return view;
}

const withMode = (deck) => [...deck.unfollows.map((card) => ({ ...card, mode: "unfollow" })),
  ...deck.follows.map((card) => ({ ...card, mode: "follow" }))].filter((card) => card.facebook || card.instagram);

/** "Altri 10": adds to today's list, on any day, and returns the day as the app shows it. */
export async function moreCards(sql, loadIndex, { now = new Date() } = {}) {
  const { day, weekday } = romeDay(now);
  const cards = await dayCards(sql, loadIndex, day, now, weekday);
  const slots = Math.min(MORE, DAY_MAX - cards.length);
  if (slots > 0) {
    const added = withMode(await buildDeck(sql, await loadIndex(),
      { now, extra: { slots, exclude: new Set(cards.map((card) => card.venue_id)) } }));
    // Only on the list it was worked out from: a second tap at the same moment adds nothing.
    if (added.length) {
      await sql`INSERT INTO deck_days (day, cards) VALUES (${day}::text::date, ${JSON.stringify(added)}::text::jsonb)
        ON CONFLICT (day) DO UPDATE SET cards = coalesce(deck_days.cards, '[]'::jsonb) || excluded.cards
        WHERE coalesce(jsonb_array_length(deck_days.cards), 0) = ${cards.length}`;
    }
  }
  return dayView(sql, loadIndex, { now });
}

async function dayCards(sql, loadIndex, day, now, weekday) {
  const [stored] = await sql`SELECT cards FROM deck_days WHERE day = ${day}::text::date`;
  if (stored?.cards) return stored.cards;
  if (!weekday) return [];
  const cards = withMode(await buildDeck(sql, await loadIndex(), { now }));
  // An empty list is not kept: more may be on offer after a sync or a wider area.
  if (!cards.length) return cards;
  // Two openings at once: the first list written is the day's.
  const [row] = await sql`INSERT INTO deck_days (day, cards)
    VALUES (${day}::text::date, ${JSON.stringify(cards)}::text::jsonb)
    ON CONFLICT (day) DO UPDATE SET cards = coalesce(deck_days.cards, excluded.cards) RETURNING cards`;
  return row.cards;
}

/** A changed area or pace: today's list is built again the next time it is read. */
export async function resetDay(sql, { now = new Date() } = {}) {
  await sql`UPDATE deck_days SET cards = NULL WHERE day = ${romeDay(now).day}::text::date`;
}

/**
 * Sets today's outcome of a venue the app offered, or removes it (`outcome` null). It
 * says what the outcome is, not what to add, so a phone that never got the answer can
 * send it again.
 */
export async function setOutcome(sql, body = {}, email, { now = new Date() } = {}) {
  const venueId = String(body.venue_id ?? "").trim().slice(0, 200);
  const outcome = body.outcome ?? null;
  const { day } = romeDay(now);
  // Offered in the last week, not only today: a phone that was offline sends it later.
  const [offered] = await sql`SELECT 1 FROM deck_days WHERE day > ${day}::text::date - 7
    AND cards @> ${JSON.stringify([{ venue_id: venueId }])}::text::jsonb LIMIT 1`;
  if (!offered) throw new DeckInputError("this venue is not in the list");
  const [today] = await sql`SELECT id::text, outcome, note FROM pipeline_events WHERE kind = 'facebook'
    AND venue_id = ${venueId} AND happened_on = ${day}::text::date ORDER BY id DESC LIMIT 1`;
  if (outcome === null) {
    if (today) await undoOutcome(sql, today.id, { now });
  } else if (today?.outcome !== outcome || outcome === "followed") {
    // Followed again is written again: it may now be on Instagram too, or only there.
    await recordOutcome(sql, { indexOf: () => 0 }, { venue_id: venueId, outcome, undo: today?.id,
      facebook: body.facebook, instagram: body.instagram }, email, { now });
  }
  return { venue_id: venueId, outcome };
}

export async function saveNotifyHour(sql, value, email) {
  const hour = Number(value);
  if (!Number.isInteger(hour) || hour < NOTIFY_HOURS.min || hour > NOTIFY_HOURS.max) {
    throw new DeckInputError(`the hour must be from ${NOTIFY_HOURS.min} to ${NOTIFY_HOURS.max}`);
  }
  await sql`INSERT INTO deck_settings (id, notify_hour, updated_by) VALUES (true, ${hour}, ${email})
    ON CONFLICT (id) DO UPDATE SET notify_hour = excluded.notify_hour, updated_by = excluded.updated_by, updated_at = now()`;
  return { notify_hour: hour };
}

export async function saveSubscription(sql, value, email) {
  const { endpoint, keys } = value ?? {};
  const plain = (text, max) => typeof text === "string" && text.length > 0 && text.length <= max;
  if (!plain(endpoint, 2000) || !/^https:\/\//.test(endpoint) || !plain(keys?.p256dh, 200) || !plain(keys?.auth, 100)) {
    throw new DeckInputError("not a push subscription");
  }
  const subscription = JSON.stringify({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } });
  await sql`INSERT INTO push_subscriptions (endpoint, subscription, created_by)
    VALUES (${endpoint}, ${subscription}::text::jsonb, ${email})
    ON CONFLICT (endpoint) DO UPDATE SET subscription = excluded.subscription, created_by = excluded.created_by`;
  return { ok: true };
}

/**
 * Sends one message to every phone. `send(subscription, message)` throws on failure;
 * a 404 or 410 from the push service means that subscription is gone, and its row goes.
 */
export async function sendToAll(sql, send, message) {
  const rows = await sql`SELECT endpoint, subscription FROM push_subscriptions`;
  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      await send(row.subscription, message);
      sent++;
    } catch (error) {
      if (error?.statusCode === 404 || error?.statusCode === 410) {
        await sql`DELETE FROM push_subscriptions WHERE endpoint = ${row.endpoint}`;
      } else {
        failed++;
        console.error(`push failed: ${error?.statusCode ?? ""} ${error?.message ?? error}`);
      }
    }
  }
  return { sent, failed };
}

/**
 * The hourly check. Once a weekday, from the chosen hour on (so an hour the check missed
 * is made up later the same day), when something is left to do and a phone is there to
 * tell. If no phone could be reached the day is not used up: the next hour tries again.
 */
export async function notifyDue(sql, loadIndex, send, { now = new Date() } = {}) {
  const { day, weekday } = romeDay(now);
  const hour = romeHour(now);
  if (!weekday || HOLIDAYS.has(day.slice(5)) || hour > NOTIFY_HOURS.max) return { sent: 0, why: "not today or too late" };
  const [state] = await sql`SELECT
      coalesce((SELECT notify_hour FROM deck_settings), 10) AS hour,
      (SELECT count(*)::int FROM push_subscriptions) AS phones,
      EXISTS (SELECT 1 FROM deck_days WHERE day = ${day}::text::date AND notified_at IS NOT NULL) AS told`;
  if (hour < state.hour) return { sent: 0, why: "too early" };
  if (state.told) return { sent: 0, why: "already told" };
  if (!state.phones) return { sent: 0, why: "no phone" };
  const left = (await dayView(sql, loadIndex, { now })).cards.filter((card) => !card.outcome);
  if (!left.length) return { sent: 0, why: "nothing left" };
  const [claimed] = await sql`UPDATE deck_days SET notified_at = now()
    WHERE day = ${day}::text::date AND notified_at IS NULL RETURNING day`;
  if (!claimed) return { sent: 0, why: "already told" };
  const { sent } = await sendToAll(sql, send, dayMessage(left));
  if (!sent) await sql`UPDATE deck_days SET notified_at = NULL WHERE day = ${day}::text::date`;
  return { sent, why: sent ? "told" : "no phone reached" };
}

/** The notification's words, for the cards still to do. */
export function dayMessage(cards) {
  const follows = cards.filter((card) => card.mode === "follow").length;
  const ends = cards.length - follows;
  const title = !ends ? `${follows} ${follows === 1 ? "ristorante" : "ristoranti"} da seguire`
    : !follows ? `${ends} da smettere di seguire` : `${follows} da seguire, ${ends} da lasciare`;
  const first = cards[0];
  return { title, body: `Si parte da ${first.name}${first.municipality ? `, ${first.municipality}` : ""}.`, left: cards.length };
}
