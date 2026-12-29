import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const cancel = vi.hoisted(() => vi.fn())
const getRun = vi.hoisted(() => vi.fn(() => ({ cancel })))

vi.mock('workflow/api', () => ({ getRun }))

import { POST } from './route'
import { cancelToken } from '@/lib/cancel-token'

const post = (body: unknown) =>
  POST(
    new Request('http://localhost/api/walk-push/cancel', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  )

beforeAll(() => {
  process.env.CANCEL_TOKEN_SECRET = 'test-secret'
})

beforeEach(() => {
  cancel.mockReset()
  cancel.mockResolvedValue(undefined)
  getRun.mockClear()
})

describe('POST /api/walk-push/cancel', () => {
  it('cancels the run it is given, and says so', async () => {
    const response = await post({ runId: 'run-1', token: cancelToken('run-1') })
    expect(await response.json()).toEqual({ cancelled: true })
    expect(getRun).toHaveBeenCalledWith('run-1')
    expect(cancel).toHaveBeenCalledWith({ cancelReason: 'Walk paused or reset' })
  })

  it('refuses an address that cancels too often', async () => {
    const from = () =>
      POST(
        new Request('http://localhost/api/walk-push/cancel', {
          method: 'POST',
          headers: { 'x-forwarded-for': '198.51.100.10' },
          body: JSON.stringify({ runId: 'run-1', token: cancelToken('run-1') }),
        }),
      )
    for (let i = 0; i < 120; i++) expect((await from()).status).toBe(200)
    getRun.mockClear()
    expect((await from()).status).toBe(429)
    expect(getRun).not.toHaveBeenCalled()
  })

  it('refuses a request with no run id, or a body that is not JSON, and cancels nothing', async () => {
    expect((await post({})).status).toBe(400)
    expect((await post('not json')).status).toBe(400)
    expect(getRun).not.toHaveBeenCalled()
  })

  it('refuses a run id with no token, and cancels nothing', async () => {
    expect((await post({ runId: 'run-1', token: undefined })).status).toBe(403)
    expect(getRun).not.toHaveBeenCalled()
  })

  it('still says cancelled for a run that already finished or was cancelled, since there is nothing left to stop', async () => {
    cancel.mockRejectedValueOnce(new Error('run already finished'))
    const response = await post({ runId: 'run-old', token: cancelToken('run-old') })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ cancelled: true })
  })

  it('refuses a run id with an invalid token, and cancels nothing', async () => {
    expect((await post({ runId: 'run-1', token: 'invalid' })).status).toBe(403)
    expect(getRun).not.toHaveBeenCalled()
  })
})
