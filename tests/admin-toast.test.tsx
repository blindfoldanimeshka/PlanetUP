import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { AdminToastProvider } from '../src/components/admin/toast.js'
import { useAdminToasts } from '../src/components/admin/toastContext.js'

/**
 * Admin errors must surface through a toaster (client request 2026-08-23):
 * silent/tiny inline messages read as "nothing happened". The toaster is the
 * single event surface for save/upload/session failures.
 */

function Trigger() {
  const { error, success } = useAdminToasts()
  return (
    <div>
      <button type="button" onClick={() => error('Ошибка сохранения: HTTP 413')}>
        fire-error
      </button>
      <button type="button" onClick={() => success('Сохранено ✓')}>
        fire-success
      </button>
      <button
        type="button"
        onClick={() =>
          error('Долгая ошибка', { durationMs: 60_000 })
        }
      >
        fire-persistent-error
      </button>
    </div>
  )
}

function mount() {
  return render(
    <AdminToastProvider>
      <Trigger />
      {/* The stack itself is rendered by the provider. */}
    </AdminToastProvider>,
  )
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('AdminToaster', () => {
  it('shows an error toast with role=alert when error() fires', () => {
    mount()
    act(() => {
      screen.getByText('fire-error').click()
    })
    const alert = screen.getByRole('alert')
    expect(alert).toBeInTheDocument()
    expect(alert).toHaveTextContent('Ошибка сохранения: HTTP 413')
  })

  it('auto-dismisses a toast after its duration', async () => {
    mount()
    act(() => {
      screen.getByText('fire-error').click()
    })
    expect(screen.getByRole('alert')).toBeInTheDocument()

    // Default error duration is finite (10s) — advance past it.
    act(() => {
      vi.advanceTimersByTime(11_000)
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps a toast with explicit long duration within the window', () => {
    mount()
    act(() => {
      screen.getByText('fire-persistent-error').click()
    })
    act(() => {
      vi.advanceTimersByTime(11_000)
    })
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('dismisses via the close button', () => {
    mount()
    act(() => {
      screen.getByText('fire-error').click()
    })
    expect(screen.getByRole('alert')).toBeInTheDocument()
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /закрыть уведомление/i }))
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('stacks multiple toasts and styles success differently', () => {
    mount()
    act(() => {
      screen.getByText('fire-error').click()
      screen.getByText('fire-success').click()
    })
    const alerts = screen.getAllByRole('alert')
    expect(alerts).toHaveLength(2)
    expect(alerts[1]).toHaveTextContent('Сохранено ✓')
    expect(alerts[1].dataset.kind).toBe('success')
  })
})
