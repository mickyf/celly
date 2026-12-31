// Turns researched vintage ratings into a migration, see docs/VINTAGE_GUIDE.md.
// Usage: node scripts/vintage-guide-migration.js <workflow output or list.json> <migration.sql>
import { readFileSync, writeFileSync } from 'node:fs'

const [input, output] = process.argv.slice(2)
const RATINGS = ['excellent', 'good', 'average', 'difficult']
const MAX_SOURCES = 3

const raw = JSON.parse(readFileSync(input, 'utf8'))
const result = typeof raw.result === 'string' ? JSON.parse(raw.result) : (raw.result ?? raw)
if (result.missing?.length) throw new Error(`Not researched: ${JSON.stringify(result.missing)}`)
const entries = Array.isArray(result) ? result : result.results.flatMap((group) => group.checked.entries)

const text = (value) => `'${value.replaceAll("'", "''")}'`
const rating = (value) => {
  if (value === null) return 'NULL'
  if (!RATINGS.includes(value)) throw new Error(`Unknown rating: ${value}`)
  return text(value)
}
const today = new Date().toISOString().slice(0, 10)
const seen = new Set()

const rows = entries
  .toSorted((a, b) => a.region.localeCompare(b.region, 'de') || a.vintage - b.vintage)
  .map((entry) => {
    const key = `${entry.region} ${entry.vintage}`
    if (seen.has(key)) throw new Error(`Twice in the list: ${key}`)
    seen.add(key)
    if (!Number.isInteger(entry.vintage)) throw new Error(`No year: ${key}`)
    if (entry.note.includes('ß')) throw new Error(`ß in the note: ${key}`)
    const rated = entry.rating !== null
    const sources = rated
      ? entry.sources
          .filter(({ url }) => url.startsWith('https://'))
          .slice(0, MAX_SOURCES)
          .map(({ url, title }) => ({ url, title }))
      : []
    if (rated && sources.length === 0) throw new Error(`Rating without a source: ${key}`)
    return `  (${[
      text(entry.region),
      entry.vintage,
      rating(entry.rating),
      rating(rated ? entry.red : null),
      rating(rated ? entry.white : null),
      text(rated ? entry.note.trim() : ''),
      text(JSON.stringify(sources)),
      rated && entry.preliminary,
      text(today),
    ].join(', ')})`
  })

const columns = ['rating', 'rating_red', 'rating_white', 'note', 'sources', 'preliminary', 'checked_at']
writeFileSync(
  output,
  `-- Researched on the web and checked at the sources, see docs/VINTAGE_GUIDE.md.
INSERT INTO vintage_guide (region, vintage, ${columns.join(', ')}) VALUES
${rows.join(',\n')}
ON CONFLICT (region, vintage) DO UPDATE SET
${columns.map((column) => `  ${column} = excluded.${column}`).join(',\n')};
`,
)
console.log(`${rows.length} ratings written to ${output}`)
