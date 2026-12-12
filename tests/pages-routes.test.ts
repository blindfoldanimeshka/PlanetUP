import { describe, it, expect, vi } from 'vitest'
import express from 'express'
import type { AddressInfo } from 'node:net'

interface CallResult {
  status: number
  contentType: string
  cacheControl: string
  body: string
}

async function callRouter(router: express.Router, path: string): Promise<CallResult> {
  const app = express()
  app.use(router)
  const server = app.listen(0, '127.0.0.1')
  await new Promise<void>((resolve) => server.once('listening', () => resolve()))
  const port = (server.address() as AddressInfo).port

  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`)
    return {
      status: res.status,
      contentType: res.headers.get('content-type') ?? '',
      cacheControl: res.headers.get('cache-control') ?? '',
      body: await res.text(),
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
}

describe('pages router', () => {
  it('serves /payment as cached html', async () => {
    vi.resetModules()
    vi.doMock('../src/lib/pagesCache', () => ({
      createPaymentHtml: () => async () => '<!doctype html><html lang="ru"><body>payment page</body></html>',
      createOfferHtml: () => async () => '<!doctype html><html lang="ru"><body>offer page</body></html>',
      createConsentHtml: () => async () => '<!doctype html><html lang="ru"><body>consent page</body></html>',
    }))
    const { createPagesRouter } = await import('../server/pagesRouter')
    const result = await callRouter(createPagesRouter(), '/payment')

    expect(result.status).toBe(200)
    expect(result.contentType).toContain('text/html')
    expect(result.cacheControl).toContain('max-age=60')
    expect(result.body).toContain('payment page')
  })

  it('serves /oferta as cached html', async () => {
    vi.resetModules()
    vi.doMock('../src/lib/pagesCache', () => ({
      createPaymentHtml: () => async () => '<!doctype html><html lang="ru"><body>payment page</body></html>',
      createOfferHtml: () => async () => '<!doctype html><html lang="ru"><body>offer page</body></html>',
      createConsentHtml: () => async () => '<!doctype html><html lang="ru"><body>consent page</body></html>',
    }))
    const { createPagesRouter } = await import('../server/pagesRouter')
    const result = await callRouter(createPagesRouter(), '/oferta')

    expect(result.status).toBe(200)
    expect(result.body).toContain('offer page')
  })

  it('answers 500 with a readable page when rendering throws', async () => {
    vi.resetModules()
    vi.doMock('../src/lib/pagesCache', () => ({
      createPaymentHtml: () => async () => {
        throw new Error('boom')
      },
      createOfferHtml: () => async () => {
        throw new Error('boom')
      },
      createConsentHtml: () => async () => {
        throw new Error('boom')
      },
    }))
    const { createPagesRouter } = await import('../server/pagesRouter')
    const result = await callRouter(createPagesRouter(), '/payment')

    expect(result.status).toBe(500)
    expect(result.body).toContain('временно недоступна')
  })
  it('serves /soglasie as cached html', async () => {
    vi.resetModules()
    vi.doMock('../src/lib/pagesCache', () => ({
      createPaymentHtml: () => async () => '<html>pay</html>',
      createOfferHtml: () => async () => '<html>offer</html>',
      createConsentHtml: () => async () => '<!doctype html><html lang="ru"><body>consent page</body></html>',
    }))
    const { createPagesRouter } = await import('../server/pagesRouter')
    const result = await callRouter(createPagesRouter(), '/soglasie')

    expect(result.status).toBe(200)
    expect(result.body).toContain('consent page')
  })
})
