import { useEffect, useMemo, useRef, useState } from 'react'
import type { DayOfWeek, ScheduleItem } from '@/types/cms'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ImageDropzone, ImageListDropzone } from '@/components/admin/PhotoDropzones'
import { alignAlbumThumbs, pickImgSrc } from '@/lib/imageVariants'

/**
 * Generic CRUD editor machinery for the admin panel: field definitions for
 * every section, per-field renderers and the collapsible item list.
 * Extracted verbatim from src/pages/Admin.tsx (2026-08-23) so the create/duplicate UX is testable.
 */

const DAYS: DayOfWeek[] = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

/** Friendly display name for a CRUD item — never the internal id. */
function itemTitle(it: Record<string, unknown>): string {
  for (const k of ['name', 'title', 'question', 'specialization'] as const) {
    const v = it[k]
    if (typeof v === 'string' && v.trim() !== '') return v.trim()
  }
  return ''
}

/* ------------------------------------------------------------------ */
/*  Field config — drives the generic CRUD editors                    */
/* ------------------------------------------------------------------ */

export type FieldKind =
  | 'text'
  | 'textarea'
  | 'number'
  | 'url'
  | 'select'
  | 'schedule'
  | 'imagelist'
  | 'image'
  | 'boolean'

export interface FieldDef {
  key: string
  label: string
  kind: FieldKind
  options?: string[]
  /** Friendly labels for `select` options keyed by option value. */
  optionLabels?: Record<string, string>
  required?: boolean
  placeholder?: string
  /**
   * Sibling item key receiving the uploaded thumbnail variant
   * (image/imagelist kinds). Keep in sync with src/types/cms.ts.
   */
  thumbKey?: string
}

export type ArraySectionKey =
  | 'trainers'
  | 'subscriptions'
  | 'groups'
  | 'faq'
  | 'testimonials'
  | 'lifePosts'
  | 'gallery'
  | 'features'

export interface SectionDef {
  key: ArraySectionKey
  title: string
  fields: FieldDef[]
  blank: () => Record<string, unknown>
}

