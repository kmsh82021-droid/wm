import { useEffect } from 'react'
import { Outlet } from '@tanstack/react-router'
import { Loader2, RefreshCw } from 'lucide-react'
import { getCookie } from '@/lib/cookies'
import { cn } from '@/lib/utils'
import { LayoutProvider } from '@/context/layout-provider'
import { SearchProvider } from '@/context/search-provider'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { SkipToMain } from '@/components/skip-to-main'
import { useWmAuthStore } from '@/stores/wm-auth-store'
import { ZnAccessRestricted } from '@/components/zn-access-restricted'
import { initZnEmbedBridge, requestZnEmbedAuth } from '@/lib/zn-embed-bridge'

type AuthenticatedLayoutProps = {
  children?: React.ReactNode
}

export function AuthenticatedLayout({ children }: AuthenticatedLayoutProps) {
  const defaultOpen = getCookie('sidebar_state') !== 'false'
  const { initialized, profile, embedError } = useWmAuthStore()
  const isTopLevelWindow =
    typeof window !== 'undefined' && window.self === window.top

  useEffect(() => {
    initZnEmbedBridge()
  }, [])

  if (isTopLevelWindow) {
    return <ZnAccessRestricted />
  }

  if (embedError) {
    return (
      <div className='flex min-h-svh items-center justify-center bg-background p-6'>
        <div className='max-w-sm rounded-2xl border border-orange-500/30 bg-card p-6 text-center shadow-sm space-y-3'>
          <img
            src='/logo2.png'
            alt='Zivic Nexus'
            className='mx-auto h-9 w-auto object-contain'
          />
          <p className='text-sm font-bold text-foreground'>
            Workspace Connection Issue
          </p>
          <p className='text-xs text-muted-foreground'>{embedError}</p>
          <button
            type='button'
            onClick={() => {
              useWmAuthStore.getState().setEmbedError(null)
              requestZnEmbedAuth()
            }}
            className='inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-500 transition cursor-pointer'
          >
            <RefreshCw className='h-3.5 w-3.5' />
            <span>Retry Connection</span>
          </button>
        </div>
      </div>
    )
  }

  if (!initialized || !profile) {
    return (
      <div className='flex min-h-svh flex-col items-center justify-center gap-3 bg-background p-6'>
        <img
          src='/logo2.png'
          alt='Zivic Nexus'
          className='h-10 w-auto object-contain'
        />
        <div className='flex items-center gap-2 text-sm font-medium text-muted-foreground'>
          <Loader2 className='h-4 w-4 animate-spin text-orange-500' />
          <span>Signing in with your Zivic Nexus account...</span>
        </div>
      </div>
    )
  }

  return (
    <SearchProvider>
      <LayoutProvider>
        <SidebarProvider defaultOpen={defaultOpen}>
          <SkipToMain />
          <AppSidebar />
          <SidebarInset
            className={cn(
              '@container/content',
              'has-data-[layout=fixed]:h-svh',
              'peer-data-[variant=inset]:has-data-[layout=fixed]:h-[calc(100svh-(var(--spacing)*4))]'
            )}
          >
            {children ?? <Outlet />}
          </SidebarInset>
        </SidebarProvider>
      </LayoutProvider>
    </SearchProvider>
  )
}
