-- Wines the user put on the wish list without Claude.
ALTER TABLE buying_ideas DROP CONSTRAINT buying_ideas_mode_check;
ALTER TABLE buying_ideas ADD CONSTRAINT buying_ideas_mode_check
  CHECK (mode IN ('refill', 'discover', 'chat', 'manual'));
