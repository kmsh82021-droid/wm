import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export type UserRole =
  | 'platform_admin'
  | 'bwg_owner'
  | 'site_manager'
  | 'vendor'
  | 'nagar_nigam'

export type LogStatus = 'draft' | 'submitted' | 'verified_by_vendor' | 'locked'

export interface UserProfile {
  id: string
  email: string
  full_name: string
  phone?: string | null
  role: UserRole
  bwg_org_id?: string | null
  vendor_id?: string | null
  ulb_code?: string | null
  preferred_lang?: 'en' | 'hi'
}

export interface BwgOrganization {
  id: string
  name: string
  category: string
  cpcb_bwg_id?: string | null
  gstin?: string | null
  floor_area_sqm?: number | null
  daily_water_lpd?: number | null
  compliance_mode: 'onsite_wet' | 'ebwgr_exempt' | 'hybrid'
  city: string
  ulb_code: string
}

export interface RegisteredVendor {
  id: string
  company_name: string
  registration_type: 'cpcb_portal' | 'uppcb_authorized' | 'ulb_empaneled' | 'oem_amc'
  registration_number: string
  registration_valid_until?: string | null
  gstin?: string | null
  city: string
  ulb_code: string
  streams_handled: string[]
  contact_name?: string | null
  contact_phone?: string | null
  contact_email?: string | null
  verified_by_platform: boolean
  logo_url?: string | null
}

export interface WasteSite {
  id: string
  bwg_org_id: string
  org_name?: string
  name: string
  address: string
  ward_no?: string | null
  city: string
  ulb_code: string
  latitude?: number | null
  longitude?: number | null
  onsite_facility_type: 'owc' | 'biogas' | 'composting_pit' | 'none_ebwgr'
  onsite_capacity_kg_day: number
  setup_photo_url?: string | null
  active: boolean
}

export interface DailyWasteLog {
  id: string
  site_id: string
  site_name?: string
  log_date: string
  submitted_by?: string | null
  submitted_by_name?: string | null
  vendor_id?: string | null
  vendor_name?: string | null
  collector_name: string
  wet_kg: number
  dry_kg: number
  sanitary_kg: number
  special_care_kg: number
  horticulture_kg: number
  compost_output_kg: number
  biogas_output_m3: number
  total_kg: number
  estimated_co2_saved_kg: number
  handover_mode: 'onsite_processed' | 'registered_vendor' | 'ulb_collection' | 'hybrid'
  gst_invoice_no?: string | null
  ebwgr_cert_ref?: string | null
  gps_lat?: number | null
  gps_lng?: number | null
  overview_photo_url?: string | null
  status: LogStatus
  edit_reason?: string | null
  notes?: string | null
  created_at: string
  updated_at?: string
}

export interface WasteAuditEntry {
  id: string
  log_id: string
  site_id: string
  site_name?: string
  editor_name: string
  editor_role: string
  old_values: Record<string, unknown>
  new_values: Record<string, unknown>
  reason?: string | null
  edited_at: string
}

export interface PublicImpactSummary {
  total_kg_logged: number
  total_wet_kg: number
  total_dry_kg: number
  total_compost_kg: number
  total_co2_saved_kg: number
  total_submissions: number
  active_sites: number
  registered_vendors: number
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as
  | string
  | undefined

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
