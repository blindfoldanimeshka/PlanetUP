import { put } from '@vercel/blob'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

export type BlobDriver = 'vercel' | 'local'

export interface BlobStoreConfig {
  driver: BlobDriver
  /** Local driver: directory on disk where blobs are written (absolute or relative to cwd). */
  localDir: string
  /** Local driver: public URL prefix served by the web server (no trailing slash). */
  publicPrefix: string
  /**
   * Local driver: absolute origin embedded in stored URLs (e.g. `https://host`).
   * Empty → store origin-relative URLs (`/uploads/...`), which only resolve on the
   * deployment that serves them. Set it (e.g. via PUBLIC_BASE_URL) so stored URLs
   * are portable across deployments and safe to share in a common Redis.
   */
  publicBaseUrl: string
}

export interface PutBlobResult {
  url: string
  pathname: string
}

/**
 * Resolve the active blob storage configuration from the environment.
 *
 * - `BLOB_DRIVER=local` (or any lowercase `local`) → store bytes on the local
 *   filesystem / shared volume. The default driver is `vercel`, so production
 *   on Vercel is completely untouched.
 * - Local driver honors `BLOB_LOCAL_DIR` (default `./uploads`) and
 *   `BLOB_PUBLIC_PREFIX` (default `/uploads`).
 */
export function resolveBlobConfig(): BlobStoreConfig {
  const driver: BlobDriver = process.env.BLOB_DRIVER === 'local' ? 'local' : 'vercel'
  return {
    driver,
    localDir: process.env.BLOB_LOCAL_DIR || './uploads',
    publicPrefix: (process.env.BLOB_PUBLIC_PREFIX || '/uploads').replace(/\/+$/, ''),
    publicBaseUrl: (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, ''),
  }
}

/**
 * Persist a blob. `pathname` is the logical storage key (e.g. `cms/foo.webp`).
 *
 * - vercel: delegates to `@vercel/blob` with the exact options the rest of the
 *   codebase already relies on, so existing tests + Vercel paths keep working.
 * - local: writes `<BLOB_LOCAL_DIR>/<pathname>` and serves it under
 *   `<BLOB_PUBLIC_PREFIX>/<pathname>`. The web/Docker server must expose that
 *   route as static (see `server/server.ts`).
 */
export async function putBlob(
  pathname: string,
  body: Buffer,
  opts: { contentType?: string },
): Promise<PutBlobResult> {
  const cfg = resolveBlobConfig()

  if (cfg.driver === 'local') {
    const full = resolve(cfg.localDir, pathname)
    await mkdir(dirname(full), { recursive: true })
    await writeFile(full, body)
    // Embed the absolute origin when configured, so the stored URL is portable
    // and works from any deployment that fronts the same uploads volume.
    const url = cfg.publicBaseUrl
      ? `${cfg.publicBaseUrl}${cfg.publicPrefix}/${pathname}`
      : `${cfg.publicPrefix}/${pathname}`
    return { url, pathname }
  }

  // Vercel Blob — identical call shape to the previous inline usage.
  const blob = await put(pathname, body, {
    access: 'public',
    addRandomSuffix: true,
    ...(opts.contentType ? { contentType: opts.contentType } : {}),
  })
  return { url: blob.url, pathname: blob.pathname }
}
