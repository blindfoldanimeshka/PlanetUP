import { renderLegalPage, type LegalPageOptions } from './legalPage.js'

const CONFIG = {
  title: 'Публичная оферта — Планета UP',
  description:
    'Публичная оферта ИП Даничек А. А. на оказание физкультурно-оздоровительных услуг студии «Планета UP».',
  canonicalPath: '/oferta',
  heading: 'Публичная оферта',
}

/**
 * Страница `/oferta`: публичная оферта из `OFERTA.md`.
 * Банк проверяет, что оферта доступна с сайта, поэтому документ живёт
 * отдельным адресом, а не только файлом в репозитории.
 */
export function renderOfferPage(markdown: string | null, options: LegalPageOptions = {}): string {
  return renderLegalPage(CONFIG, markdown, options)
}
