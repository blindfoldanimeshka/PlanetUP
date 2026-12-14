import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import type {
  CmsData,
  SiteSettings,
  SiteTexts,
} from '@/types/cms'
import { getCmsData } from '@/api/cms'
import { notifyContentChanged } from '@/lib/cmsSync'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { AdminSidebar } from '@/components/admin/AdminSidebar'
import { ADMIN_CSRF_STORAGE_KEY } from '@/lib/imageUpload'
import { AdminToastProvider } from '@/components/admin/toast'
import { useAdminToasts } from '@/components/admin/toastContext'
import { CrudList, SECTIONS, validateItem, type ArraySectionKey } from '@/components/admin/CrudEditor'
import { LegalEditor } from '@/components/admin/LegalEditor'
import { StudentsEditor } from '@/components/admin/StudentsEditor'
import { Helmet } from 'react-helmet-async'

type NavKey = 'settings' | ArraySectionKey | 'submissions' | 'texts' | 'legal' | 'students'

const NAV: { key: NavKey; title: string }[] = [
  { key: 'settings', title: 'Контакты и SEO' },
  { key: 'texts', title: 'Тексты сайта' },
  { key: 'legal', title: 'Документы' },
  { key: 'students', title: 'Ученики' },
  ...SECTIONS.map((s) => ({ key: s.key as NavKey, title: s.title })),
  { key: 'submissions', title: 'Заявки' },
]

function adminHeaders(contentType = false): HeadersInit {
  const csrfToken = typeof sessionStorage === 'undefined'
    ? ''
    : sessionStorage.getItem(ADMIN_CSRF_STORAGE_KEY) ?? ''
  return {
    ...(contentType ? { 'content-type': 'application/json' } : {}),
    'x-csrf-token': csrfToken,
  }
}

/* ------------------------------------------------------------------ */
/*  Settings (contacts / hero / seo) editor                            */
/* ------------------------------------------------------------------ */