export const SECTIONS: SectionDef[] = [
  {
    key: 'features',
    title: 'Преимущества',
    blank: () => ({ id: `new-${Date.now()}`, title: '', text: '' }),
    fields: [
      { key: 'title', label: 'Заголовок', kind: 'text', required: true },
      { key: 'text', label: 'Описание', kind: 'textarea', required: true },
    ],
  },
  {
    key: 'trainers',
    title: 'Тренеры',
    blank: () => ({ id: `new-${Date.now()}`, name: '', specialization: '', bio: '', photoUrl: '', social: '', hidden: false }),
    fields: [
      { key: 'name', label: 'Имя', kind: 'text', required: true },
      { key: 'specialization', label: 'Роль / специализация', kind: 'text', required: true },
      { key: 'bio', label: 'Описание', kind: 'textarea' },
      { key: 'photoUrl', label: 'Фото', kind: 'image', required: true, thumbKey: 'photoThumbUrl' },
      { key: 'social', label: 'Ссылка на соцсеть', kind: 'url', placeholder: 'https://vk.com/...' },
      { key: 'hidden', label: 'Скрыть тренера с сайта', kind: 'boolean' },
    ],
  },
  {
    key: 'subscriptions',
    title: 'Абонементы',
    blank: () => ({ id: `new-${Date.now()}`, name: '', price: '', description: '', conditions: '', sortOrder: 0 }),
    fields: [
      { key: 'name', label: 'Название', kind: 'text', required: true },
      { key: 'price', label: 'Цена', kind: 'text', required: true, placeholder: '4 500 ₽' },
      { key: 'description', label: 'Описание', kind: 'textarea', required: true },
      { key: 'conditions', label: 'Условия', kind: 'textarea' },
      { key: 'sortOrder', label: 'Порядок показа', kind: 'number', required: true },
    ],
  },
  {
    key: 'groups',
    title: 'Группы',
    blank: () => ({
      id: `new-${Date.now()}`,
      name: '',
      category: 'adults',
      level: '',
      description: '',
      photoUrl: '',
      schedule: [] as ScheduleItem[],
      sortOrder: 0,
    }),
    fields: [
      { key: 'name', label: 'Название', kind: 'text', required: true },
      { key: 'category', label: 'Категория', kind: 'select', options: ['adults', 'kids'], optionLabels: { adults: 'Взрослые', kids: 'Дети' }, required: true },
      { key: 'level', label: 'Уровень', kind: 'text', required: true },
      { key: 'description', label: 'Описание', kind: 'textarea', required: true },
      { key: 'photoUrl', label: 'Фото', kind: 'image', required: true, thumbKey: 'photoThumbUrl' },
      { key: 'schedule', label: 'Расписание', kind: 'schedule' },
      { key: 'sortOrder', label: 'Порядок показа', kind: 'number', required: true },
    ],
  },
  {
    key: 'faq',
    title: 'Вопросы и ответы',
    blank: () => ({ id: `new-${Date.now()}`, question: '', answer: '', sortOrder: 0 }),
    fields: [
      { key: 'question', label: 'Вопрос', kind: 'text', required: true },
      { key: 'answer', label: 'Ответ', kind: 'textarea', required: true },
      { key: 'sortOrder', label: 'Порядок показа', kind: 'number', required: true },
    ],
  },
  {
    key: 'testimonials',
    title: 'Отзывы',
    blank: () => ({ id: `new-${Date.now()}`, name: '', text: '', photoUrl: '', sortOrder: 0 }),
    fields: [
      { key: 'name', label: 'Имя', kind: 'text', required: true },
      { key: 'text', label: 'Текст отзыва', kind: 'textarea', required: true },
      { key: 'photoUrl', label: 'Фото', kind: 'image', thumbKey: 'photoThumbUrl' },
      { key: 'sortOrder', label: 'Порядок показа', kind: 'number', required: true },
    ],
  },
  {
    key: 'lifePosts',
    title: 'Жизнь коллектива',
    blank: () => ({
      id: `new-${Date.now()}`,
      title: '',
      text: '',
      date: new Date().toISOString().slice(0, 10),
      coverPhotoUrl: '',
      albumPhotoUrls: [] as string[],
    }),
    fields: [
      { key: 'title', label: 'Заголовок', kind: 'text', required: true },
      { key: 'text', label: 'Текст', kind: 'textarea', required: true },
      { key: 'date', label: 'Дата', kind: 'text', required: true, placeholder: 'ГГГГ-ММ-ДД, напр. 2026-07-04' },
      { key: 'coverPhotoUrl', label: 'Обложка', kind: 'image', required: true, thumbKey: 'coverThumbUrl' },
      { key: 'albumPhotoUrls', label: 'Фотографии альбома', kind: 'imagelist', thumbKey: 'albumThumbUrls' },
    ],
  },
  {
    key: 'gallery',
    title: 'Галерея',
    blank: () => ({ id: `new-${Date.now()}`, photoUrl: '', category: 'adults', sortOrder: 0 }),
    fields: [
      { key: 'photoUrl', label: 'Фото', kind: 'image', required: true, thumbKey: 'photoThumbUrl' },
      { key: 'category', label: 'Категория', kind: 'select', options: ['adults', 'kids', 'competitions'], optionLabels: { adults: 'Взрослые', kids: 'Дети', competitions: 'Соревнования' }, required: true },
      { key: 'sortOrder', label: 'Порядок показа', kind: 'number', required: true },
    ],
  },
]

/* ------------------------------------------------------------------ */
/*  Validation                                                         */
/* ------------------------------------------------------------------ */

export function validateItem(fields: FieldDef[], item: Record<string, unknown>): Record<string, string> {
  const errs: Record<string, string> = {}
  for (const f of fields) {
    const v = item[f.key]
    if (f.required) {
      const empty =
        v === undefined ||
        v === null ||
        (typeof v === 'string' && v.trim() === '') ||
        (Array.isArray(v) && v.length === 0) ||
        (f.kind === 'number' && (v === '' || isNaN(Number(v))))
      if (empty) errs[f.key] = 'Обязательно'
    }
    if (
      f.kind === 'url' &&
      typeof v === 'string' &&
      v.trim() !== '' &&
      !/^(https?:\/\/|\/)/.test(v.trim())
    ) {
      errs[f.key] = 'URL должен начинаться с http(s):// или /'
    }
    if (
      f.kind === 'imagelist' &&
      Array.isArray(v) &&
      v.some((x) => typeof x !== 'string' || (x as string).trim() === '')
    ) {
      errs[f.key] = 'Заполните все фотографии'
    }
  }
  return errs
}

