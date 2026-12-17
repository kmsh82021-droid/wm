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
  ZN_EMBED_SECRET?: string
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

const ALLOWED_ZN_HOSTNAMES = new Set([
  'zivicnexus.com',
  'www.zivicnexus.com',
  'wm.kmsh82021.workers.dev',
  'localhost',
  '127.0.0.1',
])

function isAllowedZnOrigin(originOrUrl: string | undefined | null): boolean {
  if (!originOrUrl) return false
  try {
    const parsed = new URL(originOrUrl)
    const host = parsed.hostname.toLowerCase()
    if (ALLOWED_ZN_HOSTNAMES.has(host)) return true
    if (host.endsWith('.zivicnexus.com')) return true
    return false
  } catch {
    return false
  }
}

app.use(
  '/api/*',
  cors({
    origin: (origin) => (isAllowedZnOrigin(origin) ? origin : ''),
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
)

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

function base64UrlToBytes(b64u: string): Uint8Array {
  const padded =
    b64u.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - (b64u.length % 4)) % 4)
  const bin = atob(padded)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

interface ZnEmbedClaims {
  iss: string
  aud: string
  jti: string
  iat: number
  exp: number
  zn_inquiry_id: string
  zn_workspace_id: string
  zn_inquiry_status: string
  access_mode: 'read_write' | 'read_only'
  zn_viewer: {
    user_id: string
    role: 'client' | 'vendor' | 'admin'
    display_name: string
    email: string
  }
  zn_participants: {
    client: { id: string; name: string; email: string }
    vendor: { id: string; business_name: string; email: string }
  }
  zn_context?: {
    is_open_ended?: boolean
    intake_answers?: Record<string, unknown>
  }
}

async function verifyZnEmbedJwt(
  token: string,
  secret: string
): Promise<ZnEmbedClaims | null> {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [headerB64, bodyB64, sigB64] = parts
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  )
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    base64UrlToBytes(sigB64),
    enc.encode(`${headerB64}.${bodyB64}`)
  )
  if (!valid) return null

  const claims = JSON.parse(
    new TextDecoder().decode(base64UrlToBytes(bodyB64))
  ) as ZnEmbedClaims
  const now = Math.floor(Date.now() / 1000)
  if (typeof claims.exp !== 'number' || claims.exp < now) return null
  if (!claims.zn_workspace_id || !claims.zn_inquiry_id || !claims.zn_viewer?.email) {
    return null
  }
  return claims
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

