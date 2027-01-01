import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  Text,
  Stack,
  SimpleGrid,
  Paper,
  Group,
  Button,
  TextInput,
  LoadingOverlay,
} from '@mantine/core'
import { Dropzone, IMAGE_MIME_TYPE } from '@mantine/dropzone'
import {
  IconUpload,
  IconPhoto,
  IconX,
  IconCamera,
  IconSparkles,
  IconPencil,
} from '@tabler/icons-react'
import { supabase } from '../../lib/supabase'
import { useState } from 'react'
import { WineForm, type WineFormValues } from '../../components/WineForm'
import { CameraCapture } from '../../components/CameraCapture'
import { useAddWine, useUploadWinePhoto, useWine } from '../../hooks/useWines'
import { useEnrichWineFromImage, useIdentifyWineByName } from '../../hooks/useWineEnrichment'
import { useTranslation } from 'react-i18next'
import { Page } from '../../components/Page'
import { useGoBack } from '../../hooks/useGoBack'
import { offerImageToFile, type WineEnrichmentData, type WineOffer } from '../../lib/claude'
import type { Json } from '../../types/database'
import { toNewVintage } from '../../lib/drinkWindow'

export const Route = createFileRoute('/wines/add')({
  component: AddWine,
  validateSearch: (search: Record<string, unknown>): { copyFrom?: string; name?: string } => ({
    copyFrom: typeof search.copyFrom === 'string' ? search.copyFrom : undefined,
    name: typeof search.name === 'string' ? search.name : undefined,
  }),
})

function enrichmentDataToFormValues(
  data: WineEnrichmentData & Pick<WineOffer, 'offer'>,
): Partial<WineFormValues> {
  return {
    name: data.name,
    grapes: data.grapes,
    wine_type: data.wineType,
    vintage: data.vintage,
    region: data.region,
    winery_id: data.winery?.matchedExistingId,
    drink_from_years: data.aging?.drinkFromYears,
    drink_window_years: data.aging?.drinkWindowYears,
    price: data.offer?.price,
    price_source: data.offer?.source as unknown as Json | undefined,
    food_pairings: data.foodPairings,
  }
}

