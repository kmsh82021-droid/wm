-- ============================================================================
-- Optional Lucknow Pilot Demo Seed Data (Safe to run after 001_swm2026_schema.sql)
-- ============================================================================

insert into public.bwg_organizations (id, name, category, cpcb_bwg_id, gstin, floor_area_sqm, daily_water_lpd, compliance_mode, city, ulb_code)
values
  ('11111111-1111-4111-8111-111111111101', 'Gomti Grand Hospitality Pvt. Ltd.', 'hotel', 'UP-LKO-BWG-2026-0041', '09AAACG1234F1Z5', 24500, 62000, 'onsite_wet', 'Lucknow', 'LMC_LUCKNOW'),
  ('11111111-1111-4111-8111-111111111102', 'Awadh Greens RWA Society', 'rwa_society', 'UP-LKO-BWG-2026-0088', null, 18200, 48000, 'onsite_wet', 'Lucknow', 'LMC_LUCKNOW'),
  ('11111111-1111-4111-8111-111111111103', 'Hazratganj Central Plaza', 'mall_commercial', 'UP-LKO-BWG-2026-0112', '09AABCH9876M1Z2', 31000, 55000, 'hybrid', 'Lucknow', 'LMC_LUCKNOW')
on conflict (id) do nothing;

insert into public.registered_vendors (id, company_name, registration_type, registration_number, registration_valid_until, gstin, city, ulb_code, streams_handled, contact_name, contact_phone, contact_email, verified_by_platform)
values
  ('22222222-2222-4222-8222-222222222201', 'Zivic Verified Wet & OWC Partners (Lucknow)', 'ulb_empaneled', 'LMC-SWM-2026-V014', '2029-03-31', '09AAACZ5521K1Z9', 'Lucknow', 'LMC_LUCKNOW', array['wet','horticulture'], 'Amit Verma', '+91-9839000111', 'ops@zivicnexus.com', true),
  ('22222222-2222-4222-8222-222222222202', 'Awadh Dry Recyclers & MRF LLP', 'uppcb_authorized', 'UPPCB-MRF-LKO-2026-07', '2028-12-31', '09AADCA7781P1Z4', 'Lucknow', 'LMC_LUCKNOW', array['dry','special_care'], 'Rajesh Tiwari', '+91-9415000222', 'dispatch@awadhmrf.in', true),
  ('22222222-2222-4222-8222-222222222203', 'Lucknow Sanitary & Bio-Safe Processing', 'cpcb_portal', 'CPCB-SAN-UP-2026-019', '2028-06-30', '09AAECS3310D1Z8', 'Lucknow', 'LMC_LUCKNOW', array['sanitary'], 'Ankur Sharma', '+91-8172000333', 'compliance@biosafelko.in', true)
on conflict (id) do nothing;

insert into public.sites (id, bwg_org_id, name, address, ward_no, city, ulb_code, latitude, longitude, geo_tagged_at, onsite_facility_type, onsite_capacity_kg_day)
values
  ('33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111101', 'Gomti Grand — Vibhuti Khand Tower', 'Vibhuti Khand, Gomti Nagar, Lucknow 226010', 'Ward 62', 'Lucknow', 'LMC_LUCKNOW', 26.8664, 81.0046, now(), 'owc', 250),
  ('33333333-3333-4333-8333-333333333302', '11111111-1111-4111-8111-111111111102', 'Awadh Greens — Block A & B', 'Indira Nagar Sector 14, Lucknow 226016', 'Ward 44', 'Lucknow', 'LMC_LUCKNOW', 26.8851, 80.9924, now(), 'composting_pit', 150),
  ('33333333-3333-4333-8333-333333333303', '11111111-1111-4111-8111-111111111103', 'Hazratganj Central Food Court', 'Mahatma Gandhi Marg, Hazratganj, Lucknow 226001', 'Ward 18', 'Lucknow', 'LMC_LUCKNOW', 26.8467, 80.9462, now(), 'owc', 300)
on conflict (id) do nothing;

insert into public.vendor_site_links (vendor_id, site_id, streams_covered, active)
values
  ('22222222-2222-4222-8222-222222222201', '33333333-3333-4333-8333-333333333301', array['wet','horticulture'], true),
  ('22222222-2222-4222-8222-222222222202', '33333333-3333-4333-8333-333333333301', array['dry','special_care'], true),
  ('22222222-2222-4222-8222-222222222201', '33333333-3333-4333-8333-333333333302', array['wet','horticulture'], true),
  ('22222222-2222-4222-8222-222222222202', '33333333-3333-4333-8333-333333333303', array['dry','special_care'], true),
  ('22222222-2222-4222-8222-222222222203', '33333333-3333-4333-8333-333333333303', array['sanitary'], true)
on conflict (vendor_id, site_id) do nothing;

insert into public.daily_waste_logs (
  site_id, log_date, submitted_by_name, vendor_id, collector_name,
  wet_kg, dry_kg, sanitary_kg, special_care_kg, horticulture_kg,
  compost_output_kg, handover_mode, gst_invoice_no, gps_lat, gps_lng, status, notes
)
values
  ('33333333-3333-4333-8333-333333333301', current_date - 4, 'Priya Verma', '22222222-2222-4222-8222-222222222201', 'Ramesh Kumar', 148.5, 62.0, 9.5, 3.2, 18.0, 31.0, 'hybrid', 'INV-LKO-26-401', 26.8664, 81.0046, 'verified_by_vendor', 'OWC batch #42 completed cleanly'),
  ('33333333-3333-4333-8333-333333333301', current_date - 3, 'Priya Verma', '22222222-2222-4222-8222-222222222201', 'Ramesh Kumar', 162.0, 58.5, 10.0, 2.0, 14.5, 34.5, 'hybrid', 'INV-LKO-26-402', 26.8664, 81.0046, 'verified_by_vendor', 'Banquet weekend load processed'),
  ('33333333-3333-4333-8333-333333333301', current_date - 2, 'Priya Verma', '22222222-2222-4222-8222-222222222202', 'Mohammad Ali', 139.0, 74.0, 8.5, 4.1, 12.0, 28.0, 'hybrid', 'INV-LKO-26-403', 26.8664, 81.0046, 'submitted', 'Cardboard + PET baled & handed over'),
  ('33333333-3333-4333-8333-333333333302', current_date - 2, 'Sandeep Mishra', '22222222-2222-4222-8222-222222222201', 'Gagan Deep', 112.0, 44.5, 7.0, 1.5, 25.0, 24.0, 'onsite_processed', null, 26.8851, 80.9924, 'verified_by_vendor', 'Garden trimmings shredded + pit #2'),
  ('33333333-3333-4333-8333-333333333303', current_date - 1, 'Neha Srivastava', '22222222-2222-4222-8222-222222222202', 'Vijay Singh', 194.0, 118.0, 14.5, 5.5, 10.0, 41.0, 'hybrid', 'INV-LKO-26-410', 26.8467, 80.9462, 'submitted', 'Food court wet waste to 300kg OWC')
on conflict do nothing;
