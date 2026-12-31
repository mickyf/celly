import type { ReactNode } from 'react'
import { ActionIcon, Popover } from '@mantine/core'
import { IconInfoCircle } from '@tabler/icons-react'

/** Details behind an info button. Opens on click, so it also works on touch screens. */
export function InfoButton({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Popover width={280} position="top" withArrow shadow="md">
      <Popover.Target>
        <ActionIcon variant="subtle" color="gray" size="sm" aria-label={label}>
          <IconInfoCircle size={18} />
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown>{children}</Popover.Dropdown>
    </Popover>
  )
}
