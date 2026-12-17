import { create } from 'zustand'
import {
  supabase,
  type DailyWasteLog,
  type PublicImpactSummary,
  type RegisteredVendor,
  type UserProfile,
  type WasteAuditEntry,
  type WasteSite,
} from '@/lib/supabase'
import {
  getZnBridgeCredentials,
  requestZnEmbedRefresh,
} from '@/lib/zn-embed-bridge'

async function callZnWorkspaceApi<T>(
  method: 'GET' | 'POST',
  body?: Record<string, unknown>
): Promise<{ data?: T; error?: string }> {
  const creds = getZnBridgeCredentials()
  if (!creds) return { error: 'Zivic Nexus workspace session not ready.' }
  try {
    const res = await fetch(`${creds.apiOrigin}/api/inquiries/embed-workspace`, {
      method,
      headers: {
        Authorization: `Bearer ${creds.token}`,
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(method === 'POST' ? { body: JSON.stringify(body || {}) } : {}),
    })
    const json = (await res.json().catch(() => ({}))) as T & {
      ok?: boolean
      error?: string
    }
    if (!res.ok) {
      if (res.status === 401) requestZnEmbedRefresh()
      return { error: json.error || `Workspace request failed (${res.status})` }
    }
    return { data: json }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'Unable to reach Zivic Nexus workspace API.',
    }
  }
}

export interface NewWasteLogInput {
  site_id: string
  log_date: string
  vendor_id?: string | null
  collector_name: string
  wet_kg: number
  dry_kg: number
  sanitary_kg: number
  special_care_kg: number
  horticulture_kg: number
  compost_output_kg: number
  biogas_output_m3: number
  handover_mode: DailyWasteLog['handover_mode']
  gst_invoice_no?: string
  ebwgr_cert_ref?: string
  gps_lat?: number | null
  gps_lng?: number | null
  overview_photo_url?: string | null
  status: 'draft' | 'submitted'
  notes?: string
}

export interface NewSiteInput {
  org_name: string
  org_category:
    | 'hotel'
    | 'hospital'
    | 'rwa_society'
    | 'college_school'
    | 'mall_commercial'
    | 'banquet_hall'
    | 'office_campus'
    | 'other'
  cpcb_bwg_id?: string
  gstin?: string
  site_name: string
  address: string
  ward_no?: string
  city: string
  onsite_facility_type: WasteSite['onsite_facility_type']
  onsite_capacity_kg_day: number
  latitude?: number | null
  longitude?: number | null
}

export interface NewVendorInput {
  company_name: string
  registration_type: RegisteredVendor['registration_type']
  registration_number: string
  registration_valid_until?: string
  gstin?: string
  city: string
  streams_handled: string[]
  contact_name?: string
  contact_phone?: string
  contact_email?: string
}

interface WasteDataState {
  sites: WasteSite[]
  vendors: RegisteredVendor[]
  logs: DailyWasteLog[]
  auditTrail: WasteAuditEntry[]
  loading: boolean
  lastError: string | null
  loadData: (profile: UserProfile | null) => Promise<void>
  addLog: (
    input: NewWasteLogInput,
    profile: UserProfile
  ) => Promise<{ error?: string }>
  correctLog: (
    logId: string,
    patch: {
      wet_kg: number
      dry_kg: number
      sanitary_kg: number
      special_care_kg: number
      horticulture_kg: number
      compost_output_kg: number
      status: DailyWasteLog['status']
      edit_reason: string
    },
    profile: UserProfile
  ) => Promise<{ error?: string }>
  verifyLogAsVendor: (
    logId: string,
    profile: UserProfile
  ) => Promise<{ error?: string }>
  createSite: (
    input: NewSiteInput,
    profile: UserProfile,
    onOrgLinked?: () => Promise<void>
  ) => Promise<{ error?: string }>
  createVendor: (
    input: NewVendorInput,
    profile: UserProfile
  ) => Promise<{ error?: string }>
  updateSitePhoto: (siteId: string, photoUrl: string) => Promise<void>
}

