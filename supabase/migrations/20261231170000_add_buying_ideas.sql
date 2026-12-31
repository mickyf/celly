-- Ideas what to buy: one row per idea, those of one request share request_id.
CREATE TABLE buying_ideas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id UUID NOT NULL,
  position SMALLINT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('refill', 'discover')),
  wine_types TEXT[] NOT NULL DEFAULT '{}',
  price_levels TEXT[] NOT NULL DEFAULT '{}',
  wine TEXT NOT NULL,
  explanation TEXT NOT NULL,
  -- { wineId, left, drunk, rating } if the idea is to buy a wine again
  known JSONB,
  -- interested: on the wish list; done: was on it; rejected: not for this user
  verdict TEXT CHECK (verdict IN ('interested', 'done', 'rejected')),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE buying_ideas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own buying ideas"
  ON buying_ideas FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can insert their own buying ideas"
  ON buying_ideas FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update their own buying ideas"
  ON buying_ideas FOR UPDATE
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete their own buying ideas"
  ON buying_ideas FOR DELETE
  USING ((SELECT auth.uid()) = user_id);

CREATE INDEX buying_ideas_user_id_created_at_idx ON buying_ideas (user_id, created_at DESC);

-- Where the answers were kept while the feature was tried out.
DELETE FROM user_settings WHERE key IN ('buying_ideas_refill', 'buying_ideas_discover');