/* ------------------------------------------------------------------ */
/*  Field renderers                                                    */
/* ------------------------------------------------------------------ */

function ScheduleEditor({
  value,
  onChange,
}: {
  value: ScheduleItem[]
  onChange: (v: ScheduleItem[]) => void
}) {
  const update = (i: number, patch: Partial<ScheduleItem>) =>
    onChange(value.map((s, idx) => (idx === i ? { ...s, ...patch } : s)))
  const remove = (i: number) => onChange(value.filter((_, idx) => idx !== i))
  const add = () => onChange([...value, { day: 'Пн', time: '', note: '' }])

  return (
    <div>
      <div className="space-y-2">
        {value.map((s, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <select
              className="rounded-md border border-min-border bg-min-surface p-2 text-min-text"
              value={s.day}
              onChange={(e) => update(i, { day: e.target.value as DayOfWeek })}
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Время, напр. 19:00–20:30"
              className="min-w-[140px] flex-1 rounded-md border border-min-border bg-min-surface p-2 text-min-text"
              value={s.time}
              onChange={(e) => update(i, { time: e.target.value })}
            />
            <input
              type="text"
              placeholder="Заметка (необязательно)"
              className="min-w-[140px] flex-1 rounded-md border border-min-border bg-min-surface p-2 text-min-text"
              value={s.note ?? ''}
              onChange={(e) => update(i, { note: e.target.value })}
            />
            <Button variant="ghost" size="sm" onClick={() => remove(i)} aria-label="Удалить слот">
              ✕
            </Button>
          </div>
        ))}
      </div>
      <Button variant="secondary" size="sm" className="mt-2" onClick={add}>
        + Слот
      </Button>
    </div>
  )
}