// --- Zivic Nexus Embedded Workspace Auth Bridge (ZN-Embed-v1) -----------------
app.post('/api/auth/zn-embed', async (c) => {
  const { ZN_EMBED_SECRET, SUPABASE_URL, SUPABASE_SECRET_KEY } = c.env
  if (!ZN_EMBED_SECRET || !SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    return c.json({ error: 'ZN embed bridge is not configured on Worker' }, 503)
  }

  const body = (await c.req.json().catch(() => ({}))) as { token?: string }
  if (!body.token) {
    return c.json({ error: 'Missing embed token' }, 400)
  }

  const claims = await verifyZnEmbedJwt(body.token, ZN_EMBED_SECRET)
  if (!claims) {
    return c.json({ error: 'Invalid or expired Zivic Nexus embed token' }, 401)
  }

  const sbHeaders = {
    apikey: SUPABASE_SECRET_KEY,
    Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
    'Content-Type': 'application/json',
  }

  // 1. Get or provision isolated BWG Org + Site + Vendor link for this zn_workspace_id
  let mapping: {
    zn_workspace_id: string
    zn_inquiry_id: string
    bwg_org_id: string
    site_id: string
    vendor_id: string
  } | null = null

  try {
    mapping = await withMongo(c.env, async (db) => {
      return (await db
        .collection('zn_workspace_mappings')
        .findOne({ zn_workspace_id: claims.zn_workspace_id })) as typeof mapping
    })
  } catch {
    mapping = null
  }

  if (!mapping) {
    const intake = claims.zn_context?.intake_answers || {}
    const allowedCats = new Set([
      'hotel',
      'hospital',
      'rwa_society',
      'college_school',
      'mall_commercial',
      'banquet_hall',
      'office_campus',
      'other',
    ])
    const rawCat = String(intake.generator_type || 'other').toLowerCase()
    const bwgCategory = allowedCats.has(rawCat) ? rawCat : 'other'

    // Create isolated BWG Organization
    const orgRes = await fetch(`${SUPABASE_URL}/rest/v1/bwg_organizations`, {
      method: 'POST',
      headers: { ...sbHeaders, Prefer: 'return=representation' },
      body: JSON.stringify({
        name: claims.zn_participants.client.name || 'Zivic Client Organization',
        category: bwgCategory,
        compliance_mode: 'hybrid',
      }),
    })
    const orgRows = (await orgRes.json()) as Array<{ id: string }>
    const bwgOrgId = orgRows?.[0]?.id
    if (!bwgOrgId) {
      return c.json({ error: 'Failed to provision BWG organization' }, 500)
    }

    // Create isolated Site for this inquiry
    const siteAddress = String(
      intake.site_ward_or_address || intake.address || 'Registered Inquiry Site'
    )
    const siteRes = await fetch(`${SUPABASE_URL}/rest/v1/sites`, {
      method: 'POST',
      headers: { ...sbHeaders, Prefer: 'return=representation' },
      body: JSON.stringify({
        bwg_org_id: bwgOrgId,
        name: `${claims.zn_participants.client.name || 'Client'} — Inquiry Site`,
        address: siteAddress,
        onsite_capacity_kg_day: Number(intake.estimated_daily_waste_kg) || 0,
      }),
    })
    const siteRows = (await siteRes.json()) as Array<{ id: string }>
    const siteId = siteRows?.[0]?.id

    // Create isolated Registered Vendor entry for this inquiry
    const vendRes = await fetch(`${SUPABASE_URL}/rest/v1/registered_vendors`, {
      method: 'POST',
      headers: { ...sbHeaders, Prefer: 'return=representation' },
      body: JSON.stringify({
        company_name: claims.zn_participants.vendor.business_name || 'Zivic Vendor',
        registration_type: 'ulb_empaneled',
        registration_number: `ZN-${claims.zn_inquiry_id.slice(0, 8).toUpperCase()}`,
        contact_email: claims.zn_participants.vendor.email || null,
        verified_by_platform: true,
      }),
    })
    const vendRows = (await vendRes.json()) as Array<{ id: string }>
    const vendorId = vendRows?.[0]?.id

    if (siteId && vendorId) {
      await fetch(`${SUPABASE_URL}/rest/v1/vendor_site_links`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({
          vendor_id: vendorId,
          site_id: siteId,
          streams_covered: ['wet', 'dry', 'sanitary', 'special_care'],
          active: true,
        }),
      })
    }

    if (!siteId || !vendorId) {
      return c.json({ error: 'Failed to provision isolated site/vendor link' }, 500)
    }

    mapping = {
      zn_workspace_id: claims.zn_workspace_id,
      zn_inquiry_id: claims.zn_inquiry_id,
      bwg_org_id: bwgOrgId,
      site_id: siteId,
      vendor_id: vendorId,
    }

    await withMongo(c.env, async (db) => {
      await db.collection('zn_workspace_mappings').updateOne(
        { zn_workspace_id: claims.zn_workspace_id },
        { $set: { ...mapping, created_at: new Date().toISOString() } },
        { upsert: true }
      )
    }).catch(() => {})
  }

  // 2. Ensure viewer Supabase Auth user & scoped profile exist
  const wmRole =
    claims.zn_viewer.role === 'admin'
      ? 'platform_admin'
      : claims.zn_viewer.role === 'vendor'
      ? 'vendor'
      : 'bwg_owner'

  await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: sbHeaders,
    body: JSON.stringify({
      email: claims.zn_viewer.email,
      email_confirm: true,
      user_metadata: {
        full_name: claims.zn_viewer.display_name,
        role: wmRole,
      },
    }),
  }).catch(() => null)

  // Generate magic link token_hash for seamless client-side verifyOtp
  const linkRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers: sbHeaders,
    body: JSON.stringify({
      type: 'magiclink',
      email: claims.zn_viewer.email,
    }),
  })
  if (!linkRes.ok) {
    return c.json({ error: 'Failed to generate workspace auth link' }, 500)
  }
  const linkJson = (await linkRes.json()) as {
    id?: string
    user?: { id?: string }
    hashed_token?: string
    properties?: { hashed_token?: string }
  }
  const tokenHash = linkJson.properties?.hashed_token || linkJson.hashed_token
  let authUserId = linkJson.id || linkJson.user?.id

  if (!authUserId) {
    const existingProfRes = await fetch(
      `${SUPABASE_URL}/rest/v1/profiles?email=eq.${encodeURIComponent(claims.zn_viewer.email)}&select=id&limit=1`,
      { headers: sbHeaders }
    ).catch(() => null)
    if (existingProfRes?.ok) {
      const rows = (await existingProfRes.json()) as Array<{ id?: string }>
      authUserId = rows?.[0]?.id
    }
  }

  if (authUserId) {
    await fetch(`${SUPABASE_URL}/rest/v1/profiles`, {
      method: 'POST',
      headers: { ...sbHeaders, Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({
        id: authUserId,
        email: claims.zn_viewer.email,
        full_name: claims.zn_viewer.display_name,
        role: wmRole,
        bwg_org_id: wmRole === 'bwg_owner' ? mapping.bwg_org_id : null,
        vendor_id: wmRole === 'vendor' ? mapping.vendor_id : null,
      }),
    })
  }

  return c.json({
    ok: true,
    email: claims.zn_viewer.email,
    token_hash: tokenHash,
    role: wmRole,
    active_site_id: mapping.site_id,
    bwg_org_id: mapping.bwg_org_id,
    vendor_id: mapping.vendor_id,
    access_mode: claims.access_mode,
    zn_inquiry_id: claims.zn_inquiry_id,
  })
})

