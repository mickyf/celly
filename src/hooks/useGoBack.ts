import { useCanGoBack, useNavigate, useRouter, type NavigateOptions } from '@tanstack/react-router'

/**
 * Leaves a page the way the user came. The rule for the whole app:
 * - Done with a page (saved, cancelled, deleted): `goBack(fallback)`.
 * - Moving on to the next step (added, merged): `navigate({ ..., replace: true })`.
 *
 * Either way the finished page is gone from the history, so "back" never opens a
 * form again. The fallback is for pages opened directly, e.g. from a bookmark.
 */
export function useGoBack() {
  const router = useRouter()
  const navigate = useNavigate()
  const canGoBack = useCanGoBack()
  return (fallback: NavigateOptions) => {
    if (canGoBack) router.history.back()
    else navigate({ ...fallback, replace: true })
  }
}
