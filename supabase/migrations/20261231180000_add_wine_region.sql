-- Broad wine region such as "Piemont". On the wine, because wineries bottle wines
-- from several regions; the country stays on the winery.
ALTER TABLE wines ADD COLUMN region TEXT
  CHECK (region = btrim(region) AND char_length(region) BETWEEN 1 AND 60);
