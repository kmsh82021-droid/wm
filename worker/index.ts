import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { MongoClient } from 'mongodb'

type Env = {
  ASSETS: Fetcher
  SUPABASE_URL: string
  SUPABASE_PUBLISHABLE_KEY: string
  SUPABASE_SECRET_KEY?: string
  MONGODB_URI?: string
  MONGODB_DB_NAME?: string
  IMAGEKIT_ID?: string
  IMAGEKIT_PUBLIC_KEY?: string
  IMAGEKIT_PRIVATE_KEY?: string
  CLOUDINARY_CLOUD_NAME?: string
  CLOUDINARY_API_KEY?: string
  CLOUDINARY_API_SECRET?: string
}

type AuthUser = {
  id: string
  email: string
  role: string
  full_name: string
  ulb_code?: string
  token: string
}

type Variables = {
  authUser: AuthUser
}

const app = new Hono<{ Bindings: Env; Variables: Variables }>()

app.use('/api/*', cors())

// --- Crypto helpers (WebCrypto — < 0.2ms CPU on Cloudflare Workers Free) ----
function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function hmacSha1Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message))
  return toHex(sig)
}

async function sha1Hex(message: string): Promise<string> {
  const enc = new TextEncoder()
  const hash = await crypto.subtle.digest('SHA-1', enc.encode(message))
  return toHex(hash)
}

// --- Supabase Auth + RLS verification helper --------------------------------
async function verifySupabaseJwt(
  env: Env,
  authHeader: string | undefined
): Promise<AuthUser | null> {
  if (!authHeader?.startsWith('Bearer ')) return null
  const token = authHeader.slice(7).trim()
  if (!token || !env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) return null

  const userRes = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: env.SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
    },
  })
  if (!userRes.ok) return null
  const userJson = (await userRes.json()) as {
    id?: string
    email?: string
    user_metadata?: { full_name?: string; role?: string }
  }
  if (!userJson.id) return null

  // Fetch authoritative role & profile via caller's RLS-scoped JWT
  const profRes = await fetch(
    `${env.SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(userJson.id)}&select=role,full_name,ulb_code&limit=1`,
    {
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${token}`,
      },
    }
  )

  let role = userJson.user_metadata?.role || 'site_manager'
  let fullName = userJson.user_metadata?.full_name || userJson.email || 'User'
  let ulbCode = 'LMC_LUCKNOW'

  if (profRes.ok) {
    const rows = (await profRes.json()) as Array<{
      role?: string
      full_name?: string
      ulb_code?: string
    }>
    if (rows[0]) {
      role = rows[0].role || role
      fullName = rows[0].full_name || fullName
      ulbCode = rows[0].ulb_code || ulbCode
    }
  }

  return {
    id: userJson.id,
    email: userJson.email || '',
    role,
    full_name: fullName,
    ulb_code: ulbCode,
    token,
  }
}

// Verify caller has RLS visibility on a specific site_id in Supabase
async function verifySiteAccess(
  env: Env,
  token: string,
  siteId: string
): Promise<boolean> {
  const res = await fetch(
    `${env.SUPABASE_URL}/rest/v1/sites?id=eq.${encodeURIComponent(siteId)}&select=id&limit=1`,
    {
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${token}`,
      },
    }
  )
  if (!res.ok) return false
  const rows = (await res.json()) as Array<{ id: string }>
  return rows.length > 0
}

// MongoDB connection helper (scoped per invocation cleanly for Workers)
async function withMongo<T>(
  env: Env,
  fn: (db: ReturnType<MongoClient['db']>) => Promise<T>
): Promise<T> {
  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not configured in Worker secrets')
  }
  const client = new MongoClient(env.MONGODB_URI, {
    maxPoolSize: 2,
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
  })
  await client.connect()
  try {
    const db = client.db(env.MONGODB_DB_NAME || 'zivic_wm')
    return await fn(db)
  } finally {
    await client.close()
  }
}

