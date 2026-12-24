# One process: Italian venue leads for Pomami

This is the only active delivery plan for restaurant-finder.

## Two tracks, in this order

The operator set the order on 2026-09-28: enough verified websites exist to start
selling, so the CRM comes first.

1. **Online lead CRM (primary).** The venues are the leads for Pomami. Finish the
   private online app so that a lead becomes a Pomami demo and moves through the
   pipeline to a customer. See "Online lead CRM" below.
2. **Website verification (secondary).** Only when the operator asks: run the
   certified reviewer over the remaining known source candidates (step 4 below) in
   approved, capped batches; later, discover candidates for venues without one (step 6).

## The map and website states

The map shows the complete inventory, including venues with no website. Every venue
has exactly one website state:

1. **No candidate**: the source inventory supplied no website.
2. **Candidate, unverified**: Overture or another source supplied a URL, but the
   project has not proved that it belongs to this venue.
3. **Verified**: the live page matches the venue and ownership passed an approved
   route: a manual review, or the frozen LLM reviewer certified on holdout v1.
4. **Rejected**: evidence shows that the candidate is a directory, social profile,
   unrelated publisher, conflicting venue, or otherwise not an official website.

The map refines unverified candidates into lead statuses: directory (unsupported
publisher), undecided (checked but not decided), unreachable (retryable crawl failure),
and not checked.

Baseline (2026-09-26, after batches `b001`–`b006`): 156,057 venues in 7,398
municipalities; 86,852 with a source website candidate and 69,205 without; 5,982
verified; 3,294 rejected; 25,818 checked candidates.

Surfaces: the online app (below) and the laptop's `node ui/server.mjs` at
`http://localhost:4188/`, which reads `data/istat/2026-01-01/derived/italy-import.sqlite`
(override with `NATIONAL_DB_PATH` only to test another store). Both serve `ui/map.html`
over `lib/national-leads.mjs` (a compact snapshot, screen-space clusters, tiles, facet
counts, list, venue card, CSV export). The laptop rebuilds the snapshot after every
publish or store change. `node ui/map-mobile-check.mjs [--url …] [--desktop]` checks
the page in headless Chrome as a phone on 4G.

Manual review happens on the venue card. An approval writes a
`manual_first_party_review` attestation plus the accepted website fact; a rejection
writes the attestation only. Reviewer batches never overwrite a manual decision. It is
the tool for the undecided tail (filter **Undecided**, work down the list).

## Online lead CRM (operator decision 2026-09-27)

This repository is Pomami's sales CRM. It runs online and only the operator can reach
it, through Google sign-in (the pattern of the sibling `bh-os`). HubSpot was
considered and rejected: its free plan allows 10 custom properties in total, cannot
show the map or the verification state, and its strongest tool (cold email) is largely
unusable for Italian B2B prospecting. The sales motion is in person and by post.

**Split of ownership.** Each fact has exactly one owner, so sync never merges edits.

| Laptop (the verification factory) | Online (`web/`, Vercel + Neon Postgres) |
|---|---|
| Crawl, headless Chrome, LLM review batches, budget ledgers, the 1 GB evidence store | The map snapshot, per-venue review details, manual review decisions, the sales pipeline |
| Owner of automatic verification | Owner of manual decisions and every CRM record |

**Sync** (`node sync-online.mjs`, on the laptop after each publish; exact command in
`web/README.md`): 1. pull manual review decisions made online and apply them to the
local store through `recordReviewDecision`, so later reviewer batches never overwrite
them; 2. rebuild the map snapshot if the store changed; 3. push the snapshot (one
gzipped row, ~7 MB) and changed per-venue review details; 4. copy every CRM table to
`data/online-backups/` (Neon's free point-in-time restore covers only 6 hours).

**Online app** (`web/`, Next.js): Auth.js with Google only and an email allow-list
(`AUTH_OWNER_EMAILS`); `currentEmail()` on every operator data route; `AUTH_DEV_EMAIL` for local
work, ignored in production. It serves the same `ui/map.html` and `/api/national/*` API
over the same `LeadIndex`, loaded from the newest snapshot in Neon, plus an overlay of
pending manual decisions and pipeline stages. Pomami's two inbound integration paths
instead require `POMAMI_INBOUND_TOKEN` on every request; they expose only the bounded
catalogue projection and minimal signup stage events. The laptop server keeps working
without the CRM.

**Pipeline.** Stages: shortlisted, demo requested, demo ready, contacted, follow-up,
won, lost, do not contact. Every change and every touch (visit, card, letter, call,
note) is an event with a date. "Do not contact" is terminal until the operator
explicitly reopens it. The map filters by stage, and a Pipeline tab lists venues by
next action date.

**Pomami bridge.** Keyed on this repo's `venue_id` (stored in Pomami as
`venues.source_ref`). The online app calls Pomami's console with a bearer token:
`POST /api/bridge/venues` creates (idempotently) a `prospect` with the lead's name and
website and returns its wizard URL; `GET /api/bridge/venues` returns each bridged
venue's status, slug, and public URL. The contract and Pomami's side are in
`../pomami/docs/archive/restaurant-finder-bridge.md`. Live since 2026-09-28, with
the bridge URL and token set here (in production still under their `POMOVI_*` names).

