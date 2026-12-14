import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { ADMIN_CSRF_STORAGE_KEY } from '@/lib/imageUpload'
import type { Student, StudentSubscription } from '@/types/students'
import {
  addDays,
  currentSubscription,
  formatDateRu,
  moscowToday,
  subscriptionStatus,
} from '@/lib/students'

interface TariffOption {
  id: string
  name: string
}

interface StudentsEditorProps {
  tariffs?: TariffOption[]
}

function adminHeaders(hasBody = false): HeadersInit {
  const csrf =
    typeof sessionStorage === 'undefined'
      ? ''
      : sessionStorage.getItem(ADMIN_CSRF_STORAGE_KEY) ?? ''
  return {
    ...(hasBody ? { 'content-type': 'application/json' } : {}),
    'x-csrf-token': csrf,
  }
}

interface DraftStudent {
  id?: string
  name: string
  phone: string
  kind: 'child' | 'adult'
  parentName: string
  birthDate: string
  healthNotes: string
  notes: string
  subscriptions: StudentSubscription[]
}

function emptyDraft(): DraftStudent {
  const today = moscowToday()
  return {
    name: '',
    phone: '',
    kind: 'child',
    parentName: '',
    birthDate: '',
    healthNotes: '',
    notes: '',
    subscriptions: [
      { id: `sub-${Date.now()}`, tariffName: '', startDate: today, endDate: addDays(today, 30), remindedAt: null },
    ],
  }
}

function toDraft(student: Student): DraftStudent {
  return {
    id: student.id,
    name: student.name,
    phone: student.phone,
    kind: student.kind,
    parentName: student.parentName ?? '',
    birthDate: student.birthDate ?? '',
    healthNotes: student.healthNotes ?? '',
    notes: student.notes ?? '',
    subscriptions: student.subscriptions.length
      ? student.subscriptions
      : [
          {
            id: `sub-${Date.now()}`,
            tariffName: '',
            startDate: moscowToday(),
            endDate: addDays(moscowToday(), 30),
            remindedAt: null,
          },
        ],
  }
}

const inputClass =
  'w-full rounded-xl border border-min-border bg-min-bg px-3 py-2 text-sm text-min-text'

