import { ActionIcon, Button, type ButtonProps } from '@mantine/core'
import type { ReactNode } from 'react'

interface ResponsiveButtonProps
  extends Pick<ButtonProps, 'variant' | 'color' | 'gradient' | 'loading'> {
  label: string
  icon: ReactNode
  onClick: () => void
}

/** Button with icon and text; on phones only the icon, with the text as its label. */
export function ResponsiveButton({ label, icon, onClick, ...style }: ResponsiveButtonProps) {
  return (
    <>
      <Button {...style} leftSection={icon} onClick={onClick} visibleFrom="sm">
        {label}
      </Button>
      <ActionIcon {...style} size="lg" onClick={onClick} hiddenFrom="sm" aria-label={label}>
        {icon}
      </ActionIcon>
    </>
  )
}
