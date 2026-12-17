import * as React from 'react'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'

type TeamSwitcherProps = {
  teams: {
    name: string
    logo: React.ElementType
    plan: string
  }[]
}

export function TeamSwitcher({ teams }: TeamSwitcherProps) {
  const activeTeam = teams[0]

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          size='lg'
          className='cursor-default hover:bg-orange-500/10'
        >
          <div className='flex aspect-square size-9 items-center justify-center rounded-xl bg-white p-1 shadow-xs ring-1 ring-orange-500/20'>
            <img
              src='/logo2.png'
              alt='Zivic Nexus'
              className='h-full w-full object-contain'
            />
          </div>
          <div className='grid flex-1 text-start text-sm leading-tight'>
            <span className='truncate font-bold tracking-tight text-foreground'>
              {activeTeam?.name || 'Zivic Nexus'}
            </span>
            <span className='truncate text-[11px] font-medium text-orange-600 dark:text-orange-400'>
              {activeTeam?.plan || 'SWM Live Portal'}
            </span>
          </div>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
