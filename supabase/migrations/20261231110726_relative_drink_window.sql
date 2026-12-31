-- Store the drinking window relative to the vintage.
--
--   drink_from_years    years after the vintage until the wine is ready
--   drink_window_years  how many years it then stays at its best
--
-- drink_window_start / drink_window_end stay as columns, because filters, dashboard
-- and pairing read them, but a trigger now derives them from the vintage. A wine
-- without a vintage therefore has no window, whatever its relative values say.

ALTER TABLE wines
  ADD COLUMN drink_from_years INTEGER CHECK (drink_from_years >= 0),
  ADD COLUMN drink_window_years INTEGER CHECK (drink_window_years >= 0);

-- Backfill without touching updated_at. Existing windows keep their exact years.
ALTER TABLE wines DISABLE TRIGGER USER;

UPDATE wines
SET drink_from_years = drink_window_start - vintage,
    drink_window_years = drink_window_end - drink_window_start
WHERE drink_window_start >= vintage
  AND drink_window_end >= drink_window_start;

-- Windows of wines without a vintage were guesses; there is nothing to derive them from.
UPDATE wines
SET drink_window_start = NULL,
    drink_window_end = NULL
WHERE vintage IS NULL
  AND (drink_window_start IS NOT NULL OR drink_window_end IS NOT NULL);

ALTER TABLE wines ENABLE TRIGGER USER;

CREATE FUNCTION derive_drink_window()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  sets_years_only BOOLEAN;
BEGIN
  -- App versions from before this migration (e.g. an installed PWA that has not
  -- updated yet) only send absolute years. Translate those once.
  IF TG_OP = 'INSERT' THEN
    sets_years_only := NEW.drink_from_years IS NULL
      AND NEW.drink_window_years IS NULL
      AND NEW.drink_window_start IS NOT NULL
      AND NEW.drink_window_end IS NOT NULL;
  ELSE
    sets_years_only := (NEW.drink_from_years, NEW.drink_window_years)
        IS NOT DISTINCT FROM (OLD.drink_from_years, OLD.drink_window_years)
      AND (NEW.drink_window_start, NEW.drink_window_end)
        IS DISTINCT FROM (OLD.drink_window_start, OLD.drink_window_end);
  END IF;

  IF sets_years_only AND NEW.vintage IS NOT NULL THEN
    IF NEW.drink_window_start IS NULL OR NEW.drink_window_end IS NULL THEN
      NEW.drink_from_years := NULL;
      NEW.drink_window_years := NULL;
    ELSE
      NEW.drink_from_years := GREATEST(NEW.drink_window_start - NEW.vintage, 0);
      NEW.drink_window_years :=
        GREATEST(NEW.drink_window_end - NEW.vintage - NEW.drink_from_years, 0);
    END IF;
  END IF;

  -- NULL as soon as one of the three inputs is missing.
  NEW.drink_window_start := NEW.vintage + NEW.drink_from_years + 0 * NEW.drink_window_years;
  NEW.drink_window_end := NEW.vintage + NEW.drink_from_years + NEW.drink_window_years;
  RETURN NEW;
END;
$$;

CREATE TRIGGER derive_drink_window_trigger
  BEFORE INSERT OR UPDATE ON wines
  FOR EACH ROW
  EXECUTE FUNCTION derive_drink_window();
