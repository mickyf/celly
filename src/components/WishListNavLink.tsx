import { Badge, NavLink } from '@mantine/core'
import { IconBookmark } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { useWishList } from '../hooks/useWishList'

/** Menu entry with the number of wines on the wish list. */
export function WishListNavLink({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation('common')
  const { items } = useWishList()
  return (
    <NavLink
      component={Link}
      to="/wishlist"
      label={t('nav.wishList')}
      leftSection={<IconBookmark size={24} stroke={1.5} />}
      rightSection={
        items.length > 0 && (
          <Badge size="sm" circle={items.length < 10}>
            {items.length}
          </Badge>
        )
      }
      onClick={onClick}
    />
  )
}
