import { useState } from 'react'
import {
  ActionIcon,
  Button,
  Chip,
  CloseButton,
  Collapse,
  Group,
  Indicator,
  Input,
  MultiSelect,
  Paper,
  Pill,
  RangeSlider,
  Select,
  SimpleGrid,
  Stack,
  TextInput,
} from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { IconAdjustmentsHorizontal, IconSearch, IconX } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { getWineTypeOptions } from '../constants/wineTypes'
import { useWineries } from '../hooks/useWineries'
import { knownRegions } from '../lib/regions'
import { countActiveWineFilters, DEFAULT_WINE_FILTERS } from '../lib/wineFilters'
import type { Database } from '../types/database'

type Wine = Database['public']['Tables']['wines']['Row']

export interface WineFilterValues {
  search: string
  winery: string | null
  regions: string[]
  grapes: string[]
  wineTypes: string[]
  bottleSizes: string[]
  vintageMin: number | null
  vintageMax: number | null
  priceMin: number | null
  priceMax: number | null
  drinkingWindow: 'all' | 'ready' | 'future' | 'past'
  dataCompleteness: 'all' | 'complete' | 'incomplete'
  wineState: 'all' | 'available' | 'drunken'
}

interface WineFiltersProps {
  wines: Wine[]
  filters: WineFilterValues
  onFiltersChange: (filters: WineFilterValues) => void
  activeFilterCount: number
}

/**
 * Search, wine type and (on wide screens) drinking window are always visible. The
 * rest is folded away; what is active in there shows as pills.
 */