// Fallback to Cloudflare Workers Static Assets (SPA) — ONLY accessible via Zivic Nexus iframe
app.all('*', async (c) => {
  const url = new URL(c.req.url)
  const isStaticAsset =
    url.pathname.startsWith('/assets/') ||
    /\.(js|css|png|jpg|jpeg|webp|svg|ico|woff2?|json|map)$/i.test(url.pathname)

  if (!isStaticAsset) {
    const fetchDest = (c.req.header('Sec-Fetch-Dest') || '').toLowerCase()
    const referer = c.req.header('Referer') || ''
    const isDirectDocument = fetchDest === 'document'
    const hasAllowedReferer = isAllowedZnOrigin(referer)

    if (isDirectDocument || !hasAllowedReferer) {
      return new Response(
        `<!doctype html><html><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Access Restricted — Zivic Nexus</title></head><body style="margin:0;background:#fff7ed;color:#0f172a;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px"><div style="max-width:420px;text-align:center;background:#ffffff;border:1px solid rgba(234,88,12,.25);border-radius:16px;padding:28px;box-shadow:0 10px 30px rgba(15,23,42,.08)"><img src="/logo2.png" alt="Zivic Nexus" style="height:42px;margin:0 auto 14px;display:block" /><h1 style="font-size:18px;margin:0 0 8px">Access Restricted — Zivic Nexus Only</h1><p style="font-size:13px;color:#64748b;line-height:1.5;margin:0 0 18px">This Waste Management Live Portal uses your Zivic Nexus account automatically and cannot be opened directly in a browser.</p><a href="https://zivicnexus.com/inquiries" style="display:inline-block;background:#ea580c;color:#fff;text-decoration:none;font-weight:700;font-size:13px;padding:10px 18px;border-radius:10px">Open Zivic Nexus</a></div></body></html>`,
        {
          status: 403,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'X-Robots-Tag': 'noindex, nofollow',
            'Content-Security-Policy':
              "frame-ancestors https://zivicnexus.com https://*.zivicnexus.com http://localhost:3000",
          },
        }
      )
    }
  }

  const res = await c.env.ASSETS.fetch(c.req.raw)
  const contentType = res.headers.get('content-type') || ''
  if (contentType.includes('text/html')) {
    const next = new Response(res.body, res)
    next.headers.set('X-Robots-Tag', 'noindex, nofollow')
    next.headers.set(
      'Content-Security-Policy',
      'frame-ancestors https://zivicnexus.com https://*.zivicnexus.com http://localhost:3000'
    )
    return next
  }
  return res
})

export default app
