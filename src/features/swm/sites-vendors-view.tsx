import { useEffect, useState } from 'react'
import { Building2, ImagePlus, MapPin, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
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
import { useWasteDataStore } from '@/lib/waste-data'
import { useWmAuthStore } from '@/stores/wm-auth-store'
import { RoleContextBanner } from './role-banner'

export function SitesVendorsView() {
  const { t } = useT()
  const { mode, profile, accessToken } = useWmAuthStore()
  const { sites, vendors, loadData, updateSitePhoto } = useWasteDataStore()
  const [uploadingSiteId, setUploadingSiteId] = useState<string | null>(null)

  useEffect(() => {
    void loadData(mode, profile)
  }, [mode, profile, loadData])

  const handleSetupPhotoUpload = async (
    siteId: string,
    siteName: string,
    file?: File
  ) => {
    if (!file) return
    setUploadingSiteId(siteId)
    try {
      const compressed = await compressAndWatermarkPhoto(file, [
        `SWM 2026 Setup Proof | ${siteName}`,
        new Date().toLocaleString('en-IN'),
      ])
      if (mode === 'live' && accessToken) {
        const res = await uploadAssetToImageKit(
          compressed,
          `site_${siteId}_setup.webp`,
          accessToken
        )
        await updateSitePhoto(siteId, res.url, mode)
        toast.success('Site OWC/Bin setup photo uploaded to ImageKit!')
      } else {
        const localUrl = URL.createObjectURL(compressed)
        await updateSitePhoto(siteId, localUrl, mode)
        toast.success(
          'Compressed setup photo preview updated (live login uploads to ImageKit).'
        )
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'ImageKit upload failed')
    } finally {
      setUploadingSiteId(null)
    }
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
          <TabsList>
            <TabsTrigger value='sites'>BWG Sites ({sites.length})</TabsTrigger>
            <TabsTrigger value='vendors'>
              Rule 6(g) Verified Vendors ({vendors.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value='sites' className='grid gap-4 md:grid-cols-2'>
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
                      Geo-tag (Rule 39(36)): {site.latitude}, {site.longitude}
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
          </TabsContent>

          <TabsContent value='vendors' className='grid gap-4 md:grid-cols-2'>
            {vendors.map((v) => (
              <Card key={v.id}>
                <CardHeader>
                  <div className='flex items-start justify-between gap-2'>
                    <div>
                      <CardTitle className='text-base'>
                        {v.company_name}
                      </CardTitle>
                      <CardDescription>
                        Reg #: <span className='font-mono'>{v.registration_number}</span>
                      </CardDescription>
                    </div>
                    {v.verified_by_platform && (
                      <Badge className='gap-1 bg-emerald-600 text-white'>
                        <ShieldCheck className='h-3 w-3' />
                        Rule 6(g) Verified
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className='space-y-2 text-xs'>
                  <div className='flex flex-wrap gap-1.5'>
                    {v.streams_handled.map((st) => (
                      <Badge key={st} variant='secondary' className='capitalize'>
                        {st.replace('_', ' ')}
                      </Badge>
                    ))}
                  </div>
                  <div className='text-muted-foreground'>
                    Type: {v.registration_type.replace(/_/g, ' ')} · Valid until:{' '}
                    {v.registration_valid_until || 'Active'}
                  </div>
                  {v.gstin && (
                    <div className='font-mono text-muted-foreground'>
                      GSTIN: {v.gstin}
                    </div>
                  )}
                  <div className='text-muted-foreground'>
                    Contact: {v.contact_name} · {v.contact_phone} ·{' '}
                    {v.contact_email}
                  </div>
                </CardContent>
              </Card>
            ))}
          </TabsContent>
        </Tabs>
      </Main>
    </>
  )
}
