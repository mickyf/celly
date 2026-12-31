import { useState, type ReactNode } from 'react'
import { Group, NumberInput, Stack, Text } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { getDrinkWindow } from '../lib/drinkWindow'

interface DrinkWindowFieldsProps {
  vintage: number | null
  fromYears: number | null
  windowYears: number | null
  fromError?: ReactNode
  windowError?: ReactNode
  onChange: (value: { fromYears: number | null; windowYears: number | null }) => void
}

const toNumber = (value: number | string) => (value === '' ? null : Number(value))

/** Calendar year that is applied when the field is left, not on every keystroke ("2" -> "2025"). */
function YearInput({
  label,
  placeholder,
  value,
  disabled,
  error,
  onCommit,
}: {
  label: string
  placeholder: string
  value: number | null
  disabled: boolean
  error?: ReactNode
  onCommit: (year: number | null) => void
}) {
  const [draft, setDraft] = useState<number | string | null>(null)
  const commit = () => {
    if (draft === null) return
    onCommit(toNumber(draft))
    setDraft(null)
  }
  return (
    <NumberInput
      label={label}
      placeholder={placeholder}
      allowDecimal={false}
      allowNegative={false}
      value={draft ?? value ?? ''}
      disabled={disabled}
      error={error}
      onChange={setDraft}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit()
      }}
    />
  )
}

/**
 * The drinking window as years relative to the vintage, or as calendar years.
 * Only the relative values are stored; the calendar years are the same thing
 * seen through the vintage, so editing one side updates the other.
 */
export function DrinkWindowFields({
  vintage,
  fromYears,
  windowYears,
  fromError,
  windowError,
  onChange,
}: DrinkWindowFieldsProps) {
  const { t } = useTranslation('wines')
  const { start, end } = getDrinkWindow({
    vintage,
    drink_from_years: fromYears,
    drink_window_years: windowYears,
  })

  // An end year typed before the start year has nothing to be relative to yet.
  const [pendingEnd, setPendingEnd] = useState<number | null>(null)
  const shownEnd = end ?? (start === null ? pendingEnd : null)

  const commitStart = (year: number | null) => {
    if (vintage === null) return
    onChange({
      fromYears: year === null ? null : year - vintage,
      // Moving the start keeps the end where it is.
      windowYears: year !== null && shownEnd !== null ? shownEnd - year : windowYears,
    })
    if (year !== null) setPendingEnd(null)
  }

  const commitEnd = (year: number | null) => {
    if (start === null) {
      setPendingEnd(year)
      return
    }
    onChange({ fromYears, windowYears: year === null ? null : year - start })
  }

  return (
    <Stack gap="md">
      <Group grow align="flex-start">
        <NumberInput
          label={t('form.labels.drinkFromYears')}
          placeholder={t('form.placeholders.drinkFromYears')}
          min={0}
          allowDecimal={false}
          value={fromYears ?? ''}
          error={fromError}
          onChange={(value) => onChange({ fromYears: toNumber(value), windowYears })}
        />
        <NumberInput
          label={t('form.labels.drinkWindowYears')}
          placeholder={t('form.placeholders.drinkWindowYears')}
          min={0}
          allowDecimal={false}
          value={windowYears ?? ''}
          error={windowError}
          onChange={(value) => onChange({ fromYears, windowYears: toNumber(value) })}
        />
      </Group>

      <Group grow align="flex-start">
        <YearInput
          label={t('form.labels.startYear')}
          placeholder={t('form.placeholders.startYear')}
          value={start}
          disabled={vintage === null}
          error={pendingEnd !== null && start === null && t('form.validation.drinkWindowIncomplete')}
          onCommit={commitStart}
        />
        <YearInput
          label={t('form.labels.endYear')}
          placeholder={t('form.placeholders.endYear')}
          value={shownEnd}
          disabled={vintage === null}
          onCommit={commitEnd}
        />
      </Group>

      {vintage === null && (
        <Text size="sm" c="dimmed">
          {t('form.descriptions.drinkWindowNeedsVintage')}
        </Text>
      )}
    </Stack>
  )
}
