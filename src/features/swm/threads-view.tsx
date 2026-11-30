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

export function ThreadsView() {
  const { t } = useT()
  const { profile, accessToken } = useWmAuthStore()
  const { sites, loadData } = useWasteDataStore()

  const [siteId, setSiteId] = useState('')
  const [messages, setMessages] = useState<ThreadMessage[]>([])
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [priority, setPriority] = useState<
    'normal' | 'urgent' | 'inspection_notice'
  >('normal')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    void loadData(profile)
  }, [profile, loadData])

  const effectiveSiteId = siteId || sites[0]?.id || ''

  useEffect(() => {
    if (!effectiveSiteId || !accessToken) return
    let cancelled = false
    void fetchSiteThreads(effectiveSiteId, accessToken)
      .then((rows) => {
        if (!cancelled) setMessages(rows)
      })
      .catch(() => {
        if (!cancelled) setMessages([])
      })
    return () => {
      cancelled = true
    }
  }, [effectiveSiteId, accessToken])

  if (!profile) return null

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!effectiveSiteId || !body.trim() || !accessToken) return
    setSending(true)
    try {
      const created = await postSiteThread(
        {
          site_id: effectiveSiteId,
          subject: subject.trim() || 'Site Query',
          message: body.trim(),
          priority,
        },
        accessToken
      )
      setMessages((prev) => [created, ...prev])
      toast.success('Saved to MongoDB Atlas (Client ↔ Vendor ↔ ULB thread).')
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

        {sites.length === 0 ? (
          <Card className='border-dashed'>
            <CardContent className='py-10 text-center text-sm text-muted-foreground'>
              Add a BWG site first to start Client ↔ Vendor ↔ Nagar Nigam
              compliance threads.
            </CardContent>
          </Card>
        ) : (
          <div className='grid gap-4 lg:grid-cols-3'>
            <Card className='lg:col-span-1'>
              <CardHeader>
                <CardTitle>Post Query / Inspection Notice</CardTitle>
                <CardDescription>
                  Stored live in MongoDB Atlas M0 via Cloudflare Worker (access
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
                      placeholder='Subject'
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Message</Label>
                    <Textarea
                      rows={3}
                      placeholder='Write your compliance query or inspection update...'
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
                      <p className='mt-1.5 text-muted-foreground'>
                        {m.message}
                      </p>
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
        )}
      </Main>
    </>
  )
}
