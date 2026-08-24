import { useRef, useState, type DragEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { uploadAdminImage } from '@/lib/imageUpload'
import { alignAlbumThumbs, pickImgSrc } from '@/lib/imageVariants'
import { useAdminToasts } from '@/components/admin/toastContext'

/**
 * Photo pickers for the admin CRUD editors.
 *
 * Extracted from src/pages/Admin.tsx so the upload UX is testable in
 * isolation. The action buttons on an existing photo MUST be visible
 * without hover: admins frequently work from tablets/phones where hover
 * does not exist, and hidden controls read as "the photo cannot be
 * changed" (production bug report 2026-08-23).
 */

export function ImageDropzone({
  value,
  thumbValue,
  onChange,
  required,
  label,
  error,
}: {
  value: string
  /** Stored thumbnail variant URL ('' on legacy items) — rendered instead of the full photo. */
  thumbValue?: string
  onChange: (url: string, thumbUrl: string) => void
  required?: boolean
  label: string
  error?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState('')
  const { error: toastError } = useAdminToasts()

  const handleFiles = async (files: FileList | null) => {
    const file = files?.[0]
    if (!file || busy) return
    setLocalError('')
    setBusy(true)
    try {
      const uploaded = await uploadAdminImage(file)
      onChange(uploaded.url, uploaded.thumbUrl)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Не удалось загрузить файл'
      setLocalError(message)
      toastError(`Загрузка фото не удалась: ${message}`)
    } finally {
      setBusy(false)
    }
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    void handleFiles(e.dataTransfer.files)
  }

  const hasImage = typeof value === 'string' && value.trim() !== ''

  return (
    <div>
      <label className="block text-sm font-medium text-min-muted">
        {label}
        {required && <span className="text-min-accent"> *</span>}
      </label>

      {hasImage ? (
        <div className="mt-1 w-fit overflow-hidden rounded-xl border border-min-border">
          {/* Thumb variant when present — decoding a ~640px WebP instead of a
              1600px one keeps weak hardware responsive (production report). */}
          <img src={pickImgSrc(value, thumbValue)} alt={label} className="h-44 w-44 max-w-full bg-min-surface object-cover" />
          {/* Always-visible action bar: touch devices have no hover, so hidden-until-hover
              controls read as "the photo cannot be changed". */}
          <div className="flex items-center justify-center gap-2 border-t border-min-border bg-black/45 p-1.5">
            <Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()}>
              Заменить
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onChange('', '')}>
              Удалить
            </Button>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          aria-label={`Загрузить изображение: ${label}`}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              inputRef.current?.click()
            }
          }}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`mt-1 flex h-36 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
            dragging ? 'border-min-accent bg-min-accent/10' : 'border-min-border hover:border-min-accent/60 hover:bg-white/[0.02]'
          } ${busy ? 'pointer-events-none opacity-60' : ''}`}
        >
          <svg className="h-8 w-8 text-min-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 16V4" />
            <path d="m7 9 5-5 5 5" />
            <path d="M5 16v1a2 2 0 0 0 2 2h10a2 2 0 0 1 2-2v-1" />
          </svg>
          <span className="text-sm font-medium text-min-text">
            {busy ? 'Загрузка…' : 'Перетащите изображение сюда'}
          </span>
          <span className="text-xs text-min-muted">
            {busy ? 'сжимаем и загружаем' : 'или нажмите · JPG/PNG/WebP, сожмём автоматически'}
          </span>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files)
          e.target.value = ''
        }}
      />
      {localError && <p className="mt-1 text-xs text-min-error">{localError}</p>}
      {error && <p className="mt-1 text-xs text-min-error">{error}</p>}
    </div>
  )
}

export function ImageListDropzone({
  value,
  thumbValues,
  onChange,
  label,
  error,
}: {
  value: string[]
  /** Stored thumbnail variants aligned by index ('' where missing). */
  thumbValues?: string[]
  onChange: (urls: string[], thumbs: string[]) => void
  label: string
  error?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState('')
  const { error: toastError } = useAdminToasts()

  const addFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || busy) return
    setLocalError('')
    setBusy(true)
    try {
      const added: string[] = []
      const addedThumbs: string[] = []
      let failed = 0
      for (const f of Array.from(files)) {
        try {
          const uploaded = await uploadAdminImage(f)
          added.push(uploaded.url)
          addedThumbs.push(uploaded.thumbUrl)
        } catch {
          failed++
        }
      }
      if (added.length > 0) {
        onChange([...value, ...added], alignAlbumThumbs([...value, ...added], [...(thumbValues ?? []), ...addedThumbs]))
      }
      if (failed > 0) {
        const message =
          added.length > 0
            ? `Часть фотографий не загрузилась (${failed} из ${files.length})`
            : 'Не удалось загрузить файлы — попробуйте ещё раз'
        throw new Error(message)
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Не удалось загрузить файл'
      setLocalError(message)
      toastError(message)
    } finally {
      setBusy(false)
    }
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    void addFiles(e.dataTransfer.files)
  }

  const removeOne = (i: number) =>
    onChange(
      value.filter((_, idx) => idx !== i),
      alignAlbumThumbs(value.filter((_, idx) => idx !== i), thumbValues),
    )

  return (
    <div>
      <label className="block text-sm font-medium text-min-muted">{label}</label>
      <div
        role="button"
        tabIndex={0}
        aria-label={`Загрузить фотографии: ${label}`}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            inputRef.current?.click()
          }
        }}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`mt-1 flex h-28 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
          dragging ? 'border-min-accent bg-min-accent/10' : 'border-min-border hover:border-min-accent/60 hover:bg-white/[0.02]'
        } ${busy ? 'pointer-events-none opacity-60' : ''}`}
      >
        <svg className="h-7 w-7 text-min-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="9" cy="9" r="2" />
          <path d="m21 15-3.5-3.5a2 2 0 0 0-2.8 0L4 21" />
        </svg>
        <span className="text-sm font-medium text-min-text">
          {busy ? 'Загрузка…' : 'Добавить фотографии'}
        </span>
        <span className="text-xs text-min-muted">
          {busy ? 'сжимаем и загружаем' : 'перетащите сюда или нажмите · можно несколько'}
        </span>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void addFiles(e.target.files)
          e.target.value = ''
        }}
      />

      {value.length > 0 && (
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {value.map((src, i) => {
            const thumbs = alignAlbumThumbs(value, thumbValues)
            return (
              <div key={i} className="relative overflow-hidden rounded-md border border-min-border">
                <img
                  src={pickImgSrc(src, thumbs[i])}
                  alt={`${label} ${i + 1}`}
                  className="h-20 w-full object-cover"
                  decoding="async"
                />
                <button
                  type="button"
                  aria-label="Удалить фото"
                  onClick={() => removeOne(i)}
                  className="absolute right-1 top-1 rounded-full bg-black/70 px-1.5 text-xs text-white"
                >
                  ✕
                </button>
              </div>
            )
          })}
        </div>
      )}

      {localError && <p className="mt-1 text-xs text-min-error">{localError}</p>}
      {error && <p className="mt-1 text-xs text-min-error">{error}</p>}
    </div>
  )
}
