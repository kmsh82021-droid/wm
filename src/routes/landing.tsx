import { createFileRoute } from '@tanstack/react-router'
import { PublicLandingView } from '@/features/swm/public-landing'

export const Route = createFileRoute('/landing')({
  component: PublicLandingView,
})
