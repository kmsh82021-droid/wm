import { useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import { Loader2, LogIn, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { type UserRole } from '@/lib/supabase'
import { useWmAuthStore } from '@/stores/wm-auth-store'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from '@/components/password-input'

const formSchema = z.object({
  email: z.email({
    error: (iss) => (iss.input === '' ? 'Please enter your email.' : undefined),
  }),
  password: z
    .string()
    .min(1, 'Please enter your password.')
    .min(6, 'Password must be at least 6 characters long.'),
})

interface UserAuthFormProps extends React.HTMLAttributes<HTMLFormElement> {
  redirectTo?: string
}

export function UserAuthForm({
  className,
  redirectTo,
  ...props
}: UserAuthFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [isSignUp, setIsSignUp] = useState(false)
  const [fullName, setFullName] = useState('')
  const [signupRole, setSignupRole] =
    useState<Exclude<UserRole, 'platform_admin'>>('bwg_owner')

  const navigate = useNavigate()
  const { signInLive, signUpLive, setDemoRole } = useWmAuthStore()

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  })

  async function onSubmit(data: z.infer<typeof formSchema>) {
    setIsLoading(true)
    const targetPath = redirectTo || '/'

    if (isSignUp) {
      const res = await signUpLive(
        data.email,
        data.password,
        fullName.trim() || data.email.split('@')[0],
        signupRole
      )
      setIsLoading(false)
      if (res.error) {
        toast.error(res.error)
        return
      }
      if (res.needsVerification) {
        toast.success(
          'Account created! Check your email to confirm before signing in.'
        )
        setIsSignUp(false)
        return
      }
      toast.success('Account created & signed in to Supabase!')
      void navigate({ to: targetPath, replace: true })
      return
    }

    const res = await signInLive(data.email, data.password)
    setIsLoading(false)
    if (res.error) {
      toast.error(res.error)
      return
    }
    toast.success(`Signed in live as ${data.email}`)
    void navigate({ to: targetPath, replace: true })
  }

  const enterDemo = (role: Exclude<UserRole, 'platform_admin'>) => {
    setDemoRole(role)
    toast.info(`Switched to Lucknow Pilot Demo (${role})`)
    void navigate({ to: redirectTo || '/', replace: true })
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className={cn('grid gap-3', className)}
        {...props}
      >
        {isSignUp && (
          <>
            <div className='space-y-1.5'>
              <Label>Full Name</Label>
              <Input
                placeholder='e.g. Vikram Singh'
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div className='space-y-1.5'>
              <Label>Account Role (SWM Rules, 2026)</Label>
              <select
                className='flex h-9 w-full rounded-md border bg-background px-3 text-sm'
                value={signupRole}
                onChange={(e) =>
                  setSignupRole(
                    e.target.value as Exclude<UserRole, 'platform_admin'>
                  )
                }
              >
                <option value='bwg_owner'>BWG Client Owner</option>
                <option value='site_manager'>Site Manager / Supervisor</option>
                <option value='vendor'>Registered Vendor (Rule 6g)</option>
                <option value='nagar_nigam'>Nagar Nigam ULB (Read-Only)</option>
              </select>
            </div>
          </>
        )}

        <FormField
          control={form.control}
          name='email'
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email (Supabase Auth)</FormLabel>
              <FormControl>
                <Input placeholder='name@organization.in' {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='password'
          render={({ field }) => (
            <FormItem>
              <FormLabel>Password</FormLabel>
              <FormControl>
                <PasswordInput placeholder='********' {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button className='mt-2' disabled={isLoading}>
          {isLoading ? (
            <Loader2 className='animate-spin' />
          ) : isSignUp ? (
            <UserPlus />
          ) : (
            <LogIn />
          )}
          {isSignUp ? 'Create Live Supabase Account' : 'Sign In with Supabase'}
        </Button>

        <Button
          type='button'
          variant='ghost'
          size='sm'
          onClick={() => setIsSignUp((v) => !v)}
        >
          {isSignUp
            ? 'Already have an account? Sign in'
            : 'Need a new live account? Register here'}
        </Button>

        <div className='relative my-1'>
          <div className='absolute inset-0 flex items-center'>
            <span className='w-full border-t' />
          </div>
          <div className='relative flex justify-center text-xs uppercase'>
            <span className='bg-background px-2 text-muted-foreground'>
              Or preview 3-Role Lucknow Pilot
            </span>
          </div>
        </div>

        <div className='grid grid-cols-3 gap-2'>
          <Button
            variant='outline'
            type='button'
            size='sm'
            onClick={() => enterDemo('bwg_owner')}
          >
            Client
          </Button>
          <Button
            variant='outline'
            type='button'
            size='sm'
            onClick={() => enterDemo('vendor')}
          >
            Vendor
          </Button>
          <Button
            variant='outline'
            type='button'
            size='sm'
            onClick={() => enterDemo('nagar_nigam')}
          >
            Nagar Nigam
          </Button>
        </div>
      </form>
    </Form>
  )
}
