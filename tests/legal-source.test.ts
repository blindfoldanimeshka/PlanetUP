import { describe, it, expect } from 'vitest'
import { pickLegalText } from '../src/lib/legalSource'
import { cmsDataSchema } from '../src/lib/cmsSchema'
import { siteContent } from '../src/data/content'

describe('pickLegalText', () => {
  it('prefers the text edited in the admin panel', () => {
    expect(pickLegalText('# Текст из админки', '# Текст из файла')).toBe('# Текст из админки')
  })

  it('falls back to the repository file when the CMS field is empty', () => {
    expect(pickLegalText(undefined, '# Файл')).toBe('# Файл')
    expect(pickLegalText(null, '# Файл')).toBe('# Файл')
    expect(pickLegalText('   \n\t ', '# Файл')).toBe('# Файл')
  })

  it('returns null when neither source has text', () => {
    expect(pickLegalText(undefined, null)).toBeNull()
  })
})

describe('cms schema with legal documents', () => {
  it('accepts edited legal documents', () => {
    const parsed = cmsDataSchema.safeParse({
      ...siteContent,
      legal: { offerMarkdown: '# Оферта', consentMarkdown: '# Согласие' },
    })
    expect(parsed.success).toBe(true)
  })

  it('accepts content without legal documents (older data)', () => {
    expect(cmsDataSchema.safeParse(siteContent).success).toBe(true)
  })

  it('rejects a non-string legal document', () => {
    const parsed = cmsDataSchema.safeParse({
      ...siteContent,
      legal: { offerMarkdown: 42 },
    })
    expect(parsed.success).toBe(false)
  })
})
