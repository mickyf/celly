import { useTranslation } from 'react-i18next'
import type { PairingRating as Rating } from '../lib/pairingHistory'
import { ThumbRating } from './ThumbRating'

interface PairingRatingProps {
  rating: Rating | undefined
  /** `null` removes the rating. */
  onRate: (rating: Rating | null) => void
  isLoading?: boolean
}

/** Is the suggestion a good one, before or after drinking? */
export function PairingRating({ rating, onRate, isLoading }: PairingRatingProps) {
  const { t } = useTranslation('pairing')
  return (
    <ThumbRating
      value={rating ? { up: rating.fits, note: rating.note } : null}
      onChange={(value) =>
        onRate(value && { fits: value.up, note: value.note, ratedAt: new Date().toISOString() })
      }
      labels={{
        question: t('rating.question'),
        up: t('rating.yes'),
        down: t('rating.no'),
        note: t('rating.note'),
        notePlaceholder: t('rating.notePlaceholder'),
      }}
      isLoading={isLoading}
    />
  )
}