function AddWine() {
  const { t } = useTranslation(['wines', 'common'])
  const navigate = useNavigate()
  const goBack = useGoBack()
  // `copyFrom` is set by "add another vintage" on the wine page, `name` by the wish list.
  const { copyFrom, name } = Route.useSearch()
  const { data: sourceWine, isLoading: sourceLoading } = useWine(copyFrom ?? '')
  const addWine = useAddWine()
  const uploadPhoto = useUploadWinePhoto()
  const enrichFromImage = useEnrichWineFromImage()
  const identifyByName = useIdentifyWineByName()

  const [step, setStep] = useState<'choose' | 'form'>('choose')
  const [prefill, setPrefill] = useState<Partial<WineFormValues>>({})
  const [prefillPhoto, setPrefillPhoto] = useState<File | null>(null)
  const [photoFromWeb, setPhotoFromWeb] = useState(false)
  const [nameQuery, setNameQuery] = useState(name ?? '')
  const [cameraOpened, setCameraOpened] = useState(false)

  const breadcrumbs = [
    { label: t('common:breadcrumbs.home'), to: '/' },
    { label: t('common:breadcrumbs.myWines'), to: '/wines' },
    { label: t('common:breadcrumbs.addWine') },
  ]

  const handlePhotoSelected = async (file: File) => {
    setPrefillPhoto(file)
    setPhotoFromWeb(false)
    try {
      const data = await enrichFromImage.mutateAsync({ file })
      setPrefill(enrichmentDataToFormValues(data))
    } catch {
      // toast surfaced by hook; fall through with empty prefill + photo
    } finally {
      setStep('form')
    }
  }

  const handlePhotoDrop = (files: File[]) => {
    const file = files[0]
    if (file) handlePhotoSelected(file)
  }

  const handleNameSearch = async () => {
    const trimmed = nameQuery.trim()
    if (!trimmed) return
    try {
      const data = await identifyByName.mutateAsync({ name: trimmed })
      setPrefill({ ...enrichmentDataToFormValues(data), name: data.name || trimmed })
      setPrefillPhoto(data.image ? offerImageToFile(data.image) : null)
      setPhotoFromWeb(data.image !== null)
    } catch {
      setPrefill({ name: trimmed })
    } finally {
      setStep('form')
    }
  }

  const handleManual = () => {
    setPrefill({ name: nameQuery.trim() || undefined })
    setPrefillPhoto(null)
    setStep('form')
  }

  const handleBackToChooser = () => {
    if (sourceWine) {
      goBack({ to: '/wines/$id', params: { id: sourceWine.id } })
      return
    }
    setStep('choose')
    setPrefill({})
    setPrefillPhoto(null)
  }

  const handleSubmit = async (values: WineFormValues, photo?: File) => {
    let wine
    try {
      wine = await addWine.mutateAsync({
        ...values,
        photo_url: null,
      })
    } catch {
      return
    }

    if (!wine?.id) return

    if (photo) {
      try {
        const photoUrl = await uploadPhoto.mutateAsync({ file: photo, wineId: wine.id })
        await supabase.from('wines').update({ photo_url: photoUrl }).eq('id', wine.id)
      } catch {
        // photo errors surfaced via the upload hook
      }
    }

    if (values.quantity > 0) {
      navigate({
        to: '/wines/$id/place',
        params: { id: wine.id },
        search: { added: true },
        replace: true,
      })
    } else {
      navigate({ to: '/wines/$id', params: { id: wine.id }, replace: true })
    }
  }

  if (sourceLoading) {
    return <Page breadcrumbs={breadcrumbs} title="" isLoading />
  }

  if (step === 'form' || sourceWine) {
    return (
      <Page
        breadcrumbs={breadcrumbs}
        onBack={handleBackToChooser}
        title={t(sourceWine ? 'wines:newVintage.title' : 'wines:add.title')}
        subtitle={t(sourceWine ? 'wines:newVintage.subtitle' : 'wines:add.subtitle')}
      >
        <WineForm
          prefill={sourceWine ? toNewVintage(sourceWine) : prefill}
          initialPhoto={prefillPhoto}
          photoFromWeb={photoFromWeb}
          onSubmit={handleSubmit}
          onCancel={handleBackToChooser}
          isLoading={addWine.isPending || uploadPhoto.isPending}
        />
      </Page>
    )
  }

  const aiBusy = enrichFromImage.isPending || identifyByName.isPending

  return (
    <Page
      size="lg"
      breadcrumbs={breadcrumbs}
      title={t('wines:addChooser.title')}
      subtitle={t('wines:addChooser.subtitle')}
    >
      <div style={{ position: 'relative' }}>
        <LoadingOverlay
          visible={aiBusy}
          overlayProps={{ radius: 'md', blur: 2 }}
          loaderProps={{
            children: (
              <Stack align="center" gap="xs">
                <IconSparkles size={32} color="var(--mantine-color-grape-6)" />
                <Text fw={600}>{t('wines:addChooser.identifying')}</Text>
              </Stack>
            ),
          }}
        />

        <SimpleGrid type="container" cols={{ base: 1, '670px': 3 }} spacing="lg">
          <Paper shadow="sm" p="lg" radius="md" withBorder>
            <Stack gap="md" h="100%">
              <Group gap="xs">
                <IconPhoto size={20} />
                <Text fw={700} size="lg">{t('wines:addChooser.photo.title')}</Text>
              </Group>
              <Text size="sm" c="dimmed">{t('wines:addChooser.photo.description')}</Text>

              <Dropzone
                onDrop={handlePhotoDrop}
                accept={IMAGE_MIME_TYPE}
                maxSize={5 * 1024 ** 2}
                multiple={false}
                disabled={aiBusy}
              >
                <Group justify="center" gap="md" mih={140} style={{ pointerEvents: 'none' }}>
                  <Dropzone.Accept><IconUpload size={40} stroke={1.5} /></Dropzone.Accept>
                  <Dropzone.Reject><IconX size={40} stroke={1.5} /></Dropzone.Reject>
                  <Dropzone.Idle><IconPhoto size={40} stroke={1.5} /></Dropzone.Idle>
                  <div>
                    <Text size="md" inline>{t('common:camera.photoDrop')}</Text>
                    <Text size="xs" c="dimmed" inline mt={5}>{t('common:camera.photoSize')}</Text>
                  </div>
                </Group>
              </Dropzone>

              <Button
                variant="light"
                leftSection={<IconCamera size={18} />}
                onClick={() => setCameraOpened(true)}
                fullWidth
                disabled={aiBusy}
              >
                {t('common:camera.takePhoto')}
              </Button>
            </Stack>
          </Paper>

          <Paper shadow="sm" p="lg" radius="md" withBorder>
            <Stack gap="md" h="100%">
              <Group gap="xs">
                <IconSparkles size={20} />
                <Text fw={700} size="lg">{t('wines:addChooser.text.title')}</Text>
              </Group>
              <Text size="sm" c="dimmed">{t('wines:addChooser.text.description')}</Text>

              <TextInput
                placeholder={t('wines:addChooser.text.placeholder')}
                value={nameQuery}
                onChange={(e) => setNameQuery(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && nameQuery.trim()) handleNameSearch()
                }}
                disabled={aiBusy}
              />

              <Button
                variant="gradient"
                gradient={{ from: 'grape', to: 'violet', deg: 90 }}
                leftSection={<IconSparkles size={18} />}
                onClick={handleNameSearch}
                disabled={!nameQuery.trim() || aiBusy}
                fullWidth
              >
                {t('wines:addChooser.text.button')}
              </Button>

              <div style={{ flex: 1 }} />
            </Stack>
          </Paper>

          <Paper shadow="sm" p="lg" radius="md" withBorder>
            <Stack gap="md" h="100%">
              <Group gap="xs">
                <IconPencil size={20} />
                <Text fw={700} size="lg">{t('wines:addChooser.manual.title')}</Text>
              </Group>
              <Text size="sm" c="dimmed">{t('wines:addChooser.manual.description')}</Text>

              <div style={{ flex: 1 }} />

              <Button
                variant="light"
                leftSection={<IconPencil size={18} />}
                onClick={handleManual}
                fullWidth
                disabled={aiBusy}
              >
                {t('wines:addChooser.manual.button')}
              </Button>
            </Stack>
          </Paper>
        </SimpleGrid>
      </div>

      <CameraCapture
        opened={cameraOpened}
        onClose={() => setCameraOpened(false)}
        onCapture={(file) => {
          setCameraOpened(false)
          handlePhotoSelected(file)
        }}
      />
    </Page>
  )
}
