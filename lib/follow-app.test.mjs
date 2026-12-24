import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { addDays, DeckInputError, saveDeckSettings } from "./facebook-deck.mjs";
import {
  dayMessage, dayView, DAY_MAX, moreCards, notifyDue, resetDay, romeHour, saveNotifyHour, saveSubscription, sendToAll, setOutcome,
} from "./follow-app.mjs";
import { buildMapSnapshot } from "./map-snapshot.mjs";
import { leadFixtureStore } from "./national-leads.fixture.mjs";
import { LeadIndex } from "./national-leads.mjs";
import { connectOnline, migrate } from "./online-db.mjs";

// 10:00 in Rome on a Monday; the fixture has seven venues (see facebook-deck.test.mjs).
const MONDAY = new Date("2026-12-14T09:00:00Z");
const TODAY = "2026-12-14";
const me = "me@example.com";
const phone = (n) => ({ endpoint: `https://push.example/${n}`, keys: { p256dh: "key", auth: "auth" } });

async function setup(t, { pace = 3 } = {}) {
  const db = await PGlite.create();
  const server = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1" });
  await server.start();
  const sql = connectOnline(`postgres://postgres:postgres@127.0.0.1:${server.server.address().port}/postgres`);
  t.after(async () => { await sql.end(); await server.stop(); await db.close(); });
  await migrate(sql);
  const directory = mkdtempSync(join(tmpdir(), "follow-app-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  leadFixtureStore(join(directory, "venues.sqlite"));
  const index = new LeadIndex(buildMapSnapshot(join(directory, "venues.sqlite"), { at: "2026-09-21T00:00:00Z" }));
  for (const [k, id] of ["venue:ok", "venue:no", "venue:dir", "venue:amb", "venue:dead", "venue:new", "venue:none"].entries()) {
    await sql`INSERT INTO venue_socials (venue_id, platform, url, handle, origin, page_hint)
      VALUES (${id}, 'facebook', ${`https://www.facebook.com/10${k}`}, ${`10${k}`}, 'overture_socials', 'meta_email')`;
  }
  await saveDeckSettings(sql, index, { municipality: "Roma", radius_km: 5, pace }, me);
  const loads = { n: 0 };
  const loadIndex = async () => { loads.n++; return index; };
  const past = (id, outcome, day, note = "") => sql`INSERT INTO pipeline_events (venue_id, kind, outcome, note, happened_on, created_by)
    VALUES (${id}, 'facebook', ${outcome}, ${note}, ${day}::text::date, ${me})`;
  return { sql, index, loads, loadIndex, past, view: (now = MONDAY) => dayView(sql, loadIndex, { now }),
    set: (venue_id, outcome, extra = {}, now = MONDAY) => setOutcome(sql, { venue_id, outcome, ...extra }, me, { now }),
    events: () => sql`SELECT venue_id, outcome FROM pipeline_events WHERE kind = 'facebook' ORDER BY id` };
}

test("the day's list is fixed: built once, with an end, whatever is skipped", async (t) => {
  const { view, set, loads } = await setup(t);
  const first = await view();
  assert.deepEqual(first.cards.map((c) => [c.venue_id, c.mode, c.outcome]),
    [["venue:none", "follow", null], ["venue:new", "follow", null], ["venue:dead", "follow", null]]);
  await set("venue:none", "followed");
  await set("venue:new", "skipped");
  const later = await view();
  assert.deepEqual(later.cards.map((c) => [c.venue_id, c.outcome]),
    [["venue:none", "followed"], ["venue:new", "skipped"], ["venue:dead", null]], "a skip brings no replacement");
  assert.equal(loads.n, 1, "opening the app again and recording never load the map");
});

test("a day off, or no area yet, has no list", async (t) => {
  const { sql, view, loads } = await setup(t);
  const saturday = await view(new Date("2026-12-12T09:00:00Z"));
  assert.deepEqual([saturday.weekday, saturday.cards], [false, []]);
  await sql`UPDATE deck_settings SET area_municipality = ''`;
  assert.equal((await view()).needs_area, true);
  assert.equal(loads.n, 0);
});

test("an outcome can be sent twice, changed and removed; only one stays", async (t) => {
  const { view, set, events } = await setup(t);
  await view();
  await set("venue:none", "followed");
  await set("venue:none", "followed");
  assert.deepEqual((await events()).map((e) => e.outcome), ["followed"]);
  await set("venue:none", "not_theirs");
  assert.deepEqual((await events()).map((e) => e.outcome), ["not_theirs"]);
  await set("venue:none", null);
  await set("venue:none", null);
  assert.deepEqual([...await events()], []);
  await assert.rejects(set("venue:none", "liked"), DeckInputError);
  await assert.rejects(set("venue:ok", "followed"), /not in the list/);
  assert.deepEqual(await set("venue:none", "followed", {}, new Date("2026-12-15T09:00:00Z")),
    { venue_id: "venue:none", outcome: "followed" }, "a phone that was offline sends it the next day");
});

test("follows that ended come first, and a venue closed meanwhile leaves the list", async (t) => {
  const { sql, view, set, past } = await setup(t);
  await past("venue:amb", "followed", addDays(TODAY, -60), "https://www.facebook.com/103");
  const day = await view();
  assert.deepEqual([day.cards[0].venue_id, day.cards[0].mode], ["venue:amb", "unfollow"]);
  await sql`INSERT INTO pipeline (venue_id, venue_name, stage) VALUES ('venue:none', 'x', 'do_not_contact'), ('venue:amb', 'y', 'do_not_contact')`;
  const after = (await view()).cards.map((c) => c.venue_id);
  assert.ok(!after.includes("venue:none"), "not to be followed any more");
  assert.ok(after.includes("venue:amb"), "still to be unfollowed");
  await set("venue:amb", "unfollowed");
  assert.equal((await view()).cards[0].outcome, "unfollowed");
});

test("a changed area or pace builds today's list again", async (t) => {
  const { sql, index, view } = await setup(t);
  assert.equal((await view()).cards.length, 3);
  await saveDeckSettings(sql, index, { pace: 5 }, me);
  await resetDay(sql, { now: MONDAY });
  assert.equal((await view()).cards.length, 5);
});

test("the notification: once a weekday, from the chosen hour, if there is something to do", async (t) => {
  const { sql, loadIndex, set } = await setup(t);
  const sent = [];
  const send = async (subscription, message) => { sent.push([subscription.endpoint, message]); };
  const at = (iso) => notifyDue(sql, loadIndex, send, { now: new Date(iso) });
  assert.equal(romeHour(MONDAY), 10);
  assert.equal((await at("2026-12-14T09:00:00Z")).why, "no phone");
  await saveSubscription(sql, phone(1), me);
  await saveNotifyHour(sql, 11, me);
  assert.equal((await at("2026-12-14T09:00:00Z")).why, "too early");
  assert.equal((await at("2026-12-14T11:00:00Z")).why, "told", "noon: the hour it missed is made up");
  assert.deepEqual(sent, [["https://push.example/1", { title: "3 ristoranti da seguire", body: "Si parte da Fast None, Roma.", left: 3 }]]);
  assert.equal((await at("2026-12-14T12:00:00Z")).why, "already told");
  assert.equal((await at("2026-12-12T11:00:00Z")).sent, 0, "Saturday");
  assert.equal((await at("2026-12-25T11:00:00Z")).sent, 0, "Christmas, a Friday");
  assert.equal((await at("2026-12-15T20:00:00Z")).sent, 0, "too late in the evening");
  await dayView(sql, loadIndex, { now: new Date("2026-12-15T07:00:00Z") });
  for (const { venue_id } of (await dayView(sql, loadIndex, { now: new Date("2026-12-15T07:00:00Z") })).cards) {
    await set(venue_id, "followed", {}, new Date("2026-12-15T08:00:00Z"));
  }
  assert.equal((await at("2026-12-15T11:00:00Z")).why, "nothing left", "already done before it rang");
  assert.equal(sent.length, 1);
});

test("a phone that is gone is forgotten; one that fails leaves the day for the next hour", async (t) => {
  const { sql, loadIndex } = await setup(t);
  await assert.rejects(saveSubscription(sql, { endpoint: "http://x", keys: {} }, me), DeckInputError);
  await saveSubscription(sql, phone(1), me);
  await saveSubscription(sql, phone(2), me);
  await saveSubscription(sql, phone(2), me);
  const fail = (code) => async () => { throw Object.assign(new Error("no"), { statusCode: code }); };
  assert.equal((await notifyDue(sql, loadIndex, fail(500), { now: MONDAY })).why, "no phone reached");
  const ok = async () => {};
  assert.equal((await notifyDue(sql, loadIndex, ok, { now: MONDAY })).sent, 2);
  assert.deepEqual(await sendToAll(sql, fail(410), { title: "x", body: "y" }), { sent: 0, failed: 0 });
  assert.equal((await sql`SELECT count(*)::int AS n FROM push_subscriptions`)[0].n, 0);
  await assert.rejects(saveNotifyHour(sql, 7, me), DeckInputError);
});

test("the notification's words", () => {
  const follow = { mode: "follow", name: "Da Ugo", municipality: "Venezia" };
  assert.equal(dayMessage([follow]).title, "1 ristorante da seguire");
  assert.equal(dayMessage([{ ...follow, mode: "unfollow" }, follow]).title, "1 da seguire, 1 da lasciare");
  assert.equal(dayMessage([{ ...follow, mode: "unfollow" }]).title, "1 da smettere di seguire");
});

test("more, while he is there: added to the same day, never twice the same venue, on any day", async (t) => {
  const { sql, loadIndex, view, set } = await setup(t);
  const more = (now = MONDAY) => moreCards(sql, loadIndex, { now });
  const first = (await view()).cards.map((c) => c.venue_id);
  await set(first[0], "skipped");
  const after = await more();
  assert.deepEqual(after.cards.slice(0, 3).map((c) => c.venue_id), first, "the list keeps its order");
  assert.equal(after.cards.length, 7, "the fixture's seven venues, each once");
  assert.equal(new Set(after.cards.map((c) => c.venue_id)).size, 7);
  assert.equal((await more()).cards.length, 7, "nothing else to add");
  const saturday = new Date("2026-12-19T09:00:00Z");
  assert.deepEqual([(await view(saturday)).cards.length, (await view(saturday)).more], [0, 10]);
  assert.equal((await more(saturday)).cards.length, 7, "none was followed, and Saturday was asked for");
  await sql`UPDATE deck_days SET cards = (SELECT jsonb_agg(jsonb_build_object('venue_id', 'v' || n, 'mode', 'follow')) FROM generate_series(1, ${DAY_MAX}::int) n)`;
  assert.deepEqual([(await more()).cards.length, (await view()).more], [DAY_MAX, 0], "a day has a ceiling");
});

test("a follow on Instagram only comes back to be unfollowed there", async (t) => {
  const { view, past, set, sql } = await setup(t);
  await past("venue:amb", "followed", addDays(TODAY, -60), "https://www.instagram.com/amb/");
  const [card] = (await view()).cards;
  assert.deepEqual([card.venue_id, card.mode, card.facebook, card.instagram], ["venue:amb", "unfollow", null, "https://www.instagram.com/amb/"]);
  await sql`INSERT INTO venue_instagram (venue_id, handle, url, found_on) VALUES ('venue:none', 'n', 'https://www.instagram.com/n/', 'x')`;
  const note = async () => (await sql`SELECT note FROM pipeline_events WHERE venue_id = 'venue:none' AND kind = 'facebook'`).map((e) => e.note);
  await set("venue:none", "followed", { instagram: false });
  assert.deepEqual(await note(), ["https://www.facebook.com/106"]);
  await set("venue:none", "followed");
  assert.deepEqual(await note(), ["https://www.facebook.com/106 https://www.instagram.com/n/"], "corrected, not doubled");
});
