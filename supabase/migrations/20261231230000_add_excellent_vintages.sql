-- "good" used to cover everything above average; the really great years of a
-- region get a level of their own.
ALTER TABLE vintage_guide
  DROP CONSTRAINT vintage_guide_rating_check,
  DROP CONSTRAINT vintage_guide_rating_red_check,
  DROP CONSTRAINT vintage_guide_rating_white_check,
  ADD CONSTRAINT vintage_guide_rating_check
    CHECK (rating IN ('excellent', 'good', 'average', 'difficult')),
  ADD CONSTRAINT vintage_guide_rating_red_check
    CHECK (rating_red IN ('excellent', 'good', 'average', 'difficult')),
  ADD CONSTRAINT vintage_guide_rating_white_check
    CHECK (rating_white IN ('excellent', 'good', 'average', 'difficult'));

ALTER TABLE vintage_ratings
  DROP CONSTRAINT vintage_ratings_rating_check,
  ADD CONSTRAINT vintage_ratings_rating_check
    CHECK (rating IN ('excellent', 'good', 'average', 'difficult'));
