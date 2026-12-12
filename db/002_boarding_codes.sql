BEGIN;

CREATE TABLE IF NOT EXISTS tally_pay.boarding_codes (
  ticket_id uuid PRIMARY KEY REFERENCES tally_pay.tickets(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE CHECK (code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$')
);

-- All drivers share one demo key, so the short-code miss limit is shared too.
CREATE TABLE IF NOT EXISTS tally_pay.boarding_code_guard (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  window_started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  misses integer NOT NULL DEFAULT 0 CHECK (misses >= 0)
);
INSERT INTO tally_pay.boarding_code_guard (singleton) VALUES (true) ON CONFLICT DO NOTHING;
REVOKE ALL ON tally_pay.boarding_codes, tally_pay.boarding_code_guard FROM PUBLIC;

COMMIT;
