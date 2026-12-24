import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { listActivities } from "./crm-records.mjs";
import {
  addDays, buildDeck, DeckInputError, FOLLOW_CEILING, recordOutcome, romeDay, saveDeckSettings,
  townCentre, undoOutcome,
} from "./facebook-deck.mjs";
import { buildMapSnapshot } from "./map-snapshot.mjs";
import { leadFixtureStore } from "./national-leads.fixture.mjs";
import { LeadIndex } from "./national-leads.mjs";
import { connectOnline, migrate } from "./online-db.mjs";

// The fixture's seven venues: four in Roma (none: no website; dead, new, amb: a
// candidate website), two in Venezia (no: rejected website; ok: verified) and one in
// Treviso (dir: a directory link). Every one gets a Facebook page; "none" an Instagram.
const MONDAY = new Date("2026-12-14T09:00:00Z");
const SATURDAY = new Date("2026-12-12T09:00:00Z");
const TODAY = "2026-12-14";
const me = "me@example.com";

function fixtureIndex(t) {
  const directory = mkdtempSync(join(tmpdir(), "facebook-deck-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const path = join(directory, "venues.sqlite");
  leadFixtureStore(path);
  return new LeadIndex(buildMapSnapshot(path, { at: "2026-09-21T00:00:00Z" }));
}

async function setup(t, { area = "Roma", radius = 5 } = {}) {
  const db = await PGlite.create();
  const server = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1" });
  await server.start();
  const sql = connectOnline(`postgres://postgres:postgres@127.0.0.1:${server.server.address().port}/postgres`);
  t.after(async () => { await sql.end(); await server.stop(); await db.close(); });
  await migrate(sql);
  const index = fixtureIndex(t);
  const ids = ["venue:ok", "venue:no", "venue:dir", "venue:amb", "venue:dead", "venue:new", "venue:none"];
  for (const [k, id] of ids.entries()) {
    await sql`INSERT INTO venue_socials (venue_id, platform, url, handle, origin, page_hint)
      VALUES (${id}, 'facebook', ${`https://www.facebook.com/10${k}`}, ${`10${k}`}, 'overture_socials', 'meta_email')`;
  }
  await sql`INSERT INTO venue_socials (venue_id, platform, url, handle, origin, page_hint)
    VALUES ('venue:none', 'instagram', 'https://www.instagram.com/fastnone/', 'fastnone', 'overture_website', 'named')`;
  if (area) await saveDeckSettings(sql, index, { municipality: area, radius_km: radius }, me);
  const deck = (now = MONDAY) => buildDeck(sql, index, { now });
  const ids_ = (cards) => cards.map((c) => c.venue_id);
  // An activity written as if recorded on another day.
  const past = (venueId, outcome, day, note = "https://www.facebook.com/x") => sql`INSERT INTO pipeline_events
    (venue_id, kind, outcome, note, happened_on, created_by) VALUES (${venueId}, 'facebook', ${outcome},
    ${outcome === "followed" || outcome === "unfollowed" ? note : ""}, ${day}::date, ${me})`;
  const stage = (venueId, value) => sql`INSERT INTO pipeline (venue_id, venue_name, stage) VALUES (${venueId}, ${venueId}, ${value})`;
  return { sql, index, deck, ids: ids_, past, stage };
}

test("Italian calendar days and weekdays", () => {
  assert.deepEqual(romeDay(MONDAY), { day: TODAY, weekday: true });
  assert.deepEqual(romeDay(SATURDAY), { day: "2026-12-12", weekday: false });
  assert.equal(romeDay(new Date("2026-12-13T23:30:00Z")).day, TODAY, "half past midnight in Rome is already Monday");
  assert.equal(addDays(TODAY, -60), "2026-10-15");
});

test("with no area the list says it needs one; a town must be on the map", async (t) => {
  const { sql, index, deck } = await setup(t, { area: "" });
  const empty = await deck();
  assert.equal(empty.needs_area, true);
  assert.deepEqual(empty.follows, []);
  await assert.rejects(saveDeckSettings(sql, index, { municipality: "Atlantide" }, me), DeckInputError);
  await assert.rejects(saveDeckSettings(sql, index, { municipality: "Roma", pace: 0 }, me), /pace/);
  const settings = await saveDeckSettings(sql, index, { municipality: "rOMA", pace: 12 }, me);
  assert.deepEqual(settings, { municipality: "Roma", province: "RM", radius_km: 15, pace: 12, notify_hour: 10 });
  const ready = await deck();
  assert.equal(ready.needs_area, false);
  assert.deepEqual(ready.area, { municipality: "Roma", province: "RM" });
});

test("new follows: the area first, no website first within each ring, then outward", async (t) => {
  const { deck, ids } = await setup(t);
  const day = await deck();
  // Roma (ring 0): none has no website; new, dead and amb follow by distance from the
  // middle of Roma's venues. Then Venezia, ~400 km out (no: rejected website, before ok), then Treviso.
  assert.deepEqual(ids(day.follows), ["venue:none", "venue:new", "venue:dead", "venue:amb", "venue:no", "venue:ok", "venue:dir"]);
  assert.deepEqual(day.follows[0], { venue_id: "venue:none", name: "Fast None", municipality: "Roma", province: "RM",
    facebook: "https://www.facebook.com/106", instagram: "https://www.instagram.com/fastnone/", instagram_last: null, no_website: true,
    distance_km: 0.1, followed_on: null });
});

test("a town's centre is where its venues are, not the middle of its bounding box", () => {
  // Venezia's shape: most venues in the old town, some in Mestre, one far down the coast.
  const spots = [[45.438, 12.33], [45.439, 12.335], [45.437, 12.34], [45.436, 12.332], [45.438, 12.336],
    [45.49, 12.24], [45.495, 12.243], [45.267, 12.3]];
  const index = { n: spots.length + 1, lat: [...spots.map(([lat]) => lat), 41.9], lon: [...spots.map(([, lon]) => lon), 12.5],
    columns: { municipality: [...spots.map(() => "Venezia"), "Roma"], province: [...spots.map(() => "VE"), "RM"] } };
  const centre = townCentre(index, { name: "Venezia", province: "VE", south: 45.267, north: 45.495, west: 12.24, east: 12.34 });
  assert.ok(Math.abs(centre.lat - 45.438) < 0.002 && Math.abs(centre.lon - 12.332) < 0.005, JSON.stringify(centre));
});

test("a do-not-contact venue never appears as a follow; one already followed is unfollowed at once", async (t) => {
  const { sql, index, deck, ids, past, stage } = await setup(t);
  await stage("venue:none", "do_not_contact");
  await past("venue:dead", "followed", addDays(TODAY, -10));
  await stage("venue:dead", "do_not_contact");
  const day = await deck();
  assert.ok(!ids(day.follows).includes("venue:none"));
  assert.ok(!ids(day.follows).includes("venue:dead"));
  assert.deepEqual(ids(day.unfollows), ["venue:dead"]);
  assert.equal(day.unfollows[0].do_not_contact, true);
  await assert.rejects(recordOutcome(sql, index, { venue_id: "venue:none", outcome: "followed" }, me, { now: MONDAY }),
    /do not contact/);
});

test("a follow dated 60 days back comes back as unfollow; a customer's and a kept one don't", async (t) => {
  const { deck, ids, past, stage } = await setup(t);
  await past("venue:amb", "followed", addDays(TODAY, -60), "https://www.facebook.com/103");
  await past("venue:new", "followed", addDays(TODAY, -59));
  await past("venue:ok", "followed", addDays(TODAY, -90));
  await stage("venue:ok", "won");
  await past("venue:no", "followed", addDays(TODAY, -90));
  await past("venue:no", "kept", addDays(TODAY, -1));
  const day = await deck();
  assert.deepEqual(ids(day.unfollows), ["venue:amb"]);
  assert.equal(day.unfollows[0].facebook, "https://www.facebook.com/103", "the page that was followed");
  assert.equal(day.unfollows[0].followed_on, addDays(TODAY, -60));
  assert.equal(day.counts.active, 4, "kept and customers' follows still count as active");
  for (const id of ["venue:amb", "venue:new", "venue:ok", "venue:no"]) assert.ok(!ids(day.follows).includes(id));
});

test("an unfollowed venue never returns, and a page marked not theirs never does either", async (t) => {
  const { sql, index, deck, ids, past } = await setup(t);
  await past("venue:dir", "followed", addDays(TODAY, -90));
  await past("venue:dir", "unfollowed", addDays(TODAY, -20));
  await past("venue:ok", "not_theirs", addDays(TODAY, -3));
  const day = await deck();
  for (const id of ["venue:dir", "venue:ok"]) {
    assert.ok(!ids(day.follows).includes(id) && !ids(day.unfollows).includes(id), id);
  }
  await assert.rejects(recordOutcome(sql, index, { venue_id: "venue:dir", outcome: "followed" }, me, { now: MONDAY }),
    /never followed again/);
  await assert.rejects(recordOutcome(sql, index, { venue_id: "venue:ok", outcome: "followed" }, me, { now: MONDAY }),
    /already has a Facebook outcome/);
});

test("the ceiling of active follows stops new follows", async (t) => {
  const { sql, deck } = await setup(t);
  const fill = (n) => sql`INSERT INTO pipeline_events (venue_id, kind, outcome, note, happened_on, created_by)
    SELECT 'elsewhere:' || g, 'facebook', 'followed', '', ${addDays(TODAY, -5)}::date, ${me} FROM generate_series(1, ${n}) g`;
  await fill(FOLLOW_CEILING - 3);
  let day = await deck();
  assert.equal(day.counts.active, FOLLOW_CEILING - 3);
  assert.equal(day.follows.length, 3, "only up to the ceiling");
  await sql`INSERT INTO pipeline_events (venue_id, kind, outcome, note, happened_on, created_by)
    VALUES ('elsewhere:x', 'facebook', 'followed', '', ${addDays(TODAY, -5)}::date, ${me}),
      ('elsewhere:y', 'facebook', 'followed', '', ${addDays(TODAY, -5)}::date, ${me}),
      ('elsewhere:z', 'facebook', 'followed', '', ${addDays(TODAY, -5)}::date, ${me})`;
  day = await deck();
  assert.equal(day.counts.active, FOLLOW_CEILING);
  assert.deepEqual(day.follows, []);
});

test("pace: the day's follows and unfollows count against it, and weekends rest", async (t) => {
  const { sql, index, deck, past } = await setup(t);
  await saveDeckSettings(sql, index, { pace: 3 }, me);
  await past("venue:ok", "followed", addDays(TODAY, -61));
  await past("venue:no", "followed", addDays(TODAY, -62));
  assert.equal((await deck()).follows.length, 3);
  await recordOutcome(sql, index, { venue_id: "venue:none", outcome: "followed" }, me, { now: MONDAY });
  await recordOutcome(sql, index, { venue_id: "venue:dead", outcome: "skipped" }, me, { now: MONDAY });
  await recordOutcome(sql, index, { venue_id: "venue:no", outcome: "unfollowed" }, me, { now: MONDAY });
  const day = await deck();
  assert.equal(day.counts.followed_today, 1);
  assert.equal(day.follows.length, 2, "a skip does not count as a follow");
  assert.deepEqual(day.unfollows.map((c) => c.venue_id), ["venue:ok"]);
  const weekend = await deck(SATURDAY);
  assert.equal(weekend.weekday, false);
  assert.deepEqual([weekend.follows, weekend.unfollows], [[], []]);
});

test("a tap writes its activity; Annulla removes it and a changed outcome replaces it", async (t) => {
  const { sql, index, deck, ids, past } = await setup(t);
  const { event } = await recordOutcome(sql, index, { venue_id: "venue:none", outcome: "followed" }, me, { now: MONDAY });
  assert.equal(event.note, "https://www.facebook.com/106 https://www.instagram.com/fastnone/");
  assert.equal(event.happened_on, TODAY);
  const log = await listActivities(sql, { kinds: ["facebook"] });
  assert.deepEqual(log.items.map((e) => [e.venue_id, e.outcome, e.venue_name, e.stage]), [["venue:none", "followed", null, ""]],
    "on a venue outside the pipeline, named by the caller from the index");
  assert.ok(!ids((await deck()).follows).includes("venue:none"));
  await undoOutcome(sql, event.id, { now: MONDAY });
  assert.equal(ids((await deck()).follows)[0], "venue:none", "back in the list");
  const first = await recordOutcome(sql, index, { venue_id: "venue:none", outcome: "followed" }, me, { now: MONDAY });
  const changed = await recordOutcome(sql, index, { venue_id: "venue:none", outcome: "not_theirs", undo: first.event.id }, me,
    { now: MONDAY });
  assert.equal(changed.event.outcome, "not_theirs");
  assert.deepEqual((await listActivities(sql, { kinds: ["facebook"] })).items.map((e) => e.outcome), ["not_theirs"]);
  await past("venue:ok", "followed", addDays(TODAY, -1));
  const [old] = await sql`SELECT id FROM pipeline_events WHERE venue_id = 'venue:ok'`;
  await assert.rejects(undoOutcome(sql, old.id, { now: MONDAY }), /only today's/);
  await assert.rejects(recordOutcome(sql, index, { venue_id: "venue:ok", outcome: "liked" }, me), /unknown outcome/);
});

test("Salta on an unfollow puts it off to the next day", async (t) => {
  const { sql, index, deck, ids, past } = await setup(t);
  await past("venue:amb", "followed", addDays(TODAY, -70));
  await recordOutcome(sql, index, { venue_id: "venue:amb", outcome: "skipped" }, me, { now: MONDAY });
  assert.deepEqual((await deck()).unfollows, []);
  assert.deepEqual(ids((await deck(new Date("2026-12-15T09:00:00Z"))).unfollows), ["venue:amb"]);
  await recordOutcome(sql, index, { venue_id: "venue:amb", outcome: "kept" }, me, { now: MONDAY });
  assert.deepEqual((await deck(new Date("2026-12-15T09:00:00Z"))).unfollows, [], "kept: never due again");
});

test("skipped means not today: back first another day, and it can then be followed; inactive never returns", async (t) => {
  const { sql, index, deck, ids, past } = await setup(t);
  await past("venue:dead", "skipped", addDays(TODAY, -3));
  await past("venue:amb", "skipped", TODAY);
  await past("venue:new", "inactive", addDays(TODAY, -3));
  assert.deepEqual(ids((await deck()).follows), ["venue:dead", "venue:none", "venue:no", "venue:ok", "venue:dir"]);
  await recordOutcome(sql, index, { venue_id: "venue:dead", outcome: "followed" }, me, { now: MONDAY });
  await assert.rejects(recordOutcome(sql, index, { venue_id: "venue:new", outcome: "followed" }, me, { now: MONDAY }), /already/);
});

test("the pages likeliest to be alive come first; an Instagram silent for two years is not offered", async (t) => {
  const { sql, index, deck, ids } = await setup(t);
  await sql`UPDATE venue_socials SET page_hint = 'meta_contacts' WHERE venue_id = 'venue:new'`;
  const found = (id, last) => sql`INSERT INTO venue_instagram (venue_id, handle, url, found_on, last_post_on)
    VALUES (${id}, ${id.slice(6)}, ${`https://www.instagram.com/${id.slice(6)}/`}, 'https://x.example', ${last}::text::date)`;
  await found("venue:amb", "2026-11-30");
  await found("venue:dead", null);
  await found("venue:none", "2024-12-13");
  const { follows } = await deck();
  assert.deepEqual(ids(follows).slice(0, 4), ["venue:amb", "venue:none", "venue:dead", "venue:new"], "within Roma's ring");
  const by = Object.fromEntries(follows.map((c) => [c.venue_id, [c.instagram, c.instagram_last]]));
  assert.deepEqual(by["venue:amb"], ["https://www.instagram.com/amb/", "2026-11-30"]);
  assert.deepEqual(by["venue:dead"], ["https://www.instagram.com/dead/", null], "last post not known: his to judge");
  assert.deepEqual(by["venue:none"], [null, null], "silent, though the sources list it too");
  const only = await recordOutcome(sql, index, { venue_id: "venue:amb", outcome: "followed", facebook: false }, me, { now: MONDAY });
  assert.equal(only.event.note, "https://www.instagram.com/amb/", "followed on Instagram only");
  await assert.rejects(recordOutcome(sql, index, { venue_id: "venue:none", outcome: "followed", facebook: false }, me, { now: MONDAY }), /to follow/);
});
