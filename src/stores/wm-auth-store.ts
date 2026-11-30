import { create } from 'zustand'
import { supabase, type UserProfile, type UserRole } from '@/lib/supabase'

const DEMO_PROFILES: Record<Exclude<UserRole, 'platform_admin'>, UserProfile> = {
  bwg_owner: {
    id: 'demo-owner-1',
    email: 'owner@gomtigrand.in',
    full_name: 'Vikram Singh (BWG Owner)',
    role: 'bwg_owner',
    bwg_org_id: '11111111-1111-4111-8111-111111111101',
    ulb_code: 'LMC_LUCKNOW',
    preferred_lang: 'en',
  },
  site_manager: {
    id: 'demo-mgr-1',
    email: 'priya@gomtigrand.in',
    full_name: 'Priya Verma (Site Manager)',
    role: 'site_manager',
    bwg_org_id: '11111111-1111-4111-8111-111111111101',
    ulb_code: 'LMC_LUCKNOW',
    preferred_lang: 'hi',
  },
  vendor: {
    id: 'demo-vendor-1',
    email: 'ops@zivicnexus.com',
    full_name: 'Amit Verma (Registered Vendor)',
    role: 'vendor',
    vendor_id: '22222222-2222-4222-8222-222222222201',
    ulb_code: 'LMC_LUCKNOW',
    preferred_lang: 'en',
  },
  nagar_nigam: {
    id: 'demo-ulb-1',
    email: 'sanitation.zone4@lmc.up.nic.in',
    full_name: 'Lucknow Nagar Nigam Inspector',
    role: 'nagar_nigam',
    ulb_code: 'LMC_LUCKNOW',
    preferred_lang: 'hi',
  },
}

interface WmAuthState {
  initialized: boolean
  mode: 'live' | 'demo'
  accessToken: string | null
  profile: UserProfile
  setDemoRole: (role: Exclude<UserRole, 'platform_admin'>) => void
  initAuth: () => Promise<void>
  signInLive: (email: string, password: string) => Promise<{ error?: string }>
  signUpLive: (
    email: string,
    password: string,
    fullName: string,
    role: Exclude<UserRole, 'platform_admin'>
  ) => Promise<{ error?: string; needsVerification?: boolean }>
  signOutLive: () => Promise<void>
}

async function loadSupabaseProfile(
  userId: string,
  fallbackEmail: string,
  meta?: Record<string, unknown>
): Promise<UserProfile> {
  if (supabase) {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
    if (data) return data as UserProfile
  }
  return {
    id: userId,
    email: fallbackEmail,
    full_name: String(meta?.full_name || fallbackEmail.split('@')[0]),
    role: (meta?.role as UserRole) || 'site_manager',
    ulb_code: String(meta?.ulb_code || 'LMC_LUCKNOW'),
  }
}

export const useWmAuthStore = create<WmAuthState>((set) => ({
  initialized: false,
  mode: 'demo',
  accessToken: null,
  profile: DEMO_PROFILES.bwg_owner,

  setDemoRole: (role) =>
    set({
      mode: 'demo',
      accessToken: null,
      profile: DEMO_PROFILES[role],
    }),

  initAuth: async () => {
    if (!supabase) {
      set({ initialized: true, mode: 'demo' })
      return
    }
    const {
      data: { session },
    } = await supabase.auth.getSession()

    if (session?.user) {
      const profile = await loadSupabaseProfile(
        session.user.id,
        session.user.email || '',
        session.user.user_metadata
      )
      set({
        initialized: true,
        mode: 'live',
        accessToken: session.access_token,
        profile,
      })
    } else {
      set({ initialized: true, mode: 'demo', accessToken: null })
    }

    supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (nextSession?.user) {
        const profile = await loadSupabaseProfile(
          nextSession.user.id,
          nextSession.user.email || '',
          nextSession.user.user_metadata
        )
        set({
          mode: 'live',
          accessToken: nextSession.access_token,
          profile,
        })
      } else {
        set({
          mode: 'demo',
          accessToken: null,
          profile: DEMO_PROFILES.bwg_owner,
        })
      }
    })
  },

  signInLive: async (email, password) => {
    if (!supabase) return { error: 'Supabase is not configured' }
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })
    if (error) return { error: error.message }
    if (data.session?.user) {
      const profile = await loadSupabaseProfile(
        data.session.user.id,
        data.session.user.email || email,
        data.session.user.user_metadata
      )
      set({
        mode: 'live',
        accessToken: data.session.access_token,
        profile,
      })
    }
    return {}
  },

  signUpLive: async (email, password, fullName, role) => {
    if (!supabase) return { error: 'Supabase is not configured' }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          role,
          ulb_code: 'LMC_LUCKNOW',
        },
      },
    })
    if (error) return { error: error.message }
    if (data.session?.user) {
      const profile = await loadSupabaseProfile(
        data.session.user.id,
        data.session.user.email || email,
        data.session.user.user_metadata
      )
      set({
        mode: 'live',
        accessToken: data.session.access_token,
        profile,
      })
      return {}
    }
    return { needsVerification: true }
  },

  signOutLive: async () => {
    if (supabase) await supabase.auth.signOut()
    set({
      mode: 'demo',
      accessToken: null,
      profile: DEMO_PROFILES.bwg_owner,
    })
  },
}))
