import { describe, expect, it } from 'vitest'
import { confirmedVintage, parseAging, toDrinkingWindow } from './aging.ts'

describe('parseAging', () => {
  it('accepts whole, plausible years', () => {
    expect(parseAging({ drinkFromYears: 0, drinkWindowYears: 5 })).toEqual({
      drinkFromYears: 0,
      drinkWindowYears: 5,
    })
  })

  it.each([
    undefined,
    null,
    { drinkFromYears: 3 },
    { drinkFromYears: -1, drinkWindowYears: 5 },
    { drinkFromYears: 3, drinkWindowYears: 0 },
    { drinkFromYears: 2025, drinkWindowYears: 5 },
    { drinkFromYears: 2.5, drinkWindowYears: 5 },
    { drinkFromYears: '3', drinkWindowYears: 5 },
  ])('rejects %j', (raw) => {
    expect(parseAging(raw)).toBeNull()
  })
})

describe('confirmedVintage', () => {
  it('keeps the vintage the wine already has', () => {
    expect(confirmedVintage(2015, 'Barolo', 2018)).toBe(2018)
  })

  it('accepts a vintage the user typed', () => {
    expect(confirmedVintage(2015, 'Château Margaux 2015', null)).toBe(2015)
  })

  it('rejects a vintage the model made up', () => {
    expect(confirmedVintage(2015, 'Château Margaux', null)).toBeNull()
    expect(confirmedVintage(2015, 'Cuvée 120155', undefined)).toBeNull()
    expect(confirmedVintage('2015', 'Château Margaux 2015', null)).toBeNull()
  })
})

it('derives absolute years for older app versions', () => {
  expect(toDrinkingWindow({ drinkFromYears: 3, drinkWindowYears: 7 }, 2023)).toEqual({ start: 2026, end: 2033 })
})
