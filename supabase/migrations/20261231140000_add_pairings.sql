-- Food pairings, so the history is the same on every device and can be rated.
CREATE TABLE pairings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  menu TEXT NOT NULL,
  -- The wines that were offered; together with the filters they identify a question.
  wine_ids UUID[] NOT NULL DEFAULT '{}',
  wine_types TEXT[] NOT NULL DEFAULT '{}',
  price_level TEXT CHECK (price_level IN ('everyday', 'elevated', 'special')),
  language TEXT NOT NULL,
  recommendations JSONB NOT NULL DEFAULT '[]',
  purchase_suggestions JSONB NOT NULL DEFAULT '[]',
  -- { [wineId]: { fits, note, ratedAt } }
  ratings JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE pairings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own pairings"
  ON pairings FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own pairings"
  ON pairings FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own pairings"
  ON pairings FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own pairings"
  ON pairings FOR DELETE
  USING (auth.uid() = user_id);

CREATE INDEX pairings_user_id_created_at_idx ON pairings (user_id, created_at DESC);
