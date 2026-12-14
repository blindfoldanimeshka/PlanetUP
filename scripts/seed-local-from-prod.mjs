/**
 * Копирует публичное состояние прода (CMS-контент и заявки) в локальное
 * хранилище `.local-store/`, чтобы запускать админку локально на реальных
 * данных без MinIO.
 *
 *   npm run seed:local
 *
 * Источник по умолчанию — публичный бакет прода: https://planetaup.ru/storage/planetup
 * Ученики (state/students.json) на проде появятся только после выкатки фичи,
 * поэтому для них скрипт ничего не трогает.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const SOURCE = (process.env.SEED_SOURCE_URL || 'https://planetaup.ru/storage/planetup').replace(/\/+$/, '')
const ROOT = resolve(process.env.BLOB_LOCAL_DIR || '.local-store')
const FILES = [
  { remote: 'state/content.json', local: 'state/content.json', required: true },
  { remote: 'state/submissions.json', local: 'state/submissions.json', required: false },
]

for (const file of FILES) {
  const url = `${SOURCE}/${file.remote}`
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const text = await res.text()
    const target = resolve(ROOT, file.local)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, text, 'utf8')
    console.log(`ok  ${file.remote} -> ${target} (${text.length} bytes)`)
  } catch (err) {
    if (file.required) {
      console.error(`fail ${url}: ${err instanceof Error ? err.message : err}`)
      process.exitCode = 1
    } else {
      console.warn(`skip ${file.remote}: ${err instanceof Error ? err.message : err}`)
    }
  }
}