// --- Public Health Endpoint (no secrets exposed) ----------------------------
app.get('/api/health', async (c) => {
  const env = c.env
  let mongoStatus: 'connected' | 'not_configured' | 'error' = 'not_configured'
  if (env.MONGODB_URI) {
    try {
      await withMongo(env, async (db) => {
        await db.command({ ping: 1 })
      })
      mongoStatus = 'connected'
    } catch {
      mongoStatus = 'error'
    }
  }

  return c.json({
    ok: true,
    service: 'zivic-wm-worker',
    timestamp: new Date().toISOString(),
    integrations: {
      supabase: Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY),
      mongodb: mongoStatus,
      imagekit: Boolean(
        env.IMAGEKIT_ID && env.IMAGEKIT_PUBLIC_KEY && env.IMAGEKIT_PRIVATE_KEY
      ),
      cloudinary: Boolean(
        env.CLOUDINARY_CLOUD_NAME &&
          env.CLOUDINARY_API_KEY &&
          env.CLOUDINARY_API_SECRET
      ),
    },
  })
})

// --- Auth Middleware for protected /api/* routes ----------------------------
const requireAuth = async (
  c: {
    env: Env
    req: { header: (name: string) => string | undefined }
    set: (key: 'authUser', val: AuthUser) => void
    json: (data: unknown, status?: number) => Response
  },
  next: () => Promise<void>
) => {
  const user = await verifySupabaseJwt(c.env, c.req.header('Authorization'))
  if (!user) {
    return c.json({ error: 'Unauthorized — valid Supabase session required' }, 401)
  }
  c.set('authUser', user)
  await next()
}

// --- ImageKit Signed Upload Params (Setup photos, vendor logos, KYC docs) ---
app.get('/api/media/imagekit-auth', requireAuth, async (c) => {
  const { IMAGEKIT_ID, IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY } = c.env
  if (!IMAGEKIT_ID || !IMAGEKIT_PUBLIC_KEY || !IMAGEKIT_PRIVATE_KEY) {
    return c.json({ error: 'ImageKit credentials are not configured' }, 503)
  }
  const token = crypto.randomUUID()
  const expire = Math.floor(Date.now() / 1000) + 60 * 20 // 20 min validity
  const signature = await hmacSha1Hex(IMAGEKIT_PRIVATE_KEY, `${token}${expire}`)

  return c.json({
    token,
    expire,
    signature,
    publicKey: IMAGEKIT_PUBLIC_KEY,
    urlEndpoint: `https://ik.imagekit.io/${IMAGEKIT_ID}`,
  })
})

// --- Cloudinary Signed Upload Params (Periodic compressed waste proof) ------
app.post('/api/media/cloudinary-sign', requireAuth, async (c) => {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } =
    c.env
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    return c.json({ error: 'Cloudinary credentials are not configured' }, 503)
  }
  const body = (await c.req.json().catch(() => ({}))) as { folder?: string }
  const safeFolder =
    body.folder && /^[a-zA-Z0-9/_-]{1,80}$/.test(body.folder)
      ? body.folder
      : 'zivic-wm/proof'
  const timestamp = Math.floor(Date.now() / 1000)
  const paramsToSign = `folder=${safeFolder}&timestamp=${timestamp}`
  const signature = await sha1Hex(`${paramsToSign}${CLOUDINARY_API_SECRET}`)

  return c.json({
    timestamp,
    signature,
    folder: safeFolder,
    apiKey: CLOUDINARY_API_KEY,
    cloudName: CLOUDINARY_CLOUD_NAME,
  })
})

// --- MongoDB: Cross-Role Query & Alert Threads (Client <-> Vendor <-> ULB) --
app.get('/api/threads', requireAuth, async (c) => {
  const user = c.get('authUser')
  const siteId = c.req.query('site_id')
  if (!siteId) return c.json({ error: 'site_id query param is required' }, 400)

  const allowed = await verifySiteAccess(c.env, user.token, siteId)
  if (!allowed) return c.json({ error: 'Forbidden for this site' }, 403)

  try {
    const messages = await withMongo(c.env, async (db) => {
      return db
        .collection('query_threads')
        .find({ site_id: siteId })
        .sort({ created_at: -1 })
        .limit(50)
        .toArray()
    })
    return c.json({ messages })
  } catch (err) {
    return c.json(
      { error: 'MongoDB query failed', detail: String(err) },
      500
    )
  }
})

