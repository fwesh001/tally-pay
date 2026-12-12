BEGIN;
CREATE SCHEMA IF NOT EXISTS tally_pay;
REVOKE ALL ON SCHEMA tally_pay FROM PUBLIC;

CREATE TABLE IF NOT EXISTS tally_pay.routes (
  id text PRIMARY KEY,
  origin text NOT NULL,
  destination text NOT NULL,
  fare_minor integer NOT NULL CHECK (fare_minor > 0),
  currency text NOT NULL CHECK (currency = 'NGN'),
  active boolean NOT NULL DEFAULT true,
  is_demo boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS tally_pay.payment_attempts (
  reference text PRIMARY KEY,
  buyer_hash char(64) NOT NULL,
  route_id text NOT NULL REFERENCES tally_pay.routes(id),
  fare_minor integer NOT NULL CHECK (fare_minor > 0),
  currency text NOT NULL CHECK (currency = 'NGN'),
  provider_mode text NOT NULL CHECK (provider_mode = 'test'),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'failed', 'verified')),
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  CHECK ((status = 'verified') = (verified_at IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS tally_pay.tickets (
  id uuid PRIMARY KEY,
  payment_reference text NOT NULL UNIQUE REFERENCES tally_pay.payment_attempts(reference),
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  redeemed_at timestamptz,
  CHECK (expires_at > issued_at),
  CHECK (redeemed_at IS NULL OR (redeemed_at >= issued_at AND redeemed_at < expires_at))
);

-- Illustrative, not presented as a current OAU fare.
INSERT INTO tally_pay.routes (id, origin, destination, fare_minor, currency)
VALUES ('demo-shuttle', 'Demo Stop A', 'Demo Stop B', 20000, 'NGN')
ON CONFLICT (id) DO NOTHING;

COMMIT;
