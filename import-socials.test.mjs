import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { importSocials } from "./import-socials.mjs";
import { EvidenceStore } from "./lib/evidence-store.mjs";
import { canonicalizeVenues } from "./lib/identity.mjs";
import { connectOnline, migrate } from "./lib/online-db.mjs";
import { pushVenueSocials, storeSocials, syncOnline } from "./lib/online-sync.mjs";
import { mapOverturePlace } from "./sources/overture-places.mjs";

const at = "2026-12-11T00:00:00.000Z";
const bbox = [12.4, 45.7, 12.6, 45.9];
const place = (id, name, properties = {}) => ({ id, type: "Feature",
  geometry: { type: "Point", coordinates: [12.49, 45.78] },
  properties: { id, names: { primary: name }, categories: { primary: "bar" }, confidence: 0.99,
    addresses: [{ freeform: "Piazzale Europa, 4", locality: "Oderzo", postcode: "31046", country: "IT" }],
    ...properties } });

function tempDir(t) {
  const directory = mkdtempSync(join(tmpdir(), "socials-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test("the importer keeps a place's social links on its source record, and the store keeps them per venue", (t) => {
  const mapped = mapOverturePlace(place("ov-barhacca", "Barhacca", { emails: ["info@barhacca.it"],
    socials: ["https://www.facebook.com/301599233384539"], websites: ["https://instagram.com/barhacca"] }),
  { municipality: "Oderzo", postcodes: ["31046"], country_code: "IT", bbox });
  assert.deepEqual(mapped.item.socials.map((link) => link.url), ["https://www.facebook.com/301599233384539",
    "https://www.instagram.com/barhacca/"]);
  const [venue] = canonicalizeVenues([mapped.item], { location: "Oderzo" });
  assert.equal(venue.source_records[0].socials.length, 2, "the source record carries them");

  const store = new EvidenceStore(join(tempDir(t), "store.sqlite"));
  t.after(() => store.close());
  const venueId = store.rememberVenue(venue, { checkedAt: at, municipality: "Oderzo" });
  assert.deepEqual(store.venueSocials(venueId).map((row) => [row.platform, row.handle, row.page_hint]),
    [["facebook", "301599233384539", "meta_email"], ["instagram", "barhacca", "named"]]);

  const sourceRecordId = venue.source_records[0].source_record_id;
  store.rememberSocials(venueId, sourceRecordId, [mapped.item.socials[0]], { checkedAt: at });
  assert.deepEqual(store.venueSocials(venueId).map((row) => row.platform), ["facebook"],
    "a link the source no longer gives is removed");
  store.rememberSocials(venueId, "other:record", [{ platform: "facebook", url: "https://www.facebook.com/share/x",
    origin: "osm_contact", page_hint: "named" }], { checkedAt: at });
  assert.equal(store.venueSocials(venueId).length, 1, "a share link is not stored");
});

test("import-socials fills a store imported without links, joined by Overture id", async (t) => {
  const directory = tempDir(t);
  const extract = [
    place("ov-1", "Barhacca", { phones: ["+390422716104"], socials: ["https://www.facebook.com/301599233384539"] }),
    place("ov-2", "Bar Senza", {}),
    place("ov-3", "Bar Altrove", { socials: ["https://www.facebook.com/111111111111111"] }),
  ].map((item) => JSON.stringify(item)).join("\n") + "\n";
  writeFileSync(join(directory, "places.geojsonseq"), extract);
  writeFileSync(join(directory, "places.manifest.json"), JSON.stringify({ release: "test", file: "places.geojsonseq",
    sha256: createHash("sha256").update(extract).digest("hex") }));
  const dbPath = join(directory, "store.sqlite");
  const store = new EvidenceStore(dbPath);
  for (const [id, name] of [["ov-1", "Barhacca"], ["ov-2", "Bar Senza"]]) {
    store.rememberVenue({ canonical_venue_id: `venue:${id}`, name, source_records: [{
      source_record_id: `overture_places:${id}`, source: "overture_places", source_id: id, name }] },
    { checkedAt: at, municipality: "Oderzo" });
  }
  store.close();

  const manifest = join(directory, "places.manifest.json");
  const dry = await importSocials({ overtureManifest: manifest, store: dbPath, dryRun: true });
  assert.equal(dry.written, 0);
  assert.equal(storeSocials(dbPath), null, "a dry run writes nothing");
  const result = await importSocials({ overtureManifest: manifest, store: dbPath });
  assert.equal(result.found, 2, "the place not in the store is ignored");
  assert.equal(result.venues, 2);
  assert.equal(result.venues_with_facebook, 1);
  assert.equal(result.venues_with_instagram, 0);
  assert.deepEqual(result.facebook_best_hint, { named: 0, meta_email: 0, meta_contacts: 1, meta_bare: 0 });
  assert.deepEqual([...storeSocials(dbPath).values()].map((row) => [row.venue_id, row.handle]),
    [["venue:ov-1", "301599233384539"]]);
  writeFileSync(join(directory, "places.geojsonseq"), "{}\n");
  await assert.rejects(importSocials({ overtureManifest: manifest, store: dbPath, dryRun: true }),
    /checksum mismatch/, "a changed extract is refused");
});

test("the sync pushes social links to the online table and keeps it in step", async (t) => {
  const directory = tempDir(t);
  const dbPath = join(directory, "store.sqlite");
  const store = new EvidenceStore(dbPath);
  store.rememberVenue({ canonical_venue_id: "venue:a", name: "Bar A", source_records: [{
    source_record_id: "overture_places:a", source: "overture_places", source_id: "a", name: "Bar A" }] },
  { checkedAt: at, municipality: "Oderzo" });
  const db = await PGlite.create();
  const server = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1" });
  await server.start();
  const sql = connectOnline(`postgres://postgres:postgres@127.0.0.1:${server.server.address().port}/postgres`);
  t.after(async () => { await sql.end(); await server.stop(); await db.close(); });
  await migrate(sql);

  const empty = await syncOnline({ sql, dbPath, reviews: false, details: false });
  assert.equal(empty.socials, undefined, "a store with no links leaves the online table alone");

  store.rememberSocials("venue:a", "overture_places:a", [
    { platform: "facebook", url: "https://www.facebook.com/123456789", origin: "overture_socials", page_hint: "meta_bare" },
    { platform: "instagram", url: "https://www.instagram.com/bar.a/", origin: "overture_website", page_hint: "named" },
  ], { checkedAt: at });
  store.rememberSocials("venue:a", "osm:node/1", [
    { platform: "facebook", url: "https://www.facebook.com/123456789", origin: "osm_contact", page_hint: "named" },
  ], { checkedAt: at });
  const first = await pushVenueSocials(sql, storeSocials(dbPath));
  assert.deepEqual(first, { upserted: 2, deleted: 0, total: 2 });
  assert.deepEqual((await sql`SELECT platform, handle, origin, page_hint FROM venue_socials ORDER BY platform`)
    .map((row) => ({ ...row })), [
    { platform: "facebook", handle: "123456789", origin: "osm_contact", page_hint: "named" },
    { platform: "instagram", handle: "bar.a", origin: "overture_website", page_hint: "named" },
  ], "one row per address, with the most telling hint");
  assert.deepEqual(await pushVenueSocials(sql, storeSocials(dbPath)), { upserted: 0, deleted: 0, total: 2 });

  store.rememberSocials("venue:a", "overture_places:a", [
    { platform: "facebook", url: "https://www.facebook.com/123456789", origin: "overture_socials", page_hint: "meta_bare" },
  ], { checkedAt: at });
  store.close();
  const summary = await syncOnline({ sql, dbPath, reviews: false, details: false });
  assert.deepEqual(summary.socials, { upserted: 0, deleted: 1, total: 1 });
  assert.deepEqual((await sql`SELECT platform FROM venue_socials`).map((row) => row.platform), ["facebook"]);
});
