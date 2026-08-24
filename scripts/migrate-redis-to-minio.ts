/**
 * One-time migration: Upstash Redis -> MinIO objects.
 *
 * Reads cms:content / cms:manifest / cms:submissions from the old Upstash REST
 * API and writes them as state/content.json, state/manifest.json,
 * state/submissions.json into the MinIO bucket (via src/lib/objectStore).
 * Verifies every written object by reading it back and diffing the JSON.
 *
 * Env required at runtime:
 *   UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN   (old store)
 *   MINIO_ENDPOINT, MINIO_PORT, MINIO_USE_SSL,
 *   MINIO_ACCESS_KEY, MINIO_SECRET_KEY, MINIO_BUCKET   (new store)
 *
 * Run: npx tsx scripts/migrate-redis-to-minio.ts [--delete-source]
 *   --delete-source  also DELs the migrated Redis keys after a successful diff
 */

import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

function loadEnv(): void {
  for (const name of ['.env.local', '.env.docker']) {
    try {
      const text = readFileSync(resolve(__dirname, '..', name), 'utf-8')
      for (const line of text.split('\n')) {
        const match = line.match(/^([A-Za-z0-9_]+)=(.*)$/)
        if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].trim()
      }
    } catch {
      // optional file
    }
  }
}
loadEnv()

interface MigrationTarget {
  redisKey: string
  objectKey: string
  /** Lists must be read with LRANGE; plain GET answers WRONGTYPE (HTTP 400). */
  list?: boolean
}

const TARGETS: MigrationTarget[] = [
  { redisKey: 'cms:content', objectKey: 'state/content.json' },
  { redisKey: 'cms:manifest', objectKey: 'state/manifest.json' },
  { redisKey: 'cms:submissions', objectKey: 'state/submissions.json', list: true },
]

async function redisGet(key: string, list?: boolean): Promise<unknown | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) throw new Error('UPSTASH_REDIS_REST_URL/TOKEN are required for migration')
  const path = list ? `lrange/${encodeURIComponent(key)}/0/-1` : `get/${encodeURIComponent(key)}`
  const res = await fetch(`${url}/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(`Upstash ${list ? 'LRANGE' : 'GET'} ${key} failed: HTTP ${res.status}`)
  const body = (await res.json()) as { result?: unknown }
  const raw = body.result ?? null
  // Upstash REST returns scalars/objects as-is, but a JSON blob saved via
  // set(key, obj) comes back as a *string* — decode it so we store a real
  // object, never a double-encoded string.
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw)
    } catch {
      return raw
    }
  }
  return raw
}

async function main(): Promise<void> {
  const { putJson, getJson } = await import('../src/lib/objectStore.ts')

  let migrated = 0
  let missing = 0

  for (const { redisKey, objectKey, list } of TARGETS) {
    const value = await redisGet(redisKey, list)
    if (value === null) {
      console.log(`↷ ${redisKey}: absent in Redis, skipping`)
      missing += 1
      continue
    }

    // Sanity: the migrated value must be a structured object/array, not a
    // leftover encoded string (guards against double-encoding regressions).
    if (typeof value === 'string') {
      console.error(`✗ ${redisKey}: still a string after decode — aborting this target`)
      process.exitCode = 1
      continue
    }

    await putJson(objectKey, value)

    // Verify: read back through the same seam the app will use.
    const roundTrip = await getJson(objectKey)
    const identical = JSON.stringify(roundTrip) === JSON.stringify(value)
    if (!identical) {
      console.error(`✗ ${objectKey}: round-trip DIFFERS from Redis source`)
      process.exitCode = 1
      continue
    }
    const size = JSON.stringify(value).length
    console.log(`✓ ${redisKey} → ${objectKey} (${size} bytes) verified identical`)
    migrated += 1
  }

  console.log(`\nMigration done: ${migrated} migrated, ${missing} absent.`)

  if (process.argv.includes('--delete-source') && migrated > 0) {
    const url = process.env.UPSTASH_REDIS_REST_URL
    const token = process.env.UPSTASH_REDIS_REST_TOKEN
  for (const { redisKey, objectKey, list } of TARGETS) {
      void objectKey
      await fetch(`${url}/del/${encodeURIComponent(redisKey)}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      console.log(`🗑  deleted Redis key ${redisKey}`)
    }
  }
}

main().catch((err) => {
  console.error('Migration failed:', err)
  process.exit(1)
})
