import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { resizeImage } from '../lib/imageResize'
import { CHAT_IMAGE_TYPES, MAX_CHAT_IMAGES } from '../lib/wineChat'

/** Large enough to read the small print of a magazine. */
const MAX_DIMENSION = 2000
/** Same as in the edge function. */
const MAX_BYTES = 5 * 1024 * 1024

/** The photos for the next question, made smaller as soon as they are chosen. */
export const useChatImages = () => {
  const { t } = useTranslation('chat')
  const [images, setImages] = useState<File[]>([])
  const [error, setError] = useState<string | null>(null)
  const [isPreparing, setIsPreparing] = useState(false)

  const add = async (files: File[]) => {
    if (files.length === 0) return
    setError(null)
    setIsPreparing(true)
    const prepared = await Promise.all(files.slice(0, MAX_CHAT_IMAGES).map((file) => prepare(file)))
    const usable = prepared.filter((file) => file !== null)
    const room = Math.max(MAX_CHAT_IMAGES - images.length, 0)
    if (usable.length < prepared.length) setError(t('photos.unreadable'))
    else if (files.length > room) setError(t('photos.tooMany', { count: MAX_CHAT_IMAGES }))
    setImages((current) => [...current, ...usable].slice(0, MAX_CHAT_IMAGES))
    setIsPreparing(false)
  }

  return {
    images,
    error,
    isPreparing,
    add: (files: File[]) => void add(files),
    remove: (file: File) => {
      setError(null)
      setImages((current) => current.filter((other) => other !== file))
    },
    clear: () => {
      setError(null)
      setImages([])
    },
  }
}

async function prepare(file: File): Promise<File | null> {
  try {
    const resized = await resizeImage(file, MAX_DIMENSION)
    return resized.type in CHAT_IMAGE_TYPES && resized.size <= MAX_BYTES ? resized : null
  } catch {
    // Not a picture, or a format this browser can't read.
    return null
  }
}