export const useWasteDataStore = create<WasteDataState>((set, get) => ({
  sites: [],
  vendors: [],
  logs: [],
  auditTrail: [],
  loading: false,
  lastError: null,

  loadData: async (profile) => {
    if (!profile) {
      set({
        sites: [],
        vendors: [],
        logs: [],
        auditTrail: [],
        loading: false,
        lastError: null,
      })
      return
    }

    const bridge = getZnBridgeCredentials()
    if (bridge) {
      set({ loading: true, lastError: null })
      const { data, error } = await callZnWorkspaceApi<{
        sites?: WasteSite[]
        vendors?: RegisteredVendor[]
        logs?: DailyWasteLog[]
        auditTrail?: WasteAuditEntry[]
      }>('GET')
      if (error) {
        set({ loading: false, lastError: error })
        return
      }
      set({
        sites: data?.sites || [],
        vendors: data?.vendors || [],
        logs: data?.logs || [],
        auditTrail: data?.auditTrail || [],
        loading: false,
        lastError: null,
      })
      return
    }

    if (!supabase) {
      set({
        sites: [],
        vendors: [],
        logs: [],
        auditTrail: [],
        loading: false,
        lastError: null,
      })
      return
    }

    set({ loading: true, lastError: null })
    try {
      const activeSiteId =
        typeof window !== 'undefined'
          ? sessionStorage.getItem('zn_active_site_id')
          : null
      const activeVendorId =
        typeof window !== 'undefined'
          ? sessionStorage.getItem('zn_active_vendor_id')
          : null

      let sitesQuery = supabase
        .from('sites')
        .select('*, bwg_organizations(name)')
        .order('created_at', { ascending: false })
      let vendorsQuery = supabase
        .from('registered_vendors')
        .select('*')
        .order('company_name', { ascending: true })
      let logsQuery = supabase
        .from('daily_waste_logs')
        .select('*, sites(name), registered_vendors(company_name)')
        .order('log_date', { ascending: false })
        .limit(200)
      let auditQuery = supabase
        .from('waste_log_audit_trail')
        .select('*, sites(name)')
        .order('edited_at', { ascending: false })
        .limit(100)

      if (activeSiteId) {
        sitesQuery = sitesQuery.eq('id', activeSiteId)
        logsQuery = logsQuery.eq('site_id', activeSiteId)
        auditQuery = auditQuery.eq('site_id', activeSiteId)
      }
      if (activeVendorId) {
        vendorsQuery = vendorsQuery.eq('id', activeVendorId)
      }

      const [sitesRes, vendorsRes, logsRes, auditRes] = await Promise.all([
        sitesQuery,
        vendorsQuery,
        logsQuery,
        auditQuery,
      ])

      if (sitesRes.error) throw sitesRes.error
      if (vendorsRes.error) throw vendorsRes.error
      if (logsRes.error) throw logsRes.error
      if (auditRes.error) throw auditRes.error

      const sites: WasteSite[] = (sitesRes.data || []).map((row) => ({
        ...(row as WasteSite),
        org_name: (row as { bwg_organizations?: { name?: string } })
          .bwg_organizations?.name,
      }))
      const logs: DailyWasteLog[] = (logsRes.data || []).map((row) => ({
        ...(row as DailyWasteLog),
        site_name: (row as { sites?: { name?: string } }).sites?.name,
        vendor_name: (
          row as { registered_vendors?: { company_name?: string } }
        ).registered_vendors?.company_name,
      }))
      const auditTrail: WasteAuditEntry[] = (auditRes.data || []).map((row) => ({
        ...(row as WasteAuditEntry),
        site_name: (row as { sites?: { name?: string } }).sites?.name,
      }))

      set({
        sites,
        vendors: (vendorsRes.data || []) as RegisteredVendor[],
        logs,
        auditTrail,
        loading: false,
      })
    } catch (err) {
      set({
        loading: false,
        lastError:
          err instanceof Error
            ? err.message
            : 'Unable to load Supabase data. Ensure 001_swm2026_schema.sql has been executed.',
      })
    }
  },

  addLog: async (input, profile) => {
    if (profile.role === 'nagar_nigam') {
      return { error: 'Nagar Nigam (ULB) role is strictly read-only.' }
    }
    if (getZnBridgeCredentials()) {
      const { data, error } = await callZnWorkspaceApi<{ logs?: DailyWasteLog[] }>(
        'POST',
        { action: 'addLog', payload: input as unknown as Record<string, unknown> }
      )
      if (error) return { error }
      if (data?.logs) set({ logs: data.logs })
      else await get().loadData(profile)
      return {}
    }
    if (!supabase) return { error: 'Supabase is not configured.' }

    const { error } = await supabase.from('daily_waste_logs').insert({
      site_id: input.site_id,
      log_date: input.log_date,
      submitted_by: profile.id,
      submitted_by_name: profile.full_name,
      vendor_id: input.vendor_id || null,
      collector_name: input.collector_name,
      wet_kg: input.wet_kg,
      dry_kg: input.dry_kg,
      sanitary_kg: input.sanitary_kg,
      special_care_kg: input.special_care_kg,
      horticulture_kg: input.horticulture_kg,
      compost_output_kg: input.compost_output_kg,
      biogas_output_m3: input.biogas_output_m3,
      handover_mode: input.handover_mode,
      gst_invoice_no: input.gst_invoice_no || null,
      ebwgr_cert_ref: input.ebwgr_cert_ref || null,
      gps_lat: input.gps_lat ?? null,
      gps_lng: input.gps_lng ?? null,
      overview_photo_url: input.overview_photo_url || null,
      status: input.status,
      notes: input.notes || null,
    })
    if (error) return { error: error.message }
    await get().loadData(profile)
    return {}
  },

  correctLog: async (logId, patch, profile) => {
    if (!['bwg_owner', 'platform_admin'].includes(profile.role)) {
      return {
        error: 'Only BWG Owner or Platform Admin can correct submitted weights.',
      }
    }
    if (getZnBridgeCredentials()) {
      const { data, error } = await callZnWorkspaceApi<{
        logs?: DailyWasteLog[]
        auditTrail?: WasteAuditEntry[]
      }>('POST', { action: 'correctLog', payload: { logId, patch } })
      if (error) return { error }
      set((s) => ({
        logs: data?.logs || s.logs,
        auditTrail: data?.auditTrail || s.auditTrail,
      }))
      return {}
    }
    if (!supabase) return { error: 'Supabase is not configured.' }

    const { error } = await supabase
      .from('daily_waste_logs')
      .update({
        wet_kg: patch.wet_kg,
        dry_kg: patch.dry_kg,
        sanitary_kg: patch.sanitary_kg,
        special_care_kg: patch.special_care_kg,
        horticulture_kg: patch.horticulture_kg,
        compost_output_kg: patch.compost_output_kg,
        status: patch.status,
        edit_reason: patch.edit_reason,
      })
      .eq('id', logId)
    if (error) return { error: error.message }
    await get().loadData(profile)
    return {}
  },

  verifyLogAsVendor: async (logId, profile) => {
    if (!['vendor', 'platform_admin'].includes(profile.role)) {
      return { error: 'Only Registered Vendors can sign off pickups.' }
    }
    if (getZnBridgeCredentials()) {
      const { data, error } = await callZnWorkspaceApi<{
        logs?: DailyWasteLog[]
        auditTrail?: WasteAuditEntry[]
      }>('POST', { action: 'verifyLogAsVendor', payload: { logId } })
      if (error) return { error }
      set((s) => ({
        logs: data?.logs || s.logs,
        auditTrail: data?.auditTrail || s.auditTrail,
      }))
      return {}
    }
    if (!supabase) return { error: 'Supabase is not configured.' }
    const { error } = await supabase
      .from('daily_waste_logs')
      .update({
        status: 'verified_by_vendor',
        vendor_verified_at: new Date().toISOString(),
        vendor_verified_by: profile.id,
        edit_reason: 'Verified & signed off by registered vendor',
      })
      .eq('id', logId)
    if (error) return { error: error.message }
    await get().loadData(profile)
    return {}
  },

  createSite: async (input, profile, onOrgLinked) => {
    if (!['bwg_owner', 'platform_admin'].includes(profile.role)) {
      return { error: 'Only BWG Owners or Platform Admins can add sites.' }
    }
    if (getZnBridgeCredentials()) {
      const { data, error } = await callZnWorkspaceApi<{ sites?: WasteSite[] }>(
        'POST',
        { action: 'createSite', payload: input as unknown as Record<string, unknown> }
      )
      if (error) return { error }
      if (data?.sites) set({ sites: data.sites })
      else await get().loadData(profile)
      if (onOrgLinked) await onOrgLinked()
      return {}
    }
    if (!supabase) return { error: 'Supabase is not configured.' }

    let orgId = profile.bwg_org_id
    if (!orgId) {
      const { data: orgData, error: orgErr } = await supabase
        .from('bwg_organizations')
        .insert({
          name: input.org_name.trim(),
          category: input.org_category,
          cpcb_bwg_id: input.cpcb_bwg_id?.trim() || null,
          gstin: input.gstin?.trim() || null,
          city: input.city.trim() || 'Lucknow',
          ulb_code: profile.ulb_code || 'LMC_LUCKNOW',
        })
        .select('id')
        .single()
      if (orgErr) return { error: orgErr.message }
      orgId = orgData.id as string

      const { error: profErr } = await supabase
        .from('profiles')
        .update({ bwg_org_id: orgId })
        .eq('id', profile.id)
      if (profErr) return { error: profErr.message }
      if (onOrgLinked) await onOrgLinked()
    }

    const { error: siteErr } = await supabase.from('sites').insert({
      bwg_org_id: orgId,
      name: input.site_name.trim(),
      address: input.address.trim(),
      ward_no: input.ward_no?.trim() || null,
      city: input.city.trim() || 'Lucknow',
      ulb_code: profile.ulb_code || 'LMC_LUCKNOW',
      onsite_facility_type: input.onsite_facility_type,
      onsite_capacity_kg_day: input.onsite_capacity_kg_day || 0,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      geo_tagged_at:
        input.latitude && input.longitude ? new Date().toISOString() : null,
    })
    if (siteErr) return { error: siteErr.message }
    await get().loadData({ ...profile, bwg_org_id: orgId })
    return {}
  },

  createVendor: async (input, profile) => {
    if (profile.role === 'nagar_nigam') {
      return { error: 'Nagar Nigam (ULB) role is read-only.' }
    }
    if (getZnBridgeCredentials()) {
      const { data, error } = await callZnWorkspaceApi<{
        vendors?: RegisteredVendor[]
      }>('POST', {
        action: 'createVendor',
        payload: input as unknown as Record<string, unknown>,
      })
      if (error) return { error }
      if (data?.vendors) set({ vendors: data.vendors })
      else await get().loadData(profile)
      return {}
    }
    if (!supabase) return { error: 'Supabase is not configured.' }

    const { error } = await supabase.from('registered_vendors').insert({
      company_name: input.company_name.trim(),
      registration_type: input.registration_type,
      registration_number: input.registration_number.trim(),
      registration_valid_until: input.registration_valid_until || null,
      gstin: input.gstin?.trim() || null,
      city: input.city.trim() || 'Lucknow',
      ulb_code: profile.ulb_code || 'LMC_LUCKNOW',
      streams_handled:
        input.streams_handled.length > 0 ? input.streams_handled : ['wet', 'dry'],
      contact_name: input.contact_name?.trim() || null,
      contact_phone: input.contact_phone?.trim() || null,
      contact_email: input.contact_email?.trim() || null,
      verified_by_platform: profile.role === 'platform_admin',
    })
    if (error) return { error: error.message }
    await get().loadData(profile)
    return {}
  },

  updateSitePhoto: async (siteId, photoUrl) => {
    if (getZnBridgeCredentials()) {
      const { data } = await callZnWorkspaceApi<{ sites?: WasteSite[] }>(
        'POST',
        { action: 'updateSitePhoto', payload: { siteId, photoUrl } }
      )
      if (data?.sites) {
        set({ sites: data.sites })
        return
      }
    }
    if (!supabase) return
    await supabase
      .from('sites')
      .update({ setup_photo_url: photoUrl })
      .eq('id', siteId)
    set((s) => ({
      sites: s.sites.map((st) =>
        st.id === siteId ? { ...st, setup_photo_url: photoUrl } : st
      ),
    }))
  },
}))

