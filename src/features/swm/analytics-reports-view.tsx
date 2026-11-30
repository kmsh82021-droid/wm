import { useEffect, useMemo, useState } from 'react'
import { Archive, Download, History, Printer } from 'lucide-react'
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
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { LangSwitch } from '@/components/lang-switch'
import { ThemeSwitch } from '@/components/theme-switch'
import { useT } from '@/lib/i18n'
import { exportLogsToCsv, useWasteDataStore } from '@/lib/waste-data'
import {
  fetchArchiveSnapshots,
  saveArchiveSnapshot,
  type ArchiveSnapshot,
} from '@/lib/worker-api'
import { useWmAuthStore } from '@/stores/wm-auth-store'
import { RoleContextBanner } from './role-banner'

export function AnalyticsReportsView() {
  const { t, lang } = useT()
  const { mode, profile, accessToken } = useWmAuthStore()
  const { sites, vendors, logs, auditTrail, loadData } = useWasteDataStore()

  const [siteFilter, setSiteFilter] = useState('all')
  const [vendorFilter, setVendorFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [snapshots, setSnapshots] = useState<ArchiveSnapshot[]>([])
  const [archiving, setArchiving] = useState(false)

  useEffect(() => {
    void loadData(mode, profile)
  }, [mode, profile, loadData])

  useEffect(() => {
    const activeSiteId = siteFilter !== 'all' ? siteFilter : sites[0]?.id
    if (mode === 'live' && accessToken && activeSiteId) {
      void fetchArchiveSnapshots(activeSiteId, accessToken)
        .then(setSnapshots)
        .catch(() => {})
    }
  }, [mode, accessToken, siteFilter, sites])

  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      if (siteFilter !== 'all' && l.site_id !== siteFilter) return false
      if (vendorFilter !== 'all' && l.vendor_id !== vendorFilter) return false
      if (fromDate && l.log_date < fromDate) return false
      if (toDate && l.log_date > toDate) return false
      return true
    })
  }, [logs, siteFilter, vendorFilter, fromDate, toDate])

  const summary = useMemo(() => {
    return filteredLogs.reduce(
      (acc, l) => ({
        wet_kg: Number((acc.wet_kg + Number(l.wet_kg)).toFixed(2)),
        dry_kg: Number((acc.dry_kg + Number(l.dry_kg)).toFixed(2)),
        sanitary_kg: Number((acc.sanitary_kg + Number(l.sanitary_kg)).toFixed(2)),
        special_care_kg: Number(
          (acc.special_care_kg + Number(l.special_care_kg)).toFixed(2)
        ),
        horticulture_kg: Number(
          (acc.horticulture_kg + Number(l.horticulture_kg)).toFixed(2)
        ),
        compost_output_kg: Number(
          (acc.compost_output_kg + Number(l.compost_output_kg)).toFixed(2)
        ),
        total_kg: Number((acc.total_kg + Number(l.total_kg)).toFixed(2)),
      }),
      {
        wet_kg: 0,
        dry_kg: 0,
        sanitary_kg: 0,
        special_care_kg: 0,
        horticulture_kg: 0,
        compost_output_kg: 0,
        total_kg: 0,
      }
    )
  }, [filteredLogs])

  const handleArchiveToMongo = async () => {
    const targetSiteId = siteFilter !== 'all' ? siteFilter : sites[0]?.id
    if (!targetSiteId) return
    const periodLabel =
      fromDate && toDate
        ? `${fromDate} to ${toDate}`
        : new Date().toISOString().slice(0, 7)

    if (mode !== 'live' || !accessToken) {
      toast.info(
        'Sign in with live Supabase Auth to save compliance snapshots into MongoDB Atlas.'
      )
      return
    }
    setArchiving(true)
    try {
      const saved = await saveArchiveSnapshot(
        {
          site_id: targetSiteId,
          period_label: periodLabel,
          logs_count: filteredLogs.length,
          summary,
        },
        accessToken
      )
      setSnapshots((prev) => [saved, ...prev])
      toast.success('Compliance snapshot archived to MongoDB Atlas M0!')
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'MongoDB archive snapshot failed'
      )
    } finally {
      setArchiving(false)
    }
  }

  return (
    <>
      <Header fixed className='no-print'>
        <span className='font-bold tracking-tight'>{t.navReports}</span>
        <div className='ms-auto flex items-center gap-2'>
          <LangSwitch />
          <ThemeSwitch />
        </div>
      </Header>

      <Main>
        <RoleContextBanner />

        {/* Printable Report Header (visible cleanly when printing to Hindi/English PDF) */}
        <div className='mb-4 hidden border-b pb-3 print:block'>
          <h1 className='text-xl font-bold'>
            {lang === 'hi'
              ? 'ज़िविक नेक्सस — ठोस अपशिष्ट प्रबंधन नियम, 2026 अनुपालन रिपोर्ट'
              : 'Zivic Nexus — Solid Waste Management Rules, 2026 Compliance Report'}
          </h1>
          <p className='text-xs text-muted-foreground'>
            Generated: {new Date().toLocaleString('en-IN')} · Viewer:{' '}
            {profile.full_name} ({profile.role})
          </p>
        </div>

        {/* Filters & Export Actions */}
        <Card className='no-print mb-4'>
          <CardHeader>
            <CardTitle>Filter Matrix & Compliance Exports</CardTitle>
            <CardDescription>
              Use Browser Print-to-PDF for crisp selectable Hindi/Devanagari
              annual returns (Rule 6h — June 30 filing).
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-4'>
              <div>
                <Label>BWG Site</Label>
                <select
                  className='mt-1 flex h-9 w-full rounded-md border bg-background px-2.5 text-sm'
                  value={siteFilter}
                  onChange={(e) => setSiteFilter(e.target.value)}
                >
                  <option value='all'>All Authorized Sites</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Registered Vendor</Label>
                <select
                  className='mt-1 flex h-9 w-full rounded-md border bg-background px-2.5 text-sm'
                  value={vendorFilter}
                  onChange={(e) => setVendorFilter(e.target.value)}
                >
                  <option value='all'>All Vendors</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.company_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>From Date</Label>
                <Input
                  type='date'
                  className='mt-1'
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </div>
              <div>
                <Label>To Date</Label>
                <Input
                  type='date'
                  className='mt-1'
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>
            </div>

            <div className='flex flex-wrap gap-2'>
              <Button
                variant='outline'
                size='sm'
                className='gap-1.5'
                onClick={() => exportLogsToCsv(filteredLogs)}
              >
                <Download className='h-4 w-4' />
                {t.exportCsv}
              </Button>
              <Button
                variant='default'
                size='sm'
                className='gap-1.5'
                onClick={() => window.print()}
              >
                <Printer className='h-4 w-4' />
                {t.printPdf}
              </Button>
              {profile.role !== 'nagar_nigam' && (
                <Button
                  variant='secondary'
                  size='sm'
                  className='gap-1.5'
                  disabled={archiving}
                  onClick={handleArchiveToMongo}
                >
                  <Archive className='h-4 w-4' />
                  {archiving ? 'Archiving...' : t.archiveMongo}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Filtered Summary Table */}
        <Card className='mb-4'>
          <CardHeader>
            <CardTitle>
              Aggregated SWM 2026 Streams ({filteredLogs.length} entries)
            </CardTitle>
          </CardHeader>
          <CardContent className='grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6'>
            <div className='rounded-lg border p-3'>
              <div className='text-xs text-muted-foreground'>Wet (Green)</div>
              <div className='text-lg font-bold text-green-600'>
                {summary.wet_kg} kg
              </div>
            </div>
            <div className='rounded-lg border p-3'>
              <div className='text-xs text-muted-foreground'>Dry (Blue)</div>
              <div className='text-lg font-bold text-blue-600'>
                {summary.dry_kg} kg
              </div>
            </div>
            <div className='rounded-lg border p-3'>
              <div className='text-xs text-muted-foreground'>Sanitary (Red)</div>
              <div className='text-lg font-bold text-red-600'>
                {summary.sanitary_kg} kg
              </div>
            </div>
            <div className='rounded-lg border p-3'>
              <div className='text-xs text-muted-foreground'>Special Care</div>
              <div className='text-lg font-bold text-amber-600'>
                {summary.special_care_kg} kg
              </div>
            </div>
            <div className='rounded-lg border p-3'>
              <div className='text-xs text-muted-foreground'>Compost Out</div>
              <div className='text-lg font-bold text-emerald-600'>
                {summary.compost_output_kg} kg
              </div>
            </div>
            <div className='rounded-lg border p-3'>
              <div className='text-xs text-muted-foreground'>Total Mass</div>
              <div className='text-lg font-bold'>{summary.total_kg} kg</div>
            </div>
          </CardContent>
        </Card>

        {/* Append-Only Audit Trail */}
        <Card className='mb-4'>
          <CardHeader>
            <CardTitle className='flex items-center gap-2'>
              <History className='h-4 w-4' />
              Tamper-Proof Entry Audit Trail (PostgreSQL Trigger)
            </CardTitle>
            <CardDescription>
              Every weight correction or vendor verification is permanently
              logged and visible to Nagar Nigam & Environment Auditors.
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-3'>
            {auditTrail.length === 0 ? (
              <p className='text-sm text-muted-foreground'>
                No corrections recorded yet.
              </p>
            ) : (
              auditTrail.map((entry) => (
                <div
                  key={entry.id}
                  className='rounded-lg border bg-muted/20 p-3 text-xs'
                >
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className='font-semibold'>
                      {entry.site_name || entry.site_id} · Edited by{' '}
                      {entry.editor_name}
                    </div>
                    <Badge variant='outline'>
                      {new Date(entry.edited_at).toLocaleString('en-IN')}
                    </Badge>
                  </div>
                  <div className='mt-1 text-muted-foreground'>
                    Reason: {entry.reason || 'Correction'}
                  </div>
                  <div className='mt-1.5 grid gap-2 font-mono sm:grid-cols-2'>
                    <div className='rounded bg-red-500/10 p-1.5'>
                      Before: {JSON.stringify(entry.old_values)}
                    </div>
                    <div className='rounded bg-emerald-500/10 p-1.5'>
                      After: {JSON.stringify(entry.new_values)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {snapshots.length > 0 && (
          <Card className='no-print'>
            <CardHeader>
              <CardTitle>MongoDB Archived Compliance Snapshots</CardTitle>
            </CardHeader>
            <CardContent className='space-y-2 text-xs'>
              {snapshots.map((snap) => (
                <div
                  key={snap._id}
                  className='flex items-center justify-between rounded border p-2.5'
                >
                  <div>
                    <span className='font-semibold'>{snap.period_label}</span> ·{' '}
                    {snap.logs_count} logs archived by {snap.archived_by_name}
                  </div>
                  <span className='text-muted-foreground'>
                    {new Date(snap.created_at).toLocaleDateString('en-IN')}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </Main>
    </>
  )
}
