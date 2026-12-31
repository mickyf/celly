import { useState } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from '../i18n/config'
import { renderWithProviders } from '../test/renderWithProviders'
import { DrinkWindowFields } from './DrinkWindowFields'

function Harness({ vintage, from = null, years = null }: { vintage: number | null; from?: number | null; years?: number | null }) {
  const [value, setValue] = useState({ fromYears: from, windowYears: years })
  return (
    <>
      <DrinkWindowFields vintage={vintage} {...value} onChange={setValue} />
      <output>{JSON.stringify(value)}</output>
    </>
  )
}

const field = (name: RegExp) => screen.getByRole('textbox', { name })
const stored = () => JSON.parse(screen.getByRole('status').textContent ?? '')
const type = async (name: RegExp, text: string) => {
  const user = userEvent.setup()
  await user.clear(field(name))
  await user.type(field(name), text)
  await user.tab()
}

describe('DrinkWindowFields', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('shows the calendar years that follow from the vintage', () => {
    renderWithProviders(<Harness vintage={2020} from={3} years={6} />)
    expect(field(/start year/i)).toHaveValue('2023')
    expect(field(/end year/i)).toHaveValue('2029')
  })

  it('turns typed calendar years into relative years', async () => {
    renderWithProviders(<Harness vintage={2022} />)
    await type(/start year/i, '2025')
    await type(/end year/i, '2032')
    expect(stored()).toEqual({ fromYears: 3, windowYears: 7 })
  })

  it('keeps the end year when only the start year changes', async () => {
    renderWithProviders(<Harness vintage={2020} from={3} years={6} />)
    await type(/start year/i, '2025')
    expect(stored()).toEqual({ fromYears: 5, windowYears: 4 })
    expect(field(/end year/i)).toHaveValue('2029')
  })

  it('accepts the end year before the start year', async () => {
    renderWithProviders(<Harness vintage={2022} />)
    await type(/end year/i, '2032')
    expect(field(/end year/i)).toHaveValue('2032')
    expect(screen.getByText(/both values or neither/i)).toBeInTheDocument()
    await type(/start year/i, '2025')
    expect(stored()).toEqual({ fromYears: 3, windowYears: 7 })
  })

  it('takes relative years without a vintage, but no calendar years', async () => {
    renderWithProviders(<Harness vintage={null} />)
    expect(field(/start year/i)).toBeDisabled()
    await type(/ready after/i, '2')
    expect(stored()).toEqual({ fromYears: 2, windowYears: null })
  })
})
