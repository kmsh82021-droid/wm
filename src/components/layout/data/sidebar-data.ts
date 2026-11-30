import {
  Building2,
  ClipboardPlus,
  FileBarChart2,
  Globe,
  LayoutDashboard,
  MessageSquareWarning,
  Palette,
  Recycle,
  Settings,
  ShieldCheck,
  UserCog,
} from 'lucide-react'
import { type SidebarData } from '../types'

export const sidebarData: SidebarData = {
  user: {
    name: 'Zivic Nexus',
    email: 'ops@zivicnexus.com',
    avatar: '/avatars/shadcn.jpg',
  },
  teams: [
    {
      name: 'Zivic Nexus SWM',
      logo: Recycle,
      plan: 'SWM Rules, 2026 · Lucknow',
    },
  ],
  navGroups: [
    {
      title: 'Compliance Ledger',
      items: [
        {
          title: 'Dashboard',
          url: '/',
          icon: LayoutDashboard,
        },
        {
          title: 'Daily Waste Entry',
          url: '/entry',
          icon: ClipboardPlus,
        },
        {
          title: 'Reports & Audit Trail',
          url: '/reports',
          icon: FileBarChart2,
        },
        {
          title: 'Sites & Rule 6(g) Vendors',
          url: '/sites',
          icon: Building2,
        },
        {
          title: 'Queries & Alerts',
          url: '/threads',
          icon: MessageSquareWarning,
        },
      ],
    },
    {
      title: 'Portal & Access',
      items: [
        {
          title: 'Public Impact Page',
          url: '/landing',
          icon: Globe,
        },
        {
          title: 'Live Supabase Sign In',
          url: '/sign-in',
          icon: ShieldCheck,
        },
        {
          title: 'Settings',
          icon: Settings,
          items: [
            {
              title: 'Profile',
              url: '/settings',
              icon: UserCog,
            },
            {
              title: 'Appearance',
              url: '/settings/appearance',
              icon: Palette,
            },
          ],
        },
      ],
    },
  ],
}
