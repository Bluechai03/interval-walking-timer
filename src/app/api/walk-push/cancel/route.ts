import { getRun } from 'workflow/api'
import { clientAddress, createDurableRateLimit } from '@/lib/durable-rate-limit'
import { isValidCancelToken } from '@/lib/cancel-token'

export const runtime = 'nodejs'

// Pausing and resetting cancel a run, so this is generous; it only stops a loop.
const perAddress = createDurableRateLimit({
  name: 'push-cancel-address',
  max: 120,
  windowSeconds: 600,
})

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    runId?: string
    token?: string
  } | null
  if (!body?.runId) return Response.json({ error: 'Missing runId' }, { status: 400 })
  if (!(await perAddress.allow(clientAddress(request)))) {
    return Response.json({ error: 'Too many requests' }, { status: 429 })
  }
  if (!body?.token) return Response.json({ error: 'Missing token' }, { status: 403 })

  if (!isValidCancelToken(body.runId, body.token)) {
    return Response.json({ error: 'Invalid token' }, { status: 403 })
  }
  try {
    await getRun(body.runId).cancel({ cancelReason: 'Walk paused or reset' })
  } catch {
    // Already finished or cancelled: nothing left to stop.
  }
  return Response.json({ cancelled: true })
}
