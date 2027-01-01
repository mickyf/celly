-- Wines put on the wish list in the chat; their explanation says which question they came from.
ALTER TABLE buying_ideas DROP CONSTRAINT buying_ideas_mode_check;
ALTER TABLE buying_ideas ADD CONSTRAINT buying_ideas_mode_check CHECK (mode IN ('refill', 'discover', 'chat'));
