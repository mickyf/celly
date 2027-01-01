import { useState } from 'react'
import { ActionIcon, Anchor, Group, Table, Text, TextInput } from '@mantine/core'
import { IconArrowBackUp, IconBottle, IconCheck, IconTrash } from '@tabler/icons-react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useWishListActions } from '../hooks/useWishList'
import { isAnswer, type WishListItem } from '../lib/buyingIdeas'
import { formatRelativeTime } from '../lib/relativeTime'
import classes from './WishListTable.module.css'

export function WishListTable({ items }: { items: WishListItem[] }) {
  const { t, i18n } = useTranslation('buying')
  const navigate = useNavigate()
  const { remove, putBack, markBought, setNote, isPending } = useWishListActions()

  // A wine from the cellar gets more bottles, any other one is new.
  const openCellar = ({ known, wine }: WishListItem) =>
    known
      ? navigate({ to: '/wines/$id', params: { id: known.wineId } })
      : navigate({ to: '/wines/add', search: { name: wine } })

  return (
    <div className={classes.container}>
      <Table verticalSpacing="sm">
        <Table.Thead className={classes.head}>
          <Table.Tr>
            <Table.Th>{t('wishList.columns.wine')}</Table.Th>
            <Table.Th>{t('wishList.columns.note')}</Table.Th>
            <Table.Th>{t('wishList.columns.origin')}</Table.Th>
            <Table.Th>{t('wishList.columns.added')}</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {items.map((item) => (
            <Table.Tr key={item.id} className={classes.row}>
              <Table.Td>
                {item.known ? (
                  <Anchor component={Link} to="/wines/$id" params={{ id: item.known.wineId } as never} size="sm" fw={600}>
                    {item.wine}
                  </Anchor>
                ) : (
                  <Text size="sm" fw={600}>
                    {item.wine}
                  </Text>
                )}
                {item.explanation && (
                  <Text size="xs" c="dimmed" lineClamp={2} title={item.explanation}>
                    {item.explanation}
                  </Text>
                )}
              </Table.Td>
              <Table.Td className={classes.note}>
                <NoteInput item={item} onSave={(note) => setNote(item, note)} />
              </Table.Td>
              <Table.Td className={classes.origin}>
                <Text size="xs" c="dimmed">
                  {t(`wishList.origin.${isAnswer(item) ? 'idea' : item.mode}`)}
                </Text>
              </Table.Td>
              <Table.Td className={classes.date}>
                <Text size="xs" c="dimmed">
                  {formatRelativeTime(item.createdAt, i18n.language)}
                </Text>
              </Table.Td>
              <Table.Td className={classes.actions}>
                <Group gap="xs" wrap="nowrap" justify="flex-end">
                  {item.verdict === 'done' ? (
                    <>
                      <RowAction label={t('wishList.toCellar')} wine={item.wine} onClick={() => openCellar(item)}>
                        <IconBottle size={18} />
                      </RowAction>
                      <RowAction
                        label={t('wishList.putBack')}
                        wine={item.wine}
                        disabled={isPending}
                        onClick={() => putBack(item)}
                      >
                        <IconArrowBackUp size={18} />
                      </RowAction>
                    </>
                  ) : (
                    <RowAction
                      label={t('wishList.markBought')}
                      wine={item.wine}
                      disabled={isPending}
                      onClick={() => markBought(item, () => openCellar(item))}
                    >
                      <IconCheck size={18} />
                    </RowAction>
                  )}
                  <RowAction
                    label={t('wishList.remove')}
                    wine={item.wine}
                    color="red"
                    disabled={isPending}
                    onClick={() => remove(item)}
                  >
                    <IconTrash size={18} />
                  </RowAction>
                </Group>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </div>
  )
}

interface RowActionProps {
  label: string
  wine: string
  color?: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}

function RowAction({ label, wine, color, disabled, onClick, children }: RowActionProps) {
  return (
    <ActionIcon
      variant="light"
      size="lg"
      color={color}
      title={label}
      aria-label={`${label}: ${wine}`}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </ActionIcon>
  )
}

/** Saves when the user is done with the field. */
function NoteInput({ item, onSave }: { item: WishListItem; onSave: (note: string) => void }) {
  const { t } = useTranslation('buying')
  const [note, setNote] = useState(item.note)
  return (
    <TextInput
      size="sm"
      maxLength={200}
      aria-label={`${t('wishList.columns.note')}: ${item.wine}`}
      placeholder={t('wishList.notePlaceholder')}
      value={note}
      onChange={(event) => setNote(event.currentTarget.value)}
      onBlur={() => {
        if (note.trim() !== item.note) onSave(note.trim())
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
    />
  )
}
