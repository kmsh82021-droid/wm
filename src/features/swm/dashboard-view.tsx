import { useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Building2,
  CheckCircle2,
  ClipboardPlus,
  Edit3,
  Leaf,
  Plus,
  Recycle,
  Scale,
} from 'lucide-react'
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
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { LangSwitch } from '@/components/lang-switch'
import { ThemeSwitch } from '@/components/theme-switch'
import { useT } from '@/lib/i18n'
import { type DailyWasteLog } from '@/lib/supabase'
import { useWasteDataStore } from '@/lib/waste-data'
import { useWmAuthStore } from '@/stores/wm-auth-store'
import { RoleContextBanner } from './role-banner'

export function SwmDashboardView() {
  const { t } = useT()
  const profile = useWmAuthStore((s) => s.profile)
  const { sites, logs, lastError, loadData, correctLog, verifyLogAsVendor } =
    useWasteDataStore()

  const [editingLog, setEditingLog] = useState<DailyWasteLog | null>(null)
  const [editWet, setEditWet] = useState('')
  const [editDry, setEditDry] = useState('')
  const [editSanitary, setEditSanitary] = useState('')
  const [editSpecial, setEditSpecial] = useState('')
  const [editHorti, setEditHorti] = useState('')
  const [editCompost, setEditCompost] = useState('')
  const [editReason, setEditReason] = useState('')

  useEffect(() => {
    void loadData(profile)
  }, [profile, loadData])

  const totals = useMemo(() => {
    return logs.reduce(
      (acc, l) => ({
        totalKg: acc.totalKg + Number(l.total_kg || 0),
        wetKg: acc.wetKg + Number(l.wet_kg || 0),
        dryKg: acc.dryKg + Number(l.dry_kg || 0),
        sanitaryKg: acc.sanitaryKg + Number(l.sanitary_kg || 0),
        specialKg: acc.specialKg + Number(l.special_care_kg || 0),
        compostKg: acc.compostKg + Number(l.compost_output_kg || 0),
        co2Kg: acc.co2Kg + Number(l.estimated_co2_saved_kg || 0),
      }),
      {
        totalKg: 0,
        wetKg: 0,
        dryKg: 0,
        sanitaryKg: 0,
        specialKg: 0,
        compostKg: 0,
        co2Kg: 0,
      }
    )
  }, [logs])

  const chartData = useMemo(() => {
    const byDate = new Map<
      string,
      { date: string; Wet: number; Dry: number; Sanitary: number; Special: number }
    >()
    for (const l of [...logs].reverse()) {
      const cur = byDate.get(l.log_date) || {
        date: l.log_date.slice(5),
        Wet: 0,
        Dry: 0,
        Sanitary: 0,
        Special: 0,
      }
      cur.Wet = Number((cur.Wet + Number(l.wet_kg)).toFixed(1))
      cur.Dry = Number((cur.Dry + Number(l.dry_kg)).toFixed(1))
      cur.Sanitary = Number((cur.Sanitary + Number(l.sanitary_kg)).toFixed(1))
      cur.Special = Number((cur.Special + Number(l.special_care_kg)).toFixed(1))
      byDate.set(l.log_date, cur)
    }
    return Array.from(byDate.values())
  }, [logs])

  if (!profile) return null

  const openEditDialog = (log: DailyWasteLog) => {
    setEditingLog(log)
    setEditWet(String(log.wet_kg))
    setEditDry(String(log.dry_kg))
    setEditSanitary(String(log.sanitary_kg))
    setEditSpecial(String(log.special_care_kg))
    setEditHorti(String(log.horticulture_kg))
    setEditCompost(String(log.compost_output_kg))
    setEditReason('')
  }

  const handleSaveCorrection = async () => {
    if (!editingLog) return
    if (!editReason.trim()) {
      toast.error('Please enter an audit reason for weight correction.')
      return
    }
    const res = await correctLog(
      editingLog.id,
      {
        wet_kg: Number(editWet) || 0,
        dry_kg: Number(editDry) || 0,
        sanitary_kg: Number(editSanitary) || 0,
        special_care_kg: Number(editSpecial) || 0,
        horticulture_kg: Number(editHorti) || 0,
        compost_output_kg: Number(editCompost) || 0,
        status: editingLog.status,
        edit_reason: editReason.trim(),
      },
      profile
    )
    if (res.error) {
      toast.error(res.error)
    } else {
      toast.success('Weight corrected & recorded in append-only Audit Trail.')
      setEditingLog(null)
    }
  }

  const handleVendorVerify = async (logId: string) => {
    const res = await verifyLogAsVendor(logId, profile)
    if (res.error) toast.error(res.error)
    else toast.success('Pickup verified & signed off by Registered Vendor.')
  }

  return (
    <>
      <Header fixed>
        <div className='flex items-center gap-2'>
          <span className='font-bold tracking-tight'>{t.brand}</span>
          <span className='hidden text-xs text-muted-foreground md:inline'>
            · {t.tagline}
          </span>
        </div>
        <div className='ms-auto flex items-center gap-2'>
          <LangSwitch />
          <ThemeSwitch />
          {profile.role !== 'nagar_nigam' && (
            <Link to='/entry'>
              <Button size='sm' className='h-8 gap-1.5'>
                <ClipboardPlus className='h-4 w-4' />
                <span className='hidden sm:inline'>{t.navEntry}</span>
              </Button>
            </Link>
          )}
        </div>
      </Header>

      <Main>
        <RoleContextBanner />

        {lastError && (
          <div className='mb-4 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive'>
            Supabase query note: {lastError}
          </div>
        )}

        {/* 4 KPI Cards */}
        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between pb-2'>
              <CardTitle className='text-sm font-medium'>
                {t.totalLogged}
              </CardTitle>
              <Scale className='h-4 w-4 text-muted-foreground' />
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold'>
                {totals.totalKg.toFixed(1)} kg
              </div>
              <p className='text-xs text-muted-foreground'>
                Wet {totals.wetKg.toFixed(0)} · Dry {totals.dryKg.toFixed(0)} ·
                Sanitary {totals.sanitaryKg.toFixed(0)} · Special{' '}
                {totals.specialKg.toFixed(0)} kg
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='flex flex-row items-center justify-between pb-2'>
              <CardTitle className='text-sm font-medium'>
                {t.compostProduced}
              </CardTitle>
              <Recycle className='h-4 w-4 text-emerald-600' />
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold text-emerald-600'>
                {totals.compostKg.toFixed(1)} kg
              </div>
              <p className='text-xs text-muted-foreground'>
                SWM 2026 Rule 6(c)-(d) in-situ processing
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='flex flex-row items-center justify-between pb-2'>
              <CardTitle className='text-sm font-medium'>
                {t.co2Estimate}
              </CardTitle>
              <Leaf className='h-4 w-4 text-green-600' />
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold'>
                {totals.co2Kg.toFixed(1)} kg
              </div>
              <p className='text-xs text-muted-foreground'>
                Stream-weighted indicative estimate
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='flex flex-row items-center justify-between pb-2'>
              <CardTitle className='text-sm font-medium'>
                {t.activeSites}
              </CardTitle>
              <Building2 className='h-4 w-4 text-blue-600' />
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold'>{sites.length}</div>
              <p className='text-xs text-muted-foreground'>
                {logs.length} daily submissions in view
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Empty-State Quick Start when DB has 0 sites or 0 logs */}
        {sites.length === 0 && (
          <Card className='mt-4 border-dashed'>
            <CardHeader>
              <CardTitle>No BWG Sites Registered Yet</CardTitle>
              <CardDescription>
                Your database is clean with zero seed data. Add your first real
                BWG site (and optionally Rule 6(g) vendors) to start logging
                daily waste records.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link to='/sites'>
                <Button className='gap-1.5'>
                  <Plus className='h-4 w-4' />
                  Add Your First BWG Site
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

        {/* 4-Stream SWM 2026 Chart */}
        {chartData.length > 0 && (
          <Card className='mt-4'>
            <CardHeader>
              <CardTitle>
                SWM Rules, 2026 — 4-Stream Daily Segregation (kg)
              </CardTitle>
              <CardDescription>
                Statutory bin colours: Green (Wet), Blue (Dry), Red (Sanitary),
                Amber (Special Care)
              </CardDescription>
            </CardHeader>
            <CardContent className='h-72'>
              <ResponsiveContainer width='100%' height='100%'>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray='3 3' className='stroke-muted' />
                  <XAxis dataKey='date' fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey='Wet' stackId='a' fill='#16a34a' />
                  <Bar dataKey='Dry' stackId='a' fill='#2563eb' />
                  <Bar dataKey='Sanitary' stackId='a' fill='#dc2626' />
                  <Bar dataKey='Special' stackId='a' fill='#d97706' />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Recent Daily Waste Ledger */}
        <Card className='mt-4'>
          <CardHeader className='flex flex-row items-center justify-between'>
            <div>
              <CardTitle>Recent Daily Waste Logs</CardTitle>
              <CardDescription>
                Live Supabase records scoped by PostgreSQL Row-Level Security
              </CardDescription>
            </div>
            <Link to='/reports'>
              <Button variant='outline' size='sm'>
                Full Reports & Audit
              </Button>
            </Link>
          </CardHeader>
          <CardContent className='overflow-x-auto'>
            {logs.length === 0 ? (
              <div className='py-8 text-center text-sm text-muted-foreground'>
                No waste logs submitted yet.
                {sites.length > 0 && profile.role !== 'nagar_nigam' && (
                  <div className='mt-3'>
                    <Link to='/entry'>
                      <Button size='sm' className='gap-1.5'>
                        <ClipboardPlus className='h-4 w-4' />
                        Submit First Daily Log
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <table className='w-full text-left text-sm'>
                <thead>
                  <tr className='border-b text-xs text-muted-foreground'>
                    <th className='py-2 pr-3'>Date</th>
                    <th className='py-2 pr-3'>BWG Site</th>
                    <th className='py-2 pr-3'>Wet / Dry / San / Spc (kg)</th>
                    <th className='py-2 pr-3'>Compost</th>
                    <th className='py-2 pr-3'>Vendor / Collector</th>
                    <th className='py-2 pr-3'>Status</th>
                    <th className='py-2 text-right'>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id} className='border-b last:border-0'>
                      <td className='py-2.5 pr-3 font-mono text-xs'>
                        {log.log_date}
                      </td>
                      <td className='py-2.5 pr-3 font-medium'>
                        {log.site_name || log.site_id}
                        {log.gst_invoice_no && (
                          <div className='text-xs text-muted-foreground'>
                            GST Inv: {log.gst_invoice_no}
                          </div>
                        )}
                      </td>
                      <td className='py-2.5 pr-3 text-xs'>
                        <span className='font-semibold text-green-600'>
                          {log.wet_kg}
                        </span>{' '}
                        /{' '}
                        <span className='font-semibold text-blue-600'>
                          {log.dry_kg}
                        </span>{' '}
                        /{' '}
                        <span className='font-semibold text-red-600'>
                          {log.sanitary_kg}
                        </span>{' '}
                        /{' '}
                        <span className='font-semibold text-amber-600'>
                          {log.special_care_kg}
                        </span>
                        <div className='text-muted-foreground'>
                          Total: {log.total_kg} kg
                        </div>
                      </td>
                      <td className='py-2.5 pr-3 text-xs font-medium text-emerald-600'>
                        {log.compost_output_kg} kg
                      </td>
                      <td className='py-2.5 pr-3 text-xs'>
                        <div>{log.collector_name}</div>
                        <div className='text-muted-foreground'>
                          {log.vendor_name || 'On-site'}
                        </div>
                      </td>
                      <td className='py-2.5 pr-3'>
                        <Badge
                          variant={
                            log.status === 'verified_by_vendor'
                              ? 'default'
                              : 'secondary'
                          }
                          className='text-xs capitalize'
                        >
                          {log.status.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                      <td className='py-2.5 text-right'>
                        <div className='flex justify-end gap-1.5'>
                          {['bwg_owner', 'platform_admin'].includes(
                            profile.role
                          ) && (
                            <Button
                              size='sm'
                              variant='outline'
                              className='h-7 gap-1 px-2 text-xs'
                              onClick={() => openEditDialog(log)}
                            >
                              <Edit3 className='h-3 w-3' />
                              Correct
                            </Button>
                          )}
                          {profile.role === 'vendor' &&
                            log.status !== 'verified_by_vendor' && (
                              <Button
                                size='sm'
                                className='h-7 gap-1 px-2 text-xs'
                                onClick={() => handleVendorVerify(log.id)}
                              >
                                <CheckCircle2 className='h-3 w-3' />
                                Verify
                              </Button>
                            )}
                          {profile.role === 'nagar_nigam' && (
                            <span className='text-xs text-muted-foreground'>
                              Audit View
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {/* Owner Weight Correction Modal */}
        <Dialog
          open={Boolean(editingLog)}
          onOpenChange={(o) => !o && setEditingLog(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Owner Weight Correction (Audit-Logged)</DialogTitle>
              <DialogDescription>
                Every change is automatically written to the append-only
                PostgreSQL Audit Trail visible to Nagar Nigam.
              </DialogDescription>
            </DialogHeader>
            <div className='grid grid-cols-2 gap-3 py-2'>
              <div>
                <Label>Wet (kg)</Label>
                <Input
                  type='number'
                  step='0.1'
                  value={editWet}
                  onChange={(e) => setEditWet(e.target.value)}
                />
              </div>
              <div>
                <Label>Dry (kg)</Label>
                <Input
                  type='number'
                  step='0.1'
                  value={editDry}
                  onChange={(e) => setEditDry(e.target.value)}
                />
              </div>
              <div>
                <Label>Sanitary (kg)</Label>
                <Input
                  type='number'
                  step='0.1'
                  value={editSanitary}
                  onChange={(e) => setEditSanitary(e.target.value)}
                />
              </div>
              <div>
                <Label>Special Care (kg)</Label>
                <Input
                  type='number'
                  step='0.1'
                  value={editSpecial}
                  onChange={(e) => setEditSpecial(e.target.value)}
                />
              </div>
              <div>
                <Label>Horticulture (kg)</Label>
                <Input
                  type='number'
                  step='0.1'
                  value={editHorti}
                  onChange={(e) => setEditHorti(e.target.value)}
                />
              </div>
              <div>
                <Label>Compost Output (kg)</Label>
                <Input
                  type='number'
                  step='0.1'
                  value={editCompost}
                  onChange={(e) => setEditCompost(e.target.value)}
                />
              </div>
              <div className='col-span-2'>
                <Label>Mandatory Audit Reason</Label>
                <Input
                  placeholder='Reason for weighbridge / record correction'
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant='outline' onClick={() => setEditingLog(null)}>
                Cancel
              </Button>
              <Button onClick={handleSaveCorrection}>Save & Log Audit</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Main>
    </>
  )
}
