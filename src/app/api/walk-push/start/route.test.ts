import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const start = vi.hoisted(() => vi.fn())

vi.mock('workflow/api', () => ({ start }))
vi.mock('../../../../../workflows/walk-pushes', () => ({ walkPushes: 'walkPushes' }))

import { POST } from './route'
import { cancelToken } from '@/lib/cancel-token'

const post = (body: object) =>
  POST(
    new Request('http://localhost/api/walk-push/start', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  )

const subscription = {
  endpoint: 'https://web.push.apple.com/abc',
  keys: { p256dh: 'p', auth: 'a' },
}
const config = { fastSeconds: 60, slowSeconds: 60, rounds: 1 }

beforeAll(() => {
  process.env.CANCEL_TOKEN_SECRET = 'test-secret'
})

beforeEach(() => {
  start.mockReset()
  start.mockResolvedValue({ runId: 'run-1' })
})

const lastCueOf = () =>
  (start.mock.calls[0][1] as [unknown, { title: string; body: string }[]])[1].at(-1)!

describe('POST /api/walk-push/start', () => {
  it("schedules reminders in the walker's words for the elliptical", async () => {
    const response = await post({
      subscription,
      config,
      elapsedSeconds: 0,
      activity: 'elliptical',
    })
    expect(await response.json()).toEqual({ runId: 'run-1', token: cancelToken('run-1') })
    expect(lastCueOf().title).toBe('Workout done')
  })

  it('keeps the walking words when no activity is sent', async () => {
    await post({ subscription, config, elapsedSeconds: 0 })
    expect(lastCueOf().title).toBe('Walk done')
  })

  it("falls back to walking for an activity it doesn't know, and never fails over it", async () => {
    const response = await post({
      subscription,
      config,
      elapsedSeconds: 0,
      activity: '<script>',
    })
    expect(response.status).toBe(200)
    expect(lastCueOf().title).toBe('Walk done')
  })

  it('refuses a phone that starts too often, and schedules nothing more', async () => {
    const busy = { ...subscription, endpoint: 'https://web.push.apple.com/busy-phone' }
    for (let i = 0; i < 30; i++)
      expect((await post({ subscription: busy, config, elapsedSeconds: 0 })).status).toBe(
        200,
      )
    start.mockClear()
    const response = await post({ subscription: busy, config, elapsedSeconds: 0 })
    expect(response.status).toBe(429)
    expect(start).not.toHaveBeenCalled()
    // Another phone is not held back.
    expect((await post({ subscription, config, elapsedSeconds: 0 })).status).toBe(200)
  })

  it('refuses an address that starts too often, whatever phones it uses', async () => {
    const from = (n: number) =>
      POST(
        new Request('http://localhost/api/walk-push/start', {
          method: 'POST',
          headers: { 'x-forwarded-for': '198.51.100.9' },
          body: JSON.stringify({
            subscription: {
              ...subscription,
              endpoint: `https://web.push.apple.com/p${n}`,
            },
            config,
          }),
        }),
      )
    for (let i = 0; i < 120; i++) expect((await from(i)).status).toBe(200)
    expect((await from(999)).status).toBe(429)
  })

  it('still refuses a request with no subscription', async () => {
    const response = await post({ config })
    expect(response.status).toBe(400)
    expect(start).not.toHaveBeenCalled()
  })

  it("only schedules reminders for the push services phones use, so it can't be made to send to any address", async () => {
    for (const endpoint of [
      'https://example.com/push',
      'https://web.push.apple.com.evil.example/abc',
      'https://web.push.apple.com@evil.example/abc',
      'http://web.push.apple.com/abc',
    ]) {
      const response = await post({
        subscription: { ...subscription, endpoint },
        config,
        elapsedSeconds: 0,
      })
      expect(response.status, endpoint).toBe(400)
    }
    expect(start).not.toHaveBeenCalled()
  })

  it('schedules reminders for each of the push services', async () => {
    for (const endpoint of [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://db5p.notify.windows.com/?token=abc',
    ]) {
      const response = await post({
        subscription: { ...subscription, endpoint },
        config,
        elapsedSeconds: 0,
      })
      expect(response.status, endpoint).toBe(200)
    }
    expect(start).toHaveBeenCalledTimes(3)
  })
})
