BEGIN;

-- One-way fare list supplied for the Builders Jam demo.
-- Slash-separated destinations remain grouped until individual stops are confirmed.
INSERT INTO tally_pay.routes (id, origin, destination, fare_minor, currency, active, is_demo)
VALUES
  ('oau-sub-central-academics-area', 'SUB', 'Central Academics Area', 10000, 'NGN', true, false),
  ('oau-sub-market', 'SUB', 'Market', 10000, 'NGN', true, false),
  ('oau-sub-dsa-ajose-faculty-of-agric', 'SUB', 'DSA / Ajose / Faculty of Agric', 10000, 'NGN', true, false),
  ('oau-hall-international-school-pg-college-ict', 'Hall', 'Int’l School / PG College / ICT', 20000, 'NGN', true, false),
  ('oau-sub-spider-building', 'SUB', 'Spider Building', 20000, 'NGN', true, false),
  ('oau-sub-ojaja', 'SUB', 'Ojaja', 20000, 'NGN', true, false),
  ('oau-hall-religious-grounds', 'Hall', 'Religious Grounds', 30000, 'NGN', true, false),
  ('oau-market-tonkere-gate', 'Market', 'Tonkere Gate', 30000, 'NGN', true, false),
  ('oau-road-1-gate-religious-grounds', 'Road 1 Gate', 'Religious Grounds', 30000, 'NGN', true, false),
  ('oau-sub-road-7-gate', 'SUB', 'Road 7 Gate', 30000, 'NGN', true, false),
  ('oau-road-1-gate-road-7-gate', 'Road 1 Gate', 'Road 7 Gate', 40000, 'NGN', true, false),
  ('oau-market-road-7-gate', 'Market', 'Road 7 Gate', 40000, 'NGN', true, false)
ON CONFLICT (id) DO NOTHING;

-- Hide the sample from fresh checkouts. Keep the row for existing payments and passes.
UPDATE tally_pay.routes SET active = false WHERE id = 'demo-shuttle';

COMMIT;
