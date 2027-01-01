import { lazy, Suspense, useState } from 'react'

const ChatPanel = lazy(() => import('./ChatPanel').then((module) => ({ default: module.ChatPanel })))

/** Loads the chat on first use. It then stays mounted, so the conversation survives closing it. */
export function Chat({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const [wasOpened, setWasOpened] = useState(opened)
  if (opened && !wasOpened) setWasOpened(true)
  if (!wasOpened) return null
  return (
    <Suspense fallback={null}>
      <ChatPanel opened={opened} onClose={onClose} />
    </Suspense>
  )
}
