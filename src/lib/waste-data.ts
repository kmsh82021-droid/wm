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

// Realistic Lucknow pilot seed dataset (mirrors supabase/migrations/002_demo_seed_lucknow.sql)
const INITIAL_VENDORS: RegisteredVendor[] = [
  {
    id: '22222222-2222-4222-8222-222222222201',
    company_name: 'Zivic Verified Wet & OWC Partners (Lucknow)',
    registration_type: 'ulb_empaneled',
    registration_number: 'LMC-SWM-2026-V014',
    registration_valid_until: '2029-03-31',
    gstin: '09AAACZ5521K1Z9',
    city: 'Lucknow',
    ulb_code: 'LMC_LUCKNOW',
    streams_handled: ['wet', 'horticulture'],
    contact_name: 'Amit Verma',
    contact_phone: '+91-9839000111',
    contact_email: 'ops@zivicnexus.com',
    verified_by_platform: true,
  },
  {
    id: '22222222-2222-4222-8222-222222222202',
    company_name: 'Awadh Dry Recyclers & MRF LLP',
    registration_type: 'uppcb_authorized',
    registration_number: 'UPPCB-MRF-LKO-2026-07',
    registration_valid_until: '2028-12-31',
    gstin: '09AADCA7781P1Z4',
    city: 'Lucknow',
    ulb_code: 'LMC_LUCKNOW',
    streams_handled: ['dry', 'special_care'],
    contact_name: 'Rajesh Tiwari',
    contact_phone: '+91-9415000222',
    contact_email: 'dispatch@awadhmrf.in',
    verified_by_platform: true,
  },
  {
    id: '22222222-2222-4222-8222-222222222203',
    company_name: 'Lucknow Sanitary & Bio-Safe Processing',
    registration_type: 'cpcb_portal',
    registration_number: 'CPCB-SAN-UP-2026-019',
    registration_valid_until: '2028-06-30',
    gstin: '09AAECS3310D1Z8',
    city: 'Lucknow',
    ulb_code: 'LMC_LUCKNOW',
    streams_handled: ['sanitary'],
    contact_name: 'Ankur Sharma',
    contact_phone: '+91-8172000333',
    contact_email: 'compliance@biosafelko.in',
    verified_by_platform: true,
  },
]

const INITIAL_SITES: WasteSite[] = [
  {
    id: '33333333-3333-4333-8333-333333333301',
    bwg_org_id: '11111111-1111-4111-8111-111111111101',
    org_name: 'Gomti Grand Hospitality Pvt. Ltd.',
    name: 'Gomti Grand — Vibhuti Khand Tower',
    address: 'Vibhuti Khand, Gomti Nagar, Lucknow 226010',
    ward_no: 'Ward 62',
    city: 'Lucknow',
    ulb_code: 'LMC_LUCKNOW',
    latitude: 26.8664,
    longitude: 81.0046,
    onsite_facility_type: 'owc',
    onsite_capacity_kg_day: 250,
    active: true,
  },
  {
    id: '33333333-3333-4333-8333-333333333302',
    bwg_org_id: '11111111-1111-4111-8111-111111111102',
    org_name: 'Awadh Greens RWA Society',
    name: 'Awadh Greens — Block A & B',
    address: 'Indira Nagar Sector 14, Lucknow 226016',
    ward_no: 'Ward 44',
    city: 'Lucknow',
    ulb_code: 'LMC_LUCKNOW',
    latitude: 26.8851,
    longitude: 80.9924,
    onsite_facility_type: 'composting_pit',
    onsite_capacity_kg_day: 150,
    active: true,
  },
  {
    id: '33333333-3333-4333-8333-333333333303',
    bwg_org_id: '11111111-1111-4111-8111-111111111103',
    org_name: 'Hazratganj Central Plaza',
    name: 'Hazratganj Central Food Court',
    address: 'Mahatma Gandhi Marg, Hazratganj, Lucknow 226001',
    ward_no: 'Ward 18',
    city: 'Lucknow',
    ulb_code: 'LMC_LUCKNOW',
    latitude: 26.8467,
    longitude: 80.9462,
    onsite_facility_type: 'owc',
    onsite_capacity_kg_day: 300,
    active: true,
  },
]