export function StudentsEditor({ tariffs = [] }: StudentsEditorProps) {
  const [students, setStudents] = useState<Student[] | null>(null)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<DraftStudent | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const today = useMemo(() => moscowToday(), [])

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/students', { headers: adminHeaders() })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setStudents((await res.json()) as Student[])
      setError('')
    } catch {
      setError('Не удалось загрузить учеников. Обновите страницу.')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const expiringCount = useMemo(() => {
    if (!students) return 0
    return students.filter((s) => subscriptionStatus(s, today).state === 'expiring').length
  }, [students, today])

  async function saveDraft() {
    if (!draft) return
    setBusy(true)
    setNotice('')
    try {
      const res = await fetch('/api/students', {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({
          ...draft,
          parentName: draft.parentName || undefined,
          birthDate: draft.birthDate || undefined,
          healthNotes: draft.healthNotes || undefined,
          notes: draft.notes || undefined,
          subscriptions: draft.subscriptions.filter((sub) => sub.tariffName.trim()),
        }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(body?.error ?? `HTTP ${res.status}`)
      }
      setDraft(null)
      await load()
      setNotice('Ученик сохранён')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить')
    } finally {
      setBusy(false)
    }
  }

  async function removeStudent(student: Student) {
    if (!confirm(`Удалить ученика «${student.name}»?`)) return
    setBusy(true)
    try {
      const res = await fetch(`/api/students?id=${encodeURIComponent(student.id)}`, {
        method: 'DELETE',
        headers: adminHeaders(),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      await load()
    } catch {
      setError('Не удалось удалить ученика')
    } finally {
      setBusy(false)
    }
  }

  async function runReminders() {
    setBusy(true)
    setNotice('')
    try {
      const res = await fetch('/api/students?action=remind', {
        method: 'POST',
        headers: adminHeaders(),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const result = (await res.json()) as { due: number; sent: string; date: string }
      if (result.due === 0) {
        setNotice(`На ${formatDateRu(result.date)} истекающих абонементов нет`)
      } else if (result.sent === 'sent') {
        setNotice(`Напоминание отправлено в Telegram: ${result.due} уч.`)
      } else if (result.sent === 'skipped') {
        setNotice('Telegram не настроен (TELEGRAM_PROXY_*) — напоминание не отправлено')
      } else {
        setNotice('Не удалось отправить в Telegram — попробуйте позже')
      }
      await load()
    } catch {
      setNotice('Ошибка проверки напоминаний')
    } finally {
      setBusy(false)
    }
  }

  function updateDraft(patch: Partial<DraftStudent>) {
    setDraft((d) => (d ? { ...d, ...patch } : d))
  }

  function updateCurrentSubscription(patch: Partial<StudentSubscription>) {
    setDraft((d) => {
      if (!d) return d
      const list = [...d.subscriptions]
      let index = 0
      for (let i = 1; i < list.length; i++) {
        if (list[i].endDate >= list[index].endDate) index = i
      }
      list[index] = { ...list[index], ...patch, remindedAt: null }
      return { ...d, subscriptions: list }
    })
  }

  function addSubscription() {
    const start = moscowToday()
    setDraft((d) =>
      d
        ? {
            ...d,
            subscriptions: [
              ...d.subscriptions,
              {
                id: `sub-${Date.now()}`,
                tariffName: d.subscriptions[d.subscriptions.length - 1]?.tariffName ?? '',
                startDate: start,
                endDate: addDays(start, 30),
                remindedAt: null,
              },
            ],
          }
        : d,
    )
  }

  if (students === null && !error) {
    return <p className="text-sm text-min-muted">Загрузка учеников…</p>
  }

  const currentSub = draft ? currentSubscription({ ...(draft as unknown as Student) }) : null

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-bold text-min-text">Ученики</h2>
          {expiringCount > 0 && (
            <span className="rounded-full border border-min-accent bg-min-accent/20 px-3 py-1 text-xs font-semibold text-min-text">
              ⏳ Заканчиваются на этой неделе: {expiringCount}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={runReminders} disabled={busy}>
            Проверить напоминания
          </Button>
          <Button onClick={() => setDraft(emptyDraft())} disabled={busy}>
            + Ученик
          </Button>
        </div>
      </div>

      {notice && <p className="rounded-xl bg-white/10 p-3 text-sm text-min-accent">{notice}</p>}
      {error && <p className="rounded-xl bg-min-error/10 p-3 text-sm text-min-error">{error}</p>}

      {draft && (
        <div className="rounded-2xl border border-min-accent/50 bg-min-surface p-4">
          <h3 className="mb-3 text-lg font-semibold text-min-text">
            {draft.id ? 'Редактирование ученика' : 'Новый ученик'}
          </h3>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-min-muted">Имя *</span>
              <input
                className={inputClass}
                value={draft.name}
                onChange={(e) => updateDraft({ name: e.target.value })}
                placeholder="Иван Иванов"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-min-muted">Телефон *</span>
              <input
                className={inputClass}
                value={draft.phone}
                onChange={(e) => updateDraft({ phone: e.target.value })}
                placeholder="+7 (912) 345-67-89"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-min-muted">Кто</span>
              <select
                className={inputClass}
                value={draft.kind}
                onChange={(e) => updateDraft({ kind: e.target.value as 'child' | 'adult' })}
              >
                <option value="child">Ребёнок</option>
                <option value="adult">Взрослый</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-min-muted">Родитель / представитель</span>
              <input
                className={inputClass}
                value={draft.parentName}
                onChange={(e) => updateDraft({ parentName: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-min-muted">Дата рождения</span>
              <input
                type="date"
                className={inputClass}
                value={draft.birthDate}
                onChange={(e) => updateDraft({ birthDate: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm md:col-span-2">
              <span className="text-min-muted">Болезни / травмы / ограничения</span>
              <textarea
                className={inputClass}
                rows={2}
                value={draft.healthNotes}
                onChange={(e) => updateDraft({ healthNotes: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm md:col-span-2">
              <span className="text-min-muted">Заметки</span>
              <textarea
                className={inputClass}
                rows={2}
                value={draft.notes}
                onChange={(e) => updateDraft({ notes: e.target.value })}
              />
            </label>
          </div>

          <div className="mt-5 rounded-xl border border-min-border p-4">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="font-semibold text-min-text">Текущий абонемент</h4>
              <Button variant="ghost" onClick={addSubscription} disabled={busy}>
                + Новый абонемент
              </Button>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <label className="flex flex-col gap-1 text-sm md:col-span-3">
                <span className="text-min-muted">Тариф</span>
                <input
                  className={inputClass}
                  list="students-tariff-options"
                  value={currentSub?.tariffName ?? ''}
                  onChange={(e) => updateCurrentSubscription({ tariffName: e.target.value })}
                  placeholder="Абонемент на 8 занятий"
                />
                <datalist id="students-tariff-options">
                  {tariffs.map((t) => (
                    <option key={t.id} value={t.name} />
                  ))}
                </datalist>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-min-muted">Начало</span>
                <input
                  type="date"
                  className={inputClass}
                  value={currentSub?.startDate ?? ''}
                  onChange={(e) => {
                    const startDate = e.target.value
                    updateCurrentSubscription({
                      startDate,
                      endDate: startDate ? addDays(startDate, 30) : currentSub?.endDate ?? '',
                    })
                  }}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-min-muted">Окончание</span>
                <input
                  type="date"
                  className={inputClass}
                  value={currentSub?.endDate ?? ''}
                  onChange={(e) => updateCurrentSubscription({ endDate: e.target.value })}
                />
              </label>
            </div>
            {draft.subscriptions.length > 1 && (
              <p className="mt-2 text-xs text-min-muted">
                История: {draft.subscriptions.length - 1} прошлых абонементов
              </p>
            )}
          </div>

          <div className="mt-4 flex gap-2">
            <Button onClick={saveDraft} disabled={busy}>
              {busy ? 'Сохранение…' : 'Сохранить'}
            </Button>
            <Button variant="ghost" onClick={() => setDraft(null)} disabled={busy}>
              Отмена
            </Button>
          </div>
        </div>
      )}

      {students && students.length === 0 && !draft && (
        <p className="rounded-2xl border border-min-border p-6 text-center text-sm text-min-muted">
          Учеников пока нет. Нажмите «+ Ученик», чтобы добавить первого.
        </p>
      )}

      <div className="flex flex-col gap-3">
        {students?.map((student) => {
          const status = subscriptionStatus(student, today)
          const sub = status.subscription
          return (
            <div
              key={student.id}
              className={
                status.state === 'expiring'
                  ? 'rounded-2xl border-2 border-min-accent bg-min-accent/10 p-4 shadow-[0_0_24px_rgba(168,85,247,0.25)]'
                  : status.state === 'expired'
                    ? 'rounded-2xl border border-min-error/40 bg-min-error/5 p-4'
                    : 'rounded-2xl border border-min-border bg-white/[0.03] p-4'
              }
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold text-min-text">{student.name}</span>
                    <span className="rounded-full border border-min-border px-2 py-0.5 text-xs text-min-muted">
                      {student.kind === 'child' ? 'ребёнок' : 'взрослый'}
                    </span>
                    {student.healthNotes && (
                      <span className="rounded-full border border-amber-500/40 px-2 py-0.5 text-xs text-amber-300">
                        ⚠ ограничения
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-min-muted">
                    <a className="hover:text-min-accent" href={`tel:${student.phone.replace(/\D/g, '')}`}>
                      {student.phone}
                    </a>
                    {student.parentName ? ` · ${student.parentName}` : ''}
                    {student.birthDate ? ` · д.р. ${formatDateRu(student.birthDate)}` : ''}
                  </p>
                  {student.healthNotes && (
                    <p className="mt-1 text-xs text-amber-300/90">Здоровье: {student.healthNotes}</p>
                  )}
                  {student.notes && <p className="mt-1 text-xs text-min-muted">{student.notes}</p>}
                </div>
                <div className="flex flex-col items-end gap-2">
                  {status.state === 'expiring' && sub && (
                    <span className="rounded-full bg-min-accent px-3 py-1 text-xs font-bold text-min-bg">
                      ⏳ заканчивается{' '}
                      {status.daysLeft === 0 ? 'сегодня' : `через ${status.daysLeft} дн.`}
                      {sub.remindedAt ? ' · напомнили' : ''}
                    </span>
                  )}
                  {status.state === 'expired' && sub && (
                    <span className="rounded-full border border-min-error/60 px-3 py-1 text-xs font-semibold text-min-error">
                      истёк {formatDateRu(sub.endDate)}
                    </span>
                  )}
                  {status.state === 'active' && sub && (
                    <span className="text-xs text-min-muted">до {formatDateRu(sub.endDate)}</span>
                  )}
                  {status.state === 'none' && <span className="text-xs text-min-muted">нет абонемента</span>}
                </div>
              </div>
              {sub && (
                <p className="mt-2 text-sm text-min-muted">
                  {sub.tariffName} · {formatDateRu(sub.startDate)} — {formatDateRu(sub.endDate)}
                </p>
              )}
              <div className="mt-3 flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setDraft(toDraft(student))} disabled={busy}>
                  Изменить
                </Button>
                <Button variant="ghost" size="sm" onClick={() => removeStudent(student)} disabled={busy}>
                  Удалить
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
