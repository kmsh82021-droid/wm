import { supabase } from '@/lib/supabase'
import { useWmAuthStore } from '@/stores/wm-auth-store'
import { useWasteDataStore } from '@/lib/waste-data'

const ALLOWED_PARENT_ORIGINS = [
  'https://zivicnexus.com',
  'https://www.zivicnexus.com',
  'http://localhost:3000',
]

function isAllowedOrigin(origin: string): boolean {
  if (ALLOWED_PARENT_ORIGINS.includes(origin)) return true
  try {
    const url = new URL(origin)
    return url.hostname.endsWith('.zivicnexus.com')
  } catch {
    return false
  }
}

export function isZnEmbedMode(): boolean {
  if (typeof window === 'undefined') return false
  const hasParam = new URLSearchParams(window.location.search).get('zn_embed') === '1'
  const isFramed = window.self !== window.top
  return hasParam || isFramed
}

let bridgeInitialized = false
let authCompleted = false
let exchangeInFlight = false

export function requestZnEmbedAuth(): void {
  if (typeof window === 'undefined' || window.self === window.top) return
  window.parent.postMessage({ type: 'ZN_EMBED_READY' }, '*')
}

export function initZnEmbedBridge(): void {
  if (bridgeInitialized || typeof window === 'undefined' || !isZnEmbedMode()) {
    return
  }
  bridgeInitialized = true

  const onMessage = async (event: MessageEvent) => {
    if (!isAllowedOrigin(event.origin)) return
    if (event.data?.type !== 'ZN_EMBED_AUTH' || !event.data?.token) return

    // Sync light/dark theme from Zivic Nexus parent
    if (event.data.theme === 'dark' || event.data.theme === 'light') {
      const root = document.documentElement
      root.classList.remove('light', 'dark')
      root.classList.add(event.data.theme)
    }

    if (exchangeInFlight) return
    exchangeInFlight = true
    useWmAuthStore.getState().setEmbedError(null)

    try {
      const res = await fetch('/api/auth/zn-embed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: event.data.token }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        token_hash?: string
        active_site_id?: string
        vendor_id?: string
        access_mode?: string
        zn_inquiry_id?: string
        role?: string
      }

      if (!res.ok || !data.ok) {
        useWmAuthStore
          .getState()
          .setEmbedError(data.error || 'Failed to verify Zivic Nexus workspace session.')
        return
      }

      if (data.active_site_id) {
        sessionStorage.setItem('zn_active_site_id', data.active_site_id)
      }
      if (data.vendor_id) {
        sessionStorage.setItem('zn_active_vendor_id', data.vendor_id)
      }
      if (data.access_mode) {
        sessionStorage.setItem('zn_access_mode', data.access_mode)
      }
      if (data.zn_inquiry_id) {
        sessionStorage.setItem('zn_inquiry_id', data.zn_inquiry_id)
      }
      if (data.role) {
        sessionStorage.setItem('zn_viewer_role', data.role)
      }

      if (supabase && data.token_hash) {
        const { error: otpErr } = await supabase.auth.verifyOtp({
          token_hash: data.token_hash,
          type: 'magiclink',
        })
        if (otpErr) {
          useWmAuthStore
            .getState()
            .setEmbedError(`Workspace login handoff failed: ${otpErr.message}`)
          return
        }
        await useWmAuthStore.getState().initAuth()
        const freshProfile = useWmAuthStore.getState().profile
        if (freshProfile) {
          await useWasteDataStore.getState().loadData(freshProfile)
        }
        authCompleted = true
      } else {
        useWmAuthStore
          .getState()
          .setEmbedError('Workspace authentication token missing from bridge response.')
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[ZN-Embed Bridge] auth exchange error:', err)
      useWmAuthStore
        .getState()
        .setEmbedError('Unable to reach workspace authentication service.')
    } finally {
      exchangeInFlight = false
    }
  }

  window.addEventListener('message', onMessage)
  requestZnEmbedAuth()

  // Retry ZN_EMBED_READY briefly in case parent listener attaches after iframe mount
  let attempts = 0
  const retryTimer = window.setInterval(() => {
    attempts += 1
    if (authCompleted || attempts >= 8) {
      window.clearInterval(retryTimer)
      return
    }
    if (!exchangeInFlight) {
      requestZnEmbedAuth()
    }
  }, 600)
}