export function WineFilters({ wines, filters, onFiltersChange, activeFilterCount }: WineFiltersProps) {
  const { t } = useTranslation(['wines', 'common'])
  const { data: wineries } = useWineries()
  const [opened, setOpened] = useState(false)
  // Mantine's "sm"; known on the first render, so the layout doesn't jump.
  const isWide = useMediaQuery('(min-width: 48em)', true, { getInitialValueInEffect: false })

  const change = (values: Partial<WineFilterValues>) => onFiltersChange({ ...filters, ...values })

  const regions = knownRegions(wines)
  const grapes = distinct(wines.flatMap((wine) => wine.grapes ?? []))
  const bottleSizes = distinct(wines.map((wine) => wine.bottle_size))
  const moreLabel = t('wines:filters.more')
  const moreCount = countActiveWineFilters({
    ...filters,
    search: '',
    wineTypes: [],
    ...(isWide && { drinkingWindow: 'all' }),
  })

  const pills: { key: string; label: string; onRemove: () => void }[] = []
  const addPill = (key: string, label: string, removed: Partial<WineFilterValues>) =>
    pills.push({ key, label, onRemove: () => change(removed) })

  if (filters.winery) {
    const name = wineries?.find((winery) => winery.id === filters.winery)?.name ?? filters.winery
    addPill('winery', `${t('wines:filters.winery')}: ${name}`, { winery: null })
  }
  for (const region of filters.regions) {
    addPill(`region-${region}`, region, {
      regions: filters.regions.filter((other) => other !== region),
    })
  }
  for (const grape of filters.grapes) {
    addPill(`grape-${grape}`, grape, { grapes: filters.grapes.filter((other) => other !== grape) })
  }
  for (const size of filters.bottleSizes) {
    addPill(`bottle-${size}`, size, {
      bottleSizes: filters.bottleSizes.filter((other) => other !== size),
    })
  }
  const vintage = describeRange(filters.vintageMin, filters.vintageMax)
  if (vintage) {
    addPill('vintage', `${t('wines:filters.vintageRange')}: ${vintage}`, {
      vintageMin: null,
      vintageMax: null,
    })
  }
  const price = describeRange(filters.priceMin, filters.priceMax, 'CHF ')
  if (price) {
    addPill('price', `${t('wines:filters.priceRange')}: ${price}`, { priceMin: null, priceMax: null })
  }
  if (!isWide && filters.drinkingWindow !== 'all') {
    addPill(
      'drinkingWindow',
      `${t('wines:filters.drinkingWindow')}: ${t(`wines:filters.drinkingWindowOptions.${filters.drinkingWindow}`)}`,
      { drinkingWindow: 'all' },
    )
  }
  if (filters.dataCompleteness !== 'all') {
    addPill(
      'dataCompleteness',
      `${t('wines:filters.dataCompleteness')}: ${t(`wines:filters.dataCompletenessOptions.${filters.dataCompleteness}`)}`,
      { dataCompleteness: 'all' },
    )
  }
  if (filters.wineState !== 'available') {
    addPill(
      'wineState',
      `${t('wines:filters.wineState')}: ${t(`wines:filters.wineStateOptions.${filters.wineState}`)}`,
      { wineState: 'available' },
    )
  }

  const drinkingWindow = (
    <Select
      // Beside the search there is no room for a label, so "all" has to say what it means.
      label={isWide ? undefined : t('wines:filters.drinkingWindow')}
      aria-label={t('wines:filters.drinkingWindow')}
      data={[
        {
          value: 'all',
          label: isWide
            ? t('wines:filters.anyDrinkingWindow')
            : t('wines:filters.drinkingWindowOptions.all'),
        },
        { value: 'ready', label: t('wines:filters.drinkingWindowOptions.ready') },
        { value: 'future', label: t('wines:filters.drinkingWindowOptions.future') },
        { value: 'past', label: t('wines:filters.drinkingWindowOptions.past') },
      ]}
      value={filters.drinkingWindow}
      onChange={(value) =>
        change({ drinkingWindow: (value as WineFilterValues['drinkingWindow']) || 'all' })
      }
      allowDeselect={false}
      w={isWide ? 230 : undefined}
    />
  )

  return (
    <Paper shadow="sm" p="md" radius="md" withBorder>
      <Stack gap="sm">
        <Group gap="sm">
          <TextInput
            placeholder={t('wines:filters.searchPlaceholder')}
            aria-label={t('wines:filters.activeChips.search')}
            leftSection={<IconSearch size={16} />}
            rightSection={
              filters.search && (
                <CloseButton
                  size="sm"
                  onClick={() => change({ search: '' })}
                  aria-label={t('wines:filters.clearSearch')}
                />
              )
            }
            value={filters.search}
            onChange={(event) => change({ search: event.currentTarget.value })}
            style={{ flex: '1 1 200px' }}
          />
          {isWide ? (
            <>
              {drinkingWindow}
              <Button
                variant={opened ? 'light' : 'default'}
                leftSection={<IconAdjustmentsHorizontal size={18} />}
                onClick={() => setOpened(!opened)}
                aria-expanded={opened}
              >
                {moreCount > 0 ? `${moreLabel} (${moreCount})` : moreLabel}
              </Button>
            </>
          ) : (
            <Indicator label={moreCount} size={16} disabled={moreCount === 0}>
              <ActionIcon
                variant={opened ? 'light' : 'default'}
                size="input-sm"
                onClick={() => setOpened(!opened)}
                aria-expanded={opened}
                aria-label={moreCount > 0 ? `${moreLabel} (${moreCount})` : moreLabel}
              >
                <IconAdjustmentsHorizontal size={18} />
              </ActionIcon>
            </Indicator>
          )}
        </Group>

        <Chip.Group
          multiple
          value={filters.wineTypes}
          onChange={(wineTypes) => change({ wineTypes })}
        >
          {/* One line to swipe on phones, so the wines stay in view. */}
          <Group
            role="group"
            aria-label={t('wines:filters.wineType')}
            gap="xs"
            wrap={isWide ? 'wrap' : 'nowrap'}
            style={isWide ? undefined : { overflowX: 'auto', scrollbarWidth: 'none' }}
          >
            {getWineTypeOptions(t).map(({ value, label }) => (
              <Chip key={value} value={value} size="sm" styles={{ root: { flexShrink: 0 } }}>
                {label}
              </Chip>
            ))}
          </Group>
        </Chip.Group>

        <Collapse expanded={opened}>
          <SimpleGrid type="container" cols={{ base: 1, '400px': 2, '600px': 3 }} spacing="lg" verticalSpacing="md" pt="xs">
            {!isWide && drinkingWindow}
            <Select
              label={t('wines:filters.winery')}
              placeholder={t('wines:filters.winerySelect')}
              data={(wineries ?? []).map(({ id, name }) => ({ value: id, label: name }))}
              value={filters.winery}
              onChange={(winery) => change({ winery })}
              searchable
              clearable
            />
            <MultiSelect
              label={t('wines:form.labels.region')}
              placeholder={filters.regions.length > 0 ? undefined : t('wines:filters.regionSelect')}
              data={[...new Set([...regions, ...filters.regions])]}
              value={filters.regions}
              onChange={(value) => change({ regions: value })}
              searchable
              clearable
            />
            <MultiSelect
              label={t('wines:filters.grapeVarieties')}
              placeholder={filters.grapes.length > 0 ? undefined : t('wines:filters.grapeSelect')}
              data={grapes}
              value={filters.grapes}
              onChange={(value) => change({ grapes: value })}
              searchable
              clearable
            />
            <MultiSelect
              label={t('wines:filters.bottleSize')}
              placeholder={
                filters.bottleSizes.length > 0 ? undefined : t('wines:filters.bottleSizeSelect')
              }
              data={bottleSizes}
              value={filters.bottleSizes}
              onChange={(value) => change({ bottleSizes: value })}
              clearable
            />
            <RangeFilter
              label={t('wines:filters.vintageRange')}
              values={wines.map((wine) => wine.vintage)}
              min={filters.vintageMin}
              max={filters.vintageMax}
              onChange={(vintageMin, vintageMax) => change({ vintageMin, vintageMax })}
            />
            <RangeFilter
              label={t('wines:filters.priceRange')}
              prefix="CHF "
              values={wines.map((wine) => wine.price)}
              min={filters.priceMin}
              max={filters.priceMax}
              onChange={(priceMin, priceMax) => change({ priceMin, priceMax })}
            />
            <Select
              label={t('wines:filters.wineState')}
              data={[
                { value: 'available', label: t('wines:filters.wineStateOptions.available') },
                { value: 'drunken', label: t('wines:filters.wineStateOptions.drunken') },
                { value: 'all', label: t('wines:filters.wineStateOptions.all') },
              ]}
              value={filters.wineState}
              onChange={(value) =>
                change({ wineState: (value as WineFilterValues['wineState']) || 'available' })
              }
              allowDeselect={false}
            />
            <Select
              label={t('wines:filters.dataCompleteness')}
              data={[
                { value: 'all', label: t('wines:filters.dataCompletenessOptions.all') },
                { value: 'complete', label: t('wines:filters.dataCompletenessOptions.complete') },
                { value: 'incomplete', label: t('wines:filters.dataCompletenessOptions.incomplete') },
              ]}
              value={filters.dataCompleteness}
              onChange={(value) =>
                change({ dataCompleteness: (value as WineFilterValues['dataCompleteness']) || 'all' })
              }
              allowDeselect={false}
            />
          </SimpleGrid>
        </Collapse>

        {activeFilterCount > 0 && (
          <Group gap="xs">
            {pills.map((pill) => (
              <Pill
                key={pill.key}
                withRemoveButton
                onRemove={pill.onRemove}
                bg="grape.1"
                c="grape.9"
                removeButtonProps={{
                  'aria-label': t('common:buttons.removeFilter'),
                  'aria-hidden': false,
                  tabIndex: 0,
                }}
              >
                {pill.label}
              </Pill>
            ))}
            <Button
              variant="subtle"
              size="compact-xs"
              leftSection={<IconX size={14} />}
              onClick={() => onFiltersChange(DEFAULT_WINE_FILTERS)}
            >
              {t('common:buttons.clearAll')}
            </Button>
          </Group>
        )}
      </Stack>
    </Paper>
  )
}

