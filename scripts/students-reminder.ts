/**
 * Разовая/крон-проверка напоминаний об окончании абонементов.
 *
 * На проде то же самое делает встроенный планировщик в `server/server.ts`
 * (раз в час проверяет, наступил ли новый день по Москве). Скрипт нужен для
 * ручного запуска и как вариант cron-задачи:
 *
 *   npm run remind:students
 */
import { runStudentReminders } from '../src/lib/studentsReminder.js'

const result = await runStudentReminders()
console.log(JSON.stringify(result, null, 2))
