import { createFileRoute } from '@tanstack/react-router'
import { AnalyticsReportsView } from '@/features/swm/analytics-reports-view'

export const Route = createFileRoute('/_authenticated/reports')({
  component: AnalyticsReportsView,
})
