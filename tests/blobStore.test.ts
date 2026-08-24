import { describe, it, expect, vi, afterEach } from 'vitest'
import { existsSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

vi.stubEnv('BLOB_DRIVER', 'local')
vi.stubEnv('BLOB_LOCAL_DIR', resolve('node_modules/.tmp/blobstore-test'))
vi.stubEnv('BLOB_PUBLIC_PREFIX', '/uploads')

const { putBlob, resolveBlobConfig } = await import('../src/lib/blobStore.js')

const localDir = resolve('node_modules/.tmp/blobstore-test')

afterEach(() => {
  if (existsSync(localDir)) rmSync(localDir, { recursive: true, force: true })
})

describe('blobStore (local driver)', () => {
  it('resolveBlobConfig returns the local driver from env', () => {
    expect(resolveBlobConfig()).toMatchObject({ driver: 'local', publicPrefix: '/uploads' })
  })

  it('putBlob writes the file and returns a /uploads URL', async () => {
    const res = await putBlob('cms/test.webp', Buffer.from('hello'), { contentType: 'image/webp' })
    expect(res.pathname).toBe('cms/test.webp')
    expect(res.url).toBe('/uploads/cms/test.webp')
    expect(existsSync(resolve(localDir, 'cms/test.webp'))).toBe(true)
  })

  it('putBlob creates nested directories as needed', async () => {
    await putBlob('media/gallery/photo.jpg', Buffer.from('x'), { contentType: 'image/jpeg' })
    expect(existsSync(resolve(localDir, 'media/gallery/photo.jpg'))).toBe(true)
  })

  it('putBlob embeds PUBLIC_BASE_URL as an absolute URL when set', async () => {
    vi.stubEnv('PUBLIC_BASE_URL', 'http://example.com')
    const res = await putBlob('cms/test.webp', Buffer.from('hi'), { contentType: 'image/webp' })
    expect(res.url).toBe('http://example.com/uploads/cms/test.webp')
    expect(existsSync(resolve(localDir, 'cms/test.webp'))).toBe(true)
  })
})