export async function fetchPublicImpactSummary(): Promise<PublicImpactSummary> {
  if (supabase) {
    const { data, error } = await supabase.rpc('get_public_impact_summary')
    if (!error && data) {
      return data as PublicImpactSummary
    }
  }
  return {
    total_kg_logged: 0,
    total_wet_kg: 0,
    total_dry_kg: 0,
    total_compost_kg: 0,
    total_co2_saved_kg: 0,
    total_submissions: 0,
    active_sites: 0,
    registered_vendors: 0,
  }
}

/**
 * UTF-8 BOM CSV export so Microsoft Excel opens Hindi + English cleanly.
 */
export function exportLogsToCsv(
  logs: DailyWasteLog[],
  fileName = 'zivic-swm2026-logs.csv'
) {
  const headers = [
    'Date',
    'Site',
    'Submitted By',
    'Registered Vendor',
    'Collector',
    'Wet (kg)',
    'Dry (kg)',
    'Sanitary (kg)',
    'Special Care (kg)',
    'Horticulture (kg)',
    'Total (kg)',
    'Compost Output (kg)',
    'Biogas Output (m3)',
    'Est CO2e Saved (kg)',
    'Handover Mode',
    'GST Invoice #',
    'EBWGR Cert Ref',
    'GPS Lat',
    'GPS Lng',
    'Status',
    'Photo URL',
    'Notes',
  ]

  const escape = (val: unknown) => {
    const str = String(val ?? '')
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
  }

  const rows = logs.map((l) =>
    [
      l.log_date,
      l.site_name || l.site_id,
      l.submitted_by_name || '',
      l.vendor_name || '',
      l.collector_name,
      l.wet_kg,
      l.dry_kg,
      l.sanitary_kg,
      l.special_care_kg,
      l.horticulture_kg,
      l.total_kg,
      l.compost_output_kg,
      l.biogas_output_m3,
      l.estimated_co2_saved_kg,
      l.handover_mode,
      l.gst_invoice_no || '',
      l.ebwgr_cert_ref || '',
      l.gps_lat ?? '',
      l.gps_lng ?? '',
      l.status,
      l.overview_photo_url || '',
      l.notes || '',
    ]
      .map(escape)
      .join(',')
  )

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}
