import { createContext, useContext } from 'react'

/**
 * Toast contract shared between the provider (toast.tsx) and consumers.
 * Kept in its own module so the provider file stays component-only
 * (react fast-refresh / only-export-components).
 */

export type ToastKind = 'error' | 'success'

export interface ToastOptions {
  /** Override auto-dismiss delay (ms). */
  durationMs?: number
}

export interface ToastApi {
  error: (message: string, options?: ToastOptions) => void
  success: (message: string, options?: ToastOptions) => void
}

export const ERROR_DURATION_MS = 10_000
export const SUCCESS_DURATION_MS = 5_000

export const AdminToastContext = createContext<ToastApi | null>(null)

export function useAdminToasts(): ToastApi {
  const ctx = useContext(AdminToastContext)
  if (!ctx) {
    throw new Error('useAdminToasts must be used within <AdminToastProvider>')
  }
  return ctx
}
