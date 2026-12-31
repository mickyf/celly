-- Several price levels can be selected for a pairing, like the wine types.
ALTER TABLE pairings
  ADD COLUMN price_levels TEXT[] NOT NULL DEFAULT '{}'
  CHECK (price_levels <@ ARRAY['everyday', 'elevated', 'special']);

UPDATE pairings SET price_levels = ARRAY[price_level] WHERE price_level IS NOT NULL;

ALTER TABLE pairings DROP COLUMN price_level;
