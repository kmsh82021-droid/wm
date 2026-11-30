import { useEffect, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Camera, CheckCircle2, LocateFixed, Lock, Plus, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { LangSwitch } from '@/components/lang-switch'
import { ThemeSwitch } from '@/components/theme-switch'
import { useT } from '@/lib/i18n'
import {
  compressAndWatermarkPhoto,
  uploadProofToCloudinary,
} from '@/lib/media-upload'
import { type DailyWasteLog } from '@/lib/supabase'
import { useWasteDataStore } from '@/lib/waste-data'
import { useWmAuthStore } from '@/stores/wm-auth-store'
import { RoleContextBanner } from './role-banner'

export function DailyEntryView() {
  const { t } = useT()
  const navigate = useNavigate()
  const { profile, accessToken } = useWmAuthStore()
  const { sites, vendors, loadData, addLog } = useWasteDataStore()

  const [siteId, setSiteId] = useState('')
  const [logDate, setLogDate] = useState(
    () => new Date().toISOString().slice(0, 10)
  )
  const [vendorId, setVendorId] = useState('')
  const [collectorName, setCollectorName] = useState('')
  const [wetKg, setWetKg] = useState('')
  const [dryKg, setDryKg] = useState('')
  const [sanitaryKg, setSanitaryKg] = useState('')
  const [specialCareKg, setSpecialCareKg] = useState('')
  const [horticultureKg, setHorticultureKg] = useState('')
  const [compostKg, setCompostKg] = useState('')
  const [biogasM3, setBiogasM3] = useState('')
  const [handoverMode, setHandoverMode] =
    useState<DailyWasteLog['handover_mode']>('hybrid')
  const [gstInvoiceNo, setGstInvoiceNo] = useState('')
  const [ebwgrCertRef, setEbwgrCertRef] = useState('')
  const [notes, setNotes] = useState('')
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null)
  const [photoUploadedUrl, setPhotoUploadedUrl] = useState<string | null>(null)
  const [photoSizeKb, setPhotoSizeKb] = useState<number | null>(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    void loadData(profile)
  }, [profile, loadData])

  if (!profile) return null

  const effectiveSiteId = siteId || sites[0]?.id || ''
  const effectiveVendorId = vendorId || vendors[0]?.id || ''

  const captureGps = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported on this device.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        })
        toast.success('GPS coordinates captured.')
      },
      () => toast.error('Location permission denied or unavailable.')
    )
  }

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !accessToken) return
    setUploadingPhoto(true)
    try {
      const selectedSite = sites.find((s) => s.id === effectiveSiteId)
      const watermark = [
        `Zivic Nexus SWM 2026 | ${selectedSite?.name || 'BWG Site'}`,
        `${new Date().toLocaleString('en-IN')} | GPS: ${gps ? `${gps.lat}, ${gps.lng}` : 'Not tagged'}`,
      ]
      const compressed = await compressAndWatermarkPhoto(file, watermark)
      const kb = Math.round(compressed.size / 1024)
      setPhotoSizeKb(kb)
      setPhotoPreviewUrl(URL.createObjectURL(compressed))

      const uploaded = await uploadProofToCloudinary(compressed, accessToken)
      setPhotoUploadedUrl(uploaded.url)
      toast.success(`Compressed to ${kb} KB WebP & uploaded to Cloudinary.`)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Photo compression/upload failed'
      )
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleSubmit = async (status: 'draft' | 'submitted') => {
    if (!effectiveSiteId) {
      toast.error('Please create/select a BWG site first.')
      return
    }
    if (!collectorName.trim()) {
      toast.error('Please enter collector / operator name.')
      return
    }
    const total =
      (Number(wetKg) || 0) +
      (Number(dryKg) || 0) +
      (Number(sanitaryKg) || 0) +
      (Number(specialCareKg) || 0) +
      (Number(horticultureKg) || 0)
    if (total <= 0) {
      toast.error('Enter at least one waste stream weight (> 0 kg).')
      return
    }

    setSubmitting(true)
    const res = await addLog(
      {
        site_id: effectiveSiteId,
        log_date: logDate,
        vendor_id: effectiveVendorId || null,
        collector_name: collectorName.trim(),
        wet_kg: Number(wetKg) || 0,
        dry_kg: Number(dryKg) || 0,
        sanitary_kg: Number(sanitaryKg) || 0,
        special_care_kg: Number(specialCareKg) || 0,
        horticulture_kg: Number(horticultureKg) || 0,
        compost_output_kg: Number(compostKg) || 0,
        biogas_output_m3: Number(biogasM3) || 0,
        handover_mode: handoverMode,
        gst_invoice_no: gstInvoiceNo.trim(),
        ebwgr_cert_ref: ebwgrCertRef.trim(),
        gps_lat: gps?.lat ?? null,
        gps_lng: gps?.lng ?? null,
        overview_photo_url: photoUploadedUrl,
        status,
        notes: notes.trim(),
      },
      profile
    )
    setSubmitting(false)

    if (res.error) {
      toast.error(res.error)
      return
    }
    toast.success(
      status === 'draft'
        ? 'Draft saved to Supabase.'
        : 'Daily SWM 2026 waste entry submitted!'
    )
    void navigate({ to: '/' })
  }

  const isReadOnly = profile.role === 'nagar_nigam'

  return (
    <>
      <Header fixed>
        <span className='font-bold tracking-tight'>{t.navEntry}</span>
        <div className='ms-auto flex items-center gap-2'>
          <LangSwitch />
          <ThemeSwitch />
        </div>
      </Header>

      <Main>
        <RoleContextBanner />

        {isReadOnly ? (
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Lock className='h-5 w-5 text-amber-600' />
                Read-Only Municipal Account
              </CardTitle>
              <CardDescription>{t.readOnlyNotice}</CardDescription>
            </CardHeader>
          </Card>
        ) : sites.length === 0 ? (
          <Card className='mx-auto max-w-2xl border-dashed'>
            <CardHeader>
              <CardTitle>Add a BWG Site Before Logging Waste</CardTitle>
              <CardDescription>
                No sites exist in your account yet. Register your first BWG site
                under Sites &amp; Vendors to begin submitting daily logs.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link to='/sites'>
                <Button className='gap-1.5'>
                  <Plus className='h-4 w-4' />
                  Go to Sites &amp; Vendors
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <Card className='mx-auto max-w-3xl'>
            <CardHeader>
              <CardTitle>Daily SWM Rules, 2026 Waste Logging Sheet</CardTitle>
              <CardDescription>
                Log segregated weights across all 4 statutory streams + on-site
                compost/biogas output. Photos are optional &amp; auto-compressed
                to ~70 KB WebP.
              </CardDescription>
            </CardHeader>
            <CardContent className='space-y-5'>
              <div className='grid gap-4 sm:grid-cols-2'>
                <div className='space-y-1.5'>
                  <Label>BWG Site *</Label>
                  <select
                    className='flex h-9 w-full rounded-md border bg-background px-3 text-sm'
                    value={effectiveSiteId}
                    onChange={(e) => setSiteId(e.target.value)}
                  >
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.ward_no || s.city})
                      </option>
                    ))}
                  </select>
                </div>

                <div className='space-y-1.5'>
                  <Label>Log Date *</Label>
                  <Input
                    type='date'
                    value={logDate}
                    onChange={(e) => setLogDate(e.target.value)}
                  />
                </div>

                <div className='space-y-1.5'>
                  <Label>Registered Vendor (Rule 6g)</Label>
                  <select
                    className='flex h-9 w-full rounded-md border bg-background px-3 text-sm'
                    value={effectiveVendorId}
                    onChange={(e) => setVendorId(e.target.value)}
                  >
                    <option value=''>On-site only (No external vendor)</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.company_name} [{v.registration_number}]
                      </option>
                    ))}
                  </select>
                </div>

                <div className='space-y-1.5'>
                  <Label>Collector / Operator Name *</Label>
                  <Input
                    placeholder='Operator / supervisor name'
                    value={collectorName}
                    onChange={(e) => setCollectorName(e.target.value)}
                  />
                </div>
              </div>

              <div className='rounded-xl border p-4'>
                <div className='mb-3 flex items-center justify-between'>
                  <span className='text-sm font-semibold'>
                    4 Statutory Streams + Horticulture (kg)
                  </span>
                  <Badge variant='outline'>SWM Rules, 2026 Rule 6(b)</Badge>
                </div>
                <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                  <div className='space-y-1'>
                    <Label className='text-green-700 dark:text-green-400'>
                      ● {t.wetWaste}
                    </Label>
                    <Input
                      type='number'
                      min='0'
                      step='0.1'
                      placeholder='0.0'
                      value={wetKg}
                      onChange={(e) => setWetKg(e.target.value)}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-blue-700 dark:text-blue-400'>
                      ● {t.dryWaste}
                    </Label>
                    <Input
                      type='number'
                      min='0'
                      step='0.1'
                      placeholder='0.0'
                      value={dryKg}
                      onChange={(e) => setDryKg(e.target.value)}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-red-700 dark:text-red-400'>
                      ● {t.sanitaryWaste}
                    </Label>
                    <Input
                      type='number'
                      min='0'
                      step='0.1'
                      placeholder='0.0'
                      value={sanitaryKg}
                      onChange={(e) => setSanitaryKg(e.target.value)}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label className='text-amber-700 dark:text-amber-400'>
                      ● {t.specialCareWaste}
                    </Label>
                    <Input
                      type='number'
                      min='0'
                      step='0.1'
                      placeholder='0.0'
                      value={specialCareKg}
                      onChange={(e) => setSpecialCareKg(e.target.value)}
                    />
                  </div>
                  <div className='space-y-1'>
                    <Label>{t.horticultureWaste}</Label>
                    <Input
                      type='number'
                      min='0'
                      step='0.1'
                      placeholder='0.0'
                      value={horticultureKg}
                      onChange={(e) => setHorticultureKg(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className='grid gap-4 sm:grid-cols-2'>
                <div className='space-y-1.5'>
                  <Label>{t.compostOutput}</Label>
                  <Input
                    type='number'
                    min='0'
                    step='0.1'
                    placeholder='0.0'
                    value={compostKg}
                    onChange={(e) => setCompostKg(e.target.value)}
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label>{t.biogasOutput}</Label>
                  <Input
                    type='number'
                    min='0'
                    step='0.1'
                    placeholder='0.0'
                    value={biogasM3}
                    onChange={(e) => setBiogasM3(e.target.value)}
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label>Handover / Processing Mode</Label>
                  <select
                    className='flex h-9 w-full rounded-md border bg-background px-3 text-sm'
                    value={handoverMode}
                    onChange={(e) =>
                      setHandoverMode(
                        e.target.value as DailyWasteLog['handover_mode']
                      )
                    }
                  >
                    <option value='hybrid'>
                      Hybrid (On-site Wet + Registered Dry/Sanitary)
                    </option>
                    <option value='onsite_processed'>
                      On-site Processed (OWC / Biogas / Pit)
                    </option>
                    <option value='registered_vendor'>
                      Registered Vendor Collection (Rule 6g)
                    </option>
                    <option value='ulb_collection'>
                      Nagar Nigam (ULB) Collection
                    </option>
                  </select>
                </div>
                <div className='space-y-1.5'>
                  <Label>GST Invoice # (Rule 41(1)(xviii) optional)</Label>
                  <Input
                    placeholder='Invoice number'
                    value={gstInvoiceNo}
                    onChange={(e) => setGstInvoiceNo(e.target.value)}
                  />
                </div>
                <div className='space-y-1.5 sm:col-span-2'>
                  <Label>EBWGR Certificate Ref (Rule 10 — if exempt)</Label>
                  <Input
                    placeholder='ULB-issued EBWGR reference from swmp.cpcb.gov.in (optional)'
                    value={ebwgrCertRef}
                    onChange={(e) => setEbwgrCertRef(e.target.value)}
                  />
                </div>
              </div>

              <div className='flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between'>
                <div className='space-y-1'>
                  <div className='text-sm font-semibold'>
                    GPS Geo-Tag &amp; Optional Periodic Proof Photo
                  </div>
                  <p className='text-xs text-muted-foreground'>
                    Not required daily. If attached, browser compresses to ~70 KB
                    WebP with stamped timestamp + GPS before Cloudinary upload.
                  </p>
                  {gps && (
                    <Badge variant='secondary' className='mt-1 text-xs'>
                      GPS: {gps.lat}, {gps.lng}
                    </Badge>
                  )}
                </div>
                <div className='flex flex-wrap gap-2'>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    className='gap-1.5'
                    onClick={captureGps}
                  >
                    <LocateFixed className='h-4 w-4' />
                    Tag GPS
                  </Button>
                  <label className='inline-flex cursor-pointer items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent'>
                    {uploadingPhoto ? (
                      <Upload className='h-4 w-4 animate-pulse' />
                    ) : (
                      <Camera className='h-4 w-4' />
                    )}
                    <span>
                      {uploadingPhoto ? 'Uploading...' : 'Optional Photo'}
                    </span>
                    <input
                      type='file'
                      accept='image/*'
                      capture='environment'
                      className='hidden'
                      onChange={handlePhotoChange}
                      disabled={uploadingPhoto}
                    />
                  </label>
                </div>
              </div>

              {photoPreviewUrl && (
                <div className='flex items-center gap-3 rounded-lg border p-2.5'>
                  <img
                    src={photoPreviewUrl}
                    alt='Compressed proof preview'
                    className='h-16 w-16 rounded object-cover'
                  />
                  <div className='text-xs'>
                    <div className='font-semibold'>
                      Compressed WebP uploaded ({photoSizeKb} KB)
                    </div>
                    <div className='text-muted-foreground'>
                      Stored on Cloudinary (0 server transformation credits used)
                    </div>
                  </div>
                </div>
              )}

              <div className='space-y-1.5'>
                <Label>Operational Notes (optional)</Label>
                <Textarea
                  rows={2}
                  placeholder='Operational notes or handover remarks'
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className='flex flex-wrap justify-end gap-2 pt-2'>
                <Button
                  type='button'
                  variant='outline'
                  disabled={submitting}
                  onClick={() => handleSubmit('draft')}
                >
                  {t.saveDraft}
                </Button>
                <Button
                  type='button'
                  disabled={submitting}
                  className='gap-1.5'
                  onClick={() => handleSubmit('submitted')}
                >
                  <CheckCircle2 className='h-4 w-4' />
                  {t.submitAndLock}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </Main>
    </>
  )
}
