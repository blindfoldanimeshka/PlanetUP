import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let dir = ''

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'pu-local-store-'))
  process.env.BLOB_DRIVER = 'local'
  process.env.BLOB_LOCAL_DIR = dir
})

afterEach(async () => {
  delete process.env.BLOB_DRIVER
  delete process.env.BLOB_LOCAL_DIR
  await rm(dir, { recursive: true, force: true })
})

describe('objectStore local driver', () => {
  it('round-trips JSON objects on disk', async () => {
    const { getJson, putJson } = await import('../src/lib/objectStore')
    expect(await getJson('state/test.json')).toBeNull()

    await putJson('state/test.json', { hello: 'мир' })
    expect(await getJson('state/test.json')).toEqual({ hello: 'мир' })
  })

  it('stores binary buffers and removes them', async () => {
    const { putBuffer, removeObject } = await import('../src/lib/objectStore')
    const { readFile, stat } = await import('node:fs/promises')

    await putBuffer('cms/a.bin', Buffer.from([1, 2, 3]), 'application/octet-stream')
    expect([...((await readFile(join(dir, 'cms', 'a.bin'))) as Buffer)]).toEqual([1, 2, 3])

    await removeObject('cms/a.bin')
    await expect(stat(join(dir, 'cms', 'a.bin'))).rejects.toThrow()
  })

  it('refuses keys that escape the local store directory', async () => {
    const { putJson } = await import('../src/lib/objectStore')
    await expect(putJson('../../escape.json', {})).rejects.toThrow('Invalid object key')
  })
})
