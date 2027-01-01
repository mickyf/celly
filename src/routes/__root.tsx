import { Outlet, createRootRoute, Link } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { notifications } from '@mantine/notifications'
import { AppShell, Burger, Group, NavLink, Title, Anchor } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import {
  IconBottle,
  IconBuilding,
  IconChefHat,
  IconShoppingCart,
  IconHome,
  IconMessageCircle,
  IconLogin,
  IconLogout,
  IconSettings,
  IconGridDots,
} from '@tabler/icons-react'
import { supabase } from '../lib/supabase'
import { useEffect, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { useTranslation } from 'react-i18next'
import { Chat } from '../components/Chat'
import { LanguageSelector } from '../components/LanguageSelector'
import { AuthGate } from '../components/AuthGate'
import { AppErrorBoundary } from '../components/ErrorBoundary'
import { OfflineBanner } from '../components/OfflineBanner'
import { ResponsiveButton } from '../components/ResponsiveButton'
import { WishListNavLink } from '../components/WishListNavLink'
import { clearUserData } from '../lib/clearUserData'
import { isPublicPath } from '../lib/publicRoutes'
import { setSentryUser } from '../lib/sentryUser'

export const Route = createRootRoute({
  component: RootLayout,
})

function RootLayout() {
  const [opened, { toggle, close }] = useDisclosure()
  const [chatOpened, { toggle: toggleChat, close: closeChat }] = useDisclosure()
  const [user, setUser] = useState<User | null>()
  const { t } = useTranslation(['common', 'auth', 'chat'])
  const queryClient = useQueryClient()
  const intentionalSignOut = useRef(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const currentUser = session?.user ?? null
      setUser(currentUser)
      setSentryUser(currentUser)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const currentUser = session?.user ?? null
      setUser(currentUser)
      setSentryUser(currentUser)

      if (event === 'SIGNED_OUT') {
        clearUserData(queryClient)
        closeChat()
      }

      // Surface unintentional sign-outs (e.g. token refresh failure).
      if (event === 'SIGNED_OUT' && !intentionalSignOut.current) {
        if (!isPublicPath(window.location.pathname)) {
          notifications.show({
            title: t('auth:notifications.sessionExpiredTitle'),
            message: t('auth:notifications.sessionExpiredMessage'),
            color: 'orange',
          })
        }
      }
      intentionalSignOut.current = false
    })

    return () => subscription.unsubscribe()
  }, [t, queryClient, closeChat])

  const handleSignOut = async () => {
    intentionalSignOut.current = true
    await supabase.auth.signOut()
    setSentryUser(null)
  }

  return (
    <AppErrorBoundary>
      <AppShell
        header={{ height: 60 }}
        navbar={{
          width: 250,
          breakpoint: 'sm',
          collapsed: { mobile: !opened },
        }}
        // Below this width the chat fills the screen instead, see ChatPanel.
        aside={{ width: 400, breakpoint: 'lg', collapsed: { desktop: !chatOpened, mobile: true } }}
        padding={{ base: 'xs', sm: 'md' }}
      >
        <AppShell.Header>
          <Group h="100%" px="md" justify="space-between">
            <Group>
              <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" aria-label={t('buttons.openMenu')} />
              <Anchor component={Link} to="/" underline="never" c="inherit" onClick={close}>
                <Group gap="xs">
                  <IconBottle size={28} stroke={1.5} />
                  <Title order={3}>Celly</Title>
                </Group>
              </Anchor>
            </Group>
            <Group gap="xs" wrap="nowrap">
              {user && (
                <ResponsiveButton
                  variant="light"
                  label={t('chat:open')}
                  icon={<IconMessageCircle size={20} />}
                  onClick={toggleChat}
                />
              )}
              <LanguageSelector />
            </Group>
          </Group>
        </AppShell.Header>

        <AppShell.Navbar p="md">
          {user ? (
            <>
              <NavLink
                component={Link}
                to="/"
                label={t('nav.dashboard')}
                leftSection={<IconHome size={24} stroke={1.5} />}
                onClick={close}
              />
              <NavLink
                component={Link}
                to="/wines"
                label={t('nav.myWines')}
                leftSection={<IconBottle size={24} stroke={1.5} />}
                onClick={close}
              />
              <NavLink
                component={Link}
                to="/cellars"
                label={t('nav.cellarOverview')}
                leftSection={<IconGridDots size={24} stroke={1.5} />}
                onClick={close}
              />
              <NavLink
                component={Link}
                to="/wineries"
                label={t('nav.wineries')}
                leftSection={<IconBuilding size={24} stroke={1.5} />}
                onClick={close}
              />
              <NavLink
                component={Link}
                to="/pairing"
                label={t('nav.foodPairing')}
                leftSection={<IconChefHat size={24} stroke={1.5} />}
                onClick={close}
              />
              <NavLink
                component={Link}
                to="/buying"
                label={t('nav.buyingIdeas')}
                leftSection={<IconShoppingCart size={24} stroke={1.5} />}
                onClick={close}
              />
              <WishListNavLink onClick={close} />
              <NavLink
                component={Link}
                to="/settings"
                label={t('nav.settings')}
                leftSection={<IconSettings size={24} stroke={1.5} />}
                onClick={close}
              />
              <NavLink
                label={t('actions.signOut')}
                leftSection={<IconLogout size={24} stroke={1.5} />}
                onClick={() => {
                  close()
                  handleSignOut()
                }}
                style={{ marginTop: 'auto' }}
              />
            </>
          ) : (
            <NavLink
              component={Link}
              to="/login"
              label={t('actions.signIn')}
              leftSection={<IconLogin size={20} stroke={1.5} />}
              onClick={close}
            />
          )}
        </AppShell.Navbar>

        {user && <Chat key={user.id} opened={chatOpened} onClose={closeChat} />}

        <AppShell.Main style={{ overflowX: 'hidden' }}>
          <OfflineBanner />
          <AuthGate user={user}>
            <Outlet />
          </AuthGate>
        </AppShell.Main>
      </AppShell>
    </AppErrorBoundary>
  )
}
