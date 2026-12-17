import { create } from 'zustand'
import { supabase, type UserProfile, type UserRole } from '@/lib/supabase'

interface WmAuthState {
  initialized: boolean
  accessToken: string | null
  profile: UserProfile | null
  embedError: string | null
  setEmbedError: (error: string | null) => void
  initAuth: () => Promise<void>
  refreshProfile: () => Promise<void>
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

let authListenerAttached = false

export const useWmAuthStore = create<WmAuthState>((set, get) => ({
  initialized: false,
  accessToken: null,
  profile: null,
  embedError: null,

  setEmbedError: (error) => set({ embedError: error }),

  initAuth: async () => {
    if (get().profile && get().accessToken) {
      set({ initialized: true })
      return
    }
    if (!supabase) {
      set({ initialized: true })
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
        accessToken: session.access_token,
        profile,
      })
    } else if (!get().profile) {
      set({ initialized: true, accessToken: null, profile: null })
    }

    if (!authListenerAttached) {
      authListenerAttached = true
      supabase.auth.onAuthStateChange(async (_event, nextSession) => {
        if (nextSession?.user) {
          const profile = await loadSupabaseProfile(
            nextSession.user.id,
            nextSession.user.email || '',
            nextSession.user.user_metadata
          )
          set({
            initialized: true,
            accessToken: nextSession.access_token,
            profile,
          })
        } else {
          set({
            initialized: true,
            accessToken: null,
            profile: null,
          })
        }
      })
    }
  },

  refreshProfile: async () => {
    const current = get().profile
    if (!supabase || !current) return
    const fresh = await loadSupabaseProfile(current.id, current.email)
    set({ profile: fresh })
  },

  signInLive: async () => {
    return {
      error: 'Direct sign-in is disabled. Open this workspace from Zivic Nexus.',
    }
  },

  signUpLive: async () => {
    return {
      error: 'Direct sign-up is disabled. Open this workspace from Zivic Nexus.',
    }
  },

  signOutLive: async () => {
    if (supabase) await supabase.auth.signOut()
    set({
      accessToken: null,
      profile: null,
    })
  },
}))
