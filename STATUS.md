# Execution status

Updated: 2026-12-24 (Segui, second round; map counts unchanged)
Branch: `main`

## Current counts

National map (after batch `b006`, 2026-09-26; no batch or online manual decision since):

| | Venues |
|---|---:|
| All venues | 156,057 |
| Source website candidates | 86,852 |
| Verified websites | 5,982 |
| Rejected candidates | 3,294 |
| Checked candidates (assessments) | 25,818 |
| No source candidate | 69,205 |

Lead statuses (sum 156,057): 5,982 verified, 3,294 rejected, 2,350 directory, 6,870
undecided, 7,417 unreachable, 60,955 not checked, 69,189 no website.

## Track 1: online lead CRM (primary)

Pomovi was renamed **Pomami** (2026-11-15; `../pomami/docs/archive/pomami-rename.md`).
The app says Pomami and reads `POMAMI_BRIDGE_URL`, `POMAMI_BRIDGE_TOKEN` and
`POMAMI_INBOUND_TOKEN`, each falling back to its `POMOVI_*` name. Production keeps the
`POMOVI_*` names: Vercel stores all three as sensitive, so they can't be copied, and new
names would mean new tokens set in both apps at once. The database columns
(`pomovi_*`), the `/api/pomovi/*` routes and the `pomovi:self-signup` actor keep their
names. Dated entries below say Pomovi as written.

Live at <https://restaurants.trelua.com> (also restaurant-finder-iota.vercel.app):
Vercel project `restaurant-finder` (Pro since 2026-11-14, root directory `web`), Neon
`restaurant-finder` (free plan, eu-central-1), Google sign-in for `AUTH_OWNER_EMAILS`.
First sync 2026-09-27: snapshot `3a86b85efbc5`, 86,895 venue details, 0 manual reviews.
Setup, sync, and deploy commands: `web/README.md`.

`PROCESS.md` steps 1–6, 8 and 9 are done; 7 has the cold-start check open. "Done means" checklist:

| Check | State |
|---|---|
| Operator signs in from a phone | Done 2026-09-27 |
| Same counts as the laptop map | Confirmed by the operator on the live app, 2026-09-28 |
| A manual review made online reaches the local store on sync | Tested on a local database only; confirm on the first real review's sync |
| A venue moves through the pipeline | Tested on a local copy only |
| Create its demo in Pomovi | Done 2026-09-28: Pomovi venue 15 `al-giardinetto-oderzo` |

CRM views (`PROCESS.md` step 8, decided 2026-09-28, before the Pomovi bridge): built
and verified locally (commits `cd45004`, `4f5785a`, `c542dbe`) and **deployed on
2026-09-28** (migration `0002` applied to Neon; deployment
`restaurant-finder-cweab535k`). The operator checked it signed in on the phone
(2026-09-28): counts match the map. At their request the app now opens on `/leads`
(`/` redirects there with its query string; the map moved to `/map`).

- `/leads`: all 156,057 venues; the map's filters plus next-action due and
  has-contacts; 11 sortable columns (`LeadIndex.table()`, cached permutations); built-in
  and saved views; a column chooser; rows load 100 at a time and only rows in view are
  rendered (cards on phones). "Show on map" and the map's new **Table** button carry the
  same filters.
- `/venues/[id]`: identity, website and verification (why, and the manual review
  form), sales (stage, next action), contacts, log a touch with a contact, timeline,
  Pomovi demo. The map's venue card links to it.
- `/contacts` (with "Due for deletion", the retention list) and `/activities`.
- Data: migration `0002` (`contacts`, `pipeline_events.contact_id`, `saved_views`),
  `lib/crm-records.mjs`, backups include the new tables.
