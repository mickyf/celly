-- How many bottles the user needs for the evening; 4 stands for four or more.
ALTER TABLE pairings
  ADD COLUMN bottles INTEGER NOT NULL DEFAULT 1 CHECK (bottles BETWEEN 1 AND 4);
