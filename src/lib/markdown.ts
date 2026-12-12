import { escapeHtml } from './escapeHtml.js'

/**
 * Минимальный markdown-рендер для юридических документов (оферта, согласия).
 *
 * Поддерживает ровно то, что есть в файлах проекта: заголовки `#`–`###`,
 * абзацы, списки `-`/`•`, `**жирный**`, `_курсив_` и линии-разделители
 * из подчёркиваний. Всё остальное экранируется как обычный текст —
 * документы приходят из репозитория, но подставлять сырой HTML в страницу
 * мы не имеем права.
 */
export function renderMarkdown(source: string): string {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  let paragraph: string[] = []
  let list: string[] = []

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      out.push(`<p>${inline(paragraph.join(' '))}</p>`)
      paragraph = []
    }
  }

  const flushList = () => {
    if (list.length > 0) {
      out.push(`<ul>${list.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>`)
      list = []
    }
  }

  const flush = () => {
    flushParagraph()
    flushList()
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()

    if (line === '') {
      flush()
      continue
    }

    if (/^_{3,}$/.test(line)) {
      flush()
      out.push('<hr>')
      continue
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line)
    if (heading) {
      flush()
      const level = heading[1].length
      out.push(`<h${level}>${inline(heading[2].trim())}</h${level}>`)
      continue
    }

    const bullet = /^[-•]\s+(.*)$/.exec(line)
    if (bullet) {
      flushParagraph()
      list.push(bullet[1].trim())
      continue
    }

    // Юридические документы пишут пункты подряд, без пустых строк:
    // «1.1. …», «1.2. …». Каждый такой пункт — отдельный абзац, иначе
    // вся оферта слипается в одну простыню.
    if (CLAUSE.test(line)) flushParagraph()

    flushList()
    paragraph.push(line)
  }

  flush()
  return out.join('')
}

function inline(text: string): string {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    // Курсив только для одиночных подчёркиваний: `«___»` и подписные
    // линии из документа не должны превращаться в теги.
    .replace(/(?<![\w_])_(?!_)([^_]+?)_(?![\w_])/g, '<em>$1</em>')
}

/** Номер пункта договора: `1.`, `1.1.`, `2.10.` — начало нового абзаца. */
const CLAUSE = /^\d+(\.\d+)*\.\s/
