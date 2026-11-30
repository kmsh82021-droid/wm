import { createFileRoute } from '@tanstack/react-router'
import { SitesVendorsView } from '@/features/swm/sites-vendors-view'

export const Route = createFileRoute('/_authenticated/sites')({
  component: SitesVendorsView,
})
