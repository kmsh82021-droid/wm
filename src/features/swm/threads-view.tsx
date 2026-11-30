import { useEffect, useState } from 'react'
import { MessageSquareWarning, Send } from 'lucide-react'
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
import { useWasteDataStore } from '@/lib/waste-data'
import {
  fetchSiteThreads,
  postSiteThread,
  type ThreadMessage,
} from '@/lib/worker-api'
import { useWmAuthStore } from '@/stores/wm-auth-store'
import { RoleContextBanner } from './role-banner'

const DEMO_THREADS: ThreadMessage[] = [
  {
    _id: 'demo-t-1',
    site_id: '33333333-3333-4333-8333-333333333301',
    subject: 'OWC Bio-culture replenishment needed',
    message:
      'Wet waste volume crossed 160 kg/day during weekend banquet. Requesting 20 kg bio-culture refill by Wednesday.',
    priority: 'normal',
    author_id: 'demo-mgr-1',
    author_name: 'Priya Verma (Site Manager)',
    author_role: 'site_manager',
    created_at: new Date(Date.now() - 18 * 3600_000).toISOString(),
  },
  {
    _id: 'demo-t-2',
    site_id: '33333333-3333-4333-8333-333333333301',
    subject: 'Swachh Survekshan Spot-Check Scheduled',
    message:
      'Lucknow Nagar Nigam Zone-4 sanitation team will verify 4-stream bin signage and OWC compost logbook next Monday 11 AM.',
    priority: 'inspection_notice',
    author_id: 'demo-ulb-1',
    author_name: 'Lucknow Nagar Nigam Inspector',
    author_role: 'nagar_nigam',
    created_at: new Date(Date.now() - 6 * 3600_000).toISOString(),
  },
]

export function ThreadsView() {
  const { t } = useT()
  const { mode, profile, accessToken } = useWmAuthStore()
  const { sites, loadData } = useWasteDataStore()

  const [siteId, setSiteId] = useState('')
  const [liveMessages, setLiveMessages] = useState<ThreadMessage[]>([])
  const [demoMessages, setDemoMessages] = useState<ThreadMessage[]>(DEMO_THREADS)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [priority, setPriority] = useState<
    'normal' | 'urgent' | 'inspection_notice'
  >('normal')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    void loadData(mode, profile)
  }, [mode, profile, loadData])

  const effectiveSiteId = siteId || sites[0]?.id || ''

  useEffect(() => {
    if (!effectiveSiteId || mode !== 'live' || !accessToken) return
    let cancelled = false
    void fetchSiteThreads(effectiveSiteId, accessToken)
      .then((rows) => {
        if (!cancelled) setLiveMessages(rows)
      })
      .catch(() => {
        if (!cancelled) setLiveMessages([])
      })
    return () => {
      cancelled = true
    }
  }, [effectiveSiteId, mode, accessToken])

  const messages =
    mode === 'live' && accessToken
      ? liveMessages
      : demoMessages.filter((m) => m.site_id === effectiveSiteId)

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!effectiveSiteId || !body.trim()) return
    setSending(true)
    try {
      if (mode === 'live' && accessToken) {
        const created = await postSiteThread(
          {
            site_id: effectiveSiteId,
            subject: subject.trim() || 'Site Query',
            message: body.trim(),
            priority,
          },
          accessToken
        )
        setLiveMessages((prev) => [created, ...prev])
        toast.success('Saved to MongoDB Atlas (Client ↔ Vendor ↔ ULB thread).')
      } else {
        const localMsg: ThreadMessage = {
          _id: crypto.randomUUID(),
          site_id: effectiveSiteId,
          subject: subject.trim() || 'Site Query',
          message: body.trim(),
          priority,
          author_id: profile.id,
          author_name: profile.full_name,
          author_role: profile.role,
          created_at: new Date().toISOString(),
        }
        setDemoMessages((prev) => [localMsg, ...prev])
        toast.success('Posted in demo inbox (live login persists in MongoDB).')
      }
      setSubject('')
      setBody('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to post message')
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <Header fixed>
        <span className='font-bold tracking-tight'>{t.navThreads}</span>
        <div className='ms-auto flex items-center gap-2'>
          <LangSwitch />
          <ThemeSwitch />
        </div>
      </Header>

      <Main>
        <RoleContextBanner />

        <div className='grid gap-4 lg:grid-cols-3'>
          <Card className='lg:col-span-1'>
            <CardHeader>
              <CardTitle>Post Query / Inspection Notice</CardTitle>
              <CardDescription>
                Stored in MongoDB Atlas M0 via Cloudflare Worker (access
                verified against Supabase RLS).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSend} className='space-y-3'>
                <div>
                  <Label>BWG Site</Label>
                  <select
                    className='mt-1 flex h-9 w-full rounded-md border bg-background px-2.5 text-sm'
                    value={effectiveSiteId}
                    onChange={(e) => setSiteId(e.target.value)}
                  >
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Priority</Label>
                  <select
                    className='mt-1 flex h-9 w-full rounded-md border bg-background px-2.5 text-sm'
                    value={priority}
                    onChange={(e) =>
                      setPriority(
                        e.target.value as
                          | 'normal'
                          | 'urgent'
                          | 'inspection_notice'
                      )
                    }
                  >
                    <option value='normal'>Normal Query</option>
                    <option value='urgent'>Urgent Operational Alert</option>
                    <option value='inspection_notice'>
                      Nagar Nigam Inspection Notice
                    </option>
                  </select>
                </div>
                <div>
                  <Label>Subject</Label>
                  <Input
                    placeholder='e.g. Dry waste pickup delay'
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Message</Label>
                  <Textarea
                    rows={3}
                    placeholder='Write your update or compliance query...'
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                  />
                </div>
                <Button
                  type='submit'
                  className='w-full gap-1.5'
                  disabled={sending}
                >
                  <Send className='h-4 w-4' />
                  {sending ? 'Sending...' : 'Send Message'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className='lg:col-span-2'>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <MessageSquareWarning className='h-4 w-4' />
                Site Compliance Thread (MongoDB Atlas)
              </CardTitle>
            </CardHeader>
            <CardContent className='space-y-3'>
              {messages.length === 0 ? (
                <p className='text-sm text-muted-foreground'>
                  No messages for this site yet.
                </p>
              ) : (
                messages.map((m) => (
                  <div key={m._id} className='rounded-lg border p-3.5 text-sm'>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <div className='font-semibold'>{m.subject}</div>
                      <Badge
                        variant={
                          m.priority === 'inspection_notice'
                            ? 'destructive'
                            : m.priority === 'urgent'
                              ? 'default'
                              : 'secondary'
                        }
                      >
                        {m.priority.replace('_', ' ')}
                      </Badge>
                    </div>
                    <p className='mt-1.5 text-muted-foreground'>{m.message}</p>
                    <div className='mt-2 flex justify-between text-xs text-muted-foreground'>
                      <span>
                        {m.author_name} ({m.author_role})
                      </span>
                      <span>
                        {new Date(m.created_at).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </Main>
    </>
  )
}
