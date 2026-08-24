import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

/**
 * Characterization + regression tests for the MinIO-only blobStore.
 *
 * The regression case pins the URL shape that once caused the "photo uploaded
 * but not displayed" artifact: with path-style addressing the public URL MUST
 * carry the bucket segment (<origin>/<bucket>/<key>), otherwise MinIO reads
 * the first path fragment as a bucket name and answers 403 AccessDenied.
 */

const { fake } = vi.hoisted(() => ({
  fake: {
    putBuffer: vi.fn(async () => {}),
  },
}))

vi.mock('../src/lib/objectStore.js', () => ({
  getMinioConfig: vi.fn(() => ({
    endpoint: process.env.MINIO_ENDPOINT,
    port: Number(process.env.MINIO_PORT || 9000),
    useSSL: (process.env.MINIO_USE_SSL ?? 'true') !== 'false',
    accessKey: process.env.MINIO_ACCESS_KEY,
    secretKey: process.env.MINIO_SECRET_KEY,
    bucket: process.env.MINIO_BUCKET || 'planetup',
    publicUrl: (process.env.MINIO_PUBLIC_URL || '').replace(/\/+$/, ''),
  })),
  putBuffer: fake.putBuffer,
}))

/* eslint-disable import/first */
import { putBlob } from '../src/lib/blobStore'
/* eslint-enable import/first */

beforeEach(() => {
  vi.stubEnv('MINIO_ENDPOINT', 'minio.example.com')
  vi.stubEnv('MINIO_PORT', '9000')
  vi.stubEnv('MINIO_BUCKET', 'planetup')
  vi.stubEnv('MINIO_ACCESS_KEY', 'test-access-key')
  vi.stubEnv('MINIO_SECRET_KEY', 'test-secret-key-0123456789')
  vi.stubEnv('MINIO_USE_SSL', 'true')
  vi.stubEnv('MINIO_PUBLIC_URL', '')
  fake.putBuffer.mockClear()
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('putBlob (minio only)', () => {
  it('stores bytes via objectStore and returns the pathname', async () => {
    const body = Buffer.from('webp-bytes')
    const res = await putBlob('cms/abc.webp', body, { contentType: 'image/webp' })

    expect(res.pathname).toBe('cms/abc.webp')
    expect(fake.putBuffer).toHaveBeenCalledTimes(1)
    const [key, storedBody, type] = fake.putBuffer.mock.calls[0]
    expect(key).toBe('cms/abc.webp')
    expect(storedBody).toEqual(body)
    expect(type).toBe('image/webp')
  })

  it('REGRESSION: url carries the /planetup bucket segment (path-style)', async () => {
    vi.stubEnv('MINIO_PUBLIC_URL', 'https://tunnel.example.com/planetup')
    const res = await putBlob('cms/photo.webp', Buffer.from('x'), { contentType: 'image/webp' })
    expect(res.url).toBe('https://tunnel.example.com/planetup/cms/photo.webp')
    expect(res.url).toMatch(/\/planetup\//)
  })

  it('falls back to endpoint-based https url when MINIO_PUBLIC_URL is empty', async () => {
    const res = await putBlob('cms/a.webp', Buffer.from('x'), {})
    expect(res.url).toBe('https://minio.example.com:9000/planetup/cms/a.webp')
  })

  it('uses http when MINIO_USE_SSL=false (docker network)', async () => {
    vi.stubEnv('MINIO_USE_SSL', 'false')
    const res = await putBlob('cms/a.webp', Buffer.from('x'), {})
    expect(res.url).toBe('http://minio.example.com:9000/planetup/cms/a.webp')
  })

  it('defaults contentType to application/octet-stream', async () => {
    await putBlob('cms/bin.dat', Buffer.from('x'), {})
    expect(fake.putBuffer.mock.calls[0][2]).toBe('application/octet-stream')
  })

  it('strips trailing slashes from MINIO_PUBLIC_URL before joining', async () => {
    vi.stubEnv('MINIO_PUBLIC_URL', 'https://cdn.example.com/planetup/')
    const res = await putBlob('cms/a.webp', Buffer.from('x'), {})
    expect(res.url).toBe('https://cdn.example.com/planetup/cms/a.webp')
  })
})