**Before real outreach:** the operator clears the items under "Second purpose, B2B
prospecting" in `PRIVACY.md` (sign the legitimate-interests assessment, add the purpose
to the public notice, record Vercel and Neon as processors) and follows its channel
rules. This still holds for letters and visits. The Facebook follow line is the one
exception, by the owner's choice of 2026-12-22 ("Facebook deck" below). The Vercel
project is on Pro since 2026-11-14 (team `trelua`), as contacting venues requires.

**Steps.**

1. Shared code usable online (map constants and review validation without SQLite;
   `LeadIndex` overlay and stage filter). Done.
2. Neon schema (`web/db/migrations/`) and `sync-online.mjs`. Done.
3. `web/` app: Google sign-in, the map API over the Neon snapshot, manual review into
   `manual_reviews`. Done.
4. Pipeline API and UI on the venue card, stage filter, Pipeline tab. Done.
5. Pomami client behind `POMAMI_BRIDGE_URL` and `POMAMI_BRIDGE_TOKEN`. Done.
6. Operator setup: Google OAuth, Neon (EU), Vercel (root directory `web`), first sync,
   domain `restaurants.trelua.com`. Done 2026-09-27.
7. Live checks: cold-start time of the map, and a whole-selection CSV export within
   Vercel's response limit. CSV: done 2026-09-28 (streamed; the operator downloaded the
   whole-Italy file, ~42 MB, on the live app). Cold start: open.
8. CRM views: tables, record page, contacts (operator decision 2026-09-28, before the
   bridge). See "CRM views" below. Done: deployed 2026-09-28.
