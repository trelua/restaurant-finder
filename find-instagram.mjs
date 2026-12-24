#!/usr/bin/env node
// Finds the Instagram accounts of the venues around a town, for the follow deck (PROCESS.md,
// "Segui, the follow app"), and writes them to the online database (venue_instagram).
//
//   node --env-file=.env.local --env-file="$HOME/.config/marketing/meta.env" find-instagram.mjs \
//     --town Venezia --province VE --radius 3 [--dry-run]
//
// 1. The home page of each venue's own website (verified, or a candidate not ruled out) is
//    read once, and the account it links is matched to the venue (lib/instagram-accounts.mjs).
// 2. Instagram's official API (Business Discovery, asked as Pomami's own account) says when
//    the account last posted. No Instagram or Facebook page is read, and no name is guessed.
//
// The same Meta app publishes Pomami's posts, and its hourly limit is shared: two runs in a
// row used it up (2026-12-24). So the questions go one at a time and stop at HALF of it; each
// answer is written at once, and one from the last 30 days is not asked again. If it says it
// stopped, run it again an hour later. --dry-run asks Instagram nothing.
import { gunzipSync } from "node:zlib";
import { parseArgs } from "node:util";
import { areaOrder } from "./lib/facebook-deck.mjs";
import { chooseAccount, instagramHandles, MAX_FOLLOWERS } from "./lib/instagram-accounts.mjs";
import { get } from "./lib/lib.mjs";
import { STATUSES } from "./lib/map-constants.mjs";
import { LeadIndex } from "./lib/national-leads.mjs";
import { connectOnline } from "./lib/online-db.mjs";

const API = "https://graph.facebook.com/v27.0/17841460192681443"; // Pomami's Instagram account
const HALF = 50; // per cent of the app's hourly limit
const OWN_SITE = new Set(["verified", "unresolved", "unreachable", "not_checked"]);

const { values: args } = parseArgs({ options: { town: { type: "string" }, province: { type: "string", default: "" },
  radius: { type: "string", default: "3" }, "dry-run": { type: "boolean", default: false } } });
if (!args.town || !process.env.META_TOKEN) throw new Error("needs --town, and META_TOKEN in the environment");

const sql = connectOnline();
try {
  const [row] = await sql`SELECT payload FROM map_snapshots ORDER BY uploaded_at DESC, built_at DESC LIMIT 1`;
  const index = new LeadIndex(JSON.parse(gunzipSync(row.payload).toString("utf8")));
  const box = index.locate(args.town, args.province);
  if (!box) throw new Error(`no municipality called ${args.town}`);
  const { order, distance } = areaOrder(index, box, Number(args.radius));
  const c = index.columns;
  const venues = order.filter((i) => distance[i] < Number(args.radius) && OWN_SITE.has(STATUSES[index.status[i]].code))
    .map((i) => ({ id: c.id[i], name: c.name[i], municipality: c.municipality[i],
      verified: STATUSES[index.status[i]].code === "verified", site: c.verified_url[i] || c.candidate_url[i] })).filter((v) => v.site);

  await each(venues, 24, async (venue) => {
    try {
      const page = await get(venue.site, { timeout: 7_000, maxBytes: 1_500_000, headers: { "Accept-Language": "it" } });
      venue.read = page.ok;
      venue.handle = page.ok ? chooseAccount(venue, instagramHandles(page.body)) : null;
    } catch { venue.handle = null; }
  });
  // One account, one venue: the nearest to the centre. A group's branches share theirs.
  const taken = new Set();
  const found = venues.filter((v) => v.handle && !taken.has(v.handle) && taken.add(v.handle));
  const known = new Set((await sql`SELECT handle FROM venue_instagram WHERE checked_at > now() - interval '30 days'`).map((r) => r.handle));
  const ask = found.filter((v) => !known.has(v.handle));
  console.log(`${venues.length} websites, ${venues.filter((v) => v.read).length} read; ${found.length} accounts, ${ask.length} to ask about`);
  if (args["dry-run"]) {
    for (const v of ask) console.log([v.name, v.handle, v.site].join(" | "));
  } else {
    let asked = 0;
    for (const v of ask) {
      const answer = await lastPost(v.handle);
      if (answer.stop) { console.log(`stopped after ${asked}: ${answer.stop}. Run it again in an hour for the other ${ask.length - asked}`); break; }
      asked += 1;
      if (answer.followers > MAX_FOLLOWERS) continue;
      await sql`INSERT INTO venue_instagram (venue_id, handle, url, found_on, last_post_on, posts, followers)
        VALUES (${v.id}, ${v.handle}, ${`https://www.instagram.com/${v.handle}/`}, ${v.site}, ${answer.last ?? null}::text::date,
          ${answer.posts ?? null}, ${answer.followers ?? null})
        ON CONFLICT (venue_id) DO UPDATE SET handle = excluded.handle, url = excluded.url, found_on = excluded.found_on,
          last_post_on = excluded.last_post_on, posts = excluded.posts, followers = excluded.followers, checked_at = now()`;
    }
    const [n] = await sql`SELECT count(*)::int AS all, count(*) FILTER (WHERE last_post_on >= now() - interval '2 years')::int AS active,
      count(*) FILTER (WHERE last_post_on < now() - interval '2 years')::int AS silent FROM venue_instagram`;
    console.log(`${asked} asked; known in all: ${n.all}, ${n.active} active, ${n.silent} silent for two years, ${n.all - n.active - n.silent} not known`);
  }
} finally {
  await sql.end();
}

async function each(items, workers, work) {
  let next = 0;
  await Promise.all(Array.from({ length: workers }, async () => { while (next < items.length) await work(items[next++]); }));
}

// {} when Instagram does not describe the account (not a professional one, renamed, gone);
// { stop } near the hourly limit. Anything else, a refused token above all, ends the run.
// The error's words are not printed, only its code.
async function lastPost(handle) {
  const fields = `business_discovery.username(${handle}){followers_count,media_count,media.limit(1){timestamp}}`;
  const response = await fetch(`${API}?fields=${encodeURIComponent(fields)}`,
    { headers: { Authorization: `Bearer ${process.env.META_TOKEN}` }, signal: AbortSignal.timeout(20_000) });
  const body = await response.json();
  const code = body.error?.code;
  if (code === 4 || code === 32 || code === 613) return { stop: `the hourly limit is used up (code ${code})` };
  const used = usage(response.headers);
  if (used >= HALF) return { stop: `${used}% of the hourly limit is used` };
  const account = body.business_discovery;
  if (account) {
    return { last: account.media?.data?.[0]?.timestamp?.slice(0, 10) ?? null, posts: account.media_count, followers: account.followers_count };
  }
  if (code === 110 || body.error?.error_subcode === 2207013) return {};
  throw new Error(`Instagram refused: code ${code}, subcode ${body.error?.error_subcode}`);
}

// The highest percentage in Meta's two usage headers; 0 when it sends none.
function usage(headers) {
  let most = 0;
  const walk = (value, key) => {
    if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, k);
    else if (["call_count", "total_time", "total_cputime"].includes(key)) most = Math.max(most, Number(value) || 0);
  };
  for (const name of ["x-app-usage", "x-business-use-case-usage"]) {
    try { walk(JSON.parse(headers.get(name) ?? "{}")); } catch { /* not JSON: nothing to read */ }
  }
  return most;
}
