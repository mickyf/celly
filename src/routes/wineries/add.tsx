import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { Page } from '../../components/Page'
import { WineryForm, type WineryFormValues } from '../../components/WineryForm'
import { useGoBack } from '../../hooks/useGoBack'
import { useAddWinery } from '../../hooks/useWineries'

export const Route = createFileRoute('/wineries/add')({
  component: AddWinery,
})

function AddWinery() {
  const { t } = useTranslation(['wineries', 'common'])
  const navigate = useNavigate()
  const goBack = useGoBack()
  const addWinery = useAddWinery()

  const handleSubmit = async ({ name, country_code }: WineryFormValues) => {
    try {
      const winery = await addWinery.mutateAsync({ name, country_code })
      navigate({ to: '/wineries/$id', params: { id: winery.id }, replace: true })
    } catch {
      // handled in mutation onError
    }
  }

  return (
    <Page
      breadcrumbs={[
        { label: t('common:breadcrumbs.home'), to: '/' },
        { label: t('common:breadcrumbs.wineries'), to: '/wineries' },
        { label: t('common:breadcrumbs.addWinery') },
      ]}
      title={t('wineries:add.title')}
      subtitle={t('wineries:add.subtitle')}
    >
      <WineryForm
        onSubmit={handleSubmit}
        onCancel={() => goBack({ to: '/wineries' })}
        isLoading={addWinery.isPending}
      />
    </Page>
  )
}
