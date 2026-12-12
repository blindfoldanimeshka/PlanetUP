/**
 * Юридические документы можно править из админки: текст из CMS имеет
 * приоритет, файл в репозитории — fallback. Пустая или пробельная строка
 * считается «не задано», иначе случайно очищенное поле стёрло бы оферту
 * с сайта.
 */
export function pickLegalText(
  cmsMarkdown: string | null | undefined,
  fileMarkdown: string | null,
): string | null {
  if (typeof cmsMarkdown === 'string' && cmsMarkdown.trim().length > 0) {
    return cmsMarkdown
  }
  return fileMarkdown
}
