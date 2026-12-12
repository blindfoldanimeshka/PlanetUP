import type { CmsData } from '../types/cms.js'
import { escapeHtml } from './escapeHtml.js'
import { onlineSubscriptions } from './paymentCatalog.js'
import { renderPageShell } from './pageShell.js'
import {
  PAYMENT_METHODS,
  PENDING_NOTE,
  PRIVACY_URL,
  OFFER_URL,
  CONSENT_URL,
  REFUND_TERMS,
  REQUISITES,
  SERVICE_DELIVERY,
} from '../data/paymentLegal.js'

const FALLBACK_PHONE = '+7 (962) 908-05-54'

/**
 * CMS — редактируемые человеком данные: любое поле может оказаться пустым,
 * числом или отсутствовать. Один битый тариф не имеет права уронить
 * банковскую страницу, поэтому всё приводим к строке и экранируем.
 */
function text(value: unknown): string {
  if (typeof value === 'string') return escapeHtml(value)
  if (typeof value === 'number' && Number.isFinite(value)) return escapeHtml(String(value))
  return ''
}

export interface PaymentPageOptions {
  now?: Date
}

/**
 * Страница `/payment`: витрина тарифов для модерации банка и будущей оплаты.
 * Чистая функция — от данных CMS к готовому HTML, без побочных эффектов.
 */
export function renderPaymentPage(content: CmsData | null, options: PaymentPageOptions = {}): string {
  const tariffs = onlineSubscriptions(content)
  const phone = content?.settings?.phone?.trim() || FALLBACK_PHONE

  const body = [
    renderHero(),
    renderPrices(tariffs, phone),
    renderList('Как оплатить', PAYMENT_METHODS, 'payment-methods'),
    renderList('Как получить услугу', SERVICE_DELIVERY, 'service-delivery'),
    renderList('Возврат', REFUND_TERMS, 'refund'),
    renderDocs(),
    renderRequisites(),
  ].join('\n')

  return renderPageShell({
    title: 'Оплата занятий — Планета UP',
    description:
      'Абонементы студии «Планета UP»: цены, условия оплаты картой и через СБП, порядок возврата и реквизиты ИП.',
    canonicalPath: '/payment',
    now: options.now,
    phone,
    email: REQUISITES.find((item) => item.label === 'E-mail')?.value,
    body,
  })
}

function renderHero(): string {
  return `<section class="hero">
  <h1 class="page-title">Оплата занятий</h1>
  <div class="accent-line" aria-hidden="true"></div>
  <p class="lead">Абонементы студии «Планета UP». Оплата картой или через СБП на защищённой странице банка.</p>
</section>`
}

function renderPrices(tariffs: ReturnType<typeof onlineSubscriptions>, phone: string): string {
  const rows = tariffs.length
    ? tariffs
        .map(
          (tariff) => `<tr>
        <td class="tariff-name" data-label="Тариф">${text(tariff.name)}</td>
        <td data-label="Что входит">${text(tariff.description)}</td>
        <td class="tariff-conditions" data-label="Условия">${text(tariff.conditions)}</td>
        <td class="tariff-price" data-label="Цена">${text(tariff.price)}</td>
      </tr>`,
        )
        .join('\n      ')
    : ''

  const table = tariffs.length
    ? `<div class="table-wrap">
    <table>
      <caption>Тарифы абонементов</caption>
      <thead>
        <tr><th scope="col">Тариф</th><th scope="col">Что входит</th><th scope="col">Условия</th><th scope="col">Цена</th></tr>
      </thead>
      <tbody>
      ${rows}
      </tbody>
    </table>
  </div>`
    : `<p class="note">Уточняйте по телефону: <a href="tel:+79629080554">${text(phone)}</a></p>`

  return `<section class="block" id="prices">
  <h2 class="section-title">Услуги и цены</h2>
  ${table}
  <p class="note note-accent">${escapeHtml(PENDING_NOTE)}</p>
</section>`
}

function renderList(title: string, items: readonly string[], id: string): string {
  const list = items.map((item) => `<li>${escapeHtml(item)}</li>`).join('\n    ')
  return `<section class="block" id="${id}">
  <h2 class="section-title">${escapeHtml(title)}</h2>
  <ul class="list">
    ${list}
  </ul>
</section>`
}

function renderDocs(): string {
  return `<section class="block" id="documents">
  <h2 class="section-title">Документы</h2>
  <div class="docs">
    <a class="doc-card" href="${OFFER_URL}">Публичная оферта<span>Условия оказания услуг и порядок расчётов</span></a>
    <a class="doc-card" href="${PRIVACY_URL}">Политика конфиденциальности<span>Обработка персональных данных (152-ФЗ)</span></a>
    <a class="doc-card" href="${CONSENT_URL}">Согласие на обработку ПДн<span>Текст согласия, которое даёт заказчик</span></a>
  </div>
</section>`
}

function renderRequisites(): string {
  const items = REQUISITES.map(
    (item) => `<div><dt>${escapeHtml(item.label)}</dt><dd>${escapeHtml(item.value)}</dd></div>`,
  ).join('\n    ')

  return `<section class="block" id="requisites">
  <h2 class="section-title">Реквизиты</h2>
  <dl class="requisites">
    ${items}
  </dl>
</section>`
}