function SettingsEditor({
  settings,
  onChange,
}: {
  settings: SiteSettings
  onChange: (s: SiteSettings) => void
}) {
  const set = <K extends keyof SiteSettings>(k: K, v: SiteSettings[K]) =>
    onChange({ ...settings, [k]: v })
  const setSocial = (k: keyof SiteSettings['social'], v: string) =>
    onChange({ ...settings, social: { ...settings.social, [k]: v } })
  const setHero = (k: keyof SiteSettings['hero'], v: string) =>
    onChange({ ...settings, hero: { ...settings.hero, [k]: v } })
  const setSeo = (k: keyof SiteSettings['seo'], v: string) =>
    onChange({ ...settings, seo: { ...settings.seo, [k]: v } })

  const input = (label: string, value: string, cb: (v: string) => void, placeholder?: string) => (
    <div>
      <label className="block text-sm font-medium text-min-muted">{label}</label>
      <input
        className="mt-1 w-full rounded-md border border-min-border bg-min-surface p-2 text-min-text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => cb(e.target.value)}
      />
    </div>
  )

  return (
    <Card className="p-6">
      <h2 className="mb-4 text-xl font-semibold text-min-text">Контакты и SEO</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {input('Телефон', settings.phone, (v) => set('phone', v))}
        {input('Телефон (href)', settings.phoneHref, (v) => set('phoneHref', v), 'tel:+7...')}
        {input('Адрес', settings.address, (v) => set('address', v))}
        {input('Email', settings.email, (v) => set('email', v), 'name@mail.ru')}
        {input('Карта: URL виджета Яндекса', settings.mapUrl, (v) => set('mapUrl', v), 'https://yandex.ru/map-widget/v1/?ll=...')}
        {input('VK', settings.social.vk, (v) => setSocial('vk', v), 'https://vk.com/...')}
        {input('Telegram', settings.social.telegram, (v) => setSocial('telegram', v))}
        {input('WhatsApp', settings.social.whatsapp, (v) => setSocial('whatsapp', v))}
        {input('Hero: заголовок', settings.hero.title, (v) => setHero('title', v))}
        {input('Hero: подзаголовок', settings.hero.subtitle, (v) => setHero('subtitle', v))}
        {input('SEO: заголовок', settings.seo.title, (v) => setSeo('title', v))}
        {input('SEO: описание', settings.seo.description, (v) => setSeo('description', v))}
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/*  Site texts editor (nav / headings / booking copy)                  */
/* ------------------------------------------------------------------ */

type FlatTextKey = 'heroEyebrow' | 'heroNote' | 'teamIntro' | 'scheduleEmptyDay' | 'footerTagline'

function TextsEditor({
  texts,
  onChange,
}: {
  texts: SiteTexts
  onChange: (t: SiteTexts) => void
}) {
  const setNav = (k: keyof SiteTexts['nav'], v: string) =>
    onChange({ ...texts, nav: { ...texts.nav, [k]: v } })
  const setHeading = (k: keyof SiteTexts['headings'], v: string) =>
    onChange({ ...texts, headings: { ...texts.headings, [k]: v } })
  const setBooking = (k: keyof SiteTexts['booking'], v: string) =>
    onChange({ ...texts, booking: { ...texts.booking, [k]: v } })
  const setFlat = <K extends FlatTextKey>(k: K, v: SiteTexts[K]) =>
    onChange({ ...texts, [k]: v })

  const input = (
    label: string,
    value: string,
    cb: (v: string) => void,
    placeholder?: string,
    multiline = false
  ) => (
    <div>
      <label className="block text-sm font-medium text-min-muted">{label}</label>
      {multiline ? (
        <textarea
          rows={3}
          className="mt-1 w-full rounded-md border border-min-border bg-min-surface p-2 text-min-text"
          value={value}
          placeholder={placeholder}
          onChange={(e) => cb(e.target.value)}
        />
      ) : (
        <input
          className="mt-1 w-full rounded-md border border-min-border bg-min-surface p-2 text-min-text"
          value={value}
          placeholder={placeholder}
          onChange={(e) => cb(e.target.value)}
        />
      )}
    </div>
  )

  const groupCard = (title: string, children: React.ReactNode) => (
    <Card className="p-6">
      <h2 className="mb-4 text-xl font-semibold text-min-text">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </Card>
  )

  return (
    <div className="space-y-4">
      {groupCard(
        'Навигация',
        <>
          {input('Главная', texts.nav.home, (v) => setNav('home', v))}
          {input('Услуги (группа)', texts.nav.services, (v) => setNav('services', v))}
          {input('→ Взрослым', texts.nav.adults, (v) => setNav('adults', v))}
          {input('→ Детям', texts.nav.kids, (v) => setNav('kids', v))}
          {input('→ Абонементы', texts.nav.subscriptions, (v) => setNav('subscriptions', v))}
          {input('Студия (группа)', texts.nav.studio, (v) => setNav('studio', v))}
          {input('→ Команда', texts.nav.team, (v) => setNav('team', v))}
          {input('→ Галерея', texts.nav.gallery, (v) => setNav('gallery', v))}
          {input('→ Жизнь', texts.nav.life, (v) => setNav('life', v))}
          {input('Инфо (группа)', texts.nav.info, (v) => setNav('info', v))}
          {input('→ Отзывы', texts.nav.reviews, (v) => setNav('reviews', v))}
          {input('→ FAQ', texts.nav.faq, (v) => setNav('faq', v))}
          {input('→ Контакты', texts.nav.contacts, (v) => setNav('contacts', v))}
        </>
      )}

      {groupCard(
        'Заголовки секций',
        <>
          {input('Наши особенности', texts.headings.features, (v) => setHeading('features', v))}
          {input('Взрослым', texts.headings.adults, (v) => setHeading('adults', v))}
          {input('Детям', texts.headings.kids, (v) => setHeading('kids', v))}
          {input('Цены', texts.headings.subscriptions, (v) => setHeading('subscriptions', v))}
          {input('Наша команда', texts.headings.team, (v) => setHeading('team', v))}
          {input('Галерея', texts.headings.gallery, (v) => setHeading('gallery', v))}
          {input('Жизнь коллектива', texts.headings.life, (v) => setHeading('life', v))}
          {input('Отзывы', texts.headings.reviews, (v) => setHeading('reviews', v))}
          {input('FAQ', texts.headings.faq, (v) => setHeading('faq', v))}
          {input('Контакты', texts.headings.contacts, (v) => setHeading('contacts', v))}
          {input('Контакты: «Как нас найти»', texts.headings.contactsHowToFind, (v) =>
            setHeading('contactsHowToFind', v)
          )}
        </>
      )}

      {groupCard(
        'Форма записи',
        <>
          {input('Кнопка CTA (hero и контакты)', texts.booking.ctaButton, (v) => setBooking('ctaButton', v), undefined, true)}
          {input('Заголовок модалки формы', texts.booking.modalTitle, (v) => setBooking('modalTitle', v))}
          {input('Таб «Ребёнку»', texts.booking.tabChild, (v) => setBooking('tabChild', v))}
          {input('Таб «Взрослому»', texts.booking.tabAdult, (v) => setBooking('tabAdult', v))}
          {input('Кнопка отправки', texts.booking.submitButton, (v) => setBooking('submitButton', v))}
          {input('Кнопка отправки (при загрузке)', texts.booking.submitButtonLoading, (v) =>
            setBooking('submitButtonLoading', v)
          )}
          {input('Экран успеха: заголовок', texts.booking.successTitle, (v) => setBooking('successTitle', v))}
          {input('Экран успеха: текст', texts.booking.successText, (v) => setBooking('successText', v), undefined, true)}
          {input('Вопрос про опыт занятий', texts.booking.experienceQuestion, (v) =>
            setBooking('experienceQuestion', v)
          )}
          {input('«Как Вы о нас узнали?»', texts.booking.sourceLabel, (v) => setBooking('sourceLabel', v))}
          {input(
            'Согласие на обработку ПД (текст перед ссылкой)',
            texts.booking.consentText,
            (v) => setBooking('consentText', v),
            undefined,
            true
          )}
          {input(
            'Согласие на обработку данных о здоровье',
            texts.booking.injuriesConsentText,
            (v) => setBooking('injuriesConsentText', v),
            undefined,
            true
          )}
        </>
      )}

      {groupCard(
        'Прочее',
        <>
          {input('Hero: надзаголовок', texts.heroEyebrow, (v) => setFlat('heroEyebrow', v))}
          {input('Hero: ремарка под кнопкой', texts.heroNote, (v) => setFlat('heroNote', v), undefined, true)}
          {input('Команда: вводный абзац', texts.teamIntro, (v) => setFlat('teamIntro', v), undefined, true)}
          {input('Расписание: пустой день', texts.scheduleEmptyDay, (v) => setFlat('scheduleEmptyDay', v))}
          {input('Футер: название', texts.footerTagline, (v) => setFlat('footerTagline', v))}
        </>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Admin shell                                                        */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/*  Submissions (booking inquiries) viewer                             */
/* ------------------------------------------------------------------ */

interface SubmissionView {
  id: string
  createdAt: string
  status?: 'new' | 'processed'
  payload: Record<string, unknown>
}

const SOURCE_LABELS: Record<string, string> = {
  vk: 'ВКонтакте',
  instagram: 'Instagram',
  telegram: 'Telegram',
  friends: 'От друзей/знакомых',
  search: 'Поиск',
  advert: 'Реклама',
  other: 'Другое',
}

function SubmissionCard({
  sub,
  onDelete,
  onToggleStatus,
}: {
  sub: SubmissionView
  onDelete: () => void
  onToggleStatus: () => void
}) {
  const p = sub.payload as Record<string, string>
  const isChild = p.formType === 'child'
  const name = isChild ? p.childName : p.name
  const phone = p.phone ?? ''
  const created = new Date(sub.createdAt).toLocaleString('ru-RU')

  const line = (label: string, value?: string) =>
    value ? (
      <div>
        <span className="text-min-muted">{label}: </span>
        <span className="text-min-text">{value}</span>
      </div>
    ) : null

  return (
    <Card className="p-5">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-min-text">
            {isChild ? 'Ребёнок' : 'Взрослый'} · {name ?? '—'}
          </h3>
          <p className="text-xs text-min-muted">{created}</p>
        </div>
        <div className="flex items-center gap-1">
          <span
            className={`rounded px-2 py-0.5 text-xs ${
              sub.status === 'processed'
                ? 'bg-white/10 text-min-muted'
                : 'bg-min-accent/20 text-min-accent'
            }`}
          >
            {sub.status === 'processed' ? 'Обработана' : 'Новая'}
          </span>
          <Button variant="ghost" size="sm" onClick={onToggleStatus}>
            {sub.status === 'processed' ? 'Вернуть' : 'Обработана'}
          </Button>
          <Button variant="ghost" size="sm" onClick={onDelete} aria-label="Удалить заявку">
            Удалить
          </Button>
        </div>
      </div>
      <div className="space-y-1 text-sm">
        {phone && (
          <div>
            <span className="text-min-muted">Телефон: </span>
            <a className="text-min-accent" href={`tel:${phone.replace(/\D/g, '')}`}>
              {phone}
            </a>
          </div>
        )}
        {line('Возраст', p.age)}
        {line('Откуда узнали', SOURCE_LABELS[p.source] ?? p.source)}
        {isChild && line('Родитель', p.parentName)}
        {isChild &&
          line('Был опыт', p.hasExperience === 'yes' ? 'Да' : p.hasExperience === 'no' ? 'Нет' : undefined)}
        {isChild && line('Опыт', p.experienceDetails)}
        {!isChild && line('Спортивный опыт', p.previousSportExperience)}
        {!isChild && line('Травмы / ограничения', p.injuries)}
      </div>
    </Card>
  )
}

function SubmissionsViewer({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [items, setItems] = useState<SubmissionView[] | null>(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | 'new' | 'processed'>('all')

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/submissions', {
        headers: adminHeaders(),
      })
      // An expired or rotated session answers 401 on every 15s poll, so a
      // plain error string would sit on screen forever. Hand control back to
      // AdminPage, which shows the login form — the only real recovery.
      if (res.status === 401) {
        onUnauthorized()
        return
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setItems((await res.json()) as SubmissionView[])
    } catch {
      setError('Не удалось загрузить заявки. Войдите заново в админ-панель.')
    }
  }, [onUnauthorized])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const id = setInterval(load, 15000)
    return () => clearInterval(id)
  }, [load])

  const remove = async (id: string) => {
    if (!confirm('Удалить заявку?')) return
    await fetch(`/api/submissions?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
        headers: adminHeaders(),
    })
    load()
  }

  const toggleStatus = async (id: string, current: 'new' | 'processed') => {
    const next = current === 'new' ? 'processed' : 'new'
    await fetch(`/api/submissions?id=${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: adminHeaders(true),
      body: JSON.stringify({ status: next }),
    })
    load()
  }

  if (error) return <p className="text-sm text-min-error">{error}</p>
  if (!items) return <p className="text-min-muted">Загрузка…</p>

  const visible = (items ?? []).filter((s) => filter === 'all' || (s.status ?? 'new') === filter)
  const counts = {
    all: items?.length ?? 0,
    new: items?.filter((s) => (s.status ?? 'new') === 'new').length ?? 0,
    processed: items?.filter((s) => s.status === 'processed').length ?? 0,
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {(['all', 'new', 'processed'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${
              filter === f ? 'bg-min-accent/20 text-min-accent' : 'text-min-muted hover:bg-white/5'
            }`}
          >
            {f === 'all' ? 'Все' : f === 'new' ? 'Новые' : 'Обработанные'} ({counts[f]})
          </button>
        ))}
      </div>
      {visible.length === 0 ? (
        <p className="text-min-muted">Заявок в этом фильтре нет.</p>
      ) : (
        visible.map((s) => (
          <SubmissionCard
            key={s.id}
            sub={s}
            onDelete={() => remove(s.id)}
            onToggleStatus={() =>
              toggleStatus(s.id, (s.status ?? 'new') as 'new' | 'processed')
            }
          />
        ))
      )}
    </div>
  )
}

function AdminPage() {
  const { error: toastError, success: toastSuccess } = useAdminToasts()
  const [authed, setAuthed] = useState(
    () => typeof sessionStorage !== 'undefined' && Boolean(sessionStorage.getItem(ADMIN_CSRF_STORAGE_KEY)),
  )
  const [pwd, setPwd] = useState('')
  const [err, setErr] = useState('')
  const [data, setData] = useState<CmsData | null>(null)
  const [initial, setInitial] = useState<CmsData | null>(null)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error' | 'validation'>('idle')
  const [searchParams, setSearchParams] = useSearchParams()
  const initialTabParam = searchParams.get('tab')
  const [active, setActive] = useState<NavKey>(
    NAV.some((n) => n.key === initialTabParam) ? (initialTabParam as NavKey) : 'settings'
  )
  const changeTab = (key: NavKey) => {
    setActive(key)
    if (key === 'settings') {
      if (searchParams.has('tab')) setSearchParams({}, { replace: true })
    } else {
      setSearchParams({ tab: key }, { replace: true })
    }
  }
  const fileRef = useRef<HTMLInputElement>(null)

  /** Clears local auth state without hitting the API (session already dead). */
  const dropLocalSession = useCallback(() => {
    sessionStorage.removeItem(ADMIN_CSRF_STORAGE_KEY)
    setAuthed(false)
    setData(null)
    setInitial(null)
    setStatus('idle')
  }, [])

  useEffect(() => {
    if (!authed) return
    let cancelled = false
    // A restored tab can carry a stale CSRF token in sessionStorage while the
    // HttpOnly cookie is long gone — verify server-side before showing an
    // editor whose every save would fail with 401.
    fetch('/api/admin/session')
      .then((r) => {
        if (!cancelled && !r.ok) dropLocalSession()
      })
      .catch(() => {})
    getCmsData()
      .then((d) => {
        if (cancelled) return
        setData(d)
        setInitial(d)
      })
      .catch(() => {
        if (!cancelled) {
          setData(null)
          toastError('Не удалось загрузить контент с сервера. Проверьте соединение и обновите страницу.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [authed, dropLocalSession, toastError])

  const login = async (e: FormEvent) => {
    e.preventDefault()
    setErr('')
    try {
      const res = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: pwd }),
      })
      const body = await res.json().catch(() => ({})) as { csrfToken?: string }
      if (!res.ok || !body.csrfToken) throw new Error('Unauthorized')
      sessionStorage.setItem(ADMIN_CSRF_STORAGE_KEY, body.csrfToken)
      setAuthed(true)
      setPwd('')
    } catch {
      setErr('Неверный пароль')
    }
  }

  const logout = () => {
    void fetch('/api/admin/session', { method: 'DELETE' })
    sessionStorage.removeItem(ADMIN_CSRF_STORAGE_KEY)
    setAuthed(false)
    setData(null)
    setInitial(null)
  }

  const reload = async () => {
    const d = await getCmsData()
    setData(d)
    setInitial(d)
    setStatus('idle')
  }

  const dirty = data && initial ? JSON.stringify(data) !== JSON.stringify(initial) : false

  const globalErrors = useMemo(() => {
    if (!data) return 0
    let count = 0
    for (const s of SECTIONS) {
      const items = (data[s.key] as unknown as Record<string, unknown>[]) ?? []
      for (const it of items) count += Object.keys(validateItem(s.fields, it)).length
    }
    return count
  }, [data])

  const save = async () => {
    if (!data) return
    if (globalErrors > 0) {
      setStatus('validation')
      toastError('Нельзя сохранить: заполните обязательные поля (отмечены красным).')
      return
    }
    setStatus('saving')
    try {
      const res = await fetch('/api/content', {
        method: 'PUT',
        headers: adminHeaders(true),
        body: JSON.stringify(data),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        console.error('Admin save failed: HTTP', res.status, body)
        if (res.status === 401) {
          // Dead/expired session — return to the login form immediately
          // instead of leaving the user in an editor that cannot save.
          dropLocalSession()
          setErr('Сессия истекла — войдите заново.')
          toastError('Сессия истекла — войдите в админку заново.')
          return
        }
        const detail = typeof (body as { error?: unknown }).error === 'string'
          ? (body as { error: string }).error
          : ''
        throw new Error(detail ? `${detail} (HTTP ${res.status})` : `HTTP ${res.status}`)
      }
      setInitial(data)
      setStatus('saved')
      toastSuccess('Сохранено ✓')
      notifyContentChanged()
    } catch (err) {
      console.error('Admin save failed:', err)
      const message = err instanceof Error ? err.message : 'Неизвестная ошибка'
      setStatus('error')
      toastError(`Не удалось сохранить: ${message}`)
    }
  }

  const exportJson = () => {
    if (!data) return
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `planetup-cms-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const onImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as CmsData
      if (!confirm('Заменить весь контент импортированным файлом? Несохранённые изменения будут потеряны.')) {
        return
      }
      setData(parsed)
      setStatus('idle')
    } catch {
      alert('Некорректный JSON-файл')
    } finally {
      e.target.value = ''
    }
  }

  return (
    <>
      <Helmet>
        <title>Админ — Планета UP</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      {!authed ? (
        <main className="mx-auto flex max-w-sm flex-col gap-4 px-4 py-24">
          <h1 className="text-2xl font-bold text-min-text">Вход в админ-панель</h1>
          <form onSubmit={login} className="flex flex-col gap-3">
            <input
              type="password"
              autoComplete="current-password"
              value={pwd}
              onChange={(e) => setPwd(e.target.value)}
              placeholder="Пароль"
              className="rounded-md border border-min-border bg-min-surface p-2 text-min-text"
            />
            {err && <p className="text-sm text-min-error">{err}</p>}
            {import.meta.env.DEV && (
              <p className="text-xs text-min-muted">
                Задайте ADMIN_PASSWORD и ADMIN_SESSION_SECRET на сервере в .env.
              </p>
            )}
            <Button type="submit">Войти</Button>
          </form>
        </main>
      ) : !data ? (
        <main className="mx-auto max-w-sm px-4 py-24 text-min-muted">Загрузка контента…</main>
      ) : (
        <main className="mx-auto max-w-6xl px-4 py-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold text-min-text">Админ-панель «Планета UP»</h1>
            <div className="flex flex-wrap items-center gap-2">
              {dirty && <span className="text-xs text-min-accent">● Несохранённые</span>}
              {globalErrors > 0 && (
                <span className="text-xs text-min-error">Незаполненных полей: {globalErrors}</span>
              )}
              <Button variant="ghost" onClick={exportJson}>
                Экспорт
              </Button>
              <Button variant="ghost" onClick={() => fileRef.current?.click()}>
                Импорт
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={onImportFile}
              />
              <Button variant="ghost" onClick={reload} disabled={status === 'saving'}>
                Отменить
              </Button>
              <Button
                onClick={save}
                disabled={status === 'saving' || !dirty || globalErrors > 0}
              >
                {status === 'saving' ? 'Сохранение…' : 'Сохранить'}
              </Button>
              {globalErrors > 0 && (
                <span className="text-xs text-min-error">Заполните обязательные поля</span>
              )}
            </div>
          </div>

          {status === 'saved' && (
            <p className="mb-4 rounded bg-white/10 p-2 text-sm text-min-accent">Сохранено ✓</p>
          )}
          {status === 'validation' && (
            <p className="mb-4 rounded bg-min-error/10 p-2 text-sm text-min-error">
              Нельзя сохранить: заполните обязательные поля (отмечены красным) и исправьте ошибки.
            </p>
          )}
          {status === 'error' && (
            <p className="mb-4 text-xs text-min-muted">
              Последнее сохранение не удалось — подробности во всплывающем уведомлении и консоли браузера.
            </p>
          )}

          <AdminSidebar
            activeSection={active}
            onSelectSection={changeTab}
            onLogout={logout}
            user={{ name: 'Администратор', email: 'admin@planetaup.ru' }}
          >
            <div>
              {active === 'settings' ? (
                <SettingsEditor
                  settings={data.settings}
                  onChange={(s) => setData((d) => (d ? { ...d, settings: s } : d))}
                />
              ) : active === 'texts' ? (
                <TextsEditor
                  texts={data.texts}
                  onChange={(t) => setData((d) => (d ? { ...d, texts: t } : d))}
                />
              ) : active === 'legal' ? (
                <LegalEditor
                  legal={data.legal ?? {}}
                  onChange={(l) => setData((d) => (d ? { ...d, legal: l } : d))}
                />
              ) : active === 'students' ? (
                <StudentsEditor
                  tariffs={data.subscriptions.map((s) => ({ id: s.id, name: s.name }))}
                />
              ) : active === 'submissions' ? (
                <SubmissionsViewer onUnauthorized={dropLocalSession} />
              ) : (
                (() => {
                  const def = SECTIONS.find((s) => s.key === active)
                  if (!def) return null
                  const items = (data[def.key] as unknown as Record<string, unknown>[]) ?? []
                  return (
                    <CrudList
                      def={def}
                      items={items}
                      onChange={(n) => setData((d) => (d ? ({ ...d, [def.key]: n } as CmsData) : d))}
                    />
                  )
                })()
              )}
            </div>
          </AdminSidebar>
        </main>
      )}
    </>
  )
}

/** Public route component — mounts the admin toaster above the panel. */
export function Admin() {
  return (
    <AdminToastProvider>
      <AdminPage />
    </AdminToastProvider>
  )
}