9. Pomami side: the two bridge endpoints, built in the Pomami repository following its
   plan; then set the two variables here and create one real demo end to end. Done
   2026-09-28 (Pomami venue 15; the demo's state read back with Refresh from Pomami).
10. Pomami self-signup integration (operator, 2026-10-17, Pomami's
    `signup-and-trial` step 2): bounded server-to-server catalogue search and
    retry-safe signup/build stage notifications. Deployed 2026-10-17 behind Pomami's
    gate; Hobby search measured 10.5 s cold, ~0.5 s warm. The town-list extension
    (PR #4) is deployed 2026-10-20, with no database or environment change.
    Contract and safeguards: `web/README.md` → "Pomami self-signup catalogue and
    notifications". Further CRM features remain the operator's choice.

Done means: the operator signs in from a phone, sees all venues with the same counts
as the laptop map, finds and sorts them in a table, keeps the people they meet as
contacts, records a manual review that reaches the local store on the next sync, moves
a venue through the pipeline, and creates its demo in Pomami.

### Social pages (2026-12-11)

For Pomami's marketing (`../marketing/docs/plans/factory.md`, step 5b) each venue keeps
its Facebook page and Instagram account as its sources give them: Overture's `socials`
(Meta's page id, for every Meta-sourced place), Facebook and Instagram addresses in
Overture's `websites`, and, in town scans, OSM's `contact:facebook` and
`contact:instagram`. `lib/venue-socials.mjs` normalises them and gives each a
`page_hint` from the data alone (no request to Facebook); the store keeps them in
`venue_socials`, per source record. New imports keep them; `import-socials.mjs` fills a
store imported before (joined by Overture id). `sync-online.mjs` pushes them to Neon's
`venue_socials` (migration `0003`), one row per venue and address. They feed the Facebook
deck below.

### Facebook deck (2026-12-11)

The daily follow list that uses those links (marketing plan, step 5b; the owner's rules
of 2026-12-11), at `/follow` in the online app. The owner chose on 2026-12-22 to start it without the
privacy gate (`PRIVACY.md` → "The Facebook follow line": assessment unsigned, notice
unpublished; letters and visits not covered). Meta offers no way to follow a page from
another site (tested by the owner: the Page Plugin's *Segui* opens Facebook), so it is a
deck: one venue at a time, a big button that opens its page in the Facebook app, and on
coming back the venue is recorded as followed and the next one is ready. *Annulla*,
*Pagina ferma*, *Non è la loro* and *Salta* stay one tap away. On a computer, *Apri tutti*
opens the day's pages as tabs, then one screen confirms them with exceptions.

- **Order** (`lib/facebook-deck.mjs`): unfollows due first (*Smetti di seguire*, 60 days
  after the follow; at once for a venue marked do not contact while followed), then new
  follows: from the area (a municipality and a radius, the deck's setting; until set the
  deck says it needs one), measured from the middle of the town's venues, not of its
  bounding box (for Venezia that is open lagoon), ring by ring outward. Within a ring, the pages
  likeliest to be alive first (next point), and in each group venues with no website of
  their own first. Never a venue marked do not contact, never a customer (stage
  won, or active in Pomami), never one with a Facebook outcome already: an unfollowed
  venue is never followed again, nor one marked *Non è la loro* or *Pagina ferma*. Only a
  skipped one returns, first on the next weekday.
- **Only pages alive in the last two years** (owner, 2026-12-24: whoever has published
  nothing since is not worth following). Instagram's official API gives the date of an
  account's last post: `find-instagram.mjs` asks it, `venue_instagram` keeps it, and an
  account silent for two years is not offered. For Facebook no permitted source gives the
  date (Meta's own page preview shows the name and *Segui la Pagina*, nothing else), so
  the owner sees it on the page and taps *Pagina ferma*. The order lowers how often: seen
  active on Instagram, then a Facebook page with an email or a chosen name (`page_hint`
  `named` or `meta_email`), then the rest. A venue with only an Instagram is offered too.
- **Finding the Instagram accounts** (`find-instagram.mjs --town Venezia --province VE
  --radius 3`): reads the home page of each venue's own website around the town, keeps the
  account it links if it is the venue's (`lib/instagram-accounts.mjs`), then asks Business
  Discovery as Pomami's account. Nothing is read from Instagram's or Facebook's pages. It
  shares the hourly limit of the Meta app that publishes Pomami's posts, so it stops at
  half and is run again an hour later. Run it for a new area, and every few months.
- **Limits**: *Tieni* keeps a follow past 60 days; customers are never unfollowed. No
  new follow once 1,000 are active. Pace: 10 follows and 10 unfollows a weekday to start
  (the setting), none at the weekend. In Segui he can ask for ten more at a time, any
  day, up to 30 a day in all: many follows in a row from a young page is what Facebook
  takes for automation (`DAY_MAX`, a judgement, not a number Meta publishes).
- **Records**: each outcome is an activity on the venue (`pipeline_events`, kind
  `facebook`, with `outcome`, the Italian day, and the pages followed as its note), in
  the venue's timeline and in Activities. A follow is not a sales stage: the venue does
  not enter the pipeline, so migration `0004` drops the activity's foreign key to
  `pipeline`. Settings live in `deck_settings`. A Facebook outcome does not extend a
  contact's retention period.

### Segui, the follow app (2026-12-24)

The owner's way to the deck, on his iPhone. His ask (2026-12-24, after following nobody
from the CRM's page): a PWA of its own, not a page of the CRM, that notifies him when it
is time, "estremamente veloce e semplice": tap, open, follow, come back, do the day's
ones, close. At `/segui` on the same site, installed with its own icon.

- **One screen, one big button** (`web/public/segui/index.html`, one static file with no
  framework). Coming back from Facebook, the screen is about **the page just seen**: *Sì,
  avanti* records it and opens the next page in the same tap; *Pagina ferma* and *Non è la
  loro* are beside it. A venue on both goes to Instagram before the next one. *Salta per
  oggi* is there only before a page is opened. The first version recorded the follow by
  itself on return and showed the next venue: on the first day (2026-12-24) three *Salta*
  probably meant for the page just seen fell on the next venue. Never put a button about
  one venue under the name of another.
- **Going back.** *Cambia* reopens the last venue; the count at the top, or *Rivedi quelli
  di oggi* at the end, opens the day's list, where any venue can be reopened and corrected.
  The day ends with *Fatto per oggi* and *Altri 10*.
- **Fast by construction.** The page opens from the phone's own copy (`segui-sw.js`), the
  list from the last read; an outcome is kept on the phone and sent behind, so a slow or
  missing network never stops him, and iOS closing the app while he is in Facebook loses
  nothing. The server never loads the map snapshot to open the app or record an outcome:
  only building a day's list does, and the notification has normally done it already.
- **The day's list is fixed** once built (`deck_days`): a skipped venue brings no
  replacement, so ten means ten; only *Altri 10* adds to it. A changed area or pace rebuilds it. Who is offered, the
  60 days, the pace and the ceiling stay the deck's rules (`lib/facebook-deck.mjs`), and
  both pages write the same activities.
- **The notification**, once a weekday from the hour he picks in the app (10:00 to start),
  not on national holidays, only if something is left to do. Vercel calls
  `/api/segui/cron` every hour; an hour it missed is made up later that day. The icon's
  badge counts what is left.
- **Opening the Facebook app from a Home Screen app** is iOS's decision and can't be tested
  off the phone. Ordinary addresses are tried first (Facebook's and Instagram's
  apple-app-site-association give every page to their apps); the first return asks him once
  whether the app opened, and *No* switches that phone to the apps' own schemes (`fb://`,
  `instagram://`).
- `/follow` in the CRM stays, for the computer (*Apri tutti*) and for the area and pace.
- Sign-in lasts a year instead of 30 days, for the whole site; the allow-list is still
  checked on every data request.

### CRM views (step 8)

The map is the geographic view; a CRM also needs the classic one. The operator decided
on 2026-09-28 to build it before the Pomami bridge, with contacts and with the table
of all 156,057 leads from the first version, so the architecture serves the whole
market from the start.

**Objects.** A venue is the company record, and one venue is one deal: the stage lives
on the venue, so there is no separate deals object. Contacts are the people at a venue
(several per venue). Activities are the existing pipeline events (stage changes and
touches), optionally linked to the contact involved. Tasks are the next action and its
date.

**Read model.** Venue facts come from the in-memory `LeadIndex` that already serves
the map, loaded from the snapshot once per server instance. Postgres gets no venues
table. So the table and the map always agree, a table page costs no database query
beyond the existing 5-second overlay check, and Neon stays small. CRM facts per venue
(stage, next action date, last activity date, contact count) join the index as overlay
columns, reloaded when a CRM table changes; the pipeline is small (thousands of rows at
most). Contacts and activities are queried in Postgres with indexes and keyset
pagination.

**Table query.** `LeadIndex.table()`: the map's filters (status, category, region,
province, phone, stage, name/town search) plus CRM filters (next action overdue or due
within N days, has contacts); a sort on any column, from a permutation built on first
use and cached (fact sorts per snapshot, CRM sorts per overlay); pages of 100 rows with
the total. Budgets: at most 30 ms server time and 20 KB gzipped per page on a warm
instance.

**Pages** (React, in `web/`, online only; the laptop map is unchanged):

- An app bar on every page: Map · Leads · Contacts · Activities.
- **Leads**: one table with built-in views (All leads, In pipeline, Follow-ups due) and
  saved views; a column chooser; sort by header; a filter bar using the map's URL
  parameters, so "Show on map" and "Show as table" keep the selection. Rows load page
  by page while scrolling, and only visible rows are rendered. On a phone, each row is
  a compact card.
- **Venue record** (`/venues/[id]`): properties grouped as Identity, Website and
  verification, Sales, Pomami; the contacts; the timeline; actions (stage, next action,
  log a touch with a contact, review the website). The map's venue card links to it.
- **Contacts**: every contact with its venue, searchable and sortable, plus a "Due for
  deletion" view of contacts past the retention periods in `PRIVACY.md`.
- **Activities**: every touch and stage change, filtered by date, type, and stage.

**Schema** (`web/db/migrations/0002_…`): `contacts` (venue, name, role, phone, email,
preferred channel, source of the details, notes, author and times), a nullable
`contact_id` on `pipeline_events`, and `saved_views` (name, query). `sync-online.mjs`
backs up the new tables with the others. Deleting a contact is a hard delete (the
erasure route in `PRIVACY.md`).

**Verification.** Tests for table counts equal to the map's summary under the same
filters, sort order and paging (no row lost or repeated across pages), the CRM
filters, contact validation and erasure, and the page budgets; `ui/map-mobile-check.mjs`
extended (or a sibling check) for the new pages on a phone viewport.

## Website verification

### The pipeline

There is one pipeline for every URL, whether it came from Overture, OSM, a chain
locator, manual correction, or paid search:

```text
venue + candidate URL
        |
        v
live crawl, no search (Node fetch; headless Chrome for thin, 403/429/503, TLS)
        |
        v
deterministic gates (no LLM)
        +-- directory/social/booking/platform domain -> unsupported_publisher
        +-- crawl failure or timeout                  -> retryable (never rejected)
        +-- identity/geography contradiction         -> contradicted (not publishable)
        |
        v
stage 1: cheap triage model      -> not_official (rejected) | insufficient | escalate
        |
        v
stage 2: strong verifier model   -> official | not_official | insufficient
        |
        v
deterministic acceptance of quoted evidence -> verified website + resources
```

Search is only a way to find a missing candidate. It is not the verifier.

The evidence store persists one assessment per venue/candidate URL (crawl outcome;
identity, geography, and officialness scores; evidence; origin; time), independently
of publisher attestations. The LLM stages add their own audited records on top of that
assessment (`llm_review_calls`, `llm_review_outcomes`); they never bypass it.

History: the deterministic `strict-first-party-v1` rule failed its locked holdout on
2026-09-09 (66.7% precision; false publication `lalunanelpozzo.metro.bar`). The
operator replaced it with the LLM reviewer, which was certified on 2026-09-24.

### LLM ownership reviewer specification

**Input** (the same for both stages, built from the crawl in the same pass; page text
is not stored long term): the venue record (name, aliases, street address, postcode,
municipality, province, phone), the requested URL, the final URL after redirects, the
canonical URL, the root-fallback flag, schema.org types, `tel:` links, and the page's
visible text with scripts and styles removed, capped at the frozen character budget.

**Stage 1: triage (cheap model, optional).** Returns strict JSON: `decision`
(`not_official` | `insufficient` | `escalate`), `publisher_kind`, and short reasons. It
cannot publish. `not_official` becomes `rejected`; `insufficient` stays unverified.

**Stage 2: verifier (strong model).** Returns strict JSON: `decision`
(`official` | `not_official` | `insufficient`), `publisher_kind`, and verbatim evidence
quotes for the venue name, the municipality, and at least one of the street address or
phone number.

**Deterministic acceptance.** A candidate is published only when:

- the verifier says `official`;
- every quote occurs verbatim in the page text that was sent;
- the quoted phone normalizes to the venue phone, or the quoted address matches the
  venue street and house number;
- the name and municipality/postcode are compatible;
- no deterministic contradiction or non-official publisher class exists.

Anything else stays `ambiguous`. The model cannot override a deterministic veto.

**Call settings.** Pinned exact model IDs, temperature 0, JSON-schema structured
output, and OpenRouter provider routing with `data_collection: "deny"` and
`require_parameters: true` (`zdr: true` wherever the model supports it). The verifier
must not be the model that produced the reference labels.

**Audit.** Every call persists the stage, model ID, prompt version and hash, input
hash, output JSON, token counts, `usage.cost`, and time. Automatic publications use
the attestation method `automated_llm_ownership_review`; the reviewer identity is the
verifier model ID plus the prompt version, and the evidence URL is the final URL.

**Certified configuration** (`benchmark/llm-review-holdout-v1/REVIEWER-FREEZE.json`):
`xiaomi/mimo-v2.6-pro` as verifier with no separate triage call, prompt
`llm-ownership-dev-3`. Swapping the model, prompt, or decision code makes a new
reviewer, which needs a fresh locked holdout under the protocol in step 3.
`node select-llm-models.mjs [--probe-free]` lists candidate models and their cost.

### Spending limit

Every LLM run has a hard USD cap, **default $5** (`--budget-usd`), and never above the
OpenRouter key's remaining limit. The runner loads model prices at start; before each
call it reserves the worst-case cost and refuses the call if spent plus reservation
would exceed the cap; after the call it books the reported `usage.cost`. The spend
ledger is stored with the assessments, so a resumed run keeps counting prior spend.
Reaching the cap stops the run cleanly and the work stays resumable. No LLM run starts
without an explicit cap, and Brave budgets stay separate.

### Steps

**1. Trustworthy crawl. Done 2026-09-24.** Node fetch with 2 s per address (this host
has no IPv6 route), headless Chrome (`lib/headless-browser.mjs`, DevTools protocol, no
npm dependency) for thin pages, HTTP 403/429/503, and TLS failures, and recorded
failure causes (`failure_ENOTFOUND`, `failure_http_403`, …). In production batches
25–31% of candidates end retryable, more than half of them dead domains (ENOTFOUND).

**2. Reviewer development. Done 2026-09-24.** Developed on the 200-venue corpus and
the spent v1 rule holdout (`assess-labelled-corpus.mjs --llm-review`,
`evaluate-llm-review.mjs`).

**3. Certification on a locked holdout. Passed 2026-09-24.** Protocol (applies to any
future reviewer):

1. **Source-candidate pilot (development).** Run the reviewer on a random sample of
   about 300 source-candidate venues, excluding every venue ID in prior benchmark
   artifacts, to measure the publication rate. Never reused for certification.
2. **Selection.** Draw the holdout at random, stratified by region, from the remaining
   source-candidate venues (same exclusions, disjoint from the pilot), sized so the
   expected publications are at least 1.5 × 73. Record the selection fingerprint
   before labelling.
3. **Reference labels.** An operator-chosen agent labels each venue (official website
   status plus a verdict on its candidate domain) without seeing any reviewer output
   (nothing under `data/llm-review/`). Seal the labels before the reviewer runs.
4. **Freeze.** Freeze model IDs, prompt version and hash, text budget, and code
   hashes. Then run the reviewer once on the holdout.
5. **Blind adjudication (symmetric).** A pinned adjudicator (not the labeller, not the
   reviewer) re-reviews every disagreement, seeing both claims as "A" and "B" in random
   order. Its verdict is final in either direction.
6. **Agreement audit.** The same adjudicator re-reviews a random 20% (at least 15) of
   agreed publications; any error counts as a false publication.
7. **Gate** on adjudicated labels: at least 73 correct automatic verifications; zero
   false ones; two-sided 95% Wilson precision lower bound at or above 95%; timeouts
   and inaccessible pages abstain or retry, never reject. A failed gate spends the
   holdout.

Holdout v1 result (`benchmark/llm-review-holdout-v1/`): 480 venues, seed
`locked-holdout-llm-v1`; labels by opencode with Muse Spark 1.3, sealed; one frozen
run; adjudication by DeepSeek V4 Pro. **105 correct, 0 false, Wilson lower bound
96.5%** (`ADJUDICATED-GATE-REPORT.json`).

**4. Process the known candidates. In progress, on operator request.** Crawl, gates,
and the certified reviewer over the source candidates with search at zero, in bounded,
resumable, cached batches (`prepare-national-batch.mjs`, optionally `--region CODE`),
each approved by the operator with its own cap; then `publish-national-review.mjs` and
`sync-online.mjs`. Batches `b001`–`b006` are done (Veneto complete). Runbook in
`STATUS.md`.

**5. The residual known-candidate tail.** Undecided and conflicting candidates go to
manual review on the venue card, online or on the laptop. It is not the way through all
86,852 rows.

**6. Discover candidates for the 69,205 venues without one.** After step 4, in this
order: OSM website/contact tags and official chain branch locators; free
deterministic sources that return a URL with venue identity; Brave search only for the
unresolved residual, under an explicit budget. Every discovered URL enters the same
pipeline; there is no second verification architecture for search results.

## Safety boundaries

- Candidate URLs remain visible but are never labelled verified prematurely.
- A timeout is retryable, not rejection.
- A plausible name or branded domain alone is never enough.
- A model's `official` verdict alone is never enough: its quoted evidence must pass
  the deterministic acceptance checks.
- National work is batched, resumable, cached, and audited.
- No paid search or LLM run occurs without an explicit budget.
- A manual review recorded on the live app reaches the national store on the next
  sync: never record one as a test.

Historical plans and reports are evidence, not instructions. Superseded plans are in
`docs/archive/`; frozen evaluation artifacts remain under `benchmark/` because
integrity scripts refer to their exact paths.
