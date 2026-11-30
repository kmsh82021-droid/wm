import { createFileRoute } from '@tanstack/react-router'
import { SwmDashboardView } from '@/features/swm/dashboard-view'

export const Route = createFileRoute('/_authenticated/')({
  component: SwmDashboardView,
})
