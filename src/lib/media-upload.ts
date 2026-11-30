/**
 * Browser-side image compression + GPS/Timestamp watermarking.
 * Shrinks 3MB smartphone photos to ~60-90 KB WebP before uploading,
 * keeping Cloudinary transformation credits at 0 and staying inside free tiers.
 */
export async function compressAndWatermarkPhoto(
  file: File,
  watermarkLines: string[],
  maxWidth = 960,
  quality = 0.68
): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxWidth / bitmap.width)
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    throw new Error('Canvas 2D context unavailable')
  }

  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  // Draw semi-transparent compliance footer strip with timestamp & GPS
  const lines = watermarkLines.filter(Boolean)
  if (lines.length > 0) {
    const fontSize = Math.max(12, Math.round(width * 0.018))
    const lineHeight = Math.round(fontSize * 1.35)
    const pad = Math.round(fontSize * 0.6)
    const boxHeight = lines.length * lineHeight + pad * 2

    ctx.fillStyle = 'rgba(0, 0, 0, 0.62)'
    ctx.fillRect(0, height - boxHeight, width, boxHeight)
    ctx.fillStyle = '#ffffff'
    ctx.font = `600 ${fontSize}px Inter, sans-serif`

    lines.forEach((line, idx) => {
      ctx.fillText(line, pad, height - boxHeight + pad + (idx + 1) * lineHeight - 4)
    })
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('Image compression failed'))
        resolve(blob)
      },
      'image/webp',
      quality
    )
  })
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || ''

/**
 * Signed upload to Cloudinary (Periodic/daily compressed proof photos).
 * Signature is computed on Cloudflare Worker so API Secret never reaches the browser.
 */
export async function uploadProofToCloudinary(
  blob: Blob,
  accessToken: string,
  folder = 'zivic-wm/proof'
): Promise<{ url: string; bytes: number }> {
  const signRes = await fetch(`${API_BASE}/api/media/cloudinary-sign`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ folder }),
  })
  if (!signRes.ok) {
    const err = await signRes.text()
    throw new Error(`Cloudinary sign failed (${signRes.status}): ${err}`)
  }
  const { timestamp, signature, apiKey, cloudName, folder: signedFolder } =
    (await signRes.json()) as {
      timestamp: number
      signature: string
      apiKey: string
      cloudName: string
      folder: string
    }

  const form = new FormData()
  form.append('file', blob, `proof_${Date.now()}.webp`)
  form.append('api_key', apiKey)
  form.append('timestamp', String(timestamp))
  form.append('signature', signature)
  form.append('folder', signedFolder)

  const uploadRes = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    { method: 'POST', body: form }
  )
  if (!uploadRes.ok) {
    throw new Error(`Cloudinary upload failed (${uploadRes.status})`)
  }
  const data = (await uploadRes.json()) as {
    secure_url: string
    bytes: number
  }
  return { url: data.secure_url, bytes: data.bytes }
}

/**
 * Signed upload to ImageKit (Permanent site setup photos, vendor logos, KYC docs).
 * Auth token/signature is generated on Cloudflare Worker.
 */
export async function uploadAssetToImageKit(
  blob: Blob,
  fileName: string,
  accessToken: string,
  folder = '/zivic-wm/setup'
): Promise<{ url: string; size: number }> {
  const authRes = await fetch(`${API_BASE}/api/media/imagekit-auth`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!authRes.ok) {
    const err = await authRes.text()
    throw new Error(`ImageKit auth failed (${authRes.status}): ${err}`)
  }
  const { token, expire, signature, publicKey } = (await authRes.json()) as {
    token: string
    expire: number
    signature: string
    publicKey: string
  }

  const form = new FormData()
  form.append('file', blob, fileName)
  form.append('fileName', fileName)
  form.append('folder', folder)
  form.append('publicKey', publicKey)
  form.append('token', token)
  form.append('expire', String(expire))
  form.append('signature', signature)

  const uploadRes = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
    method: 'POST',
    body: form,
  })
  if (!uploadRes.ok) {
    throw new Error(`ImageKit upload failed (${uploadRes.status})`)
  }
  const data = (await uploadRes.json()) as { url: string; size: number }
  return { url: data.url, size: data.size }
}