app.post('/api/threads', requireAuth, async (c) => {
  const user = c.get('authUser')
  const body = (await c.req.json().catch(() => ({}))) as {
    site_id?: string
    subject?: string
    message?: string
    priority?: 'normal' | 'urgent' | 'inspection_notice'
  }
  if (!body.site_id || !body.message?.trim()) {
    return c.json({ error: 'site_id and message are required' }, 400)
  }

  const allowed = await verifySiteAccess(c.env, user.token, body.site_id)
  if (!allowed) return c.json({ error: 'Forbidden for this site' }, 403)

  const doc = {
    site_id: body.site_id,
    subject: (body.subject || 'Site Compliance Query').slice(0, 140),
    message: body.message.trim().slice(0, 2000),
    priority: body.priority || 'normal',
    author_id: user.id,
    author_name: user.full_name,
    author_role: user.role,
    created_at: new Date().toISOString(),
  }

  try {
    const result = await withMongo(c.env, async (db) => {
      const inserted = await db.collection('query_threads').insertOne(doc)
      return { _id: inserted.insertedId, ...doc }
    })
    return c.json({ message: result }, 201)
  } catch (err) {
    return c.json(
      { error: 'MongoDB insert failed', detail: String(err) },
      500
    )
  }
})

// --- MongoDB: Compliance & Historical Archive Snapshots (SWM 2026 Returns) --
app.get('/api/archive/snapshots', requireAuth, async (c) => {
  const user = c.get('authUser')
  const siteId = c.req.query('site_id')
  if (!siteId) return c.json({ error: 'site_id is required' }, 400)

  const allowed = await verifySiteAccess(c.env, user.token, siteId)
  if (!allowed) return c.json({ error: 'Forbidden for this site' }, 403)

  try {
    const snapshots = await withMongo(c.env, async (db) => {
      return db
        .collection('compliance_archives')
        .find({ site_id: siteId })
        .sort({ created_at: -1 })
        .limit(24)
        .toArray()
    })
    return c.json({ snapshots })
  } catch (err) {
    return c.json({ error: 'MongoDB archive fetch failed', detail: String(err) }, 500)
  }
})

app.post('/api/archive/snapshot', requireAuth, async (c) => {
  const user = c.get('authUser')
  if (user.role === 'nagar_nigam') {
    return c.json({ error: 'Nagar Nigam accounts are read-only' }, 403)
  }

  const body = (await c.req.json().catch(() => ({}))) as {
    site_id?: string
    period_label?: string
    summary?: Record<string, unknown>
    logs_count?: number
  }
  if (!body.site_id || !body.period_label || !body.summary) {
    return c.json({ error: 'site_id, period_label, and summary are required' }, 400)
  }

  const allowed = await verifySiteAccess(c.env, user.token, body.site_id)
  if (!allowed) return c.json({ error: 'Forbidden for this site' }, 403)

  const snapshot = {
    site_id: body.site_id,
    period_label: body.period_label.slice(0, 60),
    logs_count: body.logs_count || 0,
    summary: body.summary,
    archived_by_id: user.id,
    archived_by_name: user.full_name,
    archived_by_role: user.role,
    created_at: new Date().toISOString(),
  }

  try {
    const saved = await withMongo(c.env, async (db) => {
      const res = await db.collection('compliance_archives').insertOne(snapshot)
      return { _id: res.insertedId, ...snapshot }
    })
    return c.json({ snapshot: saved }, 201)
  } catch (err) {
    return c.json({ error: 'MongoDB snapshot save failed', detail: String(err) }, 500)
  }
})

// Fallback to Cloudflare Workers Static Assets (SPA)
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw))

export default app
