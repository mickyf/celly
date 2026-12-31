import { describe, expect, it } from 'vitest'
import type { Tables } from '../types/database'
import { getDrinkWindow, toNewVintage } from './drinkWindow'

describe('getDrinkWindow', () => {
  it.each([
    [2020, { start: 2023, end: 2029 }],
    [2022, { start: 2025, end: 2031 }],
  ])('moves the window with the vintage %i', (vintage, expected) => {
    expect(getDrinkWindow({ vintage, drink_from_years: 3, drink_window_years: 6 })).toEqual(expected)
  })

  it('has no window without a vintage', () => {
    expect(getDrinkWindow({ vintage: null, drink_from_years: 3, drink_window_years: 6 })).toEqual({
      start: null,
      end: null,
    })
  })
})

it('copies a wine for a new vintage without vintage, quantity, price and photo', () => {
  const wine = { id: 'w', name: 'X', vintage: 2020, quantity: 3, price: 20, photo_url: 'p', drink_from_years: 3, region: 'Wallis' }
  const copy = toNewVintage(wine as Tables<'wines'>)
  expect(copy).toMatchObject({ name: 'X', drink_from_years: 3, region: 'Wallis' })
  for (const key of ['id', 'vintage', 'quantity', 'price', 'photo_url']) expect(copy).not.toHaveProperty(key)
})
