export interface StudentSubscription {
  id: string
  tariffName: string
  /** YYYY-MM-DD (Europe/Moscow date) */
  startDate: string
  /** YYYY-MM-DD */
  endDate: string
  /** ISO timestamp of the last "expiring" Telegram reminder, null/undefined = not reminded */
  remindedAt?: string | null
}

export type StudentKind = 'child' | 'adult'

export interface Student {
  id: string
  name: string
  phone: string
  kind: StudentKind
  parentName?: string
  /** YYYY-MM-DD, optional */
  birthDate?: string
  /** Болезни / травмы / ограничения по здоровью */
  healthNotes?: string
  notes?: string
  subscriptions: StudentSubscription[]
  createdAt: string
  updatedAt: string
}
