-- Segui's second round (PROCESS.md, "Segui, the follow app"; the owner, 2026-12-24).

-- "Pagina ferma": the page is the venue's own but has published nothing for about two
-- years, so following it reaches nobody. Kept apart from not_theirs (someone else's page).
ALTER TABLE pipeline_events DROP CONSTRAINT pipeline_events_outcome_check;
ALTER TABLE pipeline_events ADD CONSTRAINT pipeline_events_outcome_check
  CHECK (outcome IN ('followed', 'not_theirs', 'inactive', 'skipped', 'unfollowed', 'kept'));

-- The Instagram account a venue links from its own website (find-instagram.mjs), with what
-- Instagram's official API says of it: last_post_on is null when the account is not a
-- professional one, which that API does not describe. Apart from venue_socials, whose rows
-- the laptop's sync owns and replaces.
CREATE TABLE venue_instagram (
  venue_id text PRIMARY KEY,
  handle text NOT NULL,
  url text NOT NULL,
  found_on text NOT NULL,
  last_post_on date,
  posts integer,
  followers integer,
  checked_at timestamptz NOT NULL DEFAULT now()
);
