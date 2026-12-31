import { useForm } from '@mantine/form'
import {
  Autocomplete,
  TextInput,
  NumberInput,
  Button,
  Stack,
  Group,
  Paper,
  Text,
  Image,
  TagsInput,
  Select,
  Textarea,
  ActionIcon,
  Modal,
} from '@mantine/core'
import { Dropzone, IMAGE_MIME_TYPE } from '@mantine/dropzone'
import { IconUpload, IconPhoto, IconX, IconCamera, IconPlus, IconSparkles } from '@tabler/icons-react'
import { useEffect, useState, useMemo } from 'react'
import { FormActions } from './FormActions'
import { useTranslation } from 'react-i18next'
import { useWineries, useAddWinery } from '../hooks/useWineries'
import { useWines } from '../hooks/useWines'
import { knownRegions, usualRegion } from '../lib/regions'
import { useEnrichWineFromImage } from '../hooks/useWineEnrichment'
import { useWinePhotoUrl } from '../hooks/useWinePhotoUrl'
import { CameraCapture } from './CameraCapture'
import type { Database, Json } from '../types/database'
import { parsePriceSource } from '../lib/priceSource'
import { PriceSourceInfo } from './PriceSourceInfo'
import { DrinkWindowFields } from './DrinkWindowFields'
import { getCountryOptions } from '../constants/countries'
import { BOTTLE_SIZE_OPTIONS } from '../constants/bottleSizes'
import { getWineTypeOptions } from '../constants/wineTypes'

type Wine = Database['public']['Tables']['wines']['Row']

interface WineFormProps {
  wine?: Wine
  prefill?: Partial<WineFormValues>
  initialPhoto?: File | null
  /** The initial photo comes from the web, so ask the user to check it. */
  photoFromWeb?: boolean
  onSubmit: (values: WineFormValues, photo?: File, photoCleared?: boolean) => void
  onCancel?: () => void
  isLoading?: boolean
}

export interface WineFormValues {
  name: string
  winery_id: string | null
  wine_type: string | null
  region: string | null
  grapes: string[]
  vintage: number | null
  /** The opening stock; ignored when editing, where only movements change it. */
  quantity: number
  price: number | null
  bottle_size: string | null
  drink_from_years: number | null
  drink_window_years: number | null
  food_pairings: string | null
  /** Only set while the price is the one found on the web. */
  price_source?: Json | null
}