const VENDOR_LINKED_SITE_IDS: Record<string, string[]> = {
  '22222222-2222-4222-8222-222222222201': [
    '33333333-3333-4333-8333-333333333301',
    '33333333-3333-4333-8333-333333333302',
  ],
}

function daysAgoIso(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

function calcTotal(l: {
  wet_kg: number
  dry_kg: number
  sanitary_kg: number
  special_care_kg: number
  horticulture_kg: number
}) {
  return Number(
    (
      l.wet_kg +
      l.dry_kg +
      l.sanitary_kg +
      l.special_care_kg +
      l.horticulture_kg
    ).toFixed(2)
  )
}

function calcCo2(l: {
  wet_kg: number
  dry_kg: number
  horticulture_kg: number
}) {
  return Number(
    (l.wet_kg * 0.55 + l.dry_kg * 1.2 + l.horticulture_kg * 0.45).toFixed(2)
  )
}

const INITIAL_LOGS: DailyWasteLog[] = [
  {
    id: '44444444-4444-4444-8444-444444444401',
    site_id: '33333333-3333-4333-8333-333333333301',
    site_name: 'Gomti Grand — Vibhuti Khand Tower',
    log_date: daysAgoIso(4),
    submitted_by_name: 'Priya Verma',
    vendor_id: '22222222-2222-4222-8222-222222222201',
    vendor_name: 'Zivic Verified Wet & OWC Partners (Lucknow)',
    collector_name: 'Ramesh Kumar',
    wet_kg: 148.5,
    dry_kg: 62,
    sanitary_kg: 9.5,
    special_care_kg: 3.2,
    horticulture_kg: 18,
    compost_output_kg: 31,
    biogas_output_m3: 0,
    total_kg: 241.2,
    estimated_co2_saved_kg: 164.18,
    handover_mode: 'hybrid',
    gst_invoice_no: 'INV-LKO-26-401',
    gps_lat: 26.8664,
    gps_lng: 81.0046,
    status: 'verified_by_vendor',
    notes: 'OWC batch #42 completed cleanly',
    created_at: new Date(Date.now() - 4 * 86400_000).toISOString(),
  },
  {
    id: '44444444-4444-4444-8444-444444444402',
    site_id: '33333333-3333-4333-8333-333333333301',
    site_name: 'Gomti Grand — Vibhuti Khand Tower',
    log_date: daysAgoIso(3),
    submitted_by_name: 'Priya Verma',
    vendor_id: '22222222-2222-4222-8222-222222222201',
    vendor_name: 'Zivic Verified Wet & OWC Partners (Lucknow)',
    collector_name: 'Ramesh Kumar',
    wet_kg: 162,
    dry_kg: 58.5,
    sanitary_kg: 10,
    special_care_kg: 2,
    horticulture_kg: 14.5,
    compost_output_kg: 34.5,
    biogas_output_m3: 0,
    total_kg: 247,
    estimated_co2_saved_kg: 165.83,
    handover_mode: 'hybrid',
    gst_invoice_no: 'INV-LKO-26-402',
    gps_lat: 26.8664,
    gps_lng: 81.0046,
    status: 'verified_by_vendor',
    notes: 'Banquet weekend load processed',
    created_at: new Date(Date.now() - 3 * 86400_000).toISOString(),
  },
  {
    id: '44444444-4444-4444-8444-444444444403',
    site_id: '33333333-3333-4333-8333-333333333301',
    site_name: 'Gomti Grand — Vibhuti Khand Tower',
    log_date: daysAgoIso(2),
    submitted_by_name: 'Priya Verma',
    vendor_id: '22222222-2222-4222-8222-222222222202',
    vendor_name: 'Awadh Dry Recyclers & MRF LLP',
    collector_name: 'Mohammad Ali',
    wet_kg: 139,
    dry_kg: 74,
    sanitary_kg: 8.5,
    special_care_kg: 4.1,
    horticulture_kg: 12,
    compost_output_kg: 28,
    biogas_output_m3: 0,
    total_kg: 237.6,
    estimated_co2_saved_kg: 170.65,
    handover_mode: 'hybrid',
    gst_invoice_no: 'INV-LKO-26-403',
    gps_lat: 26.8664,
    gps_lng: 81.0046,
    status: 'submitted',
    notes: 'Cardboard + PET baled & handed over',
    created_at: new Date(Date.now() - 2 * 86400_000).toISOString(),
  },
  {
    id: '44444444-4444-4444-8444-444444444404',
    site_id: '33333333-3333-4333-8333-333333333302',
    site_name: 'Awadh Greens — Block A & B',
    log_date: daysAgoIso(2),
    submitted_by_name: 'Sandeep Mishra',
    vendor_id: '22222222-2222-4222-8222-222222222201',
    vendor_name: 'Zivic Verified Wet & OWC Partners (Lucknow)',
    collector_name: 'Gagan Deep',
    wet_kg: 112,
    dry_kg: 44.5,
    sanitary_kg: 7,
    special_care_kg: 1.5,
    horticulture_kg: 25,
    compost_output_kg: 24,
    biogas_output_m3: 0,
    total_kg: 190,
    estimated_co2_saved_kg: 126.25,
    handover_mode: 'onsite_processed',
    gps_lat: 26.8851,
    gps_lng: 80.9924,
    status: 'verified_by_vendor',
    notes: 'Garden trimmings shredded + compost pit #2',
    created_at: new Date(Date.now() - 2 * 86400_000).toISOString(),
  },
  {
    id: '44444444-4444-4444-8444-444444444405',
    site_id: '33333333-3333-4333-8333-333333333303',
    site_name: 'Hazratganj Central Food Court',
    log_date: daysAgoIso(1),
    submitted_by_name: 'Neha Srivastava',
    vendor_id: '22222222-2222-4222-8222-222222222202',
    vendor_name: 'Awadh Dry Recyclers & MRF LLP',
    collector_name: 'Vijay Singh',
    wet_kg: 194,
    dry_kg: 118,
    sanitary_kg: 14.5,
    special_care_kg: 5.5,
    horticulture_kg: 10,
    compost_output_kg: 41,
    biogas_output_m3: 0,
    total_kg: 342,
    estimated_co2_saved_kg: 252.8,
    handover_mode: 'hybrid',
    gst_invoice_no: 'INV-LKO-26-410',
    gps_lat: 26.8467,
    gps_lng: 80.9462,
    status: 'submitted',
    notes: 'Food court wet waste fed to 300kg OWC',
    created_at: new Date(Date.now() - 86400_000).toISOString(),
  },
]

const INITIAL_AUDIT: WasteAuditEntry[] = [
  {
    id: '55555555-5555-4555-8555-555555555501',
    log_id: '44444444-4444-4444-8444-444444444402',
    site_id: '33333333-3333-4333-8333-333333333301',
    site_name: 'Gomti Grand — Vibhuti Khand Tower',
    editor_name: 'Vikram Singh (BWG Owner)',
    editor_role: 'bwg_owner',
    old_values: { wet_kg: 155, dry_kg: 58.5, status: 'submitted' },
    new_values: { wet_kg: 162, dry_kg: 58.5, status: 'verified_by_vendor' },
    reason: 'Weighbridge recalibration (+7 kg banquet wet load)',
    edited_at: new Date(Date.now() - 2.5 * 86400_000).toISOString(),
  },
]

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

interface WasteDataState {
  sites: WasteSite[]
  vendors: RegisteredVendor[]
  logs: DailyWasteLog[]
  auditTrail: WasteAuditEntry[]
  loading: boolean
  liveSynced: boolean
  lastError: string | null
  loadData: (mode: 'live' | 'demo', profile: UserProfile) => Promise<void>
  addLog: (
    input: NewWasteLogInput,
    mode: 'live' | 'demo',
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
    mode: 'live' | 'demo',
    profile: UserProfile
  ) => Promise<{ error?: string }>
  verifyLogAsVendor: (
    logId: string,
    mode: 'live' | 'demo',
    profile: UserProfile
  ) => Promise<{ error?: string }>
  updateSitePhoto: (
    siteId: string,
    photoUrl: string,
    mode: 'live' | 'demo'
  ) => Promise<void>
}

export function filterSitesForDemoRole(
  allSites: WasteSite[],
  profile: UserProfile
): WasteSite[] {
  if (profile.role === 'platform_admin' || profile.role === 'nagar_nigam') {
    return allSites
  }
  if (profile.role === 'bwg_owner' || profile.role === 'site_manager') {
    return allSites.filter((s) => s.bwg_org_id === profile.bwg_org_id)
  }
  if (profile.role === 'vendor' && profile.vendor_id) {
    const allowed = VENDOR_LINKED_SITE_IDS[profile.vendor_id] || []
    return allSites.filter((s) => allowed.includes(s.id))
  }
  return allSites
}

export const useWasteDataStore = create<WasteDataState>((set, get) => ({
  sites: INITIAL_SITES,
  vendors: INITIAL_VENDORS,
  logs: INITIAL_LOGS,
  auditTrail: INITIAL_AUDIT,
  loading: false,
  liveSynced: false,
  lastError: null,

  loadData: async (mode, profile) => {
    if (mode !== 'live' || !supabase) {
      const visibleSites = filterSitesForDemoRole(INITIAL_SITES, profile)
      const siteIds = new Set(visibleSites.map((s) => s.id))
      set({
        sites: visibleSites,
        vendors: INITIAL_VENDORS,
        logs: get().liveSynced
          ? INITIAL_LOGS.filter((l) => siteIds.has(l.site_id))
          : get().logs.filter((l) => siteIds.has(l.site_id)).length > 0
            ? get().logs.filter((l) => siteIds.has(l.site_id))
            : INITIAL_LOGS.filter((l) => siteIds.has(l.site_id)),
        auditTrail: INITIAL_AUDIT.filter((a) => siteIds.has(a.site_id)),
        liveSynced: false,
        loading: false,
        lastError: null,
      })
      return
    }

    set({ loading: true, lastError: null })
    try {
      const [sitesRes, vendorsRes, logsRes, auditRes] = await Promise.all([
        supabase
          .from('sites')
          .select('*, bwg_organizations(name)')
          .order('created_at', { ascending: false }),
        supabase
          .from('registered_vendors')
          .select('*')
          .order('company_name', { ascending: true }),
        supabase
          .from('daily_waste_logs')
          .select('*, sites(name), registered_vendors(company_name)')
          .order('log_date', { ascending: false })
          .limit(200),
        supabase
          .from('waste_log_audit_trail')
          .select('*, sites(name)')
          .order('edited_at', { ascending: false })
          .limit(100),
      ])

      if (sitesRes.error) throw sitesRes.error
      if (vendorsRes.error) throw vendorsRes.error
      if (logsRes.error) throw logsRes.error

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
        liveSynced: true,
        loading: false,
      })
    } catch (err) {
      set({
        loading: false,
        liveSynced: false,
        lastError:
          err instanceof Error
            ? err.message
            : 'Schema not yet applied in Supabase — showing demo dataset',
      })
    }
  },

  addLog: async (input, mode, profile) => {
    if (profile.role === 'nagar_nigam') {
      return { error: 'Nagar Nigam (ULB) role is strictly read-only.' }
    }
    const site = get().sites.find((s) => s.id === input.site_id)
    const vendor = get().vendors.find((v) => v.id === input.vendor_id)

    if (mode === 'live' && supabase) {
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
      await get().loadData(mode, profile)
      return {}
    }

    // Demo mode local state update
    const newRow: DailyWasteLog = {
      id: crypto.randomUUID(),
      site_id: input.site_id,
      site_name: site?.name || 'Site',
      log_date: input.log_date,
      submitted_by: profile.id,
      submitted_by_name: profile.full_name,
      vendor_id: input.vendor_id || null,
      vendor_name: vendor?.company_name || undefined,
      collector_name: input.collector_name,
      wet_kg: input.wet_kg,
      dry_kg: input.dry_kg,
      sanitary_kg: input.sanitary_kg,
      special_care_kg: input.special_care_kg,
      horticulture_kg: input.horticulture_kg,
      compost_output_kg: input.compost_output_kg,
      biogas_output_m3: input.biogas_output_m3,
      total_kg: calcTotal(input),
      estimated_co2_saved_kg: calcCo2(input),
      handover_mode: input.handover_mode,
      gst_invoice_no: input.gst_invoice_no || null,
      ebwgr_cert_ref: input.ebwgr_cert_ref || null,
      gps_lat: input.gps_lat ?? null,
      gps_lng: input.gps_lng ?? null,
      overview_photo_url: input.overview_photo_url || null,
      status: input.status,
      notes: input.notes || null,
      created_at: new Date().toISOString(),
    }
    set((s) => ({ logs: [newRow, ...s.logs] }))
    return {}
  },

  correctLog: async (logId, patch, mode, profile) => {
    if (!['bwg_owner', 'platform_admin'].includes(profile.role)) {
      return { error: 'Only BWG Owner or Platform Admin can correct submitted weights.' }
    }

    if (mode === 'live' && supabase) {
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
      await get().loadData(mode, profile)
      return {}
    }

    const oldLog = get().logs.find((l) => l.id === logId)
    if (!oldLog) return { error: 'Log not found' }

    const auditEntry: WasteAuditEntry = {
      id: crypto.randomUUID(),
      log_id: logId,
      site_id: oldLog.site_id,
      site_name: oldLog.site_name,
      editor_name: profile.full_name,
      editor_role: profile.role,
      old_values: {
        wet_kg: oldLog.wet_kg,
        dry_kg: oldLog.dry_kg,
        sanitary_kg: oldLog.sanitary_kg,
        special_care_kg: oldLog.special_care_kg,
        status: oldLog.status,
      },
      new_values: {
        wet_kg: patch.wet_kg,
        dry_kg: patch.dry_kg,
        sanitary_kg: patch.sanitary_kg,
        special_care_kg: patch.special_care_kg,
        status: patch.status,
      },
      reason: patch.edit_reason,
      edited_at: new Date().toISOString(),
    }

    set((s) => ({
      logs: s.logs.map((l) =>
        l.id === logId
          ? {
              ...l,
              ...patch,
              total_kg: calcTotal(patch),
              estimated_co2_saved_kg: calcCo2(patch),
              updated_at: new Date().toISOString(),
            }
          : l
      ),
      auditTrail: [auditEntry, ...s.auditTrail],
    }))
    return {}
  },

  verifyLogAsVendor: async (logId, mode, profile) => {
    if (!['vendor', 'platform_admin'].includes(profile.role)) {
      return { error: 'Only Registered Vendors can sign off pickups.' }
    }
    if (mode === 'live' && supabase) {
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
      await get().loadData(mode, profile)
      return {}
    }

    const oldLog = get().logs.find((l) => l.id === logId)
    if (!oldLog) return { error: 'Log not found' }

    set((s) => ({
      logs: s.logs.map((l) =>
        l.id === logId ? { ...l, status: 'verified_by_vendor' } : l
      ),
      auditTrail: [
        {
          id: crypto.randomUUID(),
          log_id: logId,
          site_id: oldLog.site_id,
          site_name: oldLog.site_name,
          editor_name: profile.full_name,
          editor_role: profile.role,
          old_values: { status: oldLog.status },
          new_values: { status: 'verified_by_vendor' },
          reason: 'Verified & signed off by registered vendor (Rule 6g)',
          edited_at: new Date().toISOString(),
        },
        ...s.auditTrail,
      ],
    }))
    return {}
  },

  updateSitePhoto: async (siteId, photoUrl, mode) => {
    if (mode === 'live' && supabase) {
      await supabase
        .from('sites')
        .update({ setup_photo_url: photoUrl })
        .eq('id', siteId)
    }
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
    total_kg_logged: INITIAL_LOGS.reduce((a, b) => a + b.total_kg, 0),
    total_wet_kg: INITIAL_LOGS.reduce((a, b) => a + b.wet_kg, 0),
    total_dry_kg: INITIAL_LOGS.reduce((a, b) => a + b.dry_kg, 0),
    total_compost_kg: INITIAL_LOGS.reduce((a, b) => a + b.compost_output_kg, 0),
    total_co2_saved_kg: Number(
      INITIAL_LOGS.reduce((a, b) => a + b.estimated_co2_saved_kg, 0).toFixed(1)
    ),
    total_submissions: INITIAL_LOGS.length,
    active_sites: INITIAL_SITES.length,
    registered_vendors: INITIAL_VENDORS.length,
  }
}

/**
 * UTF-8 BOM CSV export so Microsoft Excel opens Hindi + English cleanly.
 */
export function exportLogsToCsv(logs: DailyWasteLog[], fileName = 'zivic-swm2026-logs.csv') {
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
