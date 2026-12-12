import { renderLegalPage, type LegalPageOptions } from './legalPage.js'

const CONFIG = {
  title: 'Согласие на обработку персональных данных — Планета UP',
  description:
    'Согласие на обработку персональных данных ИП Даничек А. А. в соответствии с Федеральным законом № 152-ФЗ.',
  canonicalPath: '/soglasie',
  heading: 'Согласие на обработку персональных данных',
}

/**
 * Страница `/soglasie`: текст согласия на обработку ПДн из `PERSONAL DATA.md`.
 * Банк требует, чтобы согласие было доступно с сайта, а не только в бумажном виде.
 */
export function renderConsentPage(markdown: string | null, options: LegalPageOptions = {}): string {
  return renderLegalPage(CONFIG, markdown, options)
}
