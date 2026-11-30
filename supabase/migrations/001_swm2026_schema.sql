-- ============================================================================
-- Zivic Nexus — Solid Waste Management Rules, 2026 Compliance Ledger Schema
-- Target: Supabase PostgreSQL (Mumbai ap-south-1, Free Tier 500 MB)
-- Roles: platform_admin | bwg_owner | site_manager | vendor | nagar_nigam
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. ENUMS -------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum (
    'platform_admin',
    'bwg_owner',
    'site_manager',
    'vendor',
    'nagar_nigam'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.bwg_category as enum (
    'hotel',
    'hospital',
    'rwa_society',
    'college_school',
    'mall_commercial',
    'banquet_hall',
    'office_campus',
    'other'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.waste_stream as enum (
    'wet',
    'dry',
    'sanitary',
    'special_care',
    'horticulture'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.log_status as enum (
    'draft',
    'submitted',
    'verified_by_vendor',
    'locked'
  );
exception when duplicate_object then null; end $$;

-- 2. ORGANIZATIONS, VENDORS & SITES ------------------------------------------
create table if not exists public.bwg_organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category public.bwg_category not null default 'other',
  cpcb_bwg_id text,                           -- swmp.cpcb.gov.in Registration ID (Rule 6(a))
  gstin text,                                 -- Rule 41(1)(xviii) GSTN cross-audit
  floor_area_sqm numeric(12,2),               -- Rule 3(1)(i) >= 20,000 sqm / Rule 5(2) > 5,000 sqm
  daily_water_lpd numeric(12,2),              -- Rule 3(1)(i) >= 40,000 L/day
  compliance_mode text not null default 'onsite_wet'
    check (compliance_mode in ('onsite_wet', 'ebwgr_exempt', 'hybrid')),
  city text not null default 'Lucknow',
  ulb_code text not null default 'LMC_LUCKNOW',
  created_at timestamptz not null default now()
);

create table if not exists public.registered_vendors (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  registration_type text not null default 'uppcb_authorized'
    check (registration_type in ('cpcb_portal', 'uppcb_authorized', 'ulb_empaneled', 'oem_amc')),
  registration_number text not null,          -- SWM 2026 Rule 6(g) mandatory registration
  registration_valid_until date,
  gstin text,
  city text not null default 'Lucknow',
  ulb_code text not null default 'LMC_LUCKNOW',
  streams_handled text[] not null default array['wet','dry'],
  contact_name text,
  contact_phone text,
  contact_email text,
  verified_by_platform boolean not null default false,
  logo_url text,                              -- ImageKit URL
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text,
  role public.user_role not null default 'site_manager',
  bwg_org_id uuid references public.bwg_organizations(id) on delete set null,
  vendor_id uuid references public.registered_vendors(id) on delete set null,
  ulb_code text default 'LMC_LUCKNOW',        -- Used for nagar_nigam read-only jurisdiction
  preferred_lang text not null default 'en' check (preferred_lang in ('en', 'hi')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sites (
  id uuid primary key default gen_random_uuid(),
  bwg_org_id uuid not null references public.bwg_organizations(id) on delete cascade,
  name text not null,
  address text not null,
  ward_no text,
  city text not null default 'Lucknow',
  ulb_code text not null default 'LMC_LUCKNOW',
  latitude double precision,                  -- Rule 39(36) ULB annual geo-tagging
  longitude double precision,
  geo_tagged_at timestamptz,
  onsite_facility_type text not null default 'owc'
    check (onsite_facility_type in ('owc', 'biogas', 'composting_pit', 'none_ebwgr')),
  onsite_capacity_kg_day numeric(10,2) default 0,
  setup_photo_url text,                       -- ImageKit URL (one-time OWC / 4-bin setup proof)
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.site_managers (
  site_id uuid not null references public.sites(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (site_id, user_id)
);

-- Cross-org bridge: connects a Registered Vendor to one or more BWG Sites
create table if not exists public.vendor_site_links (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.registered_vendors(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  streams_covered text[] not null default array['wet','dry'],
  contract_start date default current_date,
  contract_end date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (vendor_id, site_id)
);

-- 3. DAILY WASTE LOGS (SWM RULES 2026 4-STREAM + ON-SITE OUTPUT) --------------
create table if not exists public.daily_waste_logs (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites(id) on delete cascade,
  log_date date not null default current_date,
  submitted_by uuid references public.profiles(id) on delete set null,
  submitted_by_name text,
  vendor_id uuid references public.registered_vendors(id) on delete set null,
  collector_name text not null,
  -- 4 Statutory SWM 2026 Streams + Horticulture (in kg)
  wet_kg numeric(10,2) not null default 0 check (wet_kg >= 0),
  dry_kg numeric(10,2) not null default 0 check (dry_kg >= 0),
  sanitary_kg numeric(10,2) not null default 0 check (sanitary_kg >= 0),
  special_care_kg numeric(10,2) not null default 0 check (special_care_kg >= 0),
  horticulture_kg numeric(10,2) not null default 0 check (horticulture_kg >= 0),
  -- On-site processing outputs (Rule 6(c)-(d))
  compost_output_kg numeric(10,2) not null default 0 check (compost_output_kg >= 0),
  biogas_output_m3 numeric(10,2) not null default 0 check (biogas_output_m3 >= 0),
  -- Computed totals & indicative CO2e estimate (kg)
  total_kg numeric(10,2) generated always as (
    wet_kg + dry_kg + sanitary_kg + special_care_kg + horticulture_kg
  ) stored,
  estimated_co2_saved_kg numeric(10,2) generated always as (
    round((wet_kg * 0.55) + (dry_kg * 1.20) + (horticulture_kg * 0.45), 2)
  ) stored,
  handover_mode text not null default 'hybrid'
    check (handover_mode in ('onsite_processed', 'registered_vendor', 'ulb_collection', 'hybrid')),
  gst_invoice_no text,                        -- Rule 41(1)(xviii) GSTN link
  ebwgr_cert_ref text,                        -- Rule 10 ULB-issued EBWGR reference
  gps_lat double precision,
  gps_lng double precision,
  overview_photo_url text,                    -- Optional Cloudinary compressed WebP URL
  status public.log_status not null default 'submitted',
  vendor_verified_at timestamptz,
  vendor_verified_by uuid references public.profiles(id) on delete set null,
  edit_reason text,                           -- Captured by audit trigger on updates
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_daily_logs_site_date
  on public.daily_waste_logs (site_id, log_date desc);
create index if not exists idx_daily_logs_vendor
  on public.daily_waste_logs (vendor_id, log_date desc);
create index if not exists idx_daily_logs_date
  on public.daily_waste_logs (log_date desc);

-- Granular material bags per daily log (optional detail)
create table if not exists public.waste_log_items (
  id uuid primary key default gen_random_uuid(),
  log_id uuid not null references public.daily_waste_logs(id) on delete cascade,
  stream public.waste_stream not null,
  sub_category text not null,                 -- e.g. Food/Organic, Cardboard/Paper, PET Plastic, Glass, Metal, Sanitary, E-Waste
  weight_kg numeric(10,2) not null check (weight_kg >= 0),
  bag_photo_url text,                         -- Optional Cloudinary URL
  created_at timestamptz not null default now()
);

create index if not exists idx_waste_items_log on public.waste_log_items (log_id);

-- 4. APPEND-ONLY AUDIT TRAIL (TAMPER-PROOF VIA DB TRIGGER) -------------------
create table if not exists public.waste_log_audit_trail (
  id uuid primary key default gen_random_uuid(),
  log_id uuid not null references public.daily_waste_logs(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete cascade,
  edited_by uuid references public.profiles(id) on delete set null,
  editor_name text not null default 'System',
  editor_role text not null default 'unknown',
  old_values jsonb not null,
  new_values jsonb not null,
  reason text,
  edited_at timestamptz not null default now()
);

create index if not exists idx_audit_log_id on public.waste_log_audit_trail (log_id, edited_at desc);
create index if not exists idx_audit_site_id on public.waste_log_audit_trail (site_id, edited_at desc);

-- Compliance Vault (Rule 6(a), 6(h), Rule 10 EBWGR certificates, GST invoices)
create table if not exists public.compliance_documents (
  id uuid primary key default gen_random_uuid(),
  bwg_org_id uuid not null references public.bwg_organizations(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  doc_type text not null
    check (doc_type in (
      'cpcb_registration',
      'ebwgr_certificate',
      'ulb_exemption',
      'annual_return_june30',
      'gst_invoice',
      'vendor_agreement',
      'setup_photo'
    )),
  title text not null,
  reference_no text,
  valid_until date,
  file_url text not null,                     -- ImageKit URL
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 5. TRIGGERS: AUTO-PROFILE + APPEND-ONLY AUDIT LOG --------------------------
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, ulb_code)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'user'), '@', 1)),
    coalesce((new.raw_user_meta_data->>'role')::public.user_role, 'site_manager'),
    coalesce(new.raw_user_meta_data->>'ulb_code', 'LMC_LUCKNOW')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create or replace function public.record_waste_log_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_editor_name text;
  v_editor_role text;
begin
  if (
    old.wet_kg is distinct from new.wet_kg or
    old.dry_kg is distinct from new.dry_kg or
    old.sanitary_kg is distinct from new.sanitary_kg or
    old.special_care_kg is distinct from new.special_care_kg or
    old.horticulture_kg is distinct from new.horticulture_kg or
    old.compost_output_kg is distinct from new.compost_output_kg or
    old.biogas_output_m3 is distinct from new.biogas_output_m3 or
    old.status is distinct from new.status or
    old.collector_name is distinct from new.collector_name
  ) then
    select full_name, role::text
      into v_editor_name, v_editor_role
      from public.profiles
     where id = auth.uid();

    insert into public.waste_log_audit_trail (
      log_id, site_id, edited_by, editor_name, editor_role, old_values, new_values, reason
    ) values (
      new.id,
      new.site_id,
      auth.uid(),
      coalesce(v_editor_name, 'Admin/SQL'),
      coalesce(v_editor_role, 'system'),
      jsonb_build_object(
        'wet_kg', old.wet_kg,
        'dry_kg', old.dry_kg,
        'sanitary_kg', old.sanitary_kg,
        'special_care_kg', old.special_care_kg,
        'horticulture_kg', old.horticulture_kg,
        'compost_output_kg', old.compost_output_kg,
        'status', old.status,
        'collector_name', old.collector_name
      ),
      jsonb_build_object(
        'wet_kg', new.wet_kg,
        'dry_kg', new.dry_kg,
        'sanitary_kg', new.sanitary_kg,
        'special_care_kg', new.special_care_kg,
        'horticulture_kg', new.horticulture_kg,
        'compost_output_kg', new.compost_output_kg,
        'status', new.status,
        'collector_name', new.collector_name
      ),
      coalesce(new.edit_reason, 'Weight/status correction')
    );
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_daily_waste_logs_audit on public.daily_waste_logs;
create trigger trg_daily_waste_logs_audit
  before update on public.daily_waste_logs
  for each row execute function public.record_waste_log_audit();

-- 6. SECURITY-DEFINER RLS HELPER FUNCTIONS -----------------------------------
create or replace function public.get_my_profile()
returns public.profiles
language sql
stable
security definer
set search_path = public
as $$
  select * from public.profiles where id = auth.uid() limit 1;
$$;

create or replace function public.can_access_site(target_site_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me public.profiles;
  s public.sites;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null then return false; end if;
  if me.role = 'platform_admin' then return true; end if;

  select * into s from public.sites where id = target_site_id;
  if s.id is null then return false; end if;

  if me.role = 'bwg_owner' and s.bwg_org_id = me.bwg_org_id then
    return true;
  end if;

  if me.role = 'site_manager' and exists (
    select 1 from public.site_managers sm
    where sm.site_id = target_site_id and sm.user_id = me.id
  ) then
    return true;
  end if;

  if me.role = 'vendor' and me.vendor_id is not null and exists (
    select 1 from public.vendor_site_links vsl
    where vsl.site_id = target_site_id and vsl.vendor_id = me.vendor_id and vsl.active = true
  ) then
    return true;
  end if;

  if me.role = 'nagar_nigam' and s.ulb_code = me.ulb_code then
    return true;
  end if;

  return false;
end;
$$;

create or replace function public.can_write_site_log(target_site_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me public.profiles;
  s public.sites;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null then return false; end if;
  if me.role = 'nagar_nigam' then return false; end if; -- Strictly read-only!
  if me.role = 'platform_admin' then return true; end if;

  select * into s from public.sites where id = target_site_id;
  if s.id is null then return false; end if;

  if me.role = 'bwg_owner' and s.bwg_org_id = me.bwg_org_id then return true; end if;
  if me.role = 'site_manager' and exists (
    select 1 from public.site_managers sm where sm.site_id = target_site_id and sm.user_id = me.id
  ) then return true; end if;
  if me.role = 'vendor' and me.vendor_id is not null and exists (
    select 1 from public.vendor_site_links vsl
    where vsl.site_id = target_site_id and vsl.vendor_id = me.vendor_id and vsl.active = true
  ) then return true; end if;

  return false;
end;
$$;

-- Public Landing Page Aggregate Stats RPC (No PII / No private rows leaked!)
create or replace function public.get_public_impact_summary()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'total_kg_logged', coalesce((select sum(total_kg) from public.daily_waste_logs), 0),
    'total_wet_kg', coalesce((select sum(wet_kg) from public.daily_waste_logs), 0),
    'total_dry_kg', coalesce((select sum(dry_kg) from public.daily_waste_logs), 0),
    'total_compost_kg', coalesce((select sum(compost_output_kg) from public.daily_waste_logs), 0),
    'total_co2_saved_kg', coalesce((select sum(estimated_co2_saved_kg) from public.daily_waste_logs), 0),
    'total_submissions', coalesce((select count(*) from public.daily_waste_logs), 0),
    'active_sites', coalesce((select count(*) from public.sites where active = true), 0),
    'registered_vendors', coalesce((select count(*) from public.registered_vendors where verified_by_platform = true), 0)
  );
$$;

grant execute on function public.get_public_impact_summary() to anon, authenticated;

-- 7. ROW LEVEL SECURITY (RLS) POLICIES ---------------------------------------
alter table public.profiles enable row level security;
alter table public.bwg_organizations enable row level security;
alter table public.registered_vendors enable row level security;
alter table public.sites enable row level security;
alter table public.site_managers enable row level security;
alter table public.vendor_site_links enable row level security;
alter table public.daily_waste_logs enable row level security;
alter table public.waste_log_items enable row level security;
alter table public.waste_log_audit_trail enable row level security;
alter table public.compliance_documents enable row level security;

-- Profiles
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated using (
  id = auth.uid()
  or (public.get_my_profile()).role = 'platform_admin'
  or ((public.get_my_profile()).role = 'bwg_owner' and bwg_org_id = (public.get_my_profile()).bwg_org_id)
  or ((public.get_my_profile()).role = 'nagar_nigam' and ulb_code = (public.get_my_profile()).ulb_code)
);

drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self" on public.profiles for update to authenticated
  using (id = auth.uid() or (public.get_my_profile()).role = 'platform_admin')
  with check (id = auth.uid() or (public.get_my_profile()).role = 'platform_admin');

-- BWG Organizations
drop policy if exists "bwg_org_select" on public.bwg_organizations;
create policy "bwg_org_select" on public.bwg_organizations for select to authenticated using (
  (public.get_my_profile()).role = 'platform_admin'
  or id = (public.get_my_profile()).bwg_org_id
  or ((public.get_my_profile()).role = 'nagar_nigam' and ulb_code = (public.get_my_profile()).ulb_code)
  or exists (
    select 1 from public.sites s
    where s.bwg_org_id = bwg_organizations.id and public.can_access_site(s.id)
  )
);

drop policy if exists "bwg_org_admin_write" on public.bwg_organizations;
create policy "bwg_org_admin_write" on public.bwg_organizations for all to authenticated
  using ((public.get_my_profile()).role = 'platform_admin')
  with check ((public.get_my_profile()).role = 'platform_admin');

drop policy if exists "bwg_org_owner_insert" on public.bwg_organizations;
create policy "bwg_org_owner_insert" on public.bwg_organizations for insert to authenticated
  with check (
    (public.get_my_profile()).role in ('platform_admin', 'bwg_owner')
  );

-- Registered Vendors (visible to all authenticated users for Rule 6(g) verification)
drop policy if exists "vendors_select" on public.registered_vendors;
create policy "vendors_select" on public.registered_vendors for select to authenticated using (true);

drop policy if exists "vendors_admin_write" on public.registered_vendors;
create policy "vendors_admin_write" on public.registered_vendors for all to authenticated
  using ((public.get_my_profile()).role = 'platform_admin')
  with check ((public.get_my_profile()).role = 'platform_admin');

drop policy if exists "vendors_member_insert" on public.registered_vendors;
create policy "vendors_member_insert" on public.registered_vendors for insert to authenticated
  with check (
    (public.get_my_profile()).role in ('platform_admin', 'bwg_owner', 'vendor')
  );

-- Sites
drop policy if exists "sites_select" on public.sites;
create policy "sites_select" on public.sites for select to authenticated
  using (public.can_access_site(id));

drop policy if exists "sites_owner_insert" on public.sites;
create policy "sites_owner_insert" on public.sites for insert to authenticated
  with check (
    (public.get_my_profile()).role = 'platform_admin'
    or ((public.get_my_profile()).role = 'bwg_owner' and bwg_org_id = (public.get_my_profile()).bwg_org_id)
  );

drop policy if exists "sites_owner_update" on public.sites;
create policy "sites_owner_update" on public.sites for update to authenticated
  using (
    (public.get_my_profile()).role = 'platform_admin'
    or ((public.get_my_profile()).role = 'bwg_owner' and bwg_org_id = (public.get_my_profile()).bwg_org_id)
  );

-- Site Managers & Vendor Site Links
drop policy if exists "site_managers_select" on public.site_managers;
create policy "site_managers_select" on public.site_managers for select to authenticated
  using (public.can_access_site(site_id));

drop policy if exists "site_managers_owner_write" on public.site_managers;
create policy "site_managers_owner_write" on public.site_managers for all to authenticated
  using ((public.get_my_profile()).role in ('platform_admin', 'bwg_owner'))
  with check ((public.get_my_profile()).role in ('platform_admin', 'bwg_owner'));

drop policy if exists "vendor_links_select" on public.vendor_site_links;
create policy "vendor_links_select" on public.vendor_site_links for select to authenticated
  using (public.can_access_site(site_id));

drop policy if exists "vendor_links_write" on public.vendor_site_links;
create policy "vendor_links_write" on public.vendor_site_links for all to authenticated
  using ((public.get_my_profile()).role in ('platform_admin', 'bwg_owner'))
  with check ((public.get_my_profile()).role in ('platform_admin', 'bwg_owner'));

-- Daily Waste Logs
drop policy if exists "logs_select" on public.daily_waste_logs;
create policy "logs_select" on public.daily_waste_logs for select to authenticated
  using (public.can_access_site(site_id));

drop policy if exists "logs_insert" on public.daily_waste_logs;
create policy "logs_insert" on public.daily_waste_logs for insert to authenticated
  with check (public.can_write_site_log(site_id));

-- Only BWG Owner, Platform Admin, Draft Owner, or Linked Vendor (verification) can update logs
drop policy if exists "logs_update" on public.daily_waste_logs;
create policy "logs_update" on public.daily_waste_logs for update to authenticated
  using (
    public.can_write_site_log(site_id) and (
      (public.get_my_profile()).role in ('platform_admin', 'bwg_owner', 'vendor')
      or (status = 'draft' and submitted_by = auth.uid())
    )
  );

-- Waste Log Items
drop policy if exists "items_select" on public.waste_log_items;
create policy "items_select" on public.waste_log_items for select to authenticated
  using (exists (
    select 1 from public.daily_waste_logs l where l.id = log_id and public.can_access_site(l.site_id)
  ));

drop policy if exists "items_insert" on public.waste_log_items;
create policy "items_insert" on public.waste_log_items for insert to authenticated
  with check (exists (
    select 1 from public.daily_waste_logs l where l.id = log_id and public.can_write_site_log(l.site_id)
  ));

-- Audit Trail (APPEND-ONLY: SELECT ONLY for users; inserted solely by SECURITY DEFINER trigger!)
drop policy if exists "audit_select" on public.waste_log_audit_trail;
create policy "audit_select" on public.waste_log_audit_trail for select to authenticated
  using (public.can_access_site(site_id));

-- Compliance Documents
drop policy if exists "docs_select" on public.compliance_documents;
create policy "docs_select" on public.compliance_documents for select to authenticated
  using (
    (public.get_my_profile()).role = 'platform_admin'
    or bwg_org_id = (public.get_my_profile()).bwg_org_id
    or (site_id is not null and public.can_access_site(site_id))
    or ((public.get_my_profile()).role = 'nagar_nigam')
  );

drop policy if exists "docs_write" on public.compliance_documents;
create policy "docs_write" on public.compliance_documents for insert to authenticated
  with check (
    (public.get_my_profile()).role in ('platform_admin', 'bwg_owner', 'vendor')
  );
