import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import type { LegalTexts } from '@/types/cms'

interface LegalEditorProps {
  legal: LegalTexts
  onChange: (next: LegalTexts) => void
}

const HINT =
  'Markdown: # заголовок, ## раздел, - список, **жирный**. Пункты вида «1.1.» становятся отдельными абзацами.'

/**
 * Редактор юридических документов (`/oferta`, `/soglasie`).
 *
 * Текст хранится в CMS: правка попадает на сайт без деплоя, в пределах
 * минуты кэша. Если поле пустое — страница берёт текст из файла
 * в репозитории (`OFERTA.md`, `PERSONAL DATA.md`), поэтому «стереть
 * оферту» одним движением здесь нельзя.
 */
export function LegalEditor({ legal, onChange }: LegalEditorProps) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle')

  async function pullFromServer() {
    setStatus('loading')
    try {
      const res = await fetch('/api/legal', { headers: { accept: 'application/json' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as LegalTexts
      onChange({ ...legal, ...data })
      setStatus('loaded')
    } catch {
      setStatus('error')
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-xl border border-min-border bg-min-surface p-4">
        <p className="text-sm text-min-text">
          Правки сохраняются кнопкой «Сохранить» вверху панели и появляются на сайте
          в течение минуты.
        </p>
        <p className="mt-1 text-xs text-min-muted">{HINT}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={pullFromServer} disabled={status === 'loading'}>
            {status === 'loading' ? 'Загрузка…' : 'Загрузить текущий текст'}
          </Button>
          {status === 'loaded' && (
            <span className="text-xs text-min-accent">
              Текст загружен — правьте и сохраняйте.
            </span>
          )}
          {status === 'error' && (
            <span className="text-xs text-min-error">
              Не удалось загрузить текст. Обновите страницу и попробуйте снова.
            </span>
          )}
        </div>
      </div>

      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold text-min-text">Публичная оферта</span>
        <textarea
          value={legal.offerMarkdown ?? ''}
          onChange={(e) => onChange({ ...legal, offerMarkdown: e.target.value })}
          rows={24}
          spellCheck={false}
          placeholder="Пусто — на сайте показывается текст из OFERTA.md"
          className="w-full rounded-xl border border-min-border bg-min-bg p-3 font-mono text-xs leading-relaxed text-min-text"
        />
      </label>

      <label className="flex flex-col gap-2">
        <span className="text-sm font-semibold text-min-text">
          Согласие на обработку персональных данных
        </span>
        <textarea
          value={legal.consentMarkdown ?? ''}
          onChange={(e) => onChange({ ...legal, consentMarkdown: e.target.value })}
          rows={18}
          spellCheck={false}
          placeholder="Пусто — на сайте показывается текст из PERSONAL DATA.md"
          className="w-full rounded-xl border border-min-border bg-min-bg p-3 font-mono text-xs leading-relaxed text-min-text"
        />
      </label>
    </div>
  )
}
