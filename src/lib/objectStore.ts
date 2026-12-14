/**
 * Single seam over the MinIO (S3) SDK used by every storage concern:
 * CMS content, manifest, submissions and uploaded blobs all go through here,
 * so tests can mock ONE module instead of the whole minio package surface.
 *
 * Path-style addressing (<host>/<bucket>/<key>) is mandatory: MinIO is reached
 * through a single-host tunnel/proxy (Cloudflare Tunnel, nginx /storage/) where
 * per-bucket virtual-host subdomains are not routed.
 *
 * Dev-only fallback: without MinIO (and outside production) the same calls
 * read/write files under `.local-store/` (or BLOB_LOCAL_DIR), so the admin
 * panel and pages work locally without Docker. In production a missing MinIO
 * config still fails loudly — see getMinioConfig().
 */
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

export interface MinioConfig {
  /** Host without scheme, e.g. `minio.example.com` or a tunnel hostname. */
  endpoint: string
  /** API port (MinIO default 9000). */
  port: number
  useSSL: boolean
  accessKey: string
  secretKey: string
  bucket: string
}

/**
 * Reads and validates the MinIO connection configuration from the environment.
 * Fails fast at startup with an actionable message instead of producing cryptic
 * auth errors deep inside the first storage request.
 */
export function getMinioConfig(): MinioConfig & { publicUrl: string } {
  const endpoint = process.env.MINIO_ENDPOINT
  const accessKey = process.env.MINIO_ACCESS_KEY
  const secretKey = process.env.MINIO_SECRET_KEY
  if (!endpoint || !accessKey || !secretKey) {
    const missing: string[] = []
    if (!endpoint) missing.push('MINIO_ENDPOINT')
    if (!accessKey) missing.push('MINIO_ACCESS_KEY')
    if (!secretKey) missing.push('MINIO_SECRET_KEY')
    throw new Error(
      `MinIO is not configured: ${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} not set. ` +
        'Set the MinIO environment variables before starting the app.'
    )
  }
  return {
    endpoint,
    port: Number(process.env.MINIO_PORT || 9000),
    useSSL: (process.env.MINIO_USE_SSL ?? 'true') !== 'false',
    accessKey,
    secretKey,
    bucket: process.env.MINIO_BUCKET || 'planetup',
    publicUrl: (process.env.MINIO_PUBLIC_URL || '').replace(/\/+$/, ''),
  }
}

let _client: import('minio').Client | null = null

/* ---------- Local filesystem driver (development only) ---------- */

function localDriverEnabled(): boolean {
  if (process.env.BLOB_DRIVER === 'local') return true
  const minioConfigured = Boolean(
    process.env.MINIO_ENDPOINT && process.env.MINIO_ACCESS_KEY && process.env.MINIO_SECRET_KEY,
  )
  return !minioConfigured && process.env.NODE_ENV !== 'production'
}

function localRoot(): string {
  return resolve(process.env.BLOB_LOCAL_DIR || '.local-store')
}

function localPath(key: string): string {
  const root = localRoot()
  const full = resolve(root, key)
  if (full !== root && !full.startsWith(root + '\\') && !full.startsWith(root + '/')) {
    throw new Error(`Invalid object key: ${key}`)
  }
  return full
}

/** Lazy singleton so env vars are loaded and the SDK imported on first use. */
export async function getClient(): Promise<import('minio').Client> {
  if (!_client) {
    const cfg = getMinioConfig()
    const { Client } = await import('minio')
    _client = new Client({
      endPoint: cfg.endpoint,
      port: cfg.port,
      useSSL: cfg.useSSL,
      accessKey: cfg.accessKey,
      secretKey: cfg.secretKey,
      pathStyle: true,
    })
  }
  return _client
}

function isNotFound(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code
  return code === 'NoSuchKey' || code === 'NotFound'
}

async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string))
  }
  return Buffer.concat(chunks)
}

/** Read a UTF-8 JSON document. Missing/empty object -> null; corrupt -> throws. */
export async function getJson<T>(key: string): Promise<T | null> {
  if (localDriverEnabled()) {
    try {
      const buf = await readFile(localPath(key))
      if (buf.length === 0) return null
      return JSON.parse(buf.toString('utf8')) as T
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw err
    }
  }
  const client = await getClient()
  const { bucket } = getMinioConfig()
  try {
    const stream = await client.getObject(bucket, key)
    const buf = await streamToBuffer(stream)
    if (buf.length === 0) return null
    try {
      return JSON.parse(buf.toString('utf8')) as T
    } catch (err) {
      throw new Error(`Invalid JSON stored at ${bucket}/${key}: ${(err as Error).message}`)
    }
  } catch (err) {
    if (isNotFound(err)) return null
    throw err
  }
}

/** Write a value as a JSON document (application/json). */
export async function putJson(key: string, value: unknown): Promise<void> {
  await putBuffer(key, Buffer.from(JSON.stringify(value), 'utf8'), 'application/json')
}

/** Store raw bytes with an explicit content type. */
export async function putBuffer(
  key: string,
  body: Buffer,
  contentType: string
): Promise<void> {
  if (localDriverEnabled()) {
    const file = localPath(key)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, body)
    return
  }
  const client = await getClient()
  const { bucket } = getMinioConfig()
  await client.putObject(bucket, key, body, body.length, { 'Content-Type': contentType })
}

/** Delete an object (no-op semantics preserved by S3). */
export async function removeObject(key: string): Promise<void> {
  if (localDriverEnabled()) {
    try {
      await unlink(localPath(key))
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
    }
    return
  }
  const client = await getClient()
  const { bucket } = getMinioConfig()
  await client.removeObject(bucket, key)
}
