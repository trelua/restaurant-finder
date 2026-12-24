// The Facebook deck (PROCESS.md, "Facebook deck"; ../marketing/docs/plans/factory.md,
// step 5b): the day's restaurant pages for the operator to follow by hand as Pomami,
// one card at a time, and the follows whose window has ended, to unfollow. Nothing here
// talks to Facebook: the operator follows and unfollows in the Facebook app, and the
// deck records each outcome as an activity on the venue (pipeline_events, kind
// 'facebook', with its outcome and the Italian calendar day).
//
// The rules, all decided by the owner (2026-12-11):
// - Unfollows come first: a follow ends FOLLOW_WINDOW_DAYS after it was made, unless
//   the venue became a customer or the operator tapped "Tieni" (kept). A venue marked
//   do not contact while followed is due at once.
// - New follows: venues with a Facebook page and no website of their own first, in the
//   area (a municipality and a radius), then outward ring by ring. Never a venue marked
//   do not contact, never a customer, never one that already has a Facebook outcome
//   (so an unfollowed venue is never followed again, nor one marked "not theirs").
// - Pace: at most `daily_pace` follows and as many unfollows a weekday; none at the
//   weekend. No new follow once FOLLOW_CEILING follows are active.

import { STATUSES } from "./map-constants.mjs";

export const FOLLOW_WINDOW_DAYS = 60;
export const FOLLOW_CEILING = 1000;
export const DEFAULT_PACE = 10;
export const DEFAULT_RADIUS_KM = 15;
export const DEFAULT_NOTIFY_HOUR = 10;
export const OUTCOMES = ["followed", "not_theirs", "skipped", "unfollowed", "kept"];

// "No website of its own": none in the sources, a rejected candidate, or a directory or
// social link in its place.
const NO_SITE = new Set(["rejected", "directory", "no_website"].map((code) => STATUSES.findIndex((s) => s.code === code)));
const HINT_RANK = { named: 0, meta_email: 1, meta_contacts: 2, meta_bare: 3 };
const CHUNK = 300;
const MAX_SCAN = 20_000;

export class DeckInputError extends Error {}

/** Italy's calendar day (YYYY-MM-DD) and whether it is a weekday. */
export function romeDay(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric",
    month: "2-digit", day: "2-digit", weekday: "short" }).formatToParts(date).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, weekday: !["Sat", "Sun"].includes(parts.weekday) };
}

export function addDays(day, days) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export async function deckSettings(sql) {
  const [row] = await sql`SELECT area_municipality, area_province, area_radius_km, daily_pace, notify_hour FROM deck_settings`;
  return { municipality: row?.area_municipality ?? "", province: row?.area_province ?? "",
    radius_km: row?.area_radius_km ?? DEFAULT_RADIUS_KM, pace: row?.daily_pace ?? DEFAULT_PACE,
    notify_hour: row?.notify_hour ?? DEFAULT_NOTIFY_HOUR };
}

/** Saves the area and pace. The town must be one the lead index knows. */
export async function saveDeckSettings(sql, index, body = {}, email) {
  const current = await deckSettings(sql);
  const wanted = String(body.municipality ?? current.municipality).trim().slice(0, 100);
  const province = String(body.province ?? (body.municipality === undefined ? current.province : "")).trim().toUpperCase();
  if (province && !/^[A-Z]{2}$/.test(province)) throw new DeckInputError(`not a province code: ${province}`);
  let municipality = "";
  let areaProvince = "";
  if (wanted) {
    const box = index.locate(wanted, province);
    if (!box) throw new DeckInputError(`no municipality called ${wanted}${province ? ` (${province})` : ""} on the map`);
    municipality = box.name;
    areaProvince = box.province;
  }
  const radius = whole(body.radius_km ?? current.radius_km, 1, 200, "radius");
  const pace = whole(body.pace ?? current.pace, 1, 50, "pace");
  await sql`INSERT INTO deck_settings (id, area_municipality, area_province, area_radius_km, daily_pace, updated_by)
    VALUES (true, ${municipality}, ${areaProvince}, ${radius}, ${pace}, ${email})
    ON CONFLICT (id) DO UPDATE SET area_municipality = excluded.area_municipality,
      area_province = excluded.area_province, area_radius_km = excluded.area_radius_km,
      daily_pace = excluded.daily_pace, updated_by = excluded.updated_by, updated_at = now()`;
  return deckSettings(sql);
}

