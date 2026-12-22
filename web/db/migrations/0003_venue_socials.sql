-- A venue's Facebook page and Instagram account (PROCESS.md, "Social pages"), pushed by
-- sync-online.mjs from the laptop's store, where import-socials.mjs and the importer
-- fill them from Overture (and OSM in town scans). One row per venue and address: the
-- laptop owns these rows, the app only reads them. Applied by lib/online-db.mjs.
-- page_hint is what the data alone says about whose page it is (lib/venue-socials.mjs).
CREATE TABLE venue_socials (
  venue_id text NOT NULL,
  platform text NOT NULL CHECK (platform IN ('facebook', 'instagram')),
  url text NOT NULL,
  handle text NOT NULL,
  origin text NOT NULL CHECK (origin IN ('overture_socials', 'overture_website', 'osm_contact')),
  page_hint text NOT NULL CHECK (page_hint IN ('named', 'meta_email', 'meta_contacts', 'meta_bare')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (venue_id, platform, url)
);
CREATE INDEX venue_socials_platform ON venue_socials (platform, venue_id);
