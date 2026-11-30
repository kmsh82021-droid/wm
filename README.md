# Zivic Nexus — SWM Rules, 2026 3-Role Compliance Ledger (`wm`)

Free-tier production architecture for **200–300 daily active users** sharing Solid Waste Management Rules, 2026 (`S.O. 388(E)`) waste logs across **BWG Clients**, **Registered Vendors (`Rule 6(g)`)**, and **Nagar Nigam (ULB Read-Only Auditors)**.

## Architecture (₹0/month Commercial-Legal Free Stack)

| Layer | Service | Role |
|---|---|---|
| **Frontend + Edge API** | **Cloudflare Workers with Static Assets** (`wrangler.jsonc`, `worker/index.ts`) | Serves Vite React SPA with unlimited free static requests + `/api/*` Hono Worker |
| **Primary Relational DB & Auth** | **Supabase Free (Mumbai `ap-south-1`)** | Auth, 3-role PostgreSQL **Row-Level Security (RLS)**, 4-stream daily waste logs, append-only SQL audit trigger |
| **Secondary Document / Archive DB** | **MongoDB Atlas M0 Free (AWS Mumbai)** | Cross-role Client↔Vendor↔ULB query threads & archived monthly compliance snapshots (via Cloudflare Worker) |
| **High-Traffic Setup Media** | **ImageKit Free** (signed via Worker) | Permanent OWC/4-bin setup photos, vendor logos, compliance docs |
| **Periodic Proof Photos** | **Cloudinary Free** (signed via Worker) | Optional browser-compressed (~70 KB WebP + GPS/timestamp watermark) field proof photos |

---

## 1. Local Development

1. Copy `.env.example` to `.env.local` (public keys only — **gitignored**).
2. Create `.dev.vars` for Cloudflare Worker secrets (**gitignored**):
   ```dotenv
   SUPABASE_URL=...
   SUPABASE_PUBLISHABLE_KEY=...
   SUPABASE_SECRET_KEY=...
   MONGODB_URI=mongodb+srv://...
   MONGODB_DB_NAME=zivic_wm
   IMAGEKIT_ID=...
   IMAGEKIT_PUBLIC_KEY=...
   IMAGEKIT_PRIVATE_KEY=...
   CLOUDINARY_CLOUD_NAME=...
   CLOUDINARY_API_KEY=...
   CLOUDINARY_API_SECRET=...
   ```
3. Install dependencies and run locally:
   ```bash
   npm install
   npm run build
   npm run cf:dev   # Serves frontend + live /api/* Worker on http://127.0.0.1:8787
   ```

---

## 2. Apply Supabase Schema & RLS (One-Time, 1 Minute)

1. Open your Supabase Dashboard → **SQL Editor**.
2. Paste and run [`supabase/migrations/001_swm2026_schema.sql`](supabase/migrations/001_swm2026_schema.sql).
3. *(Optional Lucknow pilot data)* Paste and run [`supabase/migrations/002_demo_seed_lucknow.sql`](supabase/migrations/002_demo_seed_lucknow.sql).
4. **Important for 200–300 users:** Supabase's default built-in auth email is capped at 2 emails/hour. Configure free Custom SMTP (**Brevo** 300/day or **Resend** 100/day) under **Project Settings → Authentication → SMTP Settings**.

---

## 3. Deploy to Cloudflare Workers (Free)

```bash
npx wrangler login

# Upload Worker secrets once (never committed to Git!)
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_PUBLISHABLE_KEY
npx wrangler secret put SUPABASE_SECRET_KEY
npx wrangler secret put MONGODB_URI
npx wrangler secret put IMAGEKIT_ID
npx wrangler secret put IMAGEKIT_PUBLIC_KEY
npx wrangler secret put IMAGEKIT_PRIVATE_KEY
npx wrangler secret put CLOUDINARY_CLOUD_NAME
npx wrangler secret put CLOUDINARY_API_KEY
npx wrangler secret put CLOUDINARY_API_SECRET

# Build Vite dist/ + deploy Cloudflare Worker with Static Assets
npm run cf:deploy
```
