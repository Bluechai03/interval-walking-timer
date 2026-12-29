import { start } from 'workflow/api'
import { walkPushes } from '../../../../../workflows/walk-pushes'
import { sanitizePlanConfig, buildPlan, totalSeconds } from '@/lib/plan'
import { parseWalkerDetails } from '@/lib/walker-details'
import { pushCues } from '@/lib/push-cues'
import { clientAddress, createDurableRateLimit } from '@/lib/durable-rate-limit'
import { parseSubscription } from '@/lib/push-delivery'
import { cancelToken } from '@/lib/cancel-token'

export const runtime = 'nodejs'

// Longest walk we will schedule pushes for, so a stranger can't queue days of work.
const MAX_WALK_SECONDS = 4 * 60 * 60

// Each call schedules a run on the server, so both a phone and an address are held to a number
// of starts. A walker who pauses and resumes starts again each time, so the numbers are well above
// what a real walk needs. The address limit is higher: phones on one mobile network can share one.
const perPhone = createDurableRateLimit({
  name: 'push-start-phone',
  max: 30,
  windowSeconds: 600,
})
const perAddress = createDurableRateLimit({
  name: 'push-start-address',
  max: 120,
  windowSeconds: 600,
})

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    subscription?: unknown
    config?: Record<string, unknown>
    elapsedSeconds?: number
    activity?: string
    age?: number
  } | null

  const sub = parseSubscription(body?.subscription)
  if (!sub) return Response.json({ error: 'Missing subscription' }, { status: 400 })

  if (
    !(await perPhone.allow(sub.endpoint)) ||
    !(await perAddress.allow(clientAddress(request)))
  ) {
    return Response.json({ error: 'Too many requests' }, { status: 429 })
  }

  const plan = buildPlan(sanitizePlanConfig(body?.config ?? {}))
  if (totalSeconds(plan) > MAX_WALK_SECONDS) {
    return Response.json({ error: 'Walk too long' }, { status: 400 })
  }
  const elapsed = Math.max(0, Math.trunc(Number(body?.elapsedSeconds) || 0))
  const cues = pushCues(
    plan,
    elapsed,
    parseWalkerDetails({ activity: body?.activity, age: body?.age }),
  )
  if (cues.length === 0) return Response.json({ runId: null })

  const run = await start(walkPushes, [sub, cues])

  const token = cancelToken(run.runId)
  return Response.json({ runId: run.runId, token })
}
