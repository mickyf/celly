import { Chip, Group, Input } from '@mantine/core'

interface ChipSelectProps<T extends string> {
  label: string
  description?: string
  options: { value: T; label: string }[]
  value: T[]
  onChange: (value: T[]) => void
}

/** Labelled chips to choose any number of options from. */
export function ChipSelect<T extends string>({
  label,
  description,
  options,
  value,
  onChange,
}: ChipSelectProps<T>) {
  return (
    <Input.Wrapper label={label} description={description} labelElement="div">
      <Chip.Group multiple value={value} onChange={(next) => onChange(next as T[])}>
        <Group gap="xs" mt="xs">
          {options.map((option) => (
            <Chip key={option.value} value={option.value}>
              {option.label}
            </Chip>
          ))}
        </Group>
      </Chip.Group>
    </Input.Wrapper>
  )
}
