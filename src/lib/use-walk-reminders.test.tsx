import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetMemory } from './phone-store'
import { DEFAULT_PLAN_CONFIG } from './plan'
import { pushStartBody, useWalkReminders } from './use-walk-reminders'

const subscription = {
  endpoint: 'https://web.push.apple.com/abc',
  keys: { p256dh: 'p', auth: 'a' },
}
const getSubscription = vi.fn()
const fetchMock = vi.fn()

const fakePushManager = () =>
  Object.defineProperty(navigator, 'serviceWorker', {
    value: { ready: Promise.resolve({ pushManager: { getSubscription } }) },
    configurable: true,
  })

type Walk = Parameters<typeof useWalkReminders>[0]
const idle: Walk = {
  remindersOn: true,
  config: DEFAULT_PLAN_CONFIG,
  elapsedSeconds: 0,
  ready: true,
  running: false,
  done: false,
}

const settle = () =>
  act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))))
const callsTo = (path: string) =>
  fetchMock.mock.calls.filter(([url]) => String(url).endsWith(path))
const bodyOf = (call: unknown[]) => JSON.parse((call[1] as { body: string }).body)
const savedRun = () => JSON.parse(localStorage.getItem('phase-push-run') ?? 'null')

// Mounts the walk's reminders and lets them settle, the way a screen that is not yet running does.
const mount = async (over: Partial<Walk> = {}) => {
  const hook = renderHook((props: Walk) => useWalkReminders(props), {
    initialProps: { ...idle, ...over },
  })
  await settle()
  return {
    ...hook,
    update: async (next: Partial<Walk>) => {
      hook.rerender({ ...idle, ...over, ...next })
      await settle()
    },
  }
}

