import { getMinioConfig, putBuffer } from './objectStore.js'

export interface PutBlobResult {
  url: string
  pathname: string
}

/**
 * Persist a blob into MinIO. `pathname` is the object key (e.g. `cms/foo.webp`).
 *
 * MinIO is the only blob driver: photos land in the bucket next to the CMS
 * JSON state and are served publicly through MINIO_PUBLIC_URL.
 * Contract: MINIO_PUBLIC_URL is the FULL public object base INCLUDING the
 * bucket segment (e.g. https://tunnel.example.com/planetup or
 * http://host:8080/storage/planetup) — path-style addressing means every
 * consumer URL must carry <bucket>/<key>.
 */
export async function putBlob(
  pathname: string,
  body: Buffer,
  opts: { contentType?: string },
): Promise<PutBlobResult> {
  const cfg = getMinioConfig()

  // The caller (api/upload.ts) mints a unique pathname, so we store exactly at it.
  await putBuffer(pathname, body, opts.contentType ?? 'application/octet-stream')

  const base =
    cfg.publicUrl ||
    `${cfg.useSSL ? 'https' : 'http'}://${cfg.endpoint}:${cfg.port}/${cfg.bucket}`
  return { url: `${base}/${pathname}`, pathname }
}
