import { beforeEach, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const { add, remove } = vi.hoisted(() => ({ add: vi.fn(), remove: vi.fn() }))
vi.mock('../hooks/useWineLocations', () => ({
  useAddSlots: () => ({ mutate: add }),
  useDeleteSlots: () => ({ mutate: remove }),
}))

import i18n from '../i18n/config'
import { renderWithProviders } from '../test/renderWithProviders'
import { EditShelfModal } from './EditShelfModal'

// Shelf 1 has 2 rows and 3 columns; the last row holds a bottle in its first column.
const slots = [1, 2].flatMap((row) =>
  [1, 2, 3].map((column) => ({
    id: `${row}-${column}`,
    shelf: 1,
    row,
    column,
    wine_id: row === 2 && column === 1 ? 'w1' : null,
  })),
)
const otherShelf = { id: 'other', shelf: 2, row: 9, column: 9, wine_id: null }

beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  renderWithProviders(
    <EditShelfModal cellarId="c1" shelf={1} slots={[...slots, otherShelf] as never} onClose={vi.fn()} />,
  )
})

it('adds a full row or column', async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Rows: Add' }))
  expect(add).toHaveBeenLastCalledWith({
    cellarId: 'c1',
    shelf: 1,
    coords: [1, 2, 3].map((column) => ({ row: 3, column })),
  })
  await userEvent.click(screen.getByRole('button', { name: 'Columns: Add' }))
  expect(add).toHaveBeenLastCalledWith({
    cellarId: 'c1',
    shelf: 1,
    coords: [1, 2].map((row) => ({ row, column: 4 })),
  })
})

it('removes the last column of this shelf, but no row with bottles', async () => {
  expect(screen.getByRole('button', { name: 'Rows: Delete' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Columns: Delete' }))
  expect(remove).toHaveBeenCalledWith({ slotIds: ['1-3', '2-3'], cellarId: 'c1' })
})
