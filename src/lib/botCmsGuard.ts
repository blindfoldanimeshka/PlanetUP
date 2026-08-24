/**
 * Security guard for CMS field edits via the Telegram admin bot.
 *
 * Provides:
 * - EDIT_FIELD_ALLOWLIST: whitelist of allowed field names per section
 * - isAllowedEditField: validates (section, field) pairs
 * - sanitizeCmsText: strips C0/C1 control characters and enforces a max length
 */

import { MAX_TEXT_LENGTH, stripControlChars } from './validation.js'

/**
 * Allowed field names per CMS section.
 * Mirrors the field names used in bot.ts `startEdit` and `handleStatefulInput`.
 */
export const EDIT_FIELD_ALLOWLIST: Record<string, ReadonlyArray<string>> = {
  schedule: ['name', 'category', 'level', 'description'],
  subscriptions: ['name', 'price', 'description', 'conditions'],
  team: ['name', 'specialization', 'bio'],
  life: ['title', 'date', 'text'],
  reviews: ['name', 'text'],
  contacts: ['phone', 'address', 'email', 'vk', 'telegram', 'whatsapp'],
}

/**
 * Returns `true` if `field` is in the allowlist for the given `section`.
 * Rejects unknown sections, empty strings, and dangerous names (__proto__, constructor, etc.).
 */
export function isAllowedEditField(section: string, field: string): boolean {
  if (!section || !field) return false
  const allowed = EDIT_FIELD_ALLOWLIST[section]
  if (!allowed) return false
  return allowed.includes(field)
}

/**
 * Sanitize a CMS text value from raw Telegram input:
 * control characters stripped, trimmed, capped at validation.MAX_TEXT_LENGTH.
 */
export function sanitizeCmsText(text: string): string {
  return stripControlChars(text).slice(0, MAX_TEXT_LENGTH)
}
