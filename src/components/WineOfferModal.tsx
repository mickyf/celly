import { useState } from 'react'
import { Anchor, Button, Checkbox, Group, Image, Modal, Stack, Text } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { useApplyWineOffer } from '../hooks/useWineOffer'
import type { WineOffer } from '../lib/claude'
import { getSourceHost } from '../lib/priceSource'
import { PriceSourceInfo } from './PriceSourceInfo'

interface WineOfferModalProps {
  wine: { id: string; name: string; vintage: number | null; price: number | null }
  result: WineOffer
  /** Leave out the price part, e.g. when enrichment has already filled it in. */
  imageOnly?: boolean
  onClose: () => void
}

/** Shows what the web search found. Nothing is saved without the user's say. */
export function WineOfferModal({ wine, result, imageOnly = false, onClose }: WineOfferModalProps) {
  const { t } = useTranslation(['wines', 'common'])
  const applyOffer = useApplyWineOffer()
  const { offer, image } = result
  const [takePrice, setTakePrice] = useState(true)
  const [takeImage, setTakeImage] = useState(true)

  const chosen = {
    offer: !imageOnly && takePrice ? offer : null,
    image: takeImage ? image : null,
  }

  const handleApply = async () => {
    try {
      await applyOffer.mutateAsync({ wineId: wine.id, ...chosen })
      onClose()
    } catch {
      // handled in mutation onError
    }
  }

  return (
    <Modal
      opened
      onClose={onClose}
      title={`${wine.name}${wine.vintage ? ` (${wine.vintage})` : ''}`}
      centered
      closeOnClickOutside={false}
    >
      <Stack gap="lg">
        {!imageOnly &&
          (offer ? (
            <Stack gap="xs">
              <Checkbox
                checked={takePrice}
                onChange={(e) => setTakePrice(e.currentTarget.checked)}
                label={t('wines:offer.takePrice')}
              />
              <Group gap="sm" align="baseline">
                {wine.price !== null && (
                  <Text c="dimmed" td="line-through">
                    CHF {wine.price.toFixed(2)}
                  </Text>
                )}
                <Text size="xl" fw={700}>
                  CHF {offer.price.toFixed(2)}
                </Text>
              </Group>
              <PriceSourceInfo source={offer.source} />
            </Stack>
          ) : (
            <Text c="dimmed">{t('wines:offer.noPrice')}</Text>
          ))}

        {image && (
          <Stack gap="xs">
            <Checkbox
              checked={takeImage}
              onChange={(e) => setTakeImage(e.currentTarget.checked)}
              label={t('wines:offer.takeImage')}
            />
            <Image
              src={`data:${image.mediaType};base64,${image.base64}`}
              alt={wine.name}
              fit="contain"
              mah={320}
            />
            <Text size="xs" c="dimmed">
              {t('wines:priceSource.found')}{' '}
              <Anchor href={image.pageUrl} target="_blank" rel="noopener noreferrer" size="xs">
                {getSourceHost(image.pageUrl)}
              </Anchor>
            </Text>
          </Stack>
        )}

        <Group justify="flex-end">
          <Button variant="subtle" onClick={onClose} disabled={applyOffer.isPending}>
            {t('wines:offer.discard')}
          </Button>
          <Button
            onClick={handleApply}
            loading={applyOffer.isPending}
            disabled={!chosen.offer && !chosen.image}
          >
            {t('wines:offer.apply')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
