import type { CmsData, Subscription } from '../types/cms.js'

/**
 * Тарифы, которые продаются онлайн на /payment.
 *
 * Список — единственное место, где решается «что можно купить на сайте».
 * Добавить тариф в онлайн-продажу = добавить его id сюда (и `amountRub`
 * в CMS на этапе 2). Пробное, разовое, индивидуальное и сплит остаются
 * заявкой.
 */
export const ONLINE_SUBSCRIPTION_IDS: readonly string[] = ['month-4', 'month-8', 'month-12']

export function onlineSubscriptions(content: CmsData | null | undefined): Subscription[] {
  if (!content?.subscriptions) return []
  return content.subscriptions
    .filter((sub) => ONLINE_SUBSCRIPTION_IDS.includes(sub.id))
    .sort((a, b) => a.sortOrder - b.sortOrder)
}
