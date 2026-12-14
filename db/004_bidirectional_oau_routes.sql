BEGIN;

-- The former grouped rows remain available to existing tickets, not new checkouts.
UPDATE tally_pay.routes SET active = false
WHERE id IN ('oau-sub-dsa-ajose-faculty-of-agric', 'oau-hall-international-school-pg-college-ict');

INSERT INTO tally_pay.routes (id, origin, destination, fare_minor, currency, active, is_demo)
VALUES
  ('oau-sub-dsa', 'SUB', 'DSA', 10000, 'NGN', true, false),
  ('oau-sub-ajose', 'SUB', 'Ajose', 10000, 'NGN', true, false),
  ('oau-sub-faculty-of-agric', 'SUB', 'Faculty of Agric', 10000, 'NGN', true, false),
  ('oau-hall-international-school', 'Hall', 'Int’l School', 20000, 'NGN', true, false),
  ('oau-hall-pg-college', 'Hall', 'PG College', 20000, 'NGN', true, false),
  ('oau-hall-ict', 'Hall', 'ICT', 20000, 'NGN', true, false)
ON CONFLICT (id) DO NOTHING;

-- Only these confirmed pairs get a return leg. Use the same fare in both directions.
INSERT INTO tally_pay.routes (id, origin, destination, fare_minor, currency, active, is_demo)
SELECT id || '-return', destination, origin, fare_minor, currency, true, false
FROM tally_pay.routes
WHERE active AND id IN (
  'oau-sub-central-academics-area', 'oau-sub-market', 'oau-sub-dsa', 'oau-sub-ajose',
  'oau-sub-faculty-of-agric', 'oau-hall-international-school', 'oau-hall-pg-college',
  'oau-hall-ict', 'oau-sub-spider-building', 'oau-sub-ojaja', 'oau-hall-religious-grounds',
  'oau-market-tonkere-gate', 'oau-road-1-gate-religious-grounds', 'oau-sub-road-7-gate',
  'oau-road-1-gate-road-7-gate', 'oau-market-road-7-gate'
)
ON CONFLICT (id) DO NOTHING;

COMMIT;
