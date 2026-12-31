import { notifications } from '@mantine/notifications'
import type { TFunction } from 'i18next'
import { reportError } from './reportError'

interface MutationErrorOptions {
  /** Already-translated toast title. Defaults to common:errors.toastTitle. */
  title?: string
  /** Hook/operation name for Sentry grouping (e.g. 'useEnrichWine'). */
  hook?: string
}

/** The shared `onError` of all mutations: reports the error and tells the user. */
export function showMutationError(
  t: TFunction,
  error: Error,
  options: MutationErrorOptions = {},
) {
  reportError(error, {
    source: 'mutation-error-handler',
    ...(options.hook ? { hook: options.hook } : {}),
  })
  notifications.show({
    title: options.title ?? t('common:errors.toastTitle'),
    message: error.message,
    color: 'red',
    autoClose: 8000,
    withCloseButton: true,
  })
}
