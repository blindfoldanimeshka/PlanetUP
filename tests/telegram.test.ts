import { describe, it, expect, vi, afterEach } from 'vitest'
import { formatTelegramNotification, notifyTelegram } from '../src/lib/telegram'

const childBooking = {
  formType: 'child',
  childName: 'Иван <Иванов>',
  age: '8',
  hasExperience: 'yes',
  experienceDetails: 'Секция гимнастики',
  phone: '79123456789',
  parentName: 'Мария Иванова',
  source: 'friends',
  consent: true,
} as never

const adultBooking = {
  formType: 'adult',
  name: 'Пётр Петров',
  age: '30',
  previousSportExperience: 'Танцы',
  injuries: 'Колено',
  phone: '79001112233',
  source: 'advert',
  consent: true,
} as never

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('formatTelegramNotification', () => {
  it('sends only status, name and phone for a child', () => {
    const msg = formatTelegramNotification(childBooking)
    expect(msg).toContain('Новая заявка — ребёнок')
    expect(msg).toContain('Иван &lt;Иванов&gt;')
    expect(msg).toContain('+7 (912) 345-67-89')
  })

  it('sends only status, name and phone for an adult', () => {
    const msg = formatTelegramNotification(adultBooking)
    expect(msg).toContain('Новая заявка — взрослый')
    expect(msg).toContain('Пётр Петров')
    expect(msg).toContain('+7 (900) 111-22-33')
  })

  it('keeps the rest of the details out of Telegram', () => {
    const child = formatTelegramNotification(childBooking)
    for (const hidden of ['Мария Иванова', 'Секция гимнастики', 'От друзей', 'Возраст']) {
      expect(child).not.toContain(hidden)
    }
    const adult = formatTelegramNotification(adultBooking)
    for (const hidden of ['Колено', 'Танцы', 'Реклама', 'Возраст']) {
      expect(adult).not.toContain(hidden)
    }
  })

  it('points to the admin panel', () => {
    expect(formatTelegramNotification(childBooking)).toContain('Детали — в административной панели.')
  })
})

describe('notifyTelegram', () => {
  it('is skipped when the proxy is not configured', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const result = await notifyTelegram(childBooking, {} as NodeJS.ProcessEnv)

    expect(result).toBe('skipped')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('posts the message through the proxy with the shared secret', async () => {
    const fetchMock = vi.fn(async () => new Response('{"ok":true}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const env = {
      TELEGRAM_PROXY_URL: 'https://tg-proxy.example.workers.dev/',
      TELEGRAM_PROXY_SECRET: 's3cret',
    } as NodeJS.ProcessEnv

    const result = await notifyTelegram(childBooking, env)

    expect(result).toBe('sent')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://tg-proxy.example.workers.dev/notify')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['x-proxy-secret']).toBe('s3cret')
    const body = JSON.parse(String(init.body))
    expect(body.parse_mode).toBe('HTML')
    expect(body.text).toContain('Новая заявка — ребёнок')
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('reports failure without throwing when the proxy answers with an error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 401 })))
    const env = {
      TELEGRAM_PROXY_URL: 'https://tg-proxy.example.workers.dev',
      TELEGRAM_PROXY_SECRET: 'wrong',
    } as NodeJS.ProcessEnv

    await expect(notifyTelegram(childBooking, env)).resolves.toBe('failed')
  })

  it('reports failure without throwing when the network fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('timeout') }))
    const env = {
      TELEGRAM_PROXY_URL: 'https://tg-proxy.example.workers.dev',
      TELEGRAM_PROXY_SECRET: 's3cret',
    } as NodeJS.ProcessEnv

    await expect(notifyTelegram(childBooking, env)).resolves.toBe('failed')
  })
})
