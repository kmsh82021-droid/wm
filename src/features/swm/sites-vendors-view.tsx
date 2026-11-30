import { useEffect, useState } from 'react'
import { Building2, ImagePlus, MapPin, Plus, ShieldCheck } from 'lucide-react'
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { LangSwitch } from '@/components/lang-switch'
import { ThemeSwitch } from '@/components/theme-switch'
import { useT } from '@/lib/i18n'
import {
  compressAndWatermarkPhoto,
  uploadAssetToImageKit,
} from '@/lib/media-upload'
import { type RegisteredVendor, type WasteSite } from '@/lib/supabase'
import {
  useWasteDataStore,
  type NewSiteInput,
} from '@/lib/waste-data'
import { useWmAuthStore } from '@/stores/wm-auth-store'
import { RoleContextBanner } from './role-banner'

export function SitesVendorsView() {
  const { t } = useT()
  const { profile, accessToken, refreshProfile } = useWmAuthStore()
  const { sites, vendors, loadData, createSite, createVendor, updateSitePhoto } =
    useWasteDataStore()
  const [uploadingSiteId, setUploadingSiteId] = useState<string | null>(null)

  // Add Site dialog state
  const [siteModalOpen, setSiteModalOpen] = useState(false)
  const [orgName, setOrgName] = useState('')
  const [orgCategory, setOrgCategory] =
    useState<NewSiteInput['org_category']>('hotel')
  const [cpcbBwgId, setCpcbBwgId] = useState('')
  const [orgGstin, setOrgGstin] = useState('')
  const [siteName, setSiteName] = useState('')
  const [siteAddress, setSiteAddress] = useState('')
  const [wardNo, setWardNo] = useState('')
  const [city, setCity] = useState('Lucknow')
  const [facilityType, setFacilityType] =
    useState<WasteSite['onsite_facility_type']>('owc')
  const [capacityKg, setCapacityKg] = useState('100')
  const [savingSite, setSavingSite] = useState(false)

  // Add Vendor dialog state
  const [vendorModalOpen, setVendorModalOpen] = useState(false)
  const [vendorName, setVendorName] = useState('')
  const [regType, setRegType] =
    useState<RegisteredVendor['registration_type']>('uppcb_authorized')
  const [regNumber, setRegNumber] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [vendorGstin, setVendorGstin] = useState('')
  const [vendorCity, setVendorCity] = useState('Lucknow')
  const [contactName, setContactName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [savingVendor, setSavingVendor] = useState(false)

  useEffect(() => {
    void loadData(profile)
  }, [profile, loadData])

  if (!profile) return null

  const handleSetupPhotoUpload = async (
    siteId: string,
    sName: string,
    file?: File
  ) => {
    if (!file || !accessToken) return
    setUploadingSiteId(siteId)
    try {
      const compressed = await compressAndWatermarkPhoto(file, [
        `SWM 2026 Setup Proof | ${sName}`,
        new Date().toLocaleString('en-IN'),
      ])
      const res = await uploadAssetToImageKit(
        compressed,
        `site_${siteId}_setup.webp`,
        accessToken
      )
      await updateSitePhoto(siteId, res.url)
      toast.success('Site OWC/Bin setup photo uploaded to ImageKit!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'ImageKit upload failed')
    } finally {
      setUploadingSiteId(null)
    }
  }

  const handleCreateSite = async () => {
    if (!siteName.trim() || !siteAddress.trim()) {
      toast.error('Please enter site name and address.')
      return
    }
    if (!profile.bwg_org_id && !orgName.trim()) {
      toast.error('Please enter your BWG organization name.')
      return
    }
    setSavingSite(true)
    const res = await createSite(
      {
        org_name: orgName || siteName,
        org_category: orgCategory,
        cpcb_bwg_id: cpcbBwgId,
        gstin: orgGstin,
        site_name: siteName,
        address: siteAddress,
        ward_no: wardNo,
        city,
        onsite_facility_type: facilityType,
        onsite_capacity_kg_day: Number(capacityKg) || 0,
      },
      profile,
      refreshProfile
    )
    setSavingSite(false)
    if (res.error) {
      toast.error(res.error)
      return
    }
    toast.success('BWG site saved to Supabase!')
    setSiteModalOpen(false)
    setSiteName('')
    setSiteAddress('')
    setWardNo('')
  }

  const handleCreateVendor = async () => {
    if (!vendorName.trim() || !regNumber.trim()) {
      toast.error('Vendor company name and Rule 6(g) registration number are required.')
      return
    }
    setSavingVendor(true)
    const res = await createVendor(
      {
        company_name: vendorName,
        registration_type: regType,
        registration_number: regNumber,
        registration_valid_until: validUntil || undefined,
        gstin: vendorGstin,
        city: vendorCity,
        streams_handled: ['wet', 'dry'],
        contact_name: contactName,
        contact_phone: contactPhone,
        contact_email: contactEmail,
      },
      profile
    )
    setSavingVendor(false)
    if (res.error) {
      toast.error(res.error)
      return
    }
    toast.success('Registered vendor added to Supabase!')
    setVendorModalOpen(false)
    setVendorName('')
    setRegNumber('')
  }

  return (
    <>
      <Header fixed>
        <span className='font-bold tracking-tight'>{t.navSites}</span>
        <div className='ms-auto flex items-center gap-2'>
          <LangSwitch />
          <ThemeSwitch />
        </div>
      </Header>

      <Main>
        <RoleContextBanner />

        <Tabs defaultValue='sites' className='space-y-4'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <TabsList>
              <TabsTrigger value='sites'>BWG Sites ({sites.length})</TabsTrigger>
              <TabsTrigger value='vendors'>
                Rule 6(g) Vendors ({vendors.length})
              </TabsTrigger>
            </TabsList>

            <div className='flex gap-2'>
              {['bwg_owner', 'platform_admin'].includes(profile.role) && (
                <Button
                  size='sm'
                  className='gap-1.5'
                  onClick={() => setSiteModalOpen(true)}
                >
                  <Plus className='h-4 w-4' />
                  Add BWG Site
                </Button>
              )}
              {profile.role !== 'nagar_nigam' && (
                <Button
                  size='sm'
                  variant='outline'
                  className='gap-1.5'
                  onClick={() => setVendorModalOpen(true)}
                >
                  <Plus className='h-4 w-4' />
                  Add Vendor
                </Button>
              )}
            </div>
          </div>

          <TabsContent value='sites'>
            {sites.length === 0 ? (
              <Card className='border-dashed'>
                <CardContent className='py-10 text-center text-sm text-muted-foreground'>
                  No BWG sites registered yet. Click <strong>Add BWG Site</strong>{' '}
                  above to register your first facility.
                </CardContent>
              </Card>
            ) : (
              <div className='grid gap-4 md:grid-cols-2'>
                {sites.map((site) => (
                  <Card key={site.id}>
                    <CardHeader>
                      <div className='flex items-start justify-between gap-2'>
                        <div>
                          <CardTitle className='flex items-center gap-1.5 text-base'>
                            <Building2 className='h-4 w-4 text-emerald-600' />
                            {site.name}
                          </CardTitle>
                          <CardDescription>{site.org_name}</CardDescription>
                        </div>
                        <Badge variant='outline'>
                          {site.onsite_facility_type.toUpperCase()} ·{' '}
                          {site.onsite_capacity_kg_day} kg/d
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className='space-y-3 text-xs'>
                      <div className='flex items-center gap-1.5 text-muted-foreground'>
                        <MapPin className='h-3.5 w-3.5' />
                        <span>
                          {site.address} ({site.ward_no || site.city})
                        </span>
                      </div>
                      {site.latitude && site.longitude && (
                        <div className='font-mono text-muted-foreground'>
                          Geo-tag (Rule 39(36)): {site.latitude},{' '}
                          {site.longitude}
                        </div>
                      )}

                      {site.setup_photo_url && (
                        <img
                          src={site.setup_photo_url}
                          alt={site.name}
                          className='h-36 w-full rounded-lg border object-cover'
                        />
                      )}

                      {['bwg_owner', 'platform_admin', 'site_manager'].includes(
                        profile.role
                      ) && (
                        <label className='inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 font-medium hover:bg-accent'>
                          <ImagePlus className='h-3.5 w-3.5' />
                          <span>
                            {uploadingSiteId === site.id
                              ? 'Uploading to ImageKit...'
                              : 'Upload OWC / 4-Bin Setup Photo (ImageKit)'}
                          </span>
                          <input
                            type='file'
                            accept='image/*'
                            className='hidden'
                            disabled={uploadingSiteId === site.id}
                            onChange={(e) =>
                              handleSetupPhotoUpload(
                                site.id,
                                site.name,
                                e.target.files?.[0]
                              )
                            }
                          />
                        </label>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value='vendors'>
            {vendors.length === 0 ? (
              <Card className='border-dashed'>
                <CardContent className='py-10 text-center text-sm text-muted-foreground'>
                  No registered vendors listed yet. Click{' '}
                  <strong>Add Vendor</strong> above to register a Rule 6(g)
                  compliant waste handler.
                </CardContent>
              </Card>
            ) : (
              <div className='grid gap-4 md:grid-cols-2'>
                {vendors.map((v) => (
                  <Card key={v.id}>
                    <CardHeader>
                      <div className='flex items-start justify-between gap-2'>
                        <div>
                          <CardTitle className='text-base'>
                            {v.company_name}
                          </CardTitle>
                          <CardDescription>
                            Reg #:{' '}
                            <span className='font-mono'>
                              {v.registration_number}
                            </span>
                          </CardDescription>
                        </div>
                        <Badge
                          className={
                            v.verified_by_platform
                              ? 'gap-1 bg-emerald-600 text-white'
                              : ''
                          }
                          variant={
                            v.verified_by_platform ? 'default' : 'secondary'
                          }
                        >
                          <ShieldCheck className='h-3 w-3' />
                          {v.verified_by_platform
                            ? 'Rule 6(g) Verified'
                            : 'Pending KYC'}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className='space-y-2 text-xs'>
                      <div className='flex flex-wrap gap-1.5'>
                        {v.streams_handled.map((st) => (
                          <Badge
                            key={st}
                            variant='secondary'
                            className='capitalize'
                          >
                            {st.replace('_', ' ')}
                          </Badge>
                        ))}
                      </div>
                      <div className='text-muted-foreground'>
                        Type: {v.registration_type.replace(/_/g, ' ')} · Valid
                        until: {v.registration_valid_until || 'Active'}
                      </div>
                      {v.gstin && (
                        <div className='font-mono text-muted-foreground'>
                          GSTIN: {v.gstin}
                        </div>
                      )}
                      <div className='text-muted-foreground'>
                        Contact: {v.contact_name || '-'} ·{' '}
                        {v.contact_phone || '-'} · {v.contact_email || '-'}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>

        {/* Add BWG Site Modal */}
        <Dialog open={siteModalOpen} onOpenChange={setSiteModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Register New BWG Site</DialogTitle>
              <DialogDescription>
                Saved directly to Supabase under your BWG Organization.
              </DialogDescription>
            </DialogHeader>
            <div className='grid gap-3 py-2 sm:grid-cols-2'>
              {!profile.bwg_org_id && (
                <>
                  <div className='sm:col-span-2'>
                    <Label>BWG Organization Name *</Label>
                    <Input
                      placeholder='Hotel / Society / Hospital / College name'
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Category</Label>
                    <select
                      className='mt-1 flex h-9 w-full rounded-md border bg-background px-2.5 text-sm'
                      value={orgCategory}
                      onChange={(e) =>
                        setOrgCategory(
                          e.target.value as NewSiteInput['org_category']
                        )
                      }
                    >
                      <option value='hotel'>Hotel / Resort</option>
                      <option value='hospital'>Hospital / Nursing Home</option>
                      <option value='rwa_society'>RWA / Residential Society</option>
                      <option value='college_school'>School / College</option>
                      <option value='mall_commercial'>Mall / Commercial</option>
                      <option value='banquet_hall'>Banquet Hall</option>
                      <option value='office_campus'>Office Campus</option>
                      <option value='other'>Other</option>
                    </select>
                  </div>
                  <div>
                    <Label>CPCB BWG ID (optional)</Label>
                    <Input
                      placeholder='swmp.cpcb.gov.in ID'
                      value={cpcbBwgId}
                      onChange={(e) => setCpcbBwgId(e.target.value)}
                    />
                  </div>
                  <div className='sm:col-span-2'>
                    <Label>Organization GSTIN (optional)</Label>
                    <Input
                      placeholder='15-character GSTIN'
                      value={orgGstin}
                      onChange={(e) => setOrgGstin(e.target.value)}
                    />
                  </div>
                </>
              )}

              <div className='sm:col-span-2'>
                <Label>Site / Building Name *</Label>
                <Input
                  placeholder='e.g. Main Campus / Tower A'
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                />
              </div>
              <div className='sm:col-span-2'>
                <Label>Full Address *</Label>
                <Input
                  placeholder='Street, locality, pincode'
                  value={siteAddress}
                  onChange={(e) => setSiteAddress(e.target.value)}
                />
              </div>
              <div>
                <Label>Ward No. (optional)</Label>
                <Input
                  placeholder='e.g. Ward 62'
                  value={wardNo}
                  onChange={(e) => setWardNo(e.target.value)}
                />
              </div>
              <div>
                <Label>City</Label>
                <Input value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
              <div>
                <Label>On-Site Facility</Label>
                <select
                  className='mt-1 flex h-9 w-full rounded-md border bg-background px-2.5 text-sm'
                  value={facilityType}
                  onChange={(e) =>
                    setFacilityType(
                      e.target.value as WasteSite['onsite_facility_type']
                    )
                  }
                >
                  <option value='owc'>OWC Composter</option>
                  <option value='biogas'>Biogas / Bio-methanation</option>
                  <option value='composting_pit'>Composting Pit</option>
                  <option value='none_ebwgr'>None (EBWGR Exempt)</option>
                </select>
              </div>
              <div>
                <Label>Capacity (kg/day)</Label>
                <Input
                  type='number'
                  value={capacityKg}
                  onChange={(e) => setCapacityKg(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant='outline' onClick={() => setSiteModalOpen(false)}>
                Cancel
              </Button>
              <Button disabled={savingSite} onClick={handleCreateSite}>
                {savingSite ? 'Saving...' : 'Save Site'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Add Registered Vendor Modal */}
        <Dialog open={vendorModalOpen} onOpenChange={setVendorModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Register Rule 6(g) Waste Vendor</DialogTitle>
              <DialogDescription>
                Under SWM Rules 2026 Rule 6(g), only registered waste entities
                may be engaged by BWGs.
              </DialogDescription>
            </DialogHeader>
            <div className='grid gap-3 py-2 sm:grid-cols-2'>
              <div className='sm:col-span-2'>
                <Label>Company Name *</Label>
                <Input
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                />
              </div>
              <div>
                <Label>Registration Type</Label>
                <select
                  className='mt-1 flex h-9 w-full rounded-md border bg-background px-2.5 text-sm'
                  value={regType}
                  onChange={(e) =>
                    setRegType(
                      e.target.value as RegisteredVendor['registration_type']
                    )
                  }
                >
                  <option value='uppcb_authorized'>UPPCB Authorized</option>
                  <option value='ulb_empaneled'>Nagar Nigam Empaneled</option>
                  <option value='cpcb_portal'>CPCB Portal Registered</option>
                  <option value='oem_amc'>OEM / AMC Partner</option>
                </select>
              </div>
              <div>
                <Label>Registration Number *</Label>
                <Input
                  value={regNumber}
                  onChange={(e) => setRegNumber(e.target.value)}
                />
              </div>
              <div>
                <Label>Valid Until</Label>
                <Input
                  type='date'
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                />
              </div>
              <div>
                <Label>GSTIN</Label>
                <Input
                  value={vendorGstin}
                  onChange={(e) => setVendorGstin(e.target.value)}
                />
              </div>
              <div>
                <Label>City</Label>
                <Input
                  value={vendorCity}
                  onChange={(e) => setVendorCity(e.target.value)}
                />
              </div>
              <div>
                <Label>Contact Person</Label>
                <Input
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                />
              </div>
              <div>
                <Label>Phone</Label>
                <Input
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                />
              </div>
              <div>
                <Label>Email</Label>
                <Input
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant='outline'
                onClick={() => setVendorModalOpen(false)}
              >
                Cancel
              </Button>
              <Button disabled={savingVendor} onClick={handleCreateVendor}>
                {savingVendor ? 'Saving...' : 'Save Vendor'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Main>
    </>
  )
}