- Installable app (2026-09-28, operator request): `web/app/manifest.ts`, a tomato icon
  (`web/app/icon.svg`, `apple-icon.png`, `public/icons/`), iOS web-app metadata. The
  icon is Pomami's tomato in light green (2026-11-16), drawn by `npx tsx
  scripts/brand-icons.ts finder <dir>` in the `pomami` repo. No
  service worker: every page is live data behind sign-in. `proxy.ts` lets the manifest
  and icons through signed out, since browsers fetch them without the session cookie.
- `PRIVACY.md` covers venue contacts (business data only, notice at first contact,
  erasure, retention); like the rest of the prospecting purpose, it is not cleared until
  the operator signs the assessment.
- Measured on the real 156,057 venues: a cached table page 2–15 ms (37 ms with a text
  search), 100 rows 6–8 KB gzipped, each sort 80–320 ms once per instance, +20 MB heap.
  Headless checks on a local dev server: first rows 0.4 s on desktop and 1.75 s on a
  phone over throttled 4G (dev build), a jump to 60% down the table 0.3–1.2 s, record
  0.2–0.8 s.

Live checks (`PROCESS.md` step 7):

- CSV export: Vercel refuses buffered function responses above 4.5 MB (a whole-Italy
  export is 41.8 MB). Since 2026-09-28 the online export is streamed
  (`LeadIndex.csvChunks()`, 2,000 rows per chunk); Vercel's guide says streamed
  responses are exempt. **Confirmed live** on 2026-09-28: the operator downloaded the
  whole-Italy file (~42 MB) from `/leads`.
- Cold start: after a fix on 2026-09-27, the same steps timed from the laptop take about
  2.6 s. The live timing line (`lead index …: fetch … ms, build … ms`) needs a signed-in
  load first; not read yet.

Pomovi bridge (2026-09-28, built from this session): steps 1–4 of
`../pomami/docs/archive/restaurant-finder-bridge.md` are **deployed** in Pomovi
(`cbb5e01`, migration `0069` applied after a verified backup), and this app is
redeployed (`restaurant-finder-khq5tcjk1`) with `POMOVI_BRIDGE_URL`
(`https://app.pomovi.com`) and `POMOVI_BRIDGE_TOKEN`, the same value as Pomovi's
`RESTAURANT_FINDER_BRIDGE_TOKEN`. Both are *sensitive* on Vercel and cannot be read
back. First round trip (operator, 2026-09-28): a shortlisted lead
(`venue:026051:oderzo:giardinetto-oderzo`) → **Create demo** → Pomovi venue 15
`al-giardinetto-oderzo`; **Continue in Pomovi** opened the wizard, which read the
branding and found menu sources by itself (checked read-only in Pomovi's database).
**Refresh from Pomovi** (then only on `/map` → Pipeline tab) read the demo back.
Pomovi's plan is archived there. Since 2026-09-28 the button is also on the venue
record's "Pomovi demo" box and in the `/leads` actions (under "More" on a phone). They add `POST`/`GET /api/bridge/venues`
(bearer `RESTAURANT_FINDER_BRIDGE_TOKEN`; unset = 404), migration `0069`
(`venues.source_ref`), a "da restaurant-finder" mark in
Pomovi's registry, a "Sito non verificato" notice for `candidate` websites, and a
wizard that starts branding and menu search by itself when opened from
`wizard_url`. This app's client (`web/lib/pomovi.ts`) needed no change: the answer
matches the contract it reads.

Before letters and visits (operator): clear the "Second purpose, B2B prospecting" items in
`PRIVACY.md`. Vercel is on Pro since 2026-11-14.

## Integration — Pomovi self-signup (live behind Pomovi's gate)

Pomovi's `signup-and-trial` step 2: bearer-only `GET /api/pomovi/search` and
`POST /api/pomovi/signups`. **Deployed 2026-10-17** (`e71cd2c`) with
`POMOVI_INBOUND_TOKEN` set (Pomovi step 10); Pomovi's signup is password-gated.
Cold first search on Hobby 10.5 s (index build), ~0.5 s warm. Search matches the
start of the name first, then the start of any later word («giardinetto» finds
«Al Giardinetto Oderzo»), never an arbitrary substring; the town stays an exact
filter. Contract:
`web/README.md` → *Pomovi self-signup catalogue and notifications*. No migration.
No migration, sync, website review or model call is needed for the town-list release.

**Town listing (PR #4, live 2026-10-20):**
`?municipality=…&all=1[&province=XX]` returns a town's venues in name order (≤500,
`truncated` beyond), for Pomovi's town-first signup search. Measured on the local
national snapshot: map build 432 ms once per instance, then Treviso (262) / Oderzo (54)
0 ms, Roma 3 ms (truncated). Deployed from clean `main` `a2c7c69` as
`dpl_6U4UwVPK3UqP1utXXJgHhUKoWyKu`, aliased to `restaurants.trelua.com`, on the
owner's approval for both services. No database or environment changes. Vercel's
build and typecheck passed; sign-in loads, and the catalogue and operator APIs
still refuse unauthenticated requests. A positive authenticated town-list check
remains for the next owner signup; the integration bearer is not stored locally.
Rollback from this repository: `../pomami/node_modules/.bin/vercel rollback dpl_DmxnvZ8TA9SzJQrPig1fSAEM3SxE`.

Search projects the existing `LeadIndex` (at most 10 results), including the correct
URL of pending manual approvals. Notifications are transactional/idempotent, advance
only demo stages, preserve manual sales stages, and refuse do-not-contact. No signup
contact details are copied to the CRM. The ordinary Google guards remain in place.
The original integration's production rollout and Hobby measurement were completed
on 2026-10-17; the town-list timings above are local measurements.

## Social pages (live 2026-12-22)

Built for Pomami's marketing plan, step 5b (`PROCESS.md` → "Social pages"; PR #11). The
national store holds 159,881 links per source record; Neon's `venue_socials` 159,880, one
per venue and address (migration `0003`):

| Of 156,057 venues | Venues |
|---|---:|
| With a Facebook page | 154,557 |
| With an Instagram account | 3,492 (all from Overture's `websites`; its `socials` has none) |
| With both / either | 3,482 / 154,567 |
| With more than one Facebook page | 1,822 |

Every Overture Facebook link is Meta's numeric page id, so numeric-versus-name says
nothing. The data-only hint per venue (best link): 1,069 a chosen name (`named`), 87,726
Meta page whose record has an email (`meta_email`), 62,826 a phone or website but no
email (`meta_contacts`), 2,936 none of the three (`meta_bare`, the likeliest automatic
place pages). OSM adds nothing to the national store (it is Overture only).

To refill after a new import: `node import-socials.mjs --overture-manifest
data/overture/2026-07-22.0/italy-places-bbox.manifest.json --store
data/istat/2026-01-01/derived/italy-import.sqlite` (about 25 s on the Mac mini), then the
sync.

## Facebook deck (live 2026-12-22)

`/follow`, the daily follow list (`PROCESS.md` → "Facebook deck"; PR #13, migration
`0004`). The owner starts on Monday 2026-12-28, by hand. He chose to start without the
privacy gate: the assessment is unsigned, the notice unpublished (draft PR #12 stays
open), and letters and visits are not covered (`PRIVACY.md`).

- **Area: Venezia (VE), rings of 3 km, 10 a weekday** (owner: a touristic place where
  nobody knows him; not Oderzo and its surroundings). The first 100 venues are within
  0.6 km of the centre (Rialto side of San Polo), the first 600 within 3 km, all in
  the municipality of Venezia and at least 37 km from Oderzo; the first 1,000 reach
  9.5 km and stay at least 31 km from it.
- The first 30: all in the old town and with no website of their own (23 with none in the
  sources, 5 with a rejected candidate, 2 with a directory link). Number 19, *Vinezia
  Italy*, has an address that isn't Venice's: probably *Non è la loro*.
- First day, 2026-12-24 (he started early): 7 followed, 3 skipped. The three *Salta* came
  1-2 s after the automatic record of the venue before, so they were probably meant for
  *Pizza 2000*, *Osteria Mocenigo* and *CaVe Caffe* (pages he saw were stale), still
  recorded as followed. They stay so: he said the first ten don't matter (2026-12-24).
  *Da Fiore*, *Brillo Parlante* and *Al Cafetier* return on Monday 2026-12-28.

**Segui** (2026-12-24, `PROCESS.md` → "Segui, the follow app"): the same list as an iPhone
app of its own, <https://restaurants.trelua.com/segui>, with a notification at 10:00 on
weekdays; the next one is due Monday 2026-12-28. Migration `0005`. He confirmed on his
phone that the notification arrives and that the Facebook app opens. Second round the same
day, from his feedback (migration `0006`): the screen asks about the page just seen, any
venue can be reopened, *Pagina ferma*, Instagram, *Altri 10* up to 30 a day.

**Instagram accounts** (`venue_instagram`, Venice within 3 km): 381 venues with a website,
267 read, 134 accounts, 5 left out as too big; of the 129 kept, 108 posted in the last two
years, 14 did not (never offered), 7 not known. Before, the sources gave 4 for the same
698 venues. Two runs in a row used up the Meta app's hourly limit; the script now stops
at half (written after that run, so its stop has not been seen working yet).

## Track 2: website verification (on operator request)

The frozen reviewer (MiMo v2.6 Pro, prompt `llm-ownership-dev-3`,
`benchmark/llm-review-holdout-v1/REVIEWER-FREEZE.json`) passed the adjudicated
holdout-v1 gate on 2026-09-24: 105 correct, 0 false, Wilson lower bound 96.5%.

Production batches (`PROCESS.md` step 4), each published with
`publish-national-review.mjs`:

| Batch | Scope | Venues | Reviewed | Accepted | Rejected | Cost |
|---|---|---:|---:|---:|---:|---:|
| `b001` | national | 5,000 | 2,495 | 1,094 | 626 | $2.74 |
| `b002` | national | 5,000 | 2,516 | 1,064 | 657 | $2.86 |
| `b003` | national | 5,000 | 2,477 | 1,097 | 604 | $2.92 |
| `b004` | national | 5,000 | 2,566 | 1,098 | 672 | $2.98 |
| `b005` | Veneto | 5,796 | 3,160 | 1,527 | 729 | $3.43 |
| `b006` | Veneto (bare-host URLs) | 22 | 14 | 3 | 3 | $0.02 |
| Total | | 25,818 | 13,228 | 5,883 | 3,291 | $14.95 |

Veneto is fully checked. 61,029 eligible venues remain. A national batch of 5,000 costs
about $3 and takes about an hour. The OpenRouter key had $8.91 left of its $25 limit on
2026-09-26.

### Batch runbook (only after the operator approves a batch and its scope)

1. Check the link: `iw dev wlp58s0 station dump` shows an rx bitrate well above
   VHT-MCS 0, and ping to 1.1.1.1 is under 50 ms. If not, run
   `nmcli connection up "Italia Uno"` (no sudo needed).
2. `node prepare-national-batch.mjs --size 5000 [--region CODE]` (ISTAT region code,
   e.g. `05` = Veneto) writes the next `bNNN`. Then run, detached, logging to
   `data/national-review/bNNN.log`, with a cap below the key's remaining limit:
   `node assess-labelled-corpus.mjs --partition development --fixture-dir data/national-review/batches/bNNN --venue-db data/istat/2026-01-01/derived/italy-import.sqlite --db data/national-review/review.sqlite --cache-dir data/national-review/cache --concurrency 12 --llm-review --run-id national-bNNN --budget-usd 5 --verifier-model xiaomi/mimo-v2.6-pro`
   Launch with `setsid nohup bash -c '…; echo "exit $?" >> …log' &` (a process tied to
   the agent session dies with it). No per-batch Wi-Fi watchdog: since 2026-09-28 the
   machine runs one (`interface/scripts/wifi-watchdog.sh`, user timer
   `codex-pocket-wifi-watchdog`), reconnecting after two 256 KB probes under 200 KB/s;
   its reconnects are in `interface/.codex-pocket/wifi-watchdog.log`. Watch for
   a stalled log too: a worker error can hang the process instead of exiting. If the
   link dropped (many EAI_AGAIN, connect timeouts, or provider errors), rerun once with
   `--retry-state retryable` (same run ID and cap).
3. `node publish-national-review.mjs` (rebuilds the map snapshot), then read
   `/api/national/meta` (`stats`, `statuses`) on a fresh `node ui/server.mjs` and report
   verified, rejected, and checked counts. Then run the sync command in `web/README.md`.
   Update the tables above.

## Operating notes

- Never record a manual review on the live app as a test: the next sync applies it to
  the national store.
- Slow crawls usually mean the laptop's Wi-Fi association degraded (rx VHT-MCS 0), not
  the internet line; reconnecting fixes it, and the machine's Wi-Fi watchdog now does
  that automatically (Wi-Fi power saving off did not help; a cable is the real fix).
- `lib/lib.test.mjs` "get does not load PDF or image bodies…" fails whenever
  `/tmp/restaurant-finder-phase-6-cache` is empty or older than a day, and passes on the
  next run from that cache (seen 2026-12-22: it is not the parallel run). The test's stream
  is read eagerly by Node, not by our code.
- The Mac mini (the machine since 2026-12-20) has no Chrome: `npm test` skips the headless
  test, and crawls run without the browser, unless `CHROME_PATH` points to one (Playwright's,
  under `~/Library/Caches/ms-playwright/`). The runbook's `iw`, `nmcli` and `setsid`
  commands are the old laptop's.
- npm registry calls can hang on this host; the headless renderer uses the installed
  Chrome with no npm dependency.

## Open operator decisions

- Further CRM features after the chosen Pomovi self-signup integration (`PROCESS.md` step 10).
- Approval, scope, and cap of any further verification batch.

## Next executable task

Once 50 venues have an outcome, read them back (read-only): followed, *Non è la loro*,
*Pagina ferma*, skipped. *Non è la loro* above 20% of the first 50 means
the pages aren't good enough (marketing's `context/esperimenti.md`, E06).

Also open: at the next owner signup, check that choosing a town loads its restaurants once
and typing filters them without more search requests. Both services' deployment
was approved on 2026-10-20; further CRM features remain the operator's choice.

## Last verification

2026-12-24 — Segui, second round (PR #19):

- `npm test`: 337, 0 failed; `web` typecheck and build clean.
- The whole flow at iPhone size on a local copy of the real venues, in WebKit and Chromium:
  the question on the page just seen, a reload while away, Instagram after Facebook and
  alone, *Pagina ferma*, *Non è la loro*, *Cambia*, the list, a skip and back to it, no
  network, *Altri 10* to the 30 limit. `/follow` with an Instagram-only venue.
- Production: `0006` applied before the merge, after a CRM backup; pipeline 3, activities
  23, contacts 0, the same before and after. From outside, the page and worker are the
  merged ones, and data answers 401 signed out. Read-only on production: the next ten all
  posted on Instagram in 2026, and Monday's list starts with the three skipped.

2026-12-24 — Segui, the follow app:

- `npm test`: 331, all pass but the known `lib/lib.test.mjs` first-run failure
  (*Operating notes*), which passes on the rerun; 8 new on the day's list, the outcomes and
  the notification. `web` typecheck and build clean.
- The whole day walked at iPhone size on a local copy of the real venues, in WebKit and
  Chromium: open and return, a glance too short to count, the question on the first return,
  *Annulla*, *Non è la loro*, a reload while away, no network, Instagram, the end.
- The push message decrypts with a phone's keys, and the service worker shows it (Chromium).
- Production build, signed out: the page and its files 200; the data, the outcomes and the
  hourly call 401 without their credential.
- Production (PR #17): `0005` applied before the merge, after a CRM backup; pipeline 3,
  activities 13, contacts 0, reviews 0, the same before and after. Live from outside, the
  same answers as above. The hourly call run once with a stand-in phone whose address
  answers 404: in 3 s it built the day's ten, tried to send, and forgot that phone. Signed
  in on production is the owner's to see first.

2026-12-22 — social links and Facebook deck to production:

- `npm test`: **323/323** with `CHROME_PATH` set (nothing skipped); `web` typecheck and
  build clean. The first run hit the `lib/lib.test.mjs` failure under *Operating notes*.
- Before writing: both local stores pass SQLite's integrity check; the local map and venue
  details are identical to the online ones (0 of 86,895 details would change); CRM backup
  taken and compared with the database.
- Rehearsal on a local PGlite with production's CRM rows: `0003` and `0004`, the sync, then
  the deck at 390 px (area form, open and return, *Annulla*, *Non è la loro*, *Salta*).
- Production, in this order: import, sync (which applied `0003` and `0004`), area, merges,
  deploy. Before → after: venues 156,057 → 156,057, venue details 86,895 → 86,895, pipeline
  3 → 3, activities 13 → 13, manual reviews 0 → 0, contacts 0 → 0 (pipeline and activity
  rows identical), social links 0 → 159,880, database 85 → 159 MB. The snapshot has a new
  name (`265d52bfbd8f`) with the same content: the old name came from an older formula.
- Live, signed out: `/signin` 200, `/follow` redirects to it, `/api/crm/deck` 401. The deck
  signed in on production is the owner's to see first.

2026-12-17 — dependency sweep (lockfiles only, every package within its major;
deployed the same day, `e69434a`):

- `web/`: `npm audit` 1 critical / 2 high / 1 moderate → **0** (`next` 16.3.6 →
  16.5.2, `sharp` 0.35.6, `source-map-js` 1.3.0, `semver` 7.8.6; also `postgres`
  3.4.11, `jose` 6.3.1). Root: 0 before and after (`postgres` 3.4.11, `proj4` 2.23,
  `pglite` 0.5.17).
- `npm test`: **304/304** (a first run hit the known `lib/lib.test.mjs` flake
  under *Operating notes*, 303/304; it passed alone and on the rerun).
- `cd web && npm run typecheck`: clean; `npm run build` (no `.env.local`): passes.
- Both lockfiles pass `npx npm@10.9.9 ci --dry-run`.
- No production database access, sync, manual review, paid extraction or model call.

## Blockers

- Letters and visits: the `PRIVACY.md` prospecting items are not done (assessment unsigned,
  notice unpublished). The Facebook follow line runs without them by the owner's choice.
- The local Chrome/CDP test timed out on the old laptop on unchanged code; on the Mac mini
  it passes with `CHROME_PATH` set (2026-12-22). Check a small crawl before
  relying on a further website-review batch. Each batch still needs operator approval
  and a cap within the key's remaining limit.
