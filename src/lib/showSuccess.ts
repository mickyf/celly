import { notifications } from '@mantine/notifications'
import type { TFunction } from 'i18next'

/** Green toast from the translations `<key>.title` and `<key>.message`. */
export function showSuccess(t: TFunction, key: string, values: Record<string, unknown> = {}): void {
  notifications.show({
    title: t(`${key}.title`, values),
    message: t(`${key}.message`, values),
    color: 'green',
  })
}
