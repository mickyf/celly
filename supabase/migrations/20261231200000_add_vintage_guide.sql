-- Checked vintage ratings for everybody: general knowledge without any user data.
-- Filled by migrations only. What is missing here, users can look up for
-- themselves (vintage_ratings).
CREATE TABLE vintage_guide (
  region TEXT NOT NULL,
  vintage INTEGER NOT NULL,
  -- NULL: researched, but no reliable source found
  rating TEXT CHECK (rating IN ('good', 'average', 'difficult')),
  -- Only where the sources judge red or white wines separately.
  rating_red TEXT CHECK (rating_red IN ('good', 'average', 'difficult')),
  rating_white TEXT CHECK (rating_white IN ('good', 'average', 'difficult')),
  note TEXT NOT NULL DEFAULT '',
  -- [{ "url", "title" }], best first
  sources JSONB NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(sources) = 'array'),
  -- Only first reports on the harvest so far.
  preliminary BOOLEAN NOT NULL DEFAULT false,
  checked_at DATE NOT NULL,
  PRIMARY KEY (region, vintage),
  -- No rating without a source.
  CHECK (rating IS NULL OR sources <> '[]')
);

ALTER TABLE vintage_guide ENABLE ROW LEVEL SECURITY;

-- Read-only: there is no policy for writing.
CREATE POLICY "Signed-in users can read the vintage guide"
  ON vintage_guide FOR SELECT
  TO authenticated
  USING (true);
