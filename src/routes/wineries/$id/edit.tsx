import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { Page } from '../../../components/Page'
import { WineryForm, type WineryFormValues } from '../../../components/WineryForm'
import { useGoBack } from '../../../hooks/useGoBack'
import { useUpdateWinery, useWinery } from '../../../hooks/useWineries'

export const Route = createFileRoute('/wineries/$id/edit')({
  component: EditWinery,
})

function EditWinery() {
  const { t } = useTranslation(['wineries', 'common'])
  const { id } = Route.useParams()
  const goBack = useGoBack()
  const { data: winery, isLoading } = useWinery(id)
  const updateWinery = useUpdateWinery()

  const leave = () => goBack({ to: '/wineries/$id', params: { id } })

  const handleSubmit = async ({ name, country_code }: WineryFormValues) => {
    try {
      await updateWinery.mutateAsync({ id, name, country_code })
      leave()
    } catch {
      // handled in mutation onError
    }
  }

  return (
    <Page
      breadcrumbs={[
        { label: t('common:breadcrumbs.home'), to: '/' },
        { label: t('common:breadcrumbs.wineries'), to: '/wineries' },
        { label: winery?.name ?? '…', to: winery && `/wineries/${id}` },
        { label: t('common:breadcrumbs.edit') },
      ]}
      title={t('wineries:edit.title')}
      subtitle={t('wineries:edit.subtitle')}
      isLoading={isLoading}
      notFound={!winery && t('wineries:detail.notFound')}
    >
      <WineryForm
        winery={winery}
        onSubmit={handleSubmit}
        onCancel={leave}
        isLoading={updateWinery.isPending}
      />
    </Page>
  )
}
