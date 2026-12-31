import { Fragment } from 'react'
import { UnstyledButton } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { getVintageRatingLabel, VINTAGE_RATING_LOOKS } from '../constants/vintageRatings'
import { getCountryByCode } from '../constants/countries'
import type { VintageCell, VintageCountry, VintageRow } from '../lib/vintageGrid'
import classes from './VintageGrid.module.css'

interface VintageGridProps {
  years: number[]
  hasOlder: boolean
  countries: VintageCountry[]
  onSelect: (row: VintageRow, cell: VintageCell) => void
}

/** Most bottles are from recent years, which would be out of view on phones. */
function scrollToNewest(element: HTMLDivElement | null) {
  if (element) element.scrollLeft = element.scrollWidth
}

/** A vintage chart with the own bottles in it: strong colours are own, pale ones not. */
export function VintageGrid({ years, hasOlder, countries, onSelect }: VintageGridProps) {
  const { t } = useTranslation(['wines', 'common'])
  const older = t('wines:vintageChart.older', { year: years[0] })
  const countryName = (code: string | null) => {
    const country = code && getCountryByCode(code, t)
    return country ? `${country.flag} ${country.name}` : t('wines:vintageChart.noCountry')
  }
  const columns = [...(hasOlder ? [older] : []), ...years.map(String)]

  return (
    // Focusable, so that it can be scrolled with the keyboard.
    <div
      ref={scrollToNewest}
      className={classes.scroll}
      tabIndex={0}
      role="region"
      aria-label={t('wines:vintageChart.title')}
    >
      <table className={classes.table}>
        <thead>
          <tr>
            <th scope="col" className={classes.region}>
              {t('wines:form.labels.region')}
            </th>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {countries.map((group) => (
            <Fragment key={group.country}>
              <tr>
                <th scope="rowgroup" colSpan={columns.length + 1} className={classes.country}>
                  <span className={classes.countryName}>
                    {countryName(group.country)}{' '}
                    <small>{t('common:counts.bottles', { count: group.bottles })}</small>
                  </span>
                </th>
              </tr>
              {group.rows.map((row) => (
                <tr key={row.region}>
                  <th scope="row" className={classes.region}>
                    {row.region}
                  </th>
                  {row.cells.slice(hasOlder ? 0 : 1).map((cell, i) => (
                    <td key={columns[i]}>
                      <Cell
                        cell={cell}
                        label={`${row.region} ${columns[i]}`}
                        onClick={() => onSelect(row, cell)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Cell({ cell, label, onClick }: { cell: VintageCell; label: string; onClick: () => void }) {
  const { t } = useTranslation(['wines', 'common'])
  const { bottles, rating, mixed } = cell
  if (bottles === 0 && !rating) return null
  const look = rating && VINTAGE_RATING_LOOKS[rating]
  const description = [
    label,
    rating
      ? getVintageRatingLabel(t, rating)
      : t(mixed ? 'wines:vintageChart.mixed' : 'wines:vintageChart.unknown'),
    t('common:counts.bottles', { count: bottles }),
  ].join(', ')
  return (
    <UnstyledButton
      className={classes.cell}
      data-own={bottles > 0 || undefined}
      data-unknown={(!rating && !mixed) || undefined}
      data-mixed={mixed || undefined}
      style={
        look
          ? bottles > 0
            ? { background: look.fill, color: look.text }
            : { background: look.pale, color: 'var(--mantine-color-dimmed)' }
          : undefined
      }
      title={description}
      aria-label={description}
      onClick={onClick}
    >
      {look && <span className={classes.sign}>{look.sign}</span>}
      {bottles > 0 && bottles}
    </UnstyledButton>
  )
}
