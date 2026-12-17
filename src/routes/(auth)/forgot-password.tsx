import { createFileRoute } from '@tanstack/react-router'
import { ZnAccessRestricted } from '@/components/zn-access-restricted'

export const Route = createFileRoute('/(auth)/forgot-password')({
  component: ZnAccessRestricted,
})
