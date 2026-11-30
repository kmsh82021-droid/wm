import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, CheckCircle2, Leaf, Recycle, ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { LangSwitch } from '@/components/lang-switch'
import { ThemeSwitch } from '@/components/theme-switch'
import { useT } from '@/lib/i18n'
import { type PublicImpactSummary } from '@/lib/supabase'
import { fetchPublicImpactSummary } from '@/lib/waste-data'

export function PublicLandingView() {
  const { t, lang } = useT()
  const [impact, setImpact] = useState<PublicImpactSummary | null>(null)

  useEffect(() => {
    void fetchPublicImpactSummary().then(setImpact)
  }, [])

  return (
    <div className='min-h-svh bg-background text-foreground'>
      <header className='sticky top-0 z-20 border-b bg-background/90 backdrop-blur'>
        <div className='container flex h-16 items-center justify-between'>
          <div className='flex items-center gap-2 font-bold'>
            <Recycle className='h-5 w-5 text-emerald-600' />
            <span>{t.brand}</span>
          </div>
          <div className='flex items-center gap-2'>
            <LangSwitch />
            <ThemeSwitch />
            <Link to='/sign-in'>
              <Button variant='outline' size='sm'>
                Sign In
              </Button>
            </Link>
            <Link to='/'>
              <Button size='sm' className='gap-1'>
                Open App
                <ArrowRight className='h-3.5 w-3.5' />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className='container py-12'>
        <div className='mx-auto max-w-3xl text-center'>
          <Badge className='mb-4 bg-emerald-600 text-white'>
            SWM Rules, 2026 (S.O. 388(E)) · Lucknow Pilot Ready
          </Badge>
          <h1 className='text-3xl font-extrabold tracking-tight sm:text-5xl'>
            {lang === 'hi'
              ? 'कचरा अनुपालन को डिजिटल बनाएँ। हर किलोग्राम का प्रमाण रखें।'
              : 'Digitizing Bulk Waste Compliance. Audit-Ready for Nagar Nigam.'}
          </h1>
          <p className='mt-4 text-muted-foreground sm:text-lg'>
            {lang === 'hi'
              ? 'BWG संस्थानों, पंजीकृत वेंडरों (नियम 6g) और लखनऊ नगर निगम के बीच 4-धारा कचरा लॉगिंग, ऑन-साइट खाद ट्रैकिंग और ऑडिट ट्रेल का साझा मंच।'
              : 'Shared 3-role solid waste compliance ledger connecting Bulk Waste Generators, Rule 6(g) registered vendors, and Nagar Nigam ULB auditors.'}
          </p>
          <div className='mt-6 flex flex-wrap justify-center gap-3'>
            <Link to='/'>
              <Button size='lg' className='gap-2'>
                Launch 3-Role Pilot Dashboard
                <ArrowRight className='h-4 w-4' />
              </Button>
            </Link>
            <Link to='/sign-in'>
              <Button size='lg' variant='outline'>
                Client / Vendor / ULB Sign In
              </Button>
            </Link>
          </div>
        </div>

        {/* Live Aggregate Impact Counters (Zero PII exposed) */}
        <div className='mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
          <Card>
            <CardHeader className='pb-2'>
              <CardTitle className='text-sm text-muted-foreground'>
                Total Waste Logged
              </CardTitle>
            </CardHeader>
            <CardContent className='text-3xl font-extrabold text-emerald-600'>
              {impact ? `${impact.total_kg_logged.toFixed(0)} kg` : '...'}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className='pb-2'>
              <CardTitle className='text-sm text-muted-foreground'>
                On-Site Compost Produced
              </CardTitle>
            </CardHeader>
            <CardContent className='text-3xl font-extrabold'>
              {impact ? `${impact.total_compost_kg.toFixed(0)} kg` : '...'}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className='pb-2'>
              <CardTitle className='text-sm text-muted-foreground'>
                Est. CO₂e Diverted
              </CardTitle>
            </CardHeader>
            <CardContent className='flex items-center gap-2 text-3xl font-extrabold text-green-600'>
              <Leaf className='h-6 w-6' />
              {impact ? `${impact.total_co2_saved_kg.toFixed(0)} kg` : '...'}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className='pb-2'>
              <CardTitle className='text-sm text-muted-foreground'>
                Active Sites / Verified Vendors
              </CardTitle>
            </CardHeader>
            <CardContent className='text-3xl font-extrabold'>
              {impact
                ? `${impact.active_sites} / ${impact.registered_vendors}`
                : '...'}
            </CardContent>
          </Card>
        </div>

        {/* 3-Role Value Cards */}
        <div className='mt-10 grid gap-4 md:grid-cols-3'>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <CheckCircle2 className='h-4 w-4 text-emerald-600' />
                For BWG Clients (Hotels, RWAs, Hospitals)
              </CardTitle>
            </CardHeader>
            <CardContent className='text-sm text-muted-foreground'>
              Log 4 statutory SWM 2026 streams daily, track OWC/biogas output,
              export June 30 annual return sheets, and link GST invoices.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <ShieldCheck className='h-4 w-4 text-blue-600' />
                For Registered Vendors (Rule 6g)
              </CardTitle>
            </CardHeader>
            <CardContent className='text-sm text-muted-foreground'>
              Display CPCB/UPPCB/ULB registration credentials, verify client
              pickups across linked sites, and maintain digital handover proof.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2 text-base'>
                <Recycle className='h-4 w-4 text-amber-600' />
                For Nagar Nigam (ULB Auditors)
              </CardTitle>
            </CardHeader>
            <CardContent className='text-sm text-muted-foreground'>
              Instant read-only city/ward audit visibility across all registered
              BWGs, geo-tagged sites, vendor credentials, and tamper-proof edit
              histories.
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