/**
 * The day's deck: { day, weekday, settings, area, needs_area, counts, unfollows, follows }.
 * Each card: { venue_id, name, municipality, province, facebook, instagram, no_website,
 * distance_km, followed_on }. `index` is the LeadIndex the map serves.
 */
export async function buildDeck(sql, index, { now = new Date() } = {}) {
  const { day, weekday } = romeDay(now);
  const [settings, states, closed, [today]] = await Promise.all([
    deckSettings(sql),
    followStates(sql),
    sql`SELECT venue_id, stage, coalesce(pomovi_status, '') AS pomovi_status FROM pipeline
      WHERE stage IN ('won', 'do_not_contact') OR pomovi_status = 'active'`,
    sql`SELECT count(*) FILTER (WHERE outcome = 'followed')::int AS followed,
        count(*) FILTER (WHERE outcome = 'unfollowed')::int AS unfollowed
      FROM pipeline_events WHERE kind = 'facebook' AND happened_on = ${day}::text::date`,
  ]);
  const customers = new Set(closed.filter((r) => r.stage === "won" || r.pomovi_status === "active").map((r) => r.venue_id));
  const doNotContact = new Set(closed.filter((r) => r.stage === "do_not_contact").map((r) => r.venue_id));
  const active = states.filter((s) => s.followed_on && !s.unfollowed).length;
  const cutoff = addDays(day, -FOLLOW_WINDOW_DAYS);
  const due = states
    .filter((s) => s.followed_on && !s.unfollowed && !s.kept && !customers.has(s.venue_id)
      && (s.followed_on <= cutoff || doNotContact.has(s.venue_id))
      && !(s.skipped_on === day && s.skipped_on >= s.followed_on))
    .sort((a, b) => Number(doNotContact.has(b.venue_id)) - Number(doNotContact.has(a.venue_id))
      || a.followed_on.localeCompare(b.followed_on) || a.venue_id.localeCompare(b.venue_id));
  const unfollowSlots = weekday ? Math.max(0, settings.pace - today.unfollowed) : 0;
  const unfollows = due.slice(0, unfollowSlots).map((s) => ({ ...card(index, s.venue_id, linksFromNote(s.followed_note)),
    followed_on: s.followed_on, do_not_contact: doNotContact.has(s.venue_id) }));

  const box = settings.municipality ? index.locate(settings.municipality, settings.province) : null;
  const followSlots = weekday ? Math.max(0, Math.min(settings.pace - today.followed, FOLLOW_CEILING - active)) : 0;
  let follows = [];
  if (box && followSlots > 0) {
    const excluded = new Set([...states.map((s) => s.venue_id), ...customers, ...doNotContact]);
    follows = await nextFollows(sql, index, box, settings.radius_km, excluded, followSlots);
  }
  return {
    day, weekday, settings,
    area: box ? { municipality: box.name, province: box.province } : null,
    needs_area: !box,
    counts: { active, ceiling: FOLLOW_CEILING, window_days: FOLLOW_WINDOW_DAYS, pace: settings.pace,
      followed_today: today.followed, unfollowed_today: today.unfollowed, due: due.length },
    unfollows, follows,
  };
}

// One row per venue with a Facebook outcome: when it was last followed (and the pages
// followed, from that activity's note), last skipped, and whether it was ever
// unfollowed, kept, or marked not theirs.
async function followStates(sql) {
  return sql`SELECT venue_id,
      max(happened_on) FILTER (WHERE outcome = 'followed')::text AS followed_on,
      max(happened_on) FILTER (WHERE outcome = 'skipped')::text AS skipped_on,
      (array_agg(note ORDER BY happened_on DESC, id DESC) FILTER (WHERE outcome = 'followed'))[1] AS followed_note,
      bool_or(outcome = 'unfollowed') AS unfollowed, bool_or(outcome = 'kept') AS kept,
      bool_or(outcome = 'not_theirs') AS not_theirs
    FROM pipeline_events WHERE kind = 'facebook' GROUP BY venue_id`;
}

