import { Modal } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { useTranslation } from 'react-i18next'
import { useAddStockMovement, useStockMovements } from '../hooks/useStockMovements'
import { PageSection } from './PageSection'
import { StockMovementForm, type StockMovementFormValues } from './StockMovementForm'
import { StockMovementHistory } from './StockMovementHistory'

interface WineStockSectionProps {
  wineId: string
  /** Called after bottles were taken out. */
  onWithdrawn: () => void
}

/** Stock movements of a wine: list, add, edit and delete. */
export function WineStockSection({ wineId, onWithdrawn }: WineStockSectionProps) {
  const { t } = useTranslation('wines')
  const { data: movements, isLoading } = useStockMovements(wineId)
  const addMovement = useAddStockMovement()
  const [opened, modal] = useDisclosure(false)

  const handleAdd = ({ movement_type, quantity, notes, movement_date }: StockMovementFormValues) =>
    addMovement.mutate(
      { wine_id: wineId, movement_type, quantity, notes, movement_date },
      {
        onSuccess: () => {
          modal.close()
          if (movement_type === 'out') onWithdrawn()
        },
      },
    )

  return (
    <PageSection
      title={t('stockMovement.title')}
      addLabel={t('stockMovement.addMovement')}
      onAdd={modal.open}
      isLoading={isLoading}
    >
      <StockMovementHistory movements={movements ?? []} wineId={wineId} />
      <Modal
        opened={opened}
        onClose={modal.close}
        title={t('stockMovement.addMovement')}
        size="lg"
        centered
      >
        <StockMovementForm
          wineId={wineId}
          onSubmit={handleAdd}
          onCancel={modal.close}
          isLoading={addMovement.isPending}
        />
      </Modal>
    </PageSection>
  )
}
