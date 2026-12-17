import { z } from 'zod'
import { createFileRoute } from '@tanstack/react-router'
import { ZnAccessRestricted } from '@/components/zn-access-restricted'

const searchSchema = z.object({
  redirect: z.string().optional(),
})

export const Route = createFileRoute('/(auth)/sign-in')({
  component: ZnAccessRestricted,
  validateSearch: searchSchema,
})