/**
 * Where a town's venues are: the median latitude and longitude of its venues. Not the
 * middle of its bounding box, which for Venezia (Mestre to Pellestrina) is open lagoon
 * 4 km from Rialto; the median is at Rialto.
 */
export function townCentre(index, box) {
  const lat = [];
  const lon = [];
  for (let i = 0; i < index.n; i++) {
    if (index.columns.municipality[i] !== box.name || index.columns.province[i] !== box.province) continue;
    lat.push(index.lat[i]);
    lon.push(index.lon[i]);
  }
  const middle = (values) => values.sort((a, b) => a - b)[values.length >> 1];
  return { lat: middle(lat), lon: middle(lon) };
}

// The area's order, built once per snapshot and area: ring by ring outward (ring 0 is
// the area itself), venues with no website of their own first within a ring, then by
// distance from the town's centre.
const orders = new Map();
export function areaOrder(index, box, radiusKm) {
  const key = `${index.baseVersion}|${box.name}|${box.province}|${radiusKm}`;
  const cached = orders.get(key);
  if (cached) return cached;
  const { lat: lat0, lon: lon0 } = townCentre(index, box);
  const kx = 111.32 * Math.cos((lat0 * Math.PI) / 180);
  const n = index.n;
  const distance = new Float64Array(n);
  const ring = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    distance[i] = Math.hypot((index.lon[i] - lon0) * kx, (index.lat[i] - lat0) * 110.57);
    ring[i] = Math.floor(distance[i] / radiusKm);
  }
  const order = Array.from({ length: n }, (_, i) => i);
  order.sort((a, b) => ring[a] - ring[b] || Number(!NO_SITE.has(index.status[a])) - Number(!NO_SITE.has(index.status[b]))
    || distance[a] - distance[b] || (index.columns.id[a] < index.columns.id[b] ? -1 : 1));
  const result = { order, distance };
  orders.clear();
  orders.set(key, result);
  return result;
}

async function nextFollows(sql, index, box, radiusKm, excluded, slots) {
  const { order, distance } = areaOrder(index, box, radiusKm);
  const cards = [];
  for (let start = 0; start < Math.min(order.length, MAX_SCAN) && cards.length < slots; start += CHUNK) {
    const ids = order.slice(start, start + CHUNK).map((i) => index.columns.id[i]).filter((id) => !excluded.has(id));
    if (!ids.length) continue;
    const links = groupLinks(await sql`SELECT venue_id, platform, url, page_hint FROM venue_socials
      WHERE venue_id = ANY(${ids}::text[])`);
    for (const id of ids) {
      const found = links.get(id);
      if (!found?.facebook) continue;
      const i = index.indexOf(id);
      cards.push({ ...card(index, id, found), distance_km: Math.round(distance[i] * 10) / 10 });
      if (cards.length === slots) break;
    }
  }
  return cards;
}

// The best Facebook page and Instagram account per venue: the most telling page_hint.
function groupLinks(rows) {
  const best = new Map();
  for (const row of rows) {
    const venue = best.get(row.venue_id) ?? {};
    const known = venue[`${row.platform}_row`];
    if (!known || HINT_RANK[row.page_hint] < HINT_RANK[known.page_hint]
      || (HINT_RANK[row.page_hint] === HINT_RANK[known.page_hint] && row.url < known.url)) {
      venue[`${row.platform}_row`] = row;
      venue[row.platform] = row.url;
    }
    best.set(row.venue_id, venue);
  }
  return best;
}

