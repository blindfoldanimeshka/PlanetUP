import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AdminToastContext,
  ERROR_DURATION_MS,
  SUCCESS_DURATION_MS,
  type ToastApi,
  type ToastKind,
  type ToastOptions,
} from './toastContext'

/**
 * Zero-dependency admin toaster.
 *
 * Errors in the admin panel must be unmissable: tiny inline messages read as
 * "nothing happened" (client report 2026-08-23). This stack renders top-right
 * with role="alert", auto-dismisses, and supports manual close. Deliberately
 * hand-rolled on React primitives — no third-party toast API to track.
 */

interface ToastItem {
  id: number
  kind: ToastKind
  message: string
  durationMs: number
}

const KIND_STYLES: Record<ToastKind, string> = {
  error: 'border-min-error/50 bg-min-surface',
  success: 'border-min-accent/60 bg-min-surface',
}

const KIND_DOT: Record<ToastKind, string> = {
  error: 'bg-min-error',
  success: 'bg-min-accent',
}

export function AdminToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id))
  }, [])

  const push = useCallback(
    (kind: ToastKind, message: string, options?: ToastOptions) => {
      const id = nextId.current++
      const durationMs =
        options?.durationMs ?? (kind === 'error' ? ERROR_DURATION_MS : SUCCESS_DURATION_MS)
      setToasts((current) => [...current, { id, kind, message, durationMs }])
      if (Number.isFinite(durationMs)) {
        window.setTimeout(() => dismiss(id), durationMs)
      }
    },
    [dismiss],
  )

  const api = useMemo<ToastApi>(
    () => ({
      error: (message, options) => push('error', message, options),
      success: (message, options) => push('success', message, options),
    }),
    [push],
  )

  return (
    <AdminToastContext.Provider value={api}>
      {children}
      {/* Event log surface — fixed so it survives scroll/tab switches inside the panel. */}
      <div
        aria-live="polite"
        className="fixed right-4 top-4 z-[100] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="alert"
            data-kind={t.kind}
            className={`flex items-start gap-2 rounded-lg border p-3 shadow-lg backdrop-blur-md ${KIND_STYLES[t.kind]}`}
          >
            <span className={`mt-1 size-2 shrink-0 rounded-full ${KIND_DOT[t.kind]}`} aria-hidden="true" />
            <p className="flex-1 text-sm leading-snug text-min-text">{t.message}</p>
            <button
              type="button"
              aria-label="Закрыть уведомление"
              onClick={() => dismiss(t.id)}
              className="shrink-0 rounded px-1 text-min-muted transition-colors hover:text-min-text"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </AdminToastContext.Provider>
  )
}
