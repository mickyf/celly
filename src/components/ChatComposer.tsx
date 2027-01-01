import { useRef, useState, type ClipboardEvent, type ComponentPropsWithRef, type KeyboardEvent, type Ref } from 'react'
import {
  ActionIcon,
  Group,
  Menu,
  Stack,
  Text,
  Textarea,
  type ActionIconProps,
} from '@mantine/core'
import { IconCamera, IconPhoto, IconSend, IconX } from '@tabler/icons-react'
import { useTranslation } from 'react-i18next'
import { LocalImage } from './ChatImage'
import classes from './ChatPanel.module.css'

/** Same as in the edge function. */
const MAX_QUESTION_LENGTH = 2000

interface ChatComposerProps {
  ref?: Ref<HTMLTextAreaElement>
  images: File[]
  onAddImages: (files: File[]) => void
  onRemoveImage: (file: File) => void
  /** Why a photo wasn't taken over. */
  imageError: string | null
  isTouch: boolean
  isBusy: boolean
  onSend: (question: string) => void
}

export function ChatComposer({
  ref,
  images,
  onAddImages,
  onRemoveImage,
  imageError,
  isTouch,
  isBusy,
  onSend,
}: ChatComposerProps) {
  const { t } = useTranslation('chat')
  const [draft, setDraft] = useState('')
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const canSend = (draft.trim() !== '' || images.length > 0) && !isBusy

  const send = () => {
    if (!canSend) return
    onSend(draft.trim())
    setDraft('')
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    // On a touch keyboard, Enter is the only way to start a new line.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || isTouch) return
    event.preventDefault()
    send()
  }

  const handlePaste = (event: ClipboardEvent) => {
    const files = [...event.clipboardData.files]
    if (files.length === 0) return
    event.preventDefault()
    onAddImages(files)
  }

  const photoInput = (input: typeof camera, capture?: 'environment') => (
    <input
      ref={input}
      type="file"
      accept="image/*"
      multiple={!capture}
      capture={capture}
      hidden
      data-testid={capture ? 'camera' : 'gallery'}
      onChange={(event) => {
        onAddImages([...(event.currentTarget.files ?? [])])
        // Otherwise the same photo couldn't be chosen again.
        event.currentTarget.value = ''
      }}
    />
  )

  return (
    <Stack className={classes.composer} gap="xs">
      {images.length > 0 && (
        <Group gap="xs">
          {images.map((file, index) => (
            <LocalImage key={`${file.name}-${file.lastModified}-${index}`} file={file} size={64}>
              <ActionIcon
                size="sm"
                color="dark"
                radius="xl"
                pos="absolute"
                top={4}
                right={4}
                aria-label={t('photos.remove')}
                onClick={() => onRemoveImage(file)}
              >
                <IconX size={14} />
              </ActionIcon>
            </LocalImage>
          ))}
        </Group>
      )}
      {imageError && (
        <Text size="xs" c="red" role="alert">
          {imageError}
        </Text>
      )}
      <Group gap="xs" align="flex-end" wrap="nowrap">
        {photoInput(camera, 'environment')}
        {photoInput(gallery)}
        {isTouch ? (
          // Newer Androids no longer offer the camera when choosing a picture.
          <Menu position="top-start">
            <Menu.Target>
              <PhotoButton />
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<IconCamera size={18} />} onClick={() => camera.current?.click()}>
                {t('photos.take')}
              </Menu.Item>
              <Menu.Item leftSection={<IconPhoto size={18} />} onClick={() => gallery.current?.click()}>
                {t('photos.choose')}
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        ) : (
          <PhotoButton onClick={() => gallery.current?.click()} />
        )}
        <Textarea
          ref={ref}
          // On touch screens the keyboard would cover the suggestions.
          autoFocus={!isTouch}
          data-autofocus={!isTouch || undefined}
          flex={1}
          // Smaller text makes iPhones zoom in.
          size="md"
          autosize
          minRows={1}
          maxRows={6}
          maxLength={MAX_QUESTION_LENGTH}
          aria-label={t('input.label')}
          placeholder={t(images.length > 0 ? 'input.photoPlaceholder' : 'input.placeholder')}
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
        />
        <ActionIcon size={42} aria-label={t('input.send')} disabled={!canSend} onClick={send}>
          <IconSend size={20} />
        </ActionIcon>
      </Group>
    </Stack>
  )
}

/** Passes everything on, because the menu attaches itself to it. */
function PhotoButton(props: ActionIconProps & ComponentPropsWithRef<'button'>) {
  const { t } = useTranslation('chat')
  return (
    <ActionIcon variant="subtle" color="gray" size={42} aria-label={t('photos.add')} title={t('photos.add')} {...props}>
      <IconCamera size={22} />
    </ActionIcon>
  )
}
