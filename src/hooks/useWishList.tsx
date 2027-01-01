import { Button, Group, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useTranslation } from 'react-i18next'
import { isAnswer, toWishList, type WishListItem } from '../lib/buyingIdeas'
import { useAddBuyingRequest, useBuyingRequests, useDeleteBuyingRequest, useJudgeBuyingIdea } from './useBuyingIdeas'

/** Long enough to read the toast and change one's mind. */
const UNDO_TIME_MS = 8000

interface ToastAction {
  label: string
  run: () => void
}

function showActions(title: string, message: string, actions: ToastAction[]) {
  const id = crypto.randomUUID()
  notifications.show({
    id,
    title,
    color: 'green',
    autoClose: UNDO_TIME_MS,
    message: (
      <>
        <Text size="sm">{message}</Text>
        <Group gap="xs" mt="xs">
          {actions.map(({ label, run }) => (
            <Button
              key={label}
              size="compact-sm"
              variant="light"
              onClick={() => {
                notifications.hide(id)
                run()
              }}
            >
              {label}
            </Button>
          ))}
        </Group>
      </>
    ),
  })
}

/** The wines the user wants to buy, or those ticked off. */
export const useWishList = (verdict: WishListItem['verdict'] = 'interested') => {
  const { data, isLoading } = useBuyingRequests()
  return { items: toWishList(data ?? [], verdict), isLoading, isLoaded: data !== undefined }
}

export const useWishListActions = () => {
  const { t } = useTranslation('buying')
  const addRequest = useAddBuyingRequest()
  const deleteRequest = useDeleteBuyingRequest()
  const judge = useJudgeBuyingIdea()

  /** `explanation` says where the wine comes from, if Claude suggested it. */
  const add = (wine: string, mode: 'chat' | 'manual', explanation = '') =>
    addRequest.mutate({
      id: null,
      mode,
      wish: { wineTypes: [], priceLevels: [] },
      createdAt: Date.now(),
      ideas: [{ id: null, wine, explanation, known: null, verdict: 'interested', note: '' }],
    })

  const undoLabel = t('wishList.undo')

  const remove = (item: WishListItem) => {
    const show = (undo: () => void) =>
      showActions(t('wishList.removed'), item.wine, [{ label: undoLabel, run: undo }])
    if (isAnswer(item)) {
      // The idea stays in the history, only the verdict goes.
      judge.mutate(
        { id: item.id, verdict: null, note: item.note },
        { onSuccess: () => show(() => judge.mutate({ id: item.id, verdict: item.verdict, note: item.note })) },
      )
      return
    }
    const { requestId, mode, createdAt, ...idea } = item
    deleteRequest.mutate(requestId, {
      onSuccess: () =>
        show(() =>
          addRequest.mutate({ id: null, mode, wish: { wineTypes: [], priceLevels: [] }, createdAt, ideas: [idea] }),
        ),
    })
  }

  const putBack = (item: WishListItem) => judge.mutate({ id: item.id, verdict: 'interested', note: item.note })

  /** `onAddToCellar` opens the page where the bottles are entered. */
  const markBought = (item: WishListItem, onAddToCellar: () => void) =>
    judge.mutate(
      { id: item.id, verdict: 'done', note: item.note },
      {
        onSuccess: () =>
          showActions(t('wishList.bought'), item.wine, [
            { label: t('wishList.toCellar'), run: onAddToCellar },
            { label: undoLabel, run: () => putBack(item) },
          ]),
      },
    )

  const setNote = (item: WishListItem, note: string) => judge.mutate({ id: item.id, verdict: item.verdict, note })

  return {
    add,
    remove,
    putBack,
    markBought,
    setNote,
    isPending: addRequest.isPending || deleteRequest.isPending || judge.isPending,
  }
}
