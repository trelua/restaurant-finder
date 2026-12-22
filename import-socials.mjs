#!/usr/bin/env node
// Fills a venue store's Facebook and Instagram links from the pinned Overture extract it
// was imported from, joined by Overture id (each venue's source records keep it). New
// imports keep the links themselves (sources/overture-places.mjs); this is for a store
// imported before they did, such as the national one. Offline: it reads local files only.
//
//   node import-socials.mjs --overture-manifest data/overture/2026-07-22.0/italy-places-bbox.manifest.json \
//     --store data/istat/2026-01-01/derived/italy-import.sqlite [--dry-run] [--report PATH]
//
// --dry-run reads the store without writing and prints the same counts.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { EvidenceStore } from "./lib/evidence-store.mjs";
import { readGeoJsonSequence } from "./lib/regional-importer.mjs";
import { socialsFromOverture } from "./lib/venue-socials.mjs";

const HINT_RANK = { named: 0, meta_email: 1, meta_contacts: 2, meta_bare: 3 };

export async function importSocials({ overtureManifest, store, dryRun = false, verifyChecksum = true,
  now = () => new Date(), log = () => {} }) {
  const manifestPath = resolve(overtureManifest);
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const placesPath = resolve(dirname(manifestPath), manifest.file);
  if (verifyChecksum && manifest.sha256) {
    const actual = await sha256File(placesPath);
    if (actual !== manifest.sha256) throw new Error(`Overture extract checksum mismatch: ${actual}`);
  }
  const sources = overtureSourceRecords(resolve(store));
  log(`${sources.size} Overture source records in the store`);

  const found = [];
  for await (const feature of readGeoJsonSequence(placesPath)) {
    const id = feature?.id || feature?.properties?.id;
    const source = sources.get(id);
    if (!source) continue;
    found.push({ ...source, links: socialsFromOverture(feature) });
  }
  log(`${found.length} of them found in the extract`);

  let written = 0;
  if (!dryRun) {
    const evidence = new EvidenceStore(resolve(store), { clock: now });
    try {
      evidence.transaction(() => {
        for (const item of found) {
          written += evidence.rememberSocials(item.venue_id, item.source_record_id, item.links);
        }
      });
    } finally { evidence.close(); }
  }
  return { release: manifest.release, source_records: sources.size, found: found.length,
    written, dry_run: dryRun, ...summarizeSocials(found, activeVenueCount(resolve(store))) };
}

// Counts per venue: a venue counts once however many source records carry the link.
export function summarizeSocials(found, venues) {
  const byVenue = new Map();
  for (const { venue_id: venueId, links } of found) {
    if (!byVenue.has(venueId)) byVenue.set(venueId, { facebook: new Map(), instagram: new Map() });
    const entry = byVenue.get(venueId);
    for (const link of links) {
      const known = entry[link.platform].get(link.url);
      if (!known || HINT_RANK[link.page_hint] < HINT_RANK[known.page_hint]) entry[link.platform].set(link.url, link);
    }
  }
  const summary = { venues, venues_with_facebook: 0, venues_with_instagram: 0,
    venues_with_both: 0, venues_with_either: 0, venues_with_several_facebook_pages: 0,
    facebook_best_hint: { named: 0, meta_email: 0, meta_contacts: 0, meta_bare: 0 },
    facebook_links: { numeric_id: 0, named: 0 }, facebook_by_origin: {}, instagram_by_origin: {} };
  for (const { facebook, instagram } of byVenue.values()) {
    if (facebook.size) summary.venues_with_facebook++;
    if (instagram.size) summary.venues_with_instagram++;
    if (facebook.size && instagram.size) summary.venues_with_both++;
    if (facebook.size || instagram.size) summary.venues_with_either++;
    if (facebook.size > 1) summary.venues_with_several_facebook_pages++;
    if (facebook.size) {
      const best = [...facebook.values()].sort((a, b) => HINT_RANK[a.page_hint] - HINT_RANK[b.page_hint])[0];
      summary.facebook_best_hint[best.page_hint]++;
    }
    for (const link of facebook.values()) {
      summary.facebook_links[/^\d+$/.test(link.handle) ? "numeric_id" : "named"]++;
      summary.facebook_by_origin[link.origin] = (summary.facebook_by_origin[link.origin] || 0) + 1;
    }
    for (const link of instagram.values()) {
      summary.instagram_by_origin[link.origin] = (summary.instagram_by_origin[link.origin] || 0) + 1;
    }
  }
  return summary;
}

function overtureSourceRecords(storePath) {
  const db = new DatabaseSync(storePath, { readOnly: true });
  try {
    const rows = db.prepare(`SELECT s.source_record_id, s.venue_id,
        json_extract(s.payload_json, '$.source_id') AS overture_id
      FROM source_records s JOIN venues v USING (venue_id)
      WHERE s.source = 'overture_places' AND v.lifecycle_status = 'active'`).all();
    return new Map(rows.filter((row) => row.overture_id)
      .map((row) => [row.overture_id, { venue_id: row.venue_id, source_record_id: row.source_record_id }]));
  } finally { db.close(); }
}

function activeVenueCount(storePath) {
  const db = new DatabaseSync(storePath, { readOnly: true });
  try { return db.prepare("SELECT COUNT(*) AS n FROM venues WHERE lifecycle_status = 'active'").get().n; }
  finally { db.close(); }
}

async function sha256File(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values: args } = parseArgs({ options: {
    "overture-manifest": { type: "string" }, store: { type: "string" },
    "dry-run": { type: "boolean", default: false }, report: { type: "string" },
  } });
  try {
    if (!args["overture-manifest"] || !args.store) throw new TypeError("--overture-manifest and --store are required");
    const result = await importSocials({ overtureManifest: args["overture-manifest"], store: args.store,
      dryRun: args["dry-run"], log: (line) => console.error(line) });
    const text = `${JSON.stringify({ generated_at: new Date().toISOString(), ...result }, null, 2)}\n`;
    if (args.report) {
      await mkdir(dirname(resolve(args.report)), { recursive: true });
      await writeFile(resolve(args.report), text);
    }
    process.stdout.write(text);
  } catch (error) {
    console.error(`import-socials: ${error.message}`);
    process.exitCode = 1;
  }
}
