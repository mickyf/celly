-- Where a price found on the web came from: { url, title, note, originalPrice,
-- originalCurrency, verified, searchedAt }. NULL means the user entered the price
-- or it came from an order document.
ALTER TABLE wines ADD COLUMN price_source JSONB;

-- A source only vouches for the price it was stored with.
CREATE FUNCTION clear_stale_price_source()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.price IS DISTINCT FROM OLD.price
     AND NEW.price_source IS NOT DISTINCT FROM OLD.price_source THEN
    NEW.price_source := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER clear_stale_price_source_trigger
  BEFORE UPDATE ON wines
  FOR EACH ROW
  EXECUTE FUNCTION clear_stale_price_source();
