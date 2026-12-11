-- The Facebook deck (PROCESS.md, "Facebook deck"): the daily list of restaurant pages
-- the operator follows, and later unfollows, by hand as Pomami. Applied by
-- lib/online-db.mjs; written for review, applied to Neon only by the sync after merge.

-- Each outcome on a card is an activity on the venue (kind 'facebook'), dated, with its
-- outcome. Following a venue's page is not a sales stage, so an activity no longer needs
-- the venue to be in the pipeline: the foreign key to pipeline goes. Every reader of
-- pipeline_events joins pipeline with LEFT JOIN or only for venues in it.
ALTER TABLE pipeline_events DROP CONSTRAINT pipeline_events_venue_id_fkey;
ALTER TABLE pipeline_events DROP CONSTRAINT pipeline_events_kind_check;
ALTER TABLE pipeline_events ADD CONSTRAINT pipeline_events_kind_check
  CHECK (kind IN ('stage', 'visit', 'card', 'letter', 'call', 'email', 'note', 'demo', 'facebook'));
-- followed: followed the page (and liked a recent post); not_theirs: the page is not run
-- by the venue, or has been silent for months; skipped: not now; unfollowed: the follow
-- ended; kept: the follow stays past its window. Required on, and only on, 'facebook'.
ALTER TABLE pipeline_events ADD COLUMN outcome text
  CHECK (outcome IN ('followed', 'not_theirs', 'skipped', 'unfollowed', 'kept'));
ALTER TABLE pipeline_events ADD CONSTRAINT pipeline_events_facebook_outcome
  CHECK ((kind = 'facebook') = (outcome IS NOT NULL));
CREATE INDEX pipeline_events_facebook ON pipeline_events (venue_id, outcome, happened_on) WHERE kind = 'facebook';

-- The deck's settings, one row (absent until first saved): the area new follows start
-- from (a municipality, its province, and the radius of each ring outward), and how many
-- follows and unfollows a weekday. The window (60 days) and the ceiling (1,000 active
-- follows) are fixed in lib/facebook-deck.mjs.
CREATE TABLE deck_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  area_municipality text NOT NULL DEFAULT '',
  area_province text NOT NULL DEFAULT '',
  area_radius_km integer NOT NULL DEFAULT 15 CHECK (area_radius_km BETWEEN 1 AND 200),
  daily_pace integer NOT NULL DEFAULT 10 CHECK (daily_pace BETWEEN 1 AND 50),
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