function distinct(values: (string | null)[]): string[] {
  return [...new Set(values.filter((value): value is string => !!value))].sort()
}

function describeRange(min: number | null, max: number | null, prefix = ''): string | null {
  if (min !== null && max !== null) return `${prefix}${min}–${max}`
  if (min !== null) return `≥ ${prefix}${min}`
  if (max !== null) return `≤ ${prefix}${max}`
  return null
}

interface RangeFilterProps {
  label: string
  prefix?: string
  /** What the wines have; sets the ends of the slider. */
  values: (number | null)[]
  min: number | null
  max: number | null
  /** `null` stands for the end of the slider, i.e. no limit. */
  onChange: (min: number | null, max: number | null) => void
}

function RangeFilter({ label, prefix = '', values, min, max, onChange }: RangeFilterProps) {
  const known = values.filter((value): value is number => value !== null)
  // Whole numbers, or the steps of 1 would never reach an end like 180.50.
  const lowest = Math.floor(Math.min(...known))
  const highest = Math.ceil(Math.max(...known))
  if (known.length === 0 || lowest === highest) return null

  return (
    <Input.Wrapper label={label} labelElement="div">
      <RangeSlider
        aria-label={label}
        min={Math.min(lowest, min ?? lowest)}
        max={Math.max(highest, max ?? highest)}
        step={1}
        value={[min ?? lowest, max ?? highest]}
        onChange={([from, to]) => onChange(from === lowest ? null : from, to === highest ? null : to)}
        label={(value) => `${prefix}${value}`}
        marks={[lowest, highest].map((value) => ({ value, label: `${prefix}${value}` }))}
        // The labels are centred below the ends and would stick out.
        mx="md"
        mt="xs"
        mb="lg"
      />
    </Input.Wrapper>
  )
}
