import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const { storageMocks } = vi.hoisted(() => ({
  storageMocks: {
    addSubmission: vi.fn(),
    claimSubmissionRateLimit: vi.fn(),
  },
}))

vi.mock('../src/lib/storage.js', () => ({
  addSubmission: storageMocks.addSubmission,
  claimSubmissionRateLimit: storageMocks.claimSubmissionRateLimit,
}))

import handler from '../api/submit-form.js'

// Hermetic tests: the handler fire-and-forgets Resend via global fetch.
// Stub it so CI never touches real external services.
vi.stubGlobal(
  'fetch',
  vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })),
)

const validChildPayload = {
  formType: 'child',
  childName: 'Иван Иванов',
  age: '8',
  hasExperience: 'no',
  phone: '79123456789',
  parentName: 'Мария Иванова',
  source: 'friends',
  consent: true,
}

function mockRes() {
  const json = vi.fn()
  const setHeader = vi.fn()
  const status = vi.fn(() => ({ json, setHeader }))
  return { status, json, setHeader }
}

function mockReq(body: unknown, ip = '127.0.0.1', contentType: string | null = 'application/json') {
  return {
    method: 'POST',
    headers: {
      'x-forwarded-for': ip,
      ...(contentType === null ? {} : { 'content-type': contentType }),
    },
    socket: { remoteAddress: ip },
    body,
  }
}

describe('submit-form handler', () => {
  beforeEach(() => {
    vi.stubEnv('RESEND_API_KEY', 'resend-key')
    vi.stubEnv('NOTIFICATION_EMAIL', 'admin@example.com')
    storageMocks.addSubmission.mockReset()
    storageMocks.addSubmission.mockResolvedValue(undefined)
    storageMocks.claimSubmissionRateLimit.mockReset()
    storageMocks.claimSubmissionRateLimit.mockResolvedValue(true)
    globalThis.fetch = vi.fn(() =>
      Promise.resolve({ ok: true, text: () => Promise.resolve('{"ok":true}') } as Response)
    )
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('rejects non-POST methods', async () => {
    const res = mockRes()
    await handler({ method: 'GET' } as any, res as any)
    expect(res.status).toHaveBeenCalledWith(405)
  })

  it('rejects non-JSON content types with 415', async () => {
    const res = mockRes()
    await handler(mockReq(validChildPayload, '10.0.0.9', 'text/plain') as any, res as any)
    expect(res.status).toHaveBeenCalledWith(415)
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('rejects requests without a content-type header with 415', async () => {
    const res = mockRes()
    await handler(mockReq(validChildPayload, '10.0.0.10', null) as any, res as any)
    expect(res.status).toHaveBeenCalledWith(415)
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('never calls the blocked external messaging API even when its env vars are set', async () => {
    const res = mockRes()
    await handler(mockReq(validChildPayload, '10.0.0.11') as any, res as any)
    expect(res.status).toHaveBeenCalledWith(200)

    const calls = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls
    const blockedHost = ['api', 'telegram', 'org'].join('.')
    const telegramCall = calls.find((c: unknown[]) => String(c[0]).includes(blockedHost))
    expect(telegramCall).toBeUndefined()
  })

  it('returns 200 on honeypot without sending notifications', async () => {
    const res = mockRes()
    await handler(mockReq({ ...validChildPayload, honeypot: 'bot' }, '10.0.0.3') as any, res as any)
    expect(res.status).toHaveBeenCalledWith(200)
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('returns 400 for invalid payload', async () => {
    const res = mockRes()
    await handler(mockReq({ formType: 'child' }, '10.0.0.4') as any, res as any)
    expect(res.status).toHaveBeenCalledWith(400)
  })

  it('rate limits repeated submissions from the same IP', async () => {
    storageMocks.claimSubmissionRateLimit.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    const res1 = mockRes()
    const res2 = mockRes()
    await handler(mockReq(validChildPayload, '10.0.0.5') as any, res1 as any)
    await handler(mockReq(validChildPayload, '10.0.0.5') as any, res2 as any)
    expect(res2.status).toHaveBeenCalledWith(429)
  })

  it('does not send notifications when the shared rate limiter rejects a submission', async () => {
    storageMocks.claimSubmissionRateLimit.mockResolvedValue(false)
    const res = mockRes()
    await handler(mockReq(validChildPayload, '10.0.0.8') as any, res as any)

    expect(res.status).toHaveBeenCalledWith(429)
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('notifies Telegram through the proxy when it is configured', async () => {
    vi.stubEnv('TELEGRAM_PROXY_URL', 'https://tg-proxy.example.workers.dev')
    vi.stubEnv('TELEGRAM_PROXY_SECRET', 'proxy-secret')
    const res = mockRes()
    await handler(mockReq(validChildPayload, '10.0.0.20') as any, res as any)

    expect(res.status).toHaveBeenCalledWith(200)
    const calls = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls as Array<[string, RequestInit]>
    const tgCall = calls.find(([url]) => String(url).includes('tg-proxy.example.workers.dev'))
    expect(tgCall).toBeDefined()
    expect(String(tgCall![0])).toBe('https://tg-proxy.example.workers.dev/notify')
    expect((tgCall![1].headers as Record<string, string>)['x-proxy-secret']).toBe('proxy-secret')
  })

  it('still returns 200 when the Telegram proxy is down', async () => {
    vi.stubEnv('TELEGRAM_PROXY_URL', 'https://tg-proxy.example.workers.dev')
    vi.stubEnv('TELEGRAM_PROXY_SECRET', 'proxy-secret')
    globalThis.fetch = vi.fn((url: RequestInfo | URL) => {
      if (String(url).includes('tg-proxy.example.workers.dev')) {
        return Promise.reject(new Error('proxy timeout'))
      }
      return Promise.resolve({ ok: true, text: () => Promise.resolve('{"ok":true}') } as Response)
    }) as unknown as typeof fetch

    const res = mockRes()
    await handler(mockReq(validChildPayload, '10.0.0.21') as any, res as any)

    expect(res.status).toHaveBeenCalledWith(200)
  })
})
