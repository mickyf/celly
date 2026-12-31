import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { Page } from '../../../components/Page'
import { WineForm, type WineFormValues } from '../../../components/WineForm'
import { useGoBack } from '../../../hooks/useGoBack'
import {
  useDeleteWinePhoto,
  useUpdateWine,
  useUploadWinePhoto,
  useWine,
} from '../../../hooks/useWines'
import { parseWineContext, wineBreadcrumbs } from '../../../lib/wineContext'

export const Route = createFileRoute('/wines/$id/edit')({
  component: EditWine,
  validateSearch: parseWineContext,
})

function EditWine() {
  const { t } = useTranslation(['wines', 'common'])
  const { id } = Route.useParams()
  const search = Route.useSearch()
  const goBack = useGoBack()
  const { data: wine, isLoading } = useWine(id)
  const updateWine = useUpdateWine()
  const uploadPhoto = useUploadWinePhoto()
  const deletePhoto = useDeleteWinePhoto()

  const leave = () => goBack({ to: '/wines/$id', params: { id }, search })

  const handleSubmit = async (values: WineFormValues, photo?: File, photoCleared?: boolean) => {
    try {
      // The stock is the sum of its movements, so it must not be written here.
      const { quantity: _, ...changes } = values
      const removingPhoto = photoCleared && !photo && wine?.photo_url

      await updateWine.mutateAsync({
        id,
        ...changes,
        ...(removingPhoto ? { photo_url: null } : {}),
      })

      if (removingPhoto && wine?.photo_url) {
        await deletePhoto.mutateAsync({ photoUrl: wine.photo_url })
      }

      if (photo) {
        const photoUrl = await uploadPhoto.mutateAsync({ file: photo, wineId: id })
        await updateWine.mutateAsync({ id, photo_url: photoUrl })
      }

      leave()
    } catch {
      // handled in mutation onError
    }
  }

  return (
    <Page
      breadcrumbs={wineBreadcrumbs(t, wine, search, t('common:breadcrumbs.edit'))}
      title={t('wines:edit.title')}
      subtitle={t('wines:edit.subtitle')}
      isLoading={isLoading}
      notFound={!wine && t('wines:detail.notFound')}
    >
      <WineForm
        wine={wine}
        onSubmit={handleSubmit}
        onCancel={leave}
        isLoading={updateWine.isPending || uploadPhoto.isPending}
      />
    </Page>
  )
}
