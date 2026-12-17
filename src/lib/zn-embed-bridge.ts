import type {
  DailyWasteLog,
  RegisteredVendor,
  UserProfile,
  WasteAuditEntry,
  WasteSite,
} from '@/lib/supabase'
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

let cachedToken: string | null = null
let cachedApiOrigin: string | null = null
let bridgeInitialized = false
let authCompleted = false
let exchangeInFlight = false

export function getZnBridgeCredentials(): {
  token: string
  apiOrigin: string
} | null {
  if (cachedToken && cachedApiOrigin) {
    return { token: cachedToken, apiOrigin: cachedApiOrigin }
  }
  if (typeof window !== 'undefined') {
    const t = sessionStorage.getItem('zn_embed_token')
    const o = sessionStorage.getItem('zn_api_origin')
    if (t && o) {
      cachedToken = t
      cachedApiOrigin = o
      return { token: t, apiOrigin: o }
    }
  }
  return null
}

export function requestZnEmbedAuth(): void {
  if (typeof window === 'undefined' || window.self === window.top) return
  window.parent.postMessage({ type: 'ZN_EMBED_READY' }, '*')
}

export function requestZnEmbedRefresh(): void {
  if (typeof window === 'undefined' || window.self === window.top) return
  window.parent.postMessage({ type: 'ZN_EMBED_REFRESH_REQUEST' }, '*')
}

async function hydrateFromZivicNexus(
  token: string,
  apiOrigin: string
): Promise<void> {
  if (exchangeInFlight) return
  exchangeInFlight = true
  useWmAuthStore.getState().setEmbedError(null)

  try {
    cachedToken = token
    cachedApiOrigin = apiOrigin
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('zn_embed_token', token)
      sessionStorage.setItem('zn_api_origin', apiOrigin)
    }

    const res = await fetch(`${apiOrigin}/api/inquiries/embed-workspace`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean
      error?: string
      profile?: UserProfile
      activeSiteId?: string
      activeVendorId?: string
      accessMode?: string
      inquiryId?: string
      sites?: WasteSite[]
      vendors?: RegisteredVendor[]
      logs?: DailyWasteLog[]
      auditTrail?: WasteAuditEntry[]
    }

    if (!res.ok || !data.ok || !data.profile) {
      if (res.status === 401) {
        requestZnEmbedRefresh()
      }
      useWmAuthStore
        .getState()
        .setEmbedError(
          data.error || 'Failed to verify Zivic Nexus workspace session.'
        )
      return
    }

    if (typeof window !== 'undefined') {
      if (data.activeSiteId) {
        sessionStorage.setItem('zn_active_site_id', data.activeSiteId)
      }
      if (data.activeVendorId) {
        sessionStorage.setItem('zn_active_vendor_id', data.activeVendorId)
      }
      if (data.accessMode) {
        sessionStorage.setItem('zn_access_mode', data.accessMode)
      }
      if (data.inquiryId) {
        sessionStorage.setItem('zn_inquiry_id', data.inquiryId)
      }
      sessionStorage.setItem('zn_viewer_role', data.profile.role)
    }

    useWmAuthStore.setState({
      initialized: true,
      accessToken: token,
      profile: data.profile,
      embedError: null,
    })

    useWasteDataStore.setState({
      sites: data.sites || [],
      vendors: data.vendors || [],
      logs: data.logs || [],
      auditTrail: data.auditTrail || [],
      loading: false,
      lastError: null,
    })

    authCompleted = true
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[ZN-Embed Bridge] workspace hydration error:', err)
    useWmAuthStore
      .getState()
      .setEmbedError('Unable to reach Zivic Nexus workspace service.')
  } finally {
    exchangeInFlight = false
  }
}

export function initZnEmbedBridge(): void {
  if (bridgeInitialized || typeof window === 'undefined' || !isZnEmbedMode()) {
    return
  }
  bridgeInitialized = true

  const onMessage = async (event: MessageEvent) => {
    if (!isAllowedOrigin(event.origin)) return
    if (event.data?.type !== 'ZN_EMBED_AUTH' || !event.data?.token) return

    if (event.data.theme === 'dark' || event.data.theme === 'light') {
      const root = document.documentElement
      root.classList.remove('light', 'dark')
      root.classList.add(event.data.theme)
    }

    const apiOrigin =
      typeof event.data.apiOrigin === 'string' &&
      isAllowedOrigin(event.data.apiOrigin)
        ? event.data.apiOrigin
        : event.origin

    await hydrateFromZivicNexus(String(event.data.token), apiOrigin)
  }

  window.addEventListener('message', onMessage)
  requestZnEmbedAuth()

  // Retry ZN_EMBED_READY briefly in case parent listener attaches after iframe mount
  let attempts = 0
  const retryTimer = window.setInterval(() => {
    attempts += 1
    if (authCompleted || attempts >= 10) {
      window.clearInterval(retryTimer)
      return
    }
    if (!exchangeInFlight) {
      requestZnEmbedAuth()
    }
  }, 500)
}
