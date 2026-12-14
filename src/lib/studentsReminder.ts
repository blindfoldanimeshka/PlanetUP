import { getStudents, markSubscriptionReminded } from './storage.js'
import { formatReminderMessage, moscowToday, reminderCandidates } from './students.js'
import { sendTelegramText, type TelegramResult } from './telegram.js'

export interface ReminderRunResult {
  date: string
  due: number
  sent: TelegramResult | 'none'
  studentNames: string[]
}

/**
 * Ежедневная проверка: у кого абонемент заканчивается в ближайшие 7 дней
 * и кому ещё не напоминали. Отправляет ОДИН дайджест заказчице в Telegram
 * и помечает затронутые абонементы как напомненные.
 *
 * Если Telegram недоступен — пометки не ставим: завтра попытка повторится.
 * Ученикам напрямую ничего не уходит.
 */
export async function runStudentReminders(options: { now?: Date } = {}): Promise<ReminderRunResult> {
  const now = options.now ?? new Date()
  const today = moscowToday(now)
  const students = await getStudents()
  const due = reminderCandidates(students, today)

  if (due.length === 0) {
    return { date: today, due: 0, sent: 'none', studentNames: [] }
  }

  const sent = await sendTelegramText(formatReminderMessage(due), process.env, { timeoutMs: 30_000 })
  if (sent === 'sent') {
    const stamp = now.toISOString()
    for (const item of due) {
      await markSubscriptionReminded(item.student.id, item.subscription.id, stamp)
    }
  }

  return {
    date: today,
    due: due.length,
    sent,
    studentNames: due.map((item) => item.student.name),
  }
}
