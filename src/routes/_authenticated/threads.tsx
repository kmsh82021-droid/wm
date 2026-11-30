import { createFileRoute } from '@tanstack/react-router'
import { ThreadsView } from '@/features/swm/threads-view'

export const Route = createFileRoute('/_authenticated/threads')({
  component: ThreadsView,
})
