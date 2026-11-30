const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || ''

export interface WorkerHealth {
  ok: boolean
  service: string
  timestamp: string
  integrations: {
    supabase: boolean
    mongodb: 'connected' | 'not_configured' | 'error'
    imagekit: boolean
    cloudinary: boolean
  }
}

export interface ThreadMessage {
  _id: string
  site_id: string
  subject: string
  message: string
  priority: 'normal' | 'urgent' | 'inspection_notice'
  author_id: string
  author_name: string
  author_role: string
  created_at: string
}

export interface ArchiveSnapshot {
  _id: string
  site_id: string
  period_label: string
  logs_count: number
  summary: Record<string, unknown>
  archived_by_name: string
  archived_by_role: string
  created_at: string
}

export async function fetchWorkerHealth(): Promise<WorkerHealth | null> {
  try {
    const res = await fetch(`${API_BASE}/api/health`)
    if (!res.ok) return null
    return (await res.json()) as WorkerHealth
  } catch {
    return null
  }
}

export async function fetchSiteThreads(
  siteId: string,
  accessToken: string
): Promise<ThreadMessage[]> {
  const res = await fetch(
    `${API_BASE}/api/threads?site_id=${encodeURIComponent(siteId)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  )
  if (!res.ok) throw new Error(`Threads fetch failed (${res.status})`)
  const data = (await res.json()) as { messages: ThreadMessage[] }
  return data.messages || []
}

export async function postSiteThread(
  payload: {
    site_id: string
    subject: string
    message: string
    priority: 'normal' | 'urgent' | 'inspection_notice'
  },
  accessToken: string
): Promise<ThreadMessage> {
  const res = await fetch(`${API_BASE}/api/threads`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error(`Thread post failed (${res.status})`)
  const data = (await res.json()) as { message: ThreadMessage }
  return data.message
}

export async function fetchArchiveSnapshots(
  siteId: string,
  accessToken: string
): Promise<ArchiveSnapshot[]> {
  const res = await fetch(
    `${API_BASE}/api/archive/snapshots?site_id=${encodeURIComponent(siteId)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  )
  if (!res.ok) throw new Error(`Snapshots fetch failed (${res.status})`)
  const data = (await res.json()) as { snapshots: ArchiveSnapshot[] }
  return data.snapshots || []
}

export async function saveArchiveSnapshot(
  payload: {
    site_id: string
    period_label: string
    logs_count: number
    summary: Record<string, unknown>
  },
  accessToken: string
): Promise<ArchiveSnapshot> {
  const res = await fetch(`${API_BASE}/api/archive/snapshot`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error(`Snapshot save failed (${res.status})`)
  const data = (await res.json()) as { snapshot: ArchiveSnapshot }
  return data.snapshot
}
