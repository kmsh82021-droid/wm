import { create } from 'zustand'
import { supabase, type UserProfile, type UserRole } from '@/lib/supabase'

interface WmAuthState {
  initialized: boolean
  accessToken: string | null
  profile: UserProfile | null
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

  initAuth: async () => {
    if (!supabase) {
      set({ initialized: true, profile: null, accessToken: null })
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
    } else {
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
        initialized: true,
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
        initialized: true,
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
      accessToken: null,
      profile: null,
    })
  },
}))
