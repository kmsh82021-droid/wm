import { createFileRoute } from '@tanstack/react-router'
import { DailyEntryView } from '@/features/swm/daily-entry-view'

export const Route = createFileRoute('/_authenticated/entry')({
  component: DailyEntryView,
})
