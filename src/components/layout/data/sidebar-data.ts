import {
  Building2,
  ClipboardPlus,
  FileBarChart2,
  LayoutDashboard,
  MessageSquareWarning,
  Palette,
  Recycle,
  Settings,
  UserCog,
} from 'lucide-react'
import { type SidebarData } from '../types'

export const sidebarData: SidebarData = {
  user: {
    name: 'Zivic Nexus',
    email: 'ops@zivicnexus.com',
    avatar: '/logo2.png',
  },
  teams: [
    {
      name: 'Zivic Nexus',
      logo: Recycle,
      plan: 'SWM Rules 2026 · Live Portal',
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
      title: 'Workspace',
      items: [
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
