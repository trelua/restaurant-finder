-- "Segui" (PROCESS.md, "Segui, the follow app"): the owner's phone app for the Facebook
-- deck. Additive: no existing row or column changes.

-- The day's list, fixed once built, so the app opens on one small query instead of the
-- whole map snapshot, and the day has an end. `cards` is null while it has to be built
-- (or rebuilt: a changed area or pace empties today's); notified_at is when the day's
-- notification went out, once a day.
CREATE TABLE deck_days (
  day date PRIMARY KEY,
  cards jsonb,
  notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- The phones the notification goes to (the browser's push subscription). Rows leave by
-- themselves when the push service says a subscription is gone.
CREATE TABLE push_subscriptions (
  endpoint text PRIMARY KEY,
  subscription jsonb NOT NULL,
  created_by text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- The hour, in Italy, from which the day's notification goes out.
ALTER TABLE deck_settings ADD COLUMN notify_hour integer NOT NULL DEFAULT 10
  CHECK (notify_hour BETWEEN 8 AND 19);