function linksFromNote(note) {
  const urls = String(note || "").split(/\s+/);
  return { facebook: urls.find((u) => /^https:\/\/www\.facebook\.com\//.test(u)) ?? null,
    instagram: urls.find((u) => /^https:\/\/www\.instagram\.com\//.test(u)) ?? null };
}

function card(index, venueId, links) {
  const i = index.indexOf(venueId);
  const c = index.columns;
  return {
    venue_id: venueId, name: i >= 0 ? c.name[i] : venueId, municipality: i >= 0 ? c.municipality[i] : "",
    province: i >= 0 ? c.province[i] : "", facebook: links?.facebook ?? null, instagram: links?.instagram ?? null,
    no_website: i >= 0 && NO_SITE.has(index.status[i]), distance_km: null, followed_on: null,
  };
}

/**
 * Records one outcome on a venue as a Facebook activity, dated today in Italy, after
 * checking it is allowed. With `undo` (an activity id from today), that activity is
 * removed first, in the same transaction: "Annulla", or a changed outcome.
 */
export async function recordOutcome(sql, index, body = {}, email, { now = new Date() } = {}) {
  const venueId = String(body.venue_id ?? "").trim().slice(0, 200);
  const outcome = String(body.outcome ?? "");
  if (!OUTCOMES.includes(outcome)) throw new DeckInputError(`unknown outcome: ${outcome || "(empty)"}`);
  const { day } = romeDay(now);
  return sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(${`facebook:${venueId}`}))`;
    if (body.undo !== undefined && body.undo !== null) await undoIn(tx, body.undo, day, venueId);
    const events = await tx`SELECT outcome, note, happened_on::text AS happened_on FROM pipeline_events
      WHERE kind = 'facebook' AND venue_id = ${venueId} ORDER BY happened_on, id`;
    const [closed] = await tx`SELECT stage, coalesce(pomovi_status, '') AS pomovi_status FROM pipeline WHERE venue_id = ${venueId}`;
    const followed = events.findLast((e) => e.outcome === "followed");
    const following = followed && !events.some((e) => e.outcome === "unfollowed");
    let note = "";
    if (outcome === "followed" || outcome === "not_theirs" || (outcome === "skipped" && !following)) {
      if (index.indexOf(venueId) < 0) throw new DeckInputError("unknown venue");
      if (events.length) throw new DeckInputError(events.some((e) => e.outcome === "unfollowed")
        ? "this venue was unfollowed; it is never followed again" : "this venue already has a Facebook outcome");
      if (closed?.stage === "do_not_contact") throw new DeckInputError("this venue is marked do not contact");
      if (closed?.stage === "won" || closed?.pomovi_status === "active") throw new DeckInputError("this venue is a customer");
      if (outcome === "followed") {
        const links = groupLinks(await tx`SELECT venue_id, platform, url, page_hint FROM venue_socials
          WHERE venue_id = ${venueId}`).get(venueId);
        if (!links?.facebook) throw new DeckInputError("this venue has no Facebook page");
        note = [links.facebook, body.instagram === false ? null : links.instagram].filter(Boolean).join(" ");
      }
    } else {
      if (!following) throw new DeckInputError("this venue is not followed");
      if (outcome === "kept" && events.some((e) => e.outcome === "kept")) throw new DeckInputError("already kept");
      if (outcome === "unfollowed") note = followed.note;
    }
    const [event] = await tx`INSERT INTO pipeline_events (venue_id, kind, outcome, note, happened_on, created_by)
      VALUES (${venueId}, 'facebook', ${outcome}, ${note}, ${day}::text::date, ${email})
      RETURNING id::text, venue_id, outcome, note, happened_on::text`;
    if (closed) await tx`UPDATE pipeline SET updated_at = now() WHERE venue_id = ${venueId}`;
    return { event };
  });
}

/** "Annulla": removes a Facebook activity recorded today. */
export async function undoOutcome(sql, id, { now = new Date() } = {}) {
  const { day } = romeDay(now);
  return sql.begin(async (tx) => ({ undone: await undoIn(tx, id, day) }));
}

async function undoIn(tx, id, day, venueId = null) {
  const n = Number(id);
  if (!Number.isSafeInteger(n) || n <= 0) throw new DeckInputError(`not an id: ${id}`);
  const [row] = await tx`DELETE FROM pipeline_events WHERE id = ${n} AND kind = 'facebook'
      AND happened_on = ${day}::text::date AND (${venueId}::text IS NULL OR venue_id = ${venueId})
    RETURNING id::text, venue_id, outcome`;
  if (!row) throw new DeckInputError("only today's Facebook outcomes can be undone");
  return row;
}

function whole(value, min, max, what) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new DeckInputError(`${what} must be a whole number from ${min} to ${max}`);
  return n;
}
