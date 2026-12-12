import { describe, it, expect, vi } from 'vitest'

interface MockResponse {
  headers: Record<string, string>
  statusCode: number
  body: string
  setHeader(key: string, value: string): void
  status(code: number): MockResponse
  send(body: string): MockResponse
  json(body: unknown): MockResponse
}

function makeResponse(): MockResponse {
  return {
    headers: {},
    statusCode: 0,
    body: '',
    setHeader(key: string, value: string) {
      this.headers[key.toLowerCase()] = value
    },
    status(code: number) {
      this.statusCode = code
      return this
    },
    send(body: string) {
      this.body = body
      return this
    },
    json(body: unknown) {
      this.body = JSON.stringify(body)
      return this
    },
  }
}

describe('vercel page functions', () => {
  it('serves payment html with cache header', async () => {
    vi.resetModules()
    vi.doMock('../src/lib/pagesCache', () => ({
      createPaymentHtml: () => async () => '<!doctype html><html lang="ru">pay</html>',
      createOfferHtml: () => async () => '<!doctype html><html lang="ru">offer</html>',
    }))
    const { default: handler } = await import('../api/payment')
    const response = makeResponse()
    await handler({ method: 'GET', headers: {} } as never, response as never)

    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toContain('text/html')
    expect(response.headers['cache-control']).toContain('max-age=60')
    expect(response.body).toContain('pay')
  })

  it('rejects non-GET requests', async () => {
    vi.resetModules()
    vi.doMock('../src/lib/pagesCache', () => ({
      createPaymentHtml: () => async () => '<html></html>',
      createOfferHtml: () => async () => '<html></html>',
    }))
    const { default: handler } = await import('../api/payment')
    const response = makeResponse()
    await handler({ method: 'POST', headers: {} } as never, response as never)

    expect(response.statusCode).toBe(405)
  })

  it('answers HEAD so monitors and curl -I work', async () => {
    vi.resetModules()
    vi.doMock('../src/lib/pagesCache', () => ({
      createPaymentHtml: () => async () => '<!doctype html><html lang="ru">pay</html>',
      createOfferHtml: () => async () => '<html>offer</html>',
    }))
    const { default: handler } = await import('../api/payment')
    const response = makeResponse()
    await handler({ method: 'HEAD', headers: {} } as never, response as never)

    expect(response.statusCode).toBe(200)
    expect(response.headers['cache-control']).toContain('max-age=60')
  })

  it('serves offer html', async () => {
    vi.resetModules()
    vi.doMock('../src/lib/pagesCache', () => ({
      createPaymentHtml: () => async () => '<html>pay</html>',
      createOfferHtml: () => async () => '<!doctype html><html lang="ru">offer</html>',
    }))
    const { default: handler } = await import('../api/oferta')
    const response = makeResponse()
    await handler({ method: 'GET', headers: {} } as never, response as never)

    expect(response.statusCode).toBe(200)
    expect(response.body).toContain('offer')
  })
})
