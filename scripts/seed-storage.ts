/**
 * Seed script — writes static content.ts into the MinIO object store.
 * Run once: npm run seed (or npx tsx scripts/seed-storage.ts).
 *
 * Non-destructive by default: if the content object already exists it is left
 * untouched (so a re-run never clobbers live admin edits). Pass `--force` to
 * overwrite. Always refreshes the lightweight content manifest afterwards.
 */

import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

// Minimal .env.local loader
function loadEnv() {
  try {
    const text = readFileSync(resolve(__dirname, '..', '.env.local'), 'utf-8')
    for (const line of text.split('\n')) {
      const match = line.match(/^([A-Za-z0-9_]+)=(.*)$/)
      if (match) process.env[match[1]] = match[2].trim()
    }
  } catch {
    // ignore
  }
}
loadEnv()

async function main() {
  const { setContent, getContent, refreshContentManifest } = await import(
    '../src/lib/storage.ts'
  )
  const { siteContent } = await import('../src/data/content.ts')

  const force = process.argv.includes('--force')
  const existing = await getContent()
  if (existing && !force) {
    console.log('⚠️  Content already exists in the object store — skipped (use --force to overwrite).')
  } else {
    await setContent(siteContent)
    console.log(`✅ Content ${existing && force ? 're-' : ''}seeded to the object store`)
  }

  // Keep the lightweight manifest in sync regardless of whether we wrote content.
  await refreshContentManifest()
  console.log('✅ Content manifest refreshed')
}

main().catch((err) => {
  console.error('Seed failed:', err)
  process.exit(1)
})
