-- How good a vintage was in a region, looked up on the web on request.
CREATE TABLE vintage_ratings (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  region TEXT NOT NULL,
  vintage INTEGER NOT NULL,
  -- NULL: looked up, but no reliable source found
  rating TEXT CHECK (rating IN ('good', 'average', 'difficult')),
  note TEXT NOT NULL DEFAULT '',
  source_url TEXT,
  source_title TEXT,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, region, vintage),
  -- No rating without a source.
  CHECK (rating IS NULL OR source_url IS NOT NULL)
);

ALTER TABLE vintage_ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own vintage ratings"
  ON vintage_ratings FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can insert their own vintage ratings"
  ON vintage_ratings FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update their own vintage ratings"
  ON vintage_ratings FOR UPDATE
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete their own vintage ratings"
  ON vintage_ratings FOR DELETE
  USING ((SELECT auth.uid()) = user_id);