export function WineForm({ wine, prefill, initialPhoto, photoFromWeb, onSubmit, onCancel, isLoading }: WineFormProps) {
  const { t } = useTranslation(['wines', 'common'])
  const { data: wineries } = useWineries()
  const { data: wines } = useWines()
  const regions = useMemo(() => knownRegions(wines ?? []), [wines])
  const addWinery = useAddWinery()
  const [photoFile, setPhotoFile] = useState<File | null>(initialPhoto ?? null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [photoCleared, setPhotoCleared] = useState(false)

  useEffect(() => {
    if (!initialPhoto) return
    const reader = new FileReader()
    reader.onload = () => setPhotoPreview(reader.result as string)
    reader.readAsDataURL(initialPhoto)
  }, [initialPhoto])
  const { data: signedExistingPhotoUrl } = useWinePhotoUrl(wine?.photo_url)
  const displayPhotoUrl =
    photoPreview ?? (photoCleared ? null : signedExistingPhotoUrl ?? null)
  const [currentYear] = useState(() => new Date().getFullYear())
  const [cameraOpened, setCameraOpened] = useState(false)
  const [wineryModalOpened, setWineryModalOpened] = useState(false)
  const [newWineryName, setNewWineryName] = useState('')
  const [newWineryCountry, setNewWineryCountry] = useState<string | null>(null)
  const enrichFromImage = useEnrichWineFromImage()
  const [foundPrice, setFoundPrice] = useState<{ price: number | null; source: Json } | null>(() =>
    prefill?.price_source ? { price: prefill.price ?? null, source: prefill.price_source } : null,
  )

  const countryOptions = useMemo(() => getCountryOptions(t), [t])
  const wineTypeOptions = useMemo(() => getWineTypeOptions(t), [t])

  const wineryOptions = useMemo(
    () =>
      wineries?.map((w) => ({
        value: w.id,
        label: w.name,
      })) || [],
    [wineries]
  )

  const form = useForm<WineFormValues>({
    initialValues: {
      name: wine?.name ?? prefill?.name ?? '',
      winery_id: wine?.winery_id ?? prefill?.winery_id ?? null,
      wine_type: wine?.wine_type ?? prefill?.wine_type ?? null,
      region: wine?.region ?? prefill?.region ?? null,
      grapes: wine?.grapes ?? prefill?.grapes ?? [],
      vintage: wine?.vintage ?? prefill?.vintage ?? null,
      quantity: wine?.quantity ?? prefill?.quantity ?? 1,
      price: wine?.price != null ? Number(wine.price) : prefill?.price ?? null,
      bottle_size: wine ? wine.bottle_size : (prefill?.bottle_size ?? '75cl'),
      drink_from_years: wine?.drink_from_years ?? prefill?.drink_from_years ?? null,
      drink_window_years: wine?.drink_window_years ?? prefill?.drink_window_years ?? null,
      food_pairings: wine?.food_pairings ?? prefill?.food_pairings ?? null,
    },
    transformValues: (values: WineFormValues) => ({
      ...values,
      region: values.region?.trim() || null,
      price: (typeof values.price === 'string' && values.price === '') ? null : values.price,
      // A cleared NumberInput holds '', which the database would reject.
      vintage: (typeof values.vintage === 'string' && values.vintage === '') ? null : values.vintage,
    }),
    validate: {
      name: (value) => (value.trim().length > 0 ? null : t('wines:form.validation.nameRequired')),
      quantity: (value) => (wine || value > 0 ? null : t('wines:form.validation.quantityMin')),
      vintage: (value) =>
        value === null || (typeof value === 'string' && value === '') || (value >= 1900 && value <= new Date().getFullYear() + 10)
          ? null
          : t('wines:form.validation.invalidVintage'),
      drink_from_years: (value, values) => {
        if (value !== null && value < 0) return t('wines:form.validation.startBeforeVintage')
        if (value === null && values.drink_window_years !== null) {
          return t('wines:form.validation.drinkWindowIncomplete')
        }
        return null
      },
      drink_window_years: (value, values) => {
        if (value !== null && value < 0) return t('wines:form.validation.endAfterStart')
        if (value === null && values.drink_from_years !== null) {
          return t('wines:form.validation.drinkWindowIncomplete')
        }
        return null
      },
    },
  })

  const handlePhotoDrop = (files: File[]) => {
    const file = files[0]
    if (file) {
      setPhotoCleared(false)
      setPhotoFile(file)
      const reader = new FileReader()
      reader.onload = () => {
        setPhotoPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleCameraCapture = (file: File) => {
    setPhotoCleared(false)
    setPhotoFile(file)
    const reader = new FileReader()
    reader.onload = () => {
      setPhotoPreview(reader.result as string)
    }
    reader.readAsDataURL(file)
  }

  const handleIdentifyFromPhoto = async () => {
    if (!photoFile) return

    try {
      const data = await enrichFromImage.mutateAsync({ file: photoFile })
      if (data) {
        form.setValues({
          name: data.name || form.values.name,
          winery_id: data.winery?.matchedExistingId || form.values.winery_id,
          wine_type: data.wineType || form.values.wine_type,
          region: data.region || form.values.region,
          grapes: data.grapes || form.values.grapes,
          vintage: data.vintage || form.values.vintage,
          price: form.values.price ?? data.offer?.price ?? null,
          drink_from_years: data.aging?.drinkFromYears ?? form.values.drink_from_years,
          drink_window_years: data.aging?.drinkWindowYears ?? form.values.drink_window_years,
          food_pairings: data.foodPairings || form.values.food_pairings,
        })
        if (data.offer && form.values.price == null) {
          setFoundPrice({ price: data.offer.price, source: data.offer.source as unknown as Json })
        }
      }
    } catch {
      // handled in mutation onError
    }
  }

  const webPriceSource = foundPrice && foundPrice.price === form.values.price ? foundPrice.source : null
  const shownPriceSource = parsePriceSource(webPriceSource ?? undefined)

  const handleSubmit = (values: WineFormValues) => {
    onSubmit(
      webPriceSource ? { ...values, price_source: webPriceSource } : values,
      photoFile || undefined,
      photoCleared,
    )
  }

  const handleAddWinery = async () => {
    if (!newWineryName.trim()) return
    try {
      const result = await addWinery.mutateAsync({
        name: newWineryName,
        country_code: newWineryCountry
      })
      form.setFieldValue('winery_id', result.id)
      setNewWineryName('')
      setNewWineryCountry(null)
      setWineryModalOpened(false)
    } catch {
      // handled in mutation onError
    }
  }

  return (
    <>
      <Modal
        opened={wineryModalOpened}
        onClose={() => setWineryModalOpened(false)}
        title={t('wineries:add.title', { defaultValue: 'Add Winery' })}
      >
        <Stack>
          <TextInput
            label={t('wineries:form.labels.wineryName', { defaultValue: 'Winery Name' })}
            placeholder={t('wineries:form.placeholders.wineryName', { defaultValue: 'e.g., Château Margaux' })}
            value={newWineryName}
            onChange={(e) => setNewWineryName(e.currentTarget.value)}
            required
          />
          <Select
            label={t('wineries:form.labels.country', { defaultValue: 'Country' })}
            placeholder={t('wineries:form.placeholders.country', { defaultValue: 'Select country' })}
            data={countryOptions}
            value={newWineryCountry}
            onChange={setNewWineryCountry}
            searchable
            clearable
          />
          <Button onClick={handleAddWinery} loading={addWinery.isPending}>
            {t('common:buttons.save', { defaultValue: 'Save' })}
          </Button>
        </Stack>
      </Modal>

      <form onSubmit={form.onSubmit(handleSubmit)} style={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
        <Stack gap="lg" style={{ flex: 1, paddingBottom: '80px' }}>
          <Paper shadow="sm" p="lg" radius="md" withBorder>
            <Stack gap="md">
              <Text fw={700} size="lg">
                {t('wines:form.sections.photo')}
              </Text>

              {displayPhotoUrl ? (
                <div>
                  <Image
                    src={displayPhotoUrl}
                    alt="Wine bottle"
                    height={200}
                    fit="contain"
                    radius="md"
                    loading="lazy"
                  />
                  <Group grow mt="sm">
                    <Button
                      variant="light"
                      color="grape"
                      leftSection={<IconSparkles size={18} />}
                      onClick={handleIdentifyFromPhoto}
                      loading={enrichFromImage.isPending}
                    >
                      {t('wines:enrichment.identifyFromPhoto')}
                    </Button>
                    <Button
                      variant="subtle"
                      color="red"
                      size="xs"
                      onClick={() => {
                        setPhotoFile(null)
                        setPhotoPreview(null)
                        setPhotoCleared(true)
                      }}
                    >
                      {t('wines:form.buttons.removePhoto')}
                    </Button>
                  </Group>
                  {photoFromWeb && photoFile === initialPhoto && (
                    <Text size="sm" c="dimmed" mt="xs">
                      {t('wines:offer.checkPhoto')}
                    </Text>
                  )}
                </div>
              ) : (
                <Stack gap="md">
                  <Dropzone
                    onDrop={handlePhotoDrop}
                    accept={IMAGE_MIME_TYPE}
                    maxSize={5 * 1024 ** 2}
                    multiple={false}
                  >
                    <Group
                      justify="center"
                      gap="xl"
                      mih={220}
                      style={{ pointerEvents: 'none' }}
                    >
                      <Dropzone.Accept>
                        <IconUpload size={52} stroke={1.5} />
                      </Dropzone.Accept>
                      <Dropzone.Reject>
                        <IconX size={52} stroke={1.5} />
                      </Dropzone.Reject>
                      <Dropzone.Idle>
                        <IconPhoto size={52} stroke={1.5} />
                      </Dropzone.Idle>

                      <div>
                        <Text size="xl" inline>
                          {t('common:camera.photoDrop')}
                        </Text>
                        <Text size="sm" c="dimmed" inline mt={7}>
                          {t('common:camera.photoSize')}
                        </Text>
                      </div>
                    </Group>
                  </Dropzone>

                  <Button
                    variant="light"
                    leftSection={<IconCamera size={18} />}
                    onClick={() => setCameraOpened(true)}
                    fullWidth
                  >
                    {t('common:camera.takePhoto')}
                  </Button>
                </Stack>
              )}
            </Stack>
          </Paper>

          <CameraCapture
            opened={cameraOpened}
            onClose={() => setCameraOpened(false)}
            onCapture={handleCameraCapture}
          />

          <Paper shadow="sm" p="lg" radius="md" withBorder>
            <Stack gap="md">
              <Text fw={700} size="lg">
                {t('wines:form.sections.basicInfo')}
              </Text>

              <TextInput
                label={t('wines:form.labels.wineName')}
                placeholder={t('wines:form.placeholders.wineName')}
                required
                {...form.getInputProps('name')}
              />

              <Group align="flex-end">
                <Select
                  label={t('wines:form.labels.winery')}
                  placeholder={t('wines:form.placeholders.winery')}
                  description={t('wines:form.descriptions.winery')}
                  data={wineryOptions}
                  searchable
                  clearable
                  {...form.getInputProps('winery_id')}
                  onChange={(wineryId) => {
                    form.setFieldValue('winery_id', wineryId)
                    if (!form.values.region) {
                      form.setFieldValue('region', usualRegion(wines ?? [], wineryId))
                    }
                  }}
                  style={{ flex: 1 }}
                />
                <ActionIcon
                  variant="subtle"
                  size="lg"
                  onClick={() => setWineryModalOpened(true)}
                  title={t('wineries:add.title', { defaultValue: 'Add Winery' })}
                  aria-label={t('wineries:add.title', { defaultValue: 'Add Winery' })}
                  mb={4}
                >
                  <IconPlus size={20} />
                </ActionIcon>
              </Group>

              <Autocomplete
                label={t('wines:form.labels.region')}
                placeholder={t('wines:form.placeholders.region')}
                description={t('wines:form.descriptions.region')}
                data={regions}
                maxLength={60}
                {...form.getInputProps('region')}
                value={form.values.region ?? ''}
              />

              <Select
                label={t('wines:form.labels.wineType')}
                placeholder={t('wines:form.placeholders.wineType')}
                data={wineTypeOptions}
                clearable
                {...form.getInputProps('wine_type')}
              />

              <TagsInput
                label={t('wines:form.labels.grapeVarieties')}
                placeholder={t('wines:form.placeholders.grapeVarieties')}
                description={t('wines:form.descriptions.grapeVarieties')}
                {...form.getInputProps('grapes')}
              />

              <Group grow>
                <NumberInput
                  label={t('wines:form.labels.vintage')}
                  placeholder={t('wines:form.placeholders.vintage')}
                  min={1900}
                  max={currentYear + 10}
                  {...form.getInputProps('vintage')}
                />

                {!wine && (
                  <NumberInput
                    label={t('wines:form.labels.quantity')}
                    placeholder={t('wines:form.placeholders.quantity')}
                    required
                    min={1}
                    {...form.getInputProps('quantity')}
                  />
                )}
              </Group>

              <NumberInput
                label={t('wines:form.labels.pricePerBottle')}
                placeholder={t('wines:form.placeholders.price')}
                prefix="CHF "
                decimalScale={2}
                min={0}
                {...form.getInputProps('price')}
              />
              {shownPriceSource && <PriceSourceInfo source={shownPriceSource} />}

              <Select
                label={t('wines:form.labels.bottleSize')}
                placeholder={t('wines:form.placeholders.bottleSize')}
                description={t('wines:form.descriptions.bottleSize')}
                data={BOTTLE_SIZE_OPTIONS}
                searchable
                clearable
                {...form.getInputProps('bottle_size')}
              />
            </Stack>
          </Paper>

          <Paper shadow="sm" p="lg" radius="md" withBorder>
            <Stack gap="md">
              <Text fw={700} size="lg">
                {t('wines:form.sections.drinkingWindow')}
              </Text>

              <Text size="sm" c="dimmed">
                {t('wines:form.descriptions.drinkingWindow')}
              </Text>

              <DrinkWindowFields
                vintage={typeof form.values.vintage === 'number' ? form.values.vintage : null}
                fromYears={form.values.drink_from_years}
                windowYears={form.values.drink_window_years}
                fromError={form.errors.drink_from_years}
                windowError={form.errors.drink_window_years}
                onChange={({ fromYears, windowYears }) => {
                  form.setFieldValue('drink_from_years', fromYears)
                  form.setFieldValue('drink_window_years', windowYears)
                }}
              />

              <Textarea
                label={t('wines:form.labels.foodPairings')}
                placeholder={t('wines:form.placeholders.foodPairings')}
                description={t('wines:form.descriptions.foodPairings')}
                autosize
                minRows={3}
                maxRows={6}
                {...form.getInputProps('food_pairings')}
              />
            </Stack>
          </Paper>
        </Stack>

      <FormActions
        submitLabel={wine ? t('wines:form.buttons.updateWine') : t('wines:form.buttons.addWine')}
        onCancel={onCancel}
        isLoading={isLoading}
      />
      </form>
    </>
  )
}
