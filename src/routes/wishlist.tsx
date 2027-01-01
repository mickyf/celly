import { useState, type FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Button, Container, Group, Paper, Skeleton, Stack, Switch, Text, TextInput, Title } from '@mantine/core'
import { IconBookmark, IconPlus } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '../components/EmptyState'
import { WishListTable } from '../components/WishListTable'
import { useWishList, useWishListActions } from '../hooks/useWishList'

export const Route = createFileRoute('/wishlist')({
  component: WishListPage,
})

function WishListPage() {
  const { t } = useTranslation('buying')
  const { items, isLoading } = useWishList()
  const { items: bought } = useWishList('done')
  const { add, isPending } = useWishListActions()
  const [wine, setWine] = useState('')
  const [isListed, setIsListed] = useState(false)
  const [showBought, setShowBought] = useState(false)

  const handleAdd = (event: FormEvent) => {
    event.preventDefault()
    const name = wine.trim()
    if (!name) return
    if (items.some((item) => item.wine.toLowerCase() === name.toLowerCase())) {
      setIsListed(true)
      return
    }
    add(name, 'manual')
    setWine('')
  }

  return (
    <Container size="lg">
      <Stack gap="xl">
        <div>
          <Title order={1}>{t('wishList.title')}</Title>
          <Text c="dimmed" size="lg">
            {t('wishList.subtitle')}
          </Text>
        </div>

        <form onSubmit={handleAdd}>
          <Group gap="sm" align="flex-start">
            <TextInput
              flex="1 1 200px"
              maxLength={200}
              aria-label={t('wishList.add.label')}
              placeholder={t('wishList.add.placeholder')}
              value={wine}
              error={isListed && t('wishList.add.listed')}
              onChange={(event) => {
                setWine(event.currentTarget.value)
                setIsListed(false)
              }}
            />
            <Button type="submit" leftSection={<IconPlus size={18} />} disabled={!wine.trim() || isPending}>
              {t('wishList.add.button')}
            </Button>
          </Group>
        </form>

        {isLoading ? (
          <Skeleton height={160} radius="md" />
        ) : (
          <Paper shadow="sm" p="lg" radius="md" withBorder>
            {items.length > 0 ? (
              <WishListTable items={items} />
            ) : (
              <EmptyState icon={<IconBookmark size={48} stroke={1.5} />} message={t('wishList.empty')} />
            )}
          </Paper>
        )}

        {bought.length > 0 && (
          <Stack gap="md">
            <Switch
              label={t('wishList.showBought', { count: bought.length })}
              checked={showBought}
              onChange={(event) => setShowBought(event.currentTarget.checked)}
            />
            {showBought && (
              <Paper shadow="sm" p="lg" radius="md" withBorder>
                <WishListTable items={bought} />
              </Paper>
            )}
          </Stack>
        )}
      </Stack>
    </Container>
  )
}
