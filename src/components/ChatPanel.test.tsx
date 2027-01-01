import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { AppShell } from '@mantine/core'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { createTestQueryClient } from '../test/renderHookWithProviders'
import { renderWithProviders } from '../test/renderWithProviders'
import { getSupabaseMock, makeQueryBuilder } from '../test/supabaseMock'

vi.mock('../lib/supabase', async () => {
  const { getSupabaseMock } = await import('../test/supabaseMock')
  return { supabase: getSupabaseMock().supabase }
})
vi.mock('../lib/reportError', () => ({ reportError: vi.fn() }))

import { ChatPanel } from './ChatPanel'

const mock = getSupabaseMock()
const answer = (...events: unknown[]) => ({
  data: new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')),
  error: null,
})

const renderPanel = () =>
  renderWithProviders(
    <QueryClientProvider client={createTestQueryClient()}>
      <AppShell>
        <ChatPanel opened onClose={() => {}} />
      </AppShell>
    </QueryClientProvider>,
  )

const ask = async (question: string) => {
  await userEvent.type(await screen.findByRole('textbox'), `${question}{Enter}`)
}

describe('ChatPanel', () => {
  beforeEach(() => {
    mock.functionsInvoke.mockReset()
    mock.setTable('wines', makeQueryBuilder({ data: [{ id: '1a2b3c4d-1' }], error: null }))
  })

  it('shows the answer, links wines of the cellar and nothing else', async () => {
    mock.functionsInvoke.mockResolvedValue(
      answer(
        { type: 'search', query: 'Gialdi' },
        { type: 'text', text: 'Der [Sassi Grossi](wine:1a2b3c4d), [hier](https://evil.ch) ![x](https://evil.ch/p.png)' },
        { type: 'done', sources: [{ url: 'https://gialdi.ch', title: 'Gialdi' }] },
      ) as never,
    )
    renderPanel()
    await ask('Was passt?')
    expect(await screen.findByRole('link', { name: 'Sassi Grossi' })).toHaveAttribute('href', '/wines/$id')
    expect(screen.getByRole('link', { name: 'Gialdi' })).toHaveAttribute('href', 'https://gialdi.ch')
    expect(screen.queryByRole('link', { name: 'hier' })).toBeNull()
    expect(document.querySelector('img')).toBeNull()
  })

  it('puts a suggested wine on the wish list', async () => {
    const row = { id: 'i1', request_id: 'r1', mode: 'chat', wine_types: [], price_levels: [], wine: 'Ruch Klettgau 2023', explanation: '', known: null, verdict: 'interested', note: '', created_at: '2027-01-01', position: 0 }
    const ideas = makeQueryBuilder<unknown>({ data: [], error: null })
    ideas.insert.mockImplementation(() => makeQueryBuilder({ data: [row], error: null }))
    mock.setTable('buying_ideas', ideas)
    mock.functionsInvoke.mockResolvedValue(
      answer({ type: 'text', text: 'Der [Klettgau](wish:new "Ruch Klettgau 2023").' }, { type: 'done', sources: [] }) as never,
    )
    renderPanel()
    await ask('Was kaufen?')
    await userEvent.click(await screen.findByRole('button', { name: /(wish list|Merkliste): Ruch Klettgau 2023/ }))
    expect(await screen.findByRole('button', { name: /Ruch Klettgau 2023/, pressed: true })).toBeInTheDocument()
    expect(ideas.insert).toHaveBeenCalledWith([
      expect.objectContaining({ mode: 'chat', wine: 'Ruch Klettgau 2023', verdict: 'interested', explanation: expect.stringContaining('Was kaufen?') }),
    ])
  })

  it('asks follow-up questions in the same conversation, and new ones after "new chat"', async () => {
    mock.functionsInvoke.mockImplementation((async () =>
      answer({ type: 'text', text: 'Gut.' }, { type: 'done', sources: [] })) as never)
    renderPanel()
    await ask('Eins')
    await waitFor(() => expect(screen.getAllByText('Gut.')).toHaveLength(1))
    await ask('Zwei')
    await waitFor(() => expect(screen.getAllByText('Gut.')).toHaveLength(2))
    await userEvent.click(screen.getByRole('button', { name: /new chat|neuer chat/i }))
    await ask('Drei')
    await waitFor(() => expect(mock.functionsInvoke).toHaveBeenCalledTimes(3))
    const ids = (mock.functionsInvoke.mock.calls as unknown as [string, { body: { conversationId: string } }][]).map(
      ([, { body }]) => body.conversationId,
    )
    expect(ids[1]).toBe(ids[0])
    expect(ids[2]).not.toBe(ids[0])
  })

  it('retries a broken answer under the same id', async () => {
    mock.functionsInvoke
      .mockResolvedValueOnce(answer({ type: 'text', text: 'Hal' }) as never)
      .mockResolvedValueOnce(answer({ type: 'text', text: 'Ganze Antwort' }, { type: 'done', sources: [] }) as never)
    renderPanel()
    await ask('Eins')
    await userEvent.click(await screen.findByRole('button', { name: /try again|nochmals/i }))
    expect(await screen.findByText('Ganze Antwort')).toBeInTheDocument()
    expect(screen.queryByText('Hal')).toBeNull()
    const [first, second] = mock.functionsInvoke.mock.calls as unknown as [string, unknown][]
    expect(second).toEqual(first)
  })
})
