# Updating the vintage guide

`vintage_guide` holds the checked vintage ratings shown in the app. Update it about once a year, best in late autumn: by then critics have tasted the previous vintage, and the new harvest is in.

In Claude Code, "Aktualisiere die Jahrgänge nach docs/VINTAGE_GUIDE.md" is enough.

## 1. Find out what to research

```bash
npx supabase db query --remote --read-only -o json "
  WITH years AS (SELECT generate_series(2015, extract(year FROM now())::int) AS vintage),
  wanted AS (
    SELECT region, vintage FROM (SELECT region FROM vintage_guide UNION SELECT region FROM wines) r, years
    UNION SELECT region, vintage FROM wines
  )
  SELECT w.region, array_agg(w.vintage ORDER BY w.vintage) AS vintages
  FROM wanted w LEFT JOIN vintage_guide g USING (region, vintage)
  WHERE w.region IS NOT NULL AND w.vintage IS NOT NULL
    AND (g.region IS NULL OR g.rating IS NULL OR g.preliminary)
  GROUP BY 1 ORDER BY 1"
```

This returns the new vintage, everything still marked as preliminary, gaps, and regions that were added since. All other ratings are settled and stay as they are.

## 2. Research and check

Run the workflow `vintage-guide` (`.claude/workflows/vintage-guide.js`) with two to four regions per group:

```json
{ "groups": [[{ "region": "Piemont", "where": "Piedmont, Italy", "vintages": [2025, 2026] }]] }
```

`where` says what is meant by the region. Worth repeating: Venetien "mainly Valpolicella/Amarone and Soave", Kampanien "mainly Taurasi/Aglianico", Penedès "mainly Cava and other sparkling wine", Madrid "Vinos de Madrid DO, mainly Gredos Garnacha", Douro "dry wines, and Port as a second hint", New York "Finger Lakes and Long Island", Elgin "cool-climate district in South Africa", Chile "the whole country".

One agent per group researches, a second one opens the sources and tries to refute the ratings. The first run (December 2026, 303 ratings, 18 agents) took 13 minutes and about 3.2 million tokens of the subscription; an update is much smaller.

## 3. Review

Show the list to the user before anything is stored: a grid of regions and years, the changes compared with the current guide, the gaps, and the remarks of the checking agents.

## 4. Store

```bash
npx supabase migration new fill_vintage_guide
node scripts/vintage-guide-migration.js <output file of the workflow> supabase/migrations/<new file>.sql
```

The script stops at duplicates and at ratings without a source. The migration replaces existing entries and leaves all others alone. Apply it as usual, after the user agreed.

## What we learned

- **Good sources:** the vintage charts of Wine Spectator, Wine Scholar Guild, Systembolaget and Jancis Robinson, and the regional reports of Vinous, James Suckling and Decanter. For Switzerland there are hardly any critics: cantonal harvest reports, Vinum and newspapers.
- **Growers' associations and producers** praise nearly every vintage, and forecasts from before the harvest are no source.
- **First reports are too kind:** 21 of 27 regions were "good" for 2025 at the end of 2026. That is why preliminary ratings are marked and researched again.
- **Thin sources:** Aargau, Zürich, Elgin, Madrid and Penedès. Chile is one region because its valleys are hardly ever judged separately.
