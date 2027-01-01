import { useEffect, useState, type ReactNode } from 'react'
import { Anchor, Box, Image, Skeleton } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { useWinePhotoUrl } from '../hooks/useWinePhotoUrl'

/** A photo that is still on this device. */
export function LocalImage({ file, size, children }: { file: File; size: number; children?: ReactNode }) {
  const { t } = useTranslation('chat')
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const created = URL.createObjectURL(file)
    // The address has to be released again, so it can't be derived while rendering.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(created)
    return () => URL.revokeObjectURL(created)
  }, [file])
  return (
    <Box pos="relative">
      <Image src={url} alt={t('photos.alt')} w={size} h={size} radius="md" fit="cover" />
      {children}
    </Box>
  )
}

/** A photo from the history; opens in full size. */
export function StoredImage({ path, size }: { path: string; size: number }) {
  const { t } = useTranslation('chat')
  const { data: url } = useWinePhotoUrl(path)
  if (!url) return <Skeleton w={size} h={size} radius="md" />
  return (
    <Anchor href={url} target="_blank" rel="noopener noreferrer">
      <Image src={url} alt={t('photos.alt')} w={size} h={size} radius="md" fit="cover" />
    </Anchor>
  )
}
