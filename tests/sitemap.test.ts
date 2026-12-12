import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('sitemap', () => {
  const xml = readFileSync(resolve(process.cwd(), 'public/sitemap.xml'), 'utf8')

  it('lists payment and offer pages', () => {
    expect(xml).toContain('<loc>https://planetaup.ru/payment</loc>')
    expect(xml).toContain('<loc>https://planetaup.ru/oferta</loc>')
    expect(xml).toContain('<loc>https://planetaup.ru/soglasie</loc>')
  })
})