function FieldEditor({
  field,
  value,
  thumbValue,
  error,
  onChange,
}: {
  field: FieldDef
  value: unknown
  /** Current sibling thumbnail value (only for image/imagelist with thumbKey). */
  thumbValue?: unknown
  error?: string
  /** Emits the item patch: primary key always, sibling thumb key when defined. */
  onChange: (patch: Record<string, unknown>) => void
}) {
  const labelCls = 'block text-sm font-medium text-min-muted'
  const inputCls = `mt-1 w-full rounded-md border bg-min-surface p-2 text-min-text ${
    error ? 'border-min-error' : 'border-min-border'
  }`

  if (field.kind === 'schedule') {
    return (
      <div>
        <label className={labelCls}>{field.label}</label>
        <div className="mt-1">
          <ScheduleEditor
            value={(value as ScheduleItem[]) ?? []}
            onChange={(v) => onChange({ [field.key]: v })}
          />
        </div>
        {error && <p className="mt-1 text-xs text-min-error">{error}</p>}
      </div>
    )
  }

  if (field.kind === 'image') {
    return (
      <ImageDropzone
        value={String(value ?? '')}
        thumbValue={field.thumbKey ? String(thumbValue ?? '') : undefined}
        onChange={(url, thumbUrl) =>
          onChange({
            [field.key]: url,
            ...(field.thumbKey ? { [field.thumbKey]: thumbUrl } : {}),
          })
        }
        required={field.required}
        label={field.label}
        error={error}
      />
    )
  }

  if (field.kind === 'imagelist') {
    const urls = (value as string[]) ?? []
    return (
      <ImageListDropzone
        value={urls}
        thumbValues={field.thumbKey ? alignAlbumThumbs(urls, thumbValue) : undefined}
        onChange={(nextUrls, nextThumbs) =>
          onChange({
            [field.key]: nextUrls,
            ...(field.thumbKey ? { [field.thumbKey]: nextThumbs } : {}),
          })
        }
        label={field.label}
        error={error}
      />
    )
  }

  if (field.kind === 'textarea') {
    return (
      <div>
        <label className={labelCls}>{field.label}</label>
        <textarea
          className={`${inputCls} mt-1`}
          rows={3}
          value={String(value ?? '')}
          placeholder={field.placeholder}
          onChange={(e) => onChange({ [field.key]: e.target.value })}
        />
        {error && <p className="mt-1 text-xs text-min-error">{error}</p>}
      </div>
    )
  }

  if (field.kind === 'select') {
    return (
      <div>
        <label className={labelCls}>{field.label}</label>
        <select
          className={`${inputCls} mt-1`}
          value={String(value ?? '')}
          onChange={(e) => onChange({ [field.key]: e.target.value })}
        >
          {field.options?.map((o) => (
            <option key={o} value={o}>
              {field.optionLabels?.[o] ?? o}
            </option>
          ))}
        </select>
        {error && <p className="mt-1 text-xs text-min-error">{error}</p>}
      </div>
    )
  }

  if (field.kind === 'boolean') {
    return (
      <div className="self-end pb-1">
        <label className="flex items-center gap-2 text-sm text-min-muted">
          <input
            type="checkbox"
            className="h-4 w-4 accent-min-accent"
            checked={value === true}
            onChange={(e) => onChange({ [field.key]: e.target.checked })}
          />
          {field.label}
        </label>
        {error && <p className="mt-1 text-xs text-min-error">{error}</p>}
      </div>
    )
  }

  const inputType = field.kind === 'url' ? 'url' : field.kind === 'number' ? 'number' : 'text'
  const strValue = field.kind === 'number' ? String(Number(value ?? 0)) : String(value ?? '')
  return (
    <div>
      <label className={labelCls}>
        {field.label}
        {field.required && <span className="text-min-accent"> *</span>}
      </label>
      <input
        type={inputType}
        className={`${inputCls} mt-1`}
        value={strValue}
        placeholder={field.placeholder}
        onChange={(e) =>
          onChange({
            [field.key]:
              field.kind === 'number' ? Number(e.target.value) : e.target.value,
          })
        }
      />
      {error && <p className="mt-1 text-xs text-min-error">{error}</p>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Collapsible CRUD item (accordion) — reduces admin overload         */
/* ------------------------------------------------------------------ */

function CrudItem({
  def,
  item,
  errorMap,
  index,
  total,
  onUpdate,
  onRemove,
  onDuplicate,
  onMove,
  initiallyOpen = false,
  scrollOnMount = false,
}: {
  def: SectionDef
  item: Record<string, unknown>
  errorMap: Record<string, string>
  index: number
  total: number
  onUpdate: (patch: Record<string, unknown>) => void
  onRemove: () => void
  onDuplicate: () => void
  onMove: (dir: -1 | 1) => void
  /** Freshly created/duplicated record mounts expanded for immediate editing. */
  initiallyOpen?: boolean
  /** Additionally smooth-scroll the fresh copy into view (duplicate lands below the source). */
  scrollOnMount?: boolean
}) {
  const [open, setOpen] = useState(initiallyOpen)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollOnMount) {
      rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
    // mount-only: react to creation, not to later re-renders
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const invalid = Object.keys(errorMap).length > 0
  const title = itemTitle(item)

  const imgField = def.fields.find((f) => f.kind === 'image')
  const listField = def.fields.find((f) => f.kind === 'imagelist')
  let thumb = ''
  if (imgField && typeof item[imgField.key] === 'string' && (item[imgField.key] as string).trim() !== '') {
    // Prefer the stored thumbnail variant; legacy items fall back to the original.
    thumb = pickImgSrc(
      item[imgField.key] as string,
      imgField.thumbKey ? (item[imgField.thumbKey] as string | undefined) : undefined,
    )
  } else if (
    listField &&
    Array.isArray(item[listField.key]) &&
    (item[listField.key] as string[]).length > 0
  ) {
    const urls = item[listField.key] as string[]
    const thumbs = alignAlbumThumbs(urls, listField.thumbKey ? item[listField.thumbKey] : undefined)
    thumb = pickImgSrc(urls[0], thumbs[0])
  }

  return (
    <div
      ref={rootRef}
      className={`overflow-hidden rounded-lg border ${invalid ? 'border-min-error' : 'border-min-border'} bg-min-surface/40`}
    >
      <div className="flex items-center gap-3 p-3">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          {thumb ? (
            <img
              src={thumb}
              alt=""
              className="h-11 w-11 shrink-0 rounded-md object-cover"
              decoding="async"
            />
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-white/5 text-xs text-min-muted">
              #{index + 1}
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-min-text">
              {title || `Запись #${index + 1}`}
            </span>
            <span className="block text-xs text-min-muted">
              {invalid ? '⚠ не заполнено' : `${def.fields.length} полей`} ·{' '}
              {open ? 'свернуть' : 'развернуть'}
            </span>
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => onMove(-1)} disabled={index === 0} aria-label="Переместить вверх">
            ↑
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onMove(1)} disabled={index === total - 1} aria-label="Переместить вниз">
            ↓
          </Button>
          <Button variant="ghost" size="sm" onClick={onDuplicate}>
            Дублировать
          </Button>
          <Button variant="ghost" size="sm" onClick={onRemove}>
            Удалить
          </Button>
        </div>
      </div>
      {open && (
        <div className="border-t border-min-border p-4">
          <div className="grid gap-3 sm:grid-cols-2">
          {def.fields.map((f) => (
            <FieldEditor
              key={f.key}
              field={f}
              value={item[f.key]}
              thumbValue={f.thumbKey ? item[f.thumbKey] : undefined}
              error={errorMap[f.key]}
              onChange={(patch) => onUpdate(patch)}
            />
          ))}
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Section editor (generic CRUD list)                                 */
/* ------------------------------------------------------------------ */

export function CrudList({
  def,
  items,
  onChange,
}: {
  def: SectionDef
  items: Record<string, unknown>[]
  onChange: (next: Record<string, unknown>[]) => void
}) {
  const errors = useMemo(() => items.map((it) => validateItem(def.fields, it)), [items, def])
  // The freshly created/duplicated record: mounts expanded (and scrolled for duplicates).
  const [activeId, setActiveId] = useState<string | null>(null)
  const [activeKind, setActiveKind] = useState<'add' | 'duplicate'>('add')
  const hasErrors = errors.some((e) => Object.keys(e).length > 0)

  const update = (idx: number, patch: Record<string, unknown>) =>
    onChange(items.map((it, i) => (i === idx ? { ...it, ...patch } : it)))
  const remove = (idx: number) => {
    const label = itemTitle(items[idx]) || `#${idx + 1}`
    if (confirm(`Удалить запись «${label}»?`)) onChange(items.filter((_, i) => i !== idx))
  }
  const duplicate = (idx: number) => {
    const copy = { ...items[idx], id: `copy-${Date.now()}` }
    const next = [...items]
    next.splice(idx + 1, 0, copy)
    onChange(next)
    setActiveId(String(copy.id))
    setActiveKind('duplicate')
  }
  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir
    if (target < 0 || target >= items.length) return
    const next = [...items]
    ;[next[idx], next[target]] = [next[target], next[idx]]
    onChange(next)
  }
  const add = () => {
    const fresh = def.blank()
    // Newest entry goes to the TOP of the list, right under the button,
    // expanded — no manual scroll/hunt (client UX request 2026-08-23).
    onChange([fresh, ...items])
    setActiveId(String(fresh.id))
    setActiveKind('add')
  }

  return (
    <Card className="p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-xl font-semibold text-min-text">
          {def.title}
          {hasErrors && (
            <span className="ml-2 align-middle text-xs text-min-error">есть незаполненные поля</span>
          )}
        </h2>
        <Button variant="secondary" size="sm" onClick={add}>
          + Добавить
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-min-muted">Пока нет записей.</p>
      ) : (
        <div className="space-y-3">
          {items.map((it, idx) => (
            <CrudItem
              key={String(it.id ?? idx)}
              def={def}
              item={it}
              errorMap={errors[idx]}
              index={idx}
              total={items.length}
              onUpdate={(patch) => update(idx, patch)}
              onRemove={() => remove(idx)}
              onDuplicate={() => duplicate(idx)}
              onMove={(dir) => move(idx, dir)}
              scrollOnMount={String(it.id ?? '') === activeId && activeKind === 'duplicate'}
              initiallyOpen={String(it.id ?? '') === activeId}
            />
          ))}
        </div>
      )}
    </Card>
  )
}

