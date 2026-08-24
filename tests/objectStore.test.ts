import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

/**
 * Unit contract for the MinIO object seam (src/lib/objectStore.ts).
 *
 * The minio Client is mocked at the package boundary so these tests prove the
 * JSON/buffer helpers do the right stream <-> Buffer conversions, error
 * mapping (missing object -> null) and key handling — without any network.
 */

const { fakeObjects } = vi.hoisted(() => {
  const buckets = new Map<string, Map<string, { body: Buffer; meta?: Record<string, string> }>>()
  const calls = {
    getObject: vi.fn(),
    putObject: vi.fn(),
    removeObject: vi.fn(),
    statObject: vi.fn(),
  }

  function bucket(name: string) {
    let b = buckets.get(name)
    if (!b) {
      b = new Map()
      buckets.set(name, b)
    }
    return b
  }

  // Readable-stream shim: minio's getObject resolves to a stream.Readable.
  function streamFrom(buf: Buffer) {
    const { Readable } = require('node:stream') as typeof import('node:stream')
    const s = new Readable()
    s.push(buf)
    s.push(null)
    return s
  }

  class FakeError extends Error {
    code?: string
    constructor(code: string, msg = code) {
      super(msg)
      this.code = code
    }
  }

  calls.getObject.mockImplementation(async (bkt: string, key: string) => {
    const hit = bucket(bkt).get(key)
    if (!hit) throw new FakeError('NoSuchKey')
    return streamFrom(hit.body)
  })
  calls.putObject.mockImplementation(
    async (bkt: string, key: string, body: Buffer, _size: number, meta?: Record<string, string>) => {
      bucket(bkt).set(key, { body: Buffer.from(body), meta })
      return { etag: 'x', versionId: null }
    },
  )
  calls.removeObject.mockImplementation(async (bkt: string, key: string) => {
    bucket(bkt).delete(key)
  })

  return { fakeObjects: { buckets, calls, bucket, streamFrom, FakeError } }
})

vi.mock('minio', () => ({
  Client: class {
    getObject = fakeObjects.calls.getObject
    putObject = fakeObjects.calls.putObject
    removeObject = fakeObjects.calls.removeObject
  },
}))

const BUCKET = process.env.MINIO_BUCKET || 'planetup'
const KEY = 'state/test.json'

async function freshStore() {
  vi.resetModules()
  return await import('../src/lib/objectStore.js')
}

beforeEach(() => {
  vi.stubEnv('MINIO_ENDPOINT', 'minio.test')
  vi.stubEnv('MINIO_ACCESS_KEY', 'test-access-key')
  vi.stubEnv('MINIO_SECRET_KEY', 'test-secret-key-0123456789')
  fakeObjects.buckets.clear()
  fakeObjects.calls.getObject.mockClear()
  fakeObjects.calls.putObject.mockClear()
  fakeObjects.calls.removeObject.mockClear()
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('objectStore', () => {
  it('putJson writes JSON bytes with application/json content type', async () => {
    const store = await freshStore()
    await store.putJson(KEY, { hello: 'мир' })

    expect(fakeObjects.calls.putObject).toHaveBeenCalledTimes(1)
    const [bkt, key, body, size, meta] = fakeObjects.calls.putObject.mock.calls[0]
    expect(bkt).toBe(BUCKET)
    expect(key).toBe(KEY)
    expect(JSON.parse((body as Buffer).toString('utf8'))).toEqual({ hello: 'мир' })
    expect(size).toBe((body as Buffer).length)
    expect(meta).toMatchObject({ 'Content-Type': 'application/json' })
  })

  it('getJson round-trips a value written by putJson', async () => {
    const store = await freshStore()
    const doc = { groups: [{ id: 'g1' }], ts: Date.now() }
    await store.putJson(KEY, doc)
    await expect(store.getJson(KEY)).resolves.toEqual(doc)
  })

  it('getJson returns null for a missing object (NoSuchKey)', async () => {
    const store = await freshStore()
    await expect(store.getJson('state/absent.json')).resolves.toBeNull()
  })

  it('getJson returns null for an empty object body (zero-byte placeholder)', async () => {
    fakeObjects.bucket(BUCKET).set(KEY, { body: Buffer.alloc(0) })
    const store = await freshStore()
    await expect(store.getJson(KEY)).resolves.toBeNull()
  })

  it('getJson throws on malformed JSON that actually exists', async () => {
    fakeObjects.bucket(BUCKET).set(KEY, { body: Buffer.from('{oops') })
    const store = await freshStore()
    await expect(store.getJson(KEY)).rejects.toThrow(/Invalid JSON/)
  })

  it('getJson surfaces non-NotFound errors instead of swallowing them', async () => {
    fakeObjects.calls.getObject.mockRejectedValueOnce(new fakeObjects.FakeError('AccessDenied'))
    const store = await freshStore()
    await expect(store.getJson(KEY)).rejects.toThrow('AccessDenied')
  })

  it('removeObject deletes the object', async () => {
    const store = await freshStore()
    await store.putJson(KEY, { a: 1 })
    await store.removeObject(KEY)
    await expect(store.getJson(KEY)).resolves.toBeNull()
  })

  it('putBuffer stores raw bytes with the given content type', async () => {
    const store = await freshStore()
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47])
    await store.putBuffer('cms/img.png', png, 'image/png')
    const [bkt, key, body, , meta] = fakeObjects.calls.putObject.mock.calls[0]
    expect(bkt).toBe(BUCKET)
    expect(key).toBe('cms/img.png')
    expect(body).toEqual(png)
    expect(meta).toMatchObject({ 'Content-Type': 'image/png' })
  })
})
