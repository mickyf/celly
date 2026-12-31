import type { ReactNode } from 'react'
import { Navigate, useLocation } from '@tanstack/react-router'
import type { User } from '@supabase/supabase-js'
import { isPublicPath } from '../lib/publicRoutes'
import { AuthSplash } from './AuthSplash'

interface AuthGateProps {
  /** `undefined` until the stored session has been read. */
  user: User | null | undefined
  children: ReactNode
}

/** The one place that sends signed-out users to the login. Pages don't check themselves. */
export function AuthGate({ user, children }: AuthGateProps) {
  const isPublic = useLocation({ select: (location) => isPublicPath(location.pathname) })
  if (isPublic || user) return children
  if (user === undefined) return <AuthSplash />
  return <Navigate to="/login" replace />
}
