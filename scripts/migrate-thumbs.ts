/**
 * Backfill thumbnails for photos uploaded before the dual-variant pipeline.
 *
 * Downloads every full-size photo referenced by the CMS (Vercel Blob URLs),
 * generates a ~640px WebP preview with sharp, uploads it next to the original
 * and writes the thumb keys back into Redis in one final save.
 *
 * Idempotent: items that already have thumbs are skipped, so the script can
 * be safely re-run after partial failures.
 *
 * Usage:
 *   npx tsx scripts/migrate-thumbs.ts --dry-run   # list what would be migrated
 *   npx tsx scripts/migrate-thumbs.ts             # perform the migration
 *
 * Requires .env.local with UPSTASH_REDIS_REST_URL/TOKEN and BLOB_READ_WRITE_TOKEN,
 * plus network access to both services.
 */

import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'url'
import sharp from 'sharp'
import { putBlob } from '../src/lib/blobStore.ts'
import type { ThumbRef } from './migrate-thumbs-core.ts'

const __dirname = dirname(fileURLToPath(import.meta.url))

function loadEnv() {
  try {
    const text = readFileSync(resolve(__dirname, '..', '.env.local'), 'utf-8')
    for (const line of text.split('\n')) {
      const match = line.match(/^([A-Za-z0-9_]+)=(.*)$/)
      if (match) process.env[match[1]] = match[2].trim()
    }
  } catch {
    // no .env.local — rely on real environment variables
  }
}
loadEnv()

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  if (process.env.BLOB_DRIVER === 'local' && !process.argv.includes('--local')) {
    console.error(
      '❌ BLOB_DRIVER=local: миграция бы записала миниатюры в локальное хранилище этого инстанса\n' +
        '   и при общем Redis с продом могла бы перезаписать прод-контент локальными URL.\n' +
        '   Если это намеренно (self-host / изолированный namespace) — добавь флаг --local.\n' +
        '   Для бэкфилла продакшена запускай миграцию с BLOB_DRIVER=vercel (по умолчанию).',
    )
    process.exit(1)
  }
  const { getContent, setContent, refreshContentManifest } = await import('../src/lib/storage.ts')
  const { collectMissingThumbs, applyThumbAt } = await import('./migrate-thumbs-core.ts')
  const { THUMB_MAX_EDGE_PX } = await import('../src/lib/imageVariants.ts')

  const stored = await getContent()
  if (!stored) {
    console.error('❌ В Redis нет контента (cms:content пуст) — нечего мигрировать.')
    process.exit(1)
  }

  const refs: ThumbRef[] = collectMissingThumbs(stored)
  console.log(`Найдено фото без миниатюр: ${refs.length}`)
  for (const ref of refs) {
    const at =
      ref.albumIndex === undefined
        ? `${ref.section}[${ref.index}].${ref.key}`
        : `${ref.section}[${ref.index}].${ref.key}[${ref.albumIndex}]`
    console.log(`  ${at} ← ${ref.url}`)
  }
  if (dryRun || refs.length === 0) {
    console.log(dryRun ? 'Dry-run завершён — ничего не изменено.' : 'Мигрировать нечего ✓')
    return
  }

  let done = 0
  let failed = 0
  let cms = stored
  for (const ref of refs) {
    try {
      const res = await fetch(ref.url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const source = Buffer.from(await res.arrayBuffer())
      const webp = await sharp(source)
        .rotate() // respect EXIF orientation
        .resize({ width: THUMB_MAX_EDGE_PX, height: THUMB_MAX_EDGE_PX, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 0.75 })
        .toBuffer()
      const pathname = `cms/${Date.now().toString(36)}${randomBytes(4).toString('hex')}-thumb.webp`
      const blob = await putBlob(pathname, webp, { contentType: 'image/webp' })
      cms = applyThumbAt(cms, ref, blob.url)
      done++
      console.log(`  ✓ ${ref.url} → ${blob.url}`)
    } catch (err) {
      failed++
      console.error(`  ✗ ${ref.url}:`, err instanceof Error ? err.message : err)
    }
  }

  await setContent(cms)
  await refreshContentManifest()
  console.log(`Готово: ${done} миниатюр создано, ${failed} ошибок. Контент сохранён в Redis.`)
  if (failed > 0) process.exitCode = 2
}

main().catch((err) => {
  console.error('Migration failed:', err instanceof Error ? err.message : err)
  process.exit(1)
})