beforeEach(() => {
  localStorage.clear()
  forgetMemory()
  getSubscription.mockReset()
  getSubscription.mockResolvedValue({ toJSON: () => subscription })
  fetchMock.mockReset()
  fetchMock.mockImplementation(async (url: string) =>
    String(url).endsWith('/start')
      ? Response.json({ runId: 'run-new', token: 'token-new' })
      : Response.json({ cancelled: true }),
  )
  vi.stubGlobal('fetch', fetchMock)
  fakePushManager()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('pushStartBody', () => {
  const config = { fastSeconds: 180, slowSeconds: 180, rounds: 5 }

  it('sends the plan, how far in the walk is, and the activity', () => {
    expect(
      pushStartBody(
        { endpoint: 'x' },
        { config, elapsedSeconds: 30, walker: { activity: 'elliptical', age: 58 } },
      ),
    ).toEqual({
      subscription: { endpoint: 'x' },
      config,
      elapsedSeconds: 30,
      activity: 'elliptical',
      age: 58,
    })
  })

  it('still works when no activity was chosen', () => {
    expect(pushStartBody({}, { config, elapsedSeconds: 0 }).activity).toBeUndefined()
  })

  it('leaves the age out when it is not set, so the reminders carry no heart rate guide', () => {
    expect(
      pushStartBody(
        {},
        { config, elapsedSeconds: 0, walker: { activity: 'walk', age: null } },
      ).age,
    ).toBeUndefined()
  })
})

describe('useWalkReminders: starting a walk', () => {
  it("schedules a walk's reminders with its plan, how far in it is and the walker's activity and age", async () => {
    const walk = await mount({
      elapsedSeconds: 12,
      walker: { activity: 'elliptical', age: 40 },
    })
    await walk.update({ running: true })
    const [start] = callsTo('/start')
    expect(callsTo('/start')).toHaveLength(1)
    expect(bodyOf(start)).toEqual({
      subscription,
      config: DEFAULT_PLAN_CONFIG,
      elapsedSeconds: 12,
      activity: 'elliptical',
      age: 40,
    })
    expect(savedRun()).toEqual({ runId: 'run-new', token: 'token-new' })
  })

  it('schedules nothing while reminders are off', async () => {
    const walk = await mount({ remindersOn: false })
    await walk.update({ running: true })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('waits until the timer has picked up a saved walk', async () => {
    const walk = await mount({ ready: false, running: true })
    expect(fetchMock).not.toHaveBeenCalled()
    await walk.update({ ready: true, running: true })
    expect(callsTo('/start')).toHaveLength(1)
  })

  it("starts fresh when an earlier walk's run was left saved", async () => {
    localStorage.setItem(
      'phase-push-run',
      JSON.stringify({
        runId: 'run-from-an-earlier-walk',
        token: 'token-from-an-earlier-walk',
      }),
    )
    forgetMemory()
    const walk = await mount()
    await walk.update({ running: true })
    expect(bodyOf(callsTo('/cancel')[0])).toEqual({
      runId: 'run-from-an-earlier-walk',
      token: 'token-from-an-earlier-walk',
    })
    expect(callsTo('/start')).toHaveLength(1)
    expect(savedRun()).toEqual({
      runId: 'run-new',
      token: 'token-new',
    })
  })

  it('keeps the run after a reload in the middle of a walk, and does not make a second', async () => {
    localStorage.setItem(
      'phase-push-run',
      JSON.stringify({
        runId: 'run-before-the-reload',
        token: 'token-before-the-reload',
      }),
    )
    forgetMemory()
    const walk = await mount({ ready: false, running: true })
    await walk.update({ ready: true, running: true })
    expect(callsTo('/start')).toHaveLength(0)
    expect(callsTo('/cancel')).toHaveLength(0)
    expect(savedRun()).toEqual({
      runId: 'run-before-the-reload',
      token: 'token-before-the-reload',
    })
  })

  it('says so when the server cannot schedule the reminders, and clears it when it can', async () => {
    fetchMock.mockImplementationOnce(async () =>
      Response.json({ error: 'no' }, { status: 500 }),
    )
    const walk = await mount()
    await walk.update({ running: true })
    expect(walk.result.current.failed).toBe(true)
    await walk.update({ running: false })
    await walk.update({ running: true })
    expect(walk.result.current.failed).toBe(false)
  })
})

describe('useWalkReminders: pausing, resetting and finishing', () => {
  it('cancels the run and forgets it when the walk is paused', async () => {
    const walk = await mount()
    await walk.update({ running: true })
    await walk.update({ running: false })
    expect(bodyOf(callsTo('/cancel')[0])).toEqual({
      runId: 'run-new',
      token: 'token-new',
    })
    expect(savedRun()).toBeNull()
  })

  it('only forgets the run when the walk finishes, since the last reminder is already on its way', async () => {
    const walk = await mount()
    await walk.update({ running: true })
    await walk.update({ running: false, done: true })
    expect(callsTo('/cancel')).toHaveLength(0)
    expect(savedRun()).toBeNull()
  })

  it('stops the run it just made when the walk is paused before the server answered', async () => {
    let answer: (response: Response) => void = () => {}
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((resolve) => (answer = resolve)),
    )
    const walk = await mount()
    await walk.update({ running: true })
    await walk.update({ running: false })
    await act(async () =>
      answer(Response.json({ runId: 'run-too-late', token: 'token-too-late' })),
    )
    await settle()
    expect(callsTo('/cancel').map((call) => bodyOf(call))).toContainEqual({
      runId: 'run-too-late',
      token: 'token-too-late',
    })
    expect(savedRun()).toBeNull()
  })
})

describe('useWalkReminders: a Reminder link that is not working', () => {
  it('says so when reminders are on but the phone has no subscription, and schedules nothing', async () => {
    getSubscription.mockResolvedValue(null)
    const walk = await mount()
    await walk.update({ running: true })
    expect(walk.result.current.linkLost).toBe(true)
    expect(walk.result.current.failed).toBe(false)
    expect(callsTo('/start')).toHaveLength(0)
  })

  it("schedules the walk's reminders once the walker has fixed the link and tries again", async () => {
    getSubscription.mockResolvedValue(null)
    const walk = await mount()
    await walk.update({ running: true })
    expect(walk.result.current.linkLost).toBe(true)

    getSubscription.mockResolvedValue({ toJSON: () => subscription })
    act(() => walk.result.current.retry())
    await settle()
    expect(callsTo('/start')).toHaveLength(1)
    expect(walk.result.current.linkLost).toBe(false)
    expect(savedRun()).toEqual({ runId: 'run-new', token: 'token-new' })
  })

  it('says nothing about the link while reminders are off', async () => {
    getSubscription.mockResolvedValue(null)
    const walk = await mount({ remindersOn: false })
    await walk.update({ running: true })
    expect(walk.result.current.linkLost).toBe(false)
    expect(getSubscription).not.toHaveBeenCalled()
  })

  it('clears it when a later walk finds the link working', async () => {
    getSubscription.mockResolvedValue(null)
    const walk = await mount()
    await walk.update({ running: true })
    expect(walk.result.current.linkLost).toBe(true)
    await walk.update({ running: false })
    getSubscription.mockResolvedValue({ toJSON: () => subscription })
    await walk.update({ running: true })
    expect(walk.result.current.linkLost).toBe(false)
  })
})
