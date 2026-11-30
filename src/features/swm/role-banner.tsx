import { useEffect, useState } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import {
  Building2,
  ClipboardPlus,
  FileBarChart2,
  Landmark,
  LayoutDashboard,
  MessageSquareWarning,
  ShieldCheck,
  Truck,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useT } from '@/lib/i18n'
import { type UserRole } from '@/lib/supabase'
import { fetchWorkerHealth, type WorkerHealth } from '@/lib/worker-api'
import { useWmAuthStore } from '@/stores/wm-auth-store'

const ROLE_META: Record<
  UserRole,
  { color: string; icon: typeof Building2 }
> = {
  platform_admin: {
    color: 'bg-purple-600 text-white',
    icon: ShieldCheck,
  },
  bwg_owner: {
    color: 'bg-emerald-600 text-white',
    icon: Building2,
  },
  site_manager: {
    color: 'bg-teal-600 text-white',
    icon: ClipboardPlus,
  },
  vendor: {
    color: 'bg-blue-600 text-white',
    icon: Truck,
  },
  nagar_nigam: {
    color: 'bg-amber-600 text-white',
    icon: Landmark,
  },
}

export function RoleContextBanner() {
  const { t } = useT()
  const { mode, profile, setDemoRole } = useWmAuthStore()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [health, setHealth] = useState<WorkerHealth | null>(null)

  useEffect(() => {
    void fetchWorkerHealth().then(setHealth)
  }, [])

  const roleLabel =
    profile.role === 'bwg_owner'
      ? t.roleClientOwner
      : profile.role === 'site_manager'
        ? t.roleSiteManager
        : profile.role === 'vendor'
          ? t.roleVendor
          : profile.role === 'nagar_nigam'
            ? t.roleNagarNigam
            : t.roleAdmin

  const RoleIcon = ROLE_META[profile.role].icon

  return (
    <div className='no-print mb-5 space-y-3'>
      {/* Mobile-first quick pill nav (matches wm.mp4 thumb-friendly layout) */}
      <div className='grid grid-cols-4 gap-1.5 sm:hidden'>
        <Link to='/'>
          <Button
            variant={pathname === '/' ? 'default' : 'outline'}
            size='sm'
            className='w-full gap-1 text-xs'
          >
            <LayoutDashboard className='h-3.5 w-3.5' />
            <span>Dash</span>
          </Button>
        </Link>
        <Link to='/entry'>
          <Button
            variant={pathname === '/entry' ? 'default' : 'outline'}
            size='sm'
            className='w-full gap-1 text-xs'
          >
            <ClipboardPlus className='h-3.5 w-3.5' />
            <span>Entry</span>
          </Button>
        </Link>
        <Link to='/reports'>
          <Button
            variant={pathname === '/reports' ? 'default' : 'outline'}
            size='sm'
            className='w-full gap-1 text-xs'
          >
            <FileBarChart2 className='h-3.5 w-3.5' />
            <span>Stats</span>
          </Button>
        </Link>
        <Link to='/threads'>
          <Button
            variant={pathname === '/threads' ? 'default' : 'outline'}
            size='sm'
            className='w-full gap-1 text-xs'
          >
            <MessageSquareWarning className='h-3.5 w-3.5' />
            <span>Alerts</span>
          </Button>
        </Link>
      </div>

      {/* Role & Live Stack Status Bar */}
      <div className='flex flex-col gap-3 rounded-xl border bg-card p-3.5 shadow-xs lg:flex-row lg:items-center lg:justify-between'>
        <div className='flex flex-wrap items-center gap-2'>
          <Badge className={`gap-1.5 px-2.5 py-1 ${ROLE_META[profile.role].color}`}>
            <RoleIcon className='h-3.5 w-3.5' />
            {roleLabel}
          </Badge>
          <span className='text-sm font-medium'>{profile.full_name}</span>
          <Badge variant='outline' className='text-xs'>
            {mode === 'live' ? t.liveModeBanner : 'Demo Pilot · Lucknow'}
          </Badge>
          {health && (
            <Badge
              variant='secondary'
              className='text-xs'
              title='Cloudflare Worker API live health'
            >
              MongoDB: {health.integrations.mongodb} · Media:{' '}
              {health.integrations.imagekit && health.integrations.cloudinary
                ? 'IK+CLD OK'
                : 'Partial'}
            </Badge>
          )}
        </div>

        {/* Interactive Role Switcher when in Demo Mode so founder can demo all 3 views */}
        {mode === 'demo' ? (
          <div className='flex flex-wrap items-center gap-1.5'>
            <span className='mr-1 text-xs text-muted-foreground'>
              Preview Role:
            </span>
            {(
              [
                ['bwg_owner', 'Client Owner'],
                ['site_manager', 'Site Mgr'],
                ['vendor', 'Vendor'],
                ['nagar_nigam', 'Nagar Nigam'],
              ] as const
            ).map(([roleKey, label]) => (
              <Button
                key={roleKey}
                size='sm'
                variant={profile.role === roleKey ? 'default' : 'outline'}
                className='h-7 px-2.5 text-xs'
                onClick={() => setDemoRole(roleKey)}
              >
                {label}
              </Button>
            ))}
            <Link to='/sign-in'>
              <Button size='sm' variant='secondary' className='h-7 px-2.5 text-xs'>
                Live Login
              </Button>
            </Link>
          </div>
        ) : null}
      </div>

      {profile.role === 'nagar_nigam' && (
        <div className='rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-800 dark:text-amber-200'>
          {t.readOnlyNotice}
        </div>
      )}
    </div>
  )
}
