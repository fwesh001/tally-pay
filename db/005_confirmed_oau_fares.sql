BEGIN;

-- Sam confirmed these 22 directions. Do not infer reverse routes.
-- Fares are in kobo. Existing route IDs and ticket/payment records are untouched.
INSERT INTO tally_pay.routes (id, origin, destination, fare_minor, currency, active, is_demo)
VALUES
  ('oau-hall-market', 'Hall', 'Market', 10000, 'NGN', true, false),
  ('oau-hall-sub', 'Hall', 'SUB', 10000, 'NGN', true, false),
  ('oau-ict-market', 'ICT', 'Market', 30000, 'NGN', true, false),
  ('oau-ict-road-7-gate', 'ICT', 'Road 7 Gate', 20000, 'NGN', true, false),
  ('oau-ict-sub', 'ICT', 'SUB', 10000, 'NGN', true, false),
  ('oau-international-school-ict', 'Int’l School', 'ICT', 10000, 'NGN', true, false),
  ('oau-international-school-road-7-gate', 'Int’l School', 'Road 7 Gate', 20000, 'NGN', true, false),
  ('oau-international-school-sub', 'Int’l School', 'SUB', 20000, 'NGN', true, false),
  ('oau-market-hall', 'Market', 'Hall', 10000, 'NGN', true, false),
  ('oau-market-ict', 'Market', 'ICT', 30000, 'NGN', true, false),
  ('oau-market-road-1-gate', 'Market', 'Road 1 Gate', 30000, 'NGN', true, false),
  ('oau-ojaja-hall', 'Ojaja', 'Hall', 20000, 'NGN', true, false),
  ('oau-pg-college-market', 'PG College', 'Market', 30000, 'NGN', true, false),
  ('oau-pg-college-road-7-gate', 'PG College', 'Road 7 Gate', 20000, 'NGN', true, false),
  ('oau-pg-college-sub', 'PG College', 'SUB', 10000, 'NGN', true, false),
  ('oau-religious-grounds-market', 'Religious Grounds', 'Market', 20000, 'NGN', true, false),
  ('oau-religious-grounds-ojaja', 'Religious Grounds', 'Ojaja', 20000, 'NGN', true, false),
  ('oau-road-1-gate-market', 'Road 1 Gate', 'Market', 30000, 'NGN', true, false),
  ('oau-road-1-gate-sub', 'Road 1 Gate', 'SUB', 20000, 'NGN', true, false),
  ('oau-road-7-gate-ict', 'Road 7 Gate', 'ICT', 20000, 'NGN', true, false),
  ('oau-road-7-gate-international-school', 'Road 7 Gate', 'Int’l School', 20000, 'NGN', true, false),
  ('oau-sub-road-1-gate', 'SUB', 'Road 1 Gate', 20000, 'NGN', true, false)
ON CONFLICT (id) DO NOTHING;

COMMIT;
