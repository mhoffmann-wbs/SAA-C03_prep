// Decoupling under load: one flash sale, minute by minute. A direct call fails
// whatever the order service cannot take; an SQS queue buffers the spike and
// consumers work it off. The rules are the ones lessons 2.1 and 3.2 state: a
// received message is hidden for the visibility timeout and reappears if it is
// not deleted in time (so a timeout shorter than the processing time means
// duplicates), a redrive policy moves a message to the dead-letter queue after
// maxReceiveCount receives, and consumers scale on backlog per instance (the
// acceptable wait divided by the time one instance needs per message).
// Every rate is illustrative; the model has no randomness.
import { z } from 'zod'

const nonEmpty = z.string().trim().min(1)
const id = z.string().regex(/^[a-z][a-z0-9-]*$/)

export const OPTIONS = ['buffer', 'scaling', 'visibility', 'dlq', 'longpoll', 'fanout'] as const
export type Option = (typeof OPTIONS)[number]

export const paramsSchema = z.object({
  /** Length of the run, in minutes. */
  minutes: z.number().int().min(20).max(60),
  /** Illustrative orders per minute outside the spike. */
  baseArrivals: z.number().int().min(1),
  spikeStart: z.number().int().min(0),
  spikeLength: z.number().int().min(1),
  /** Illustrative orders per minute the order service handles in a direct call. */
  directCapacity: z.number().int().min(1),
  /** Messages one consumer works on at the same time. */
  threadsPerConsumer: z.number().int().min(1),
  maxConsumers: z.number().int().min(1),
  /** Minutes before a newly launched consumer takes work. */
  warmupMinutes: z.number().int().min(0).max(10),
  /** The longest an order may wait, in seconds; it sets the scaling target. */
  acceptableWaitSeconds: z.number().int().min(1),
  options: z.array(z.object({ id: z.enum(OPTIONS), label: nonEmpty })).length(OPTIONS.length),
  cards: z
    .array(
      z.object({
        id,
        text: nonEmpty,
        answer: z.enum(OPTIONS),
        why: nonEmpty,
      }),
    )
    .min(8),
})
export type DecouplingParams = z.infer<typeof paramsSchema>

export type Mode = 'direct' | 'queue'

export interface Settings {
  mode: Mode
  /** Multiplier on the base order rate during the spike (1 = no spike). */
  spike: number
  startConsumers: number
  autoScaling: boolean
  processingSeconds: number
  visibilitySeconds: number
  /** Share of orders that always fail, in percent. */
  poisonPercent: number
  dlq: boolean
  maxReceiveCount: number
}

export const DEFAULTS: Settings = {
  mode: 'queue',
  spike: 4,
  startConsumers: 4,
  autoScaling: false,
  processingSeconds: 20,
  visibilitySeconds: 30,
  poisonPercent: 0,
  dlq: false,
  maxReceiveCount: 5,
}

export interface Minute {
  minute: number
  arrivals: number
  /** Orders the order service took in a direct call, or good orders finished from the queue. */
  completed: number
  dropped: number
  /** Messages in the queue, including hidden ones, at the end of the minute. */
  depth: number
  /** The good orders among them. */
  goodDepth: number
  consumers: number
  dlq: number
}

export interface Stats {
  dropped: number
  duplicates: number
  completed: number
  /** Minutes the oldest message in the queue has waited at the end of the run. */
  oldestAge: number
  dlq: number
  /** Times a poison order was received; each one used consumer time. */
  poisonReceives: number
  /** The most receives any one poison order reached. */
  maxReceives: number
  /** First minute after the spike when no good order waits; null if never. */
  drainedAt: number | null
  peakDepth: number
  peakConsumers: number
  /** Consumer-minutes used, a rough proxy for cost. */
  consumerMinutes: number
}

export interface Result {
  minutes: Minute[]
  stats: Stats
  /** Orders one consumer finishes per minute. */
  ratePerConsumer: number
  /** Backlog per consumer the scaling policy aims for. */
  targetBacklog: number
  /** Extra receives each good order gets because the visibility timeout is too short. */
  extraReceives: number
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

export function normalize(s: Settings, p: DecouplingParams): Settings {
  return {
    ...s,
    spike: clamp(Math.round(s.spike), 1, 20),
    startConsumers: clamp(Math.round(s.startConsumers), 1, p.maxConsumers),
    processingSeconds: clamp(Math.round(s.processingSeconds), 1, 600),
    visibilitySeconds: clamp(Math.round(s.visibilitySeconds), 1, 43200),
    poisonPercent: clamp(Math.round(s.poisonPercent), 0, 100),
    maxReceiveCount: clamp(Math.round(s.maxReceiveCount), 1, 100),
  }
}

/** Orders one consumer finishes per minute. */
export function consumerRate(s: Settings, p: DecouplingParams): number {
  return Math.max(1, Math.floor((p.threadsPerConsumer * 60) / s.processingSeconds))
}

/** The scaling target: the acceptable wait divided by the time one consumer needs per message. */
export function targetBacklog(s: Settings, p: DecouplingParams): number {
  const secondsPerMessage = s.processingSeconds / p.threadsPerConsumer
  return Math.max(1, Math.round(p.acceptableWaitSeconds / secondsPerMessage))
}

/** Receives beyond the first that a good order gets when it is still being processed as the timeout ends. */
export function extraReceives(s: Settings): number {
  return Math.min(4, Math.max(0, Math.ceil(s.processingSeconds / s.visibilitySeconds) - 1))
}

export function arrivalsAt(minute: number, s: Settings, p: DecouplingParams): number {
  const inSpike = minute >= p.spikeStart && minute < p.spikeStart + p.spikeLength
  return p.baseArrivals * (inSpike ? s.spike : 1)
}

interface Cohort {
  t: number
  n: number
  kind: 'good' | 'poison'
  receives: number
  visibleAt: number
}

export function simulate(input: Settings, p: DecouplingParams): Result {
  const s = normalize(input, p)
  const rate = consumerRate(s, p)
  const target = targetBacklog(s, p)
  const extra = extraReceives(s)
  const hide = Math.max(1, Math.ceil(s.visibilitySeconds / 60))
  const minutes: Minute[] = []
  const stats: Stats = {
    dropped: 0,
    duplicates: 0,
    completed: 0,
    oldestAge: 0,
    dlq: 0,
    poisonReceives: 0,
    maxReceives: 0,
    drainedAt: null,
    peakDepth: 0,
    peakConsumers: 0,
    consumerMinutes: 0,
  }

  let queue: Cohort[] = []
  let active = s.startConsumers
  let pending: { readyAt: number; n: number }[] = []

  for (let t = 0; t < p.minutes; t++) {
    const arrivals = arrivalsAt(t, s, p)
    let completed = 0
    let dropped = 0

    if (s.mode === 'direct') {
      completed = Math.min(arrivals, p.directCapacity)
      dropped = arrivals - completed
      active = 0
    } else {
      for (const l of pending) if (l.readyAt <= t) active += l.n
      pending = pending.filter((l) => l.readyAt > t)

      const bad = Math.round((arrivals * s.poisonPercent) / 100)
      if (bad > 0) queue.push({ t, n: bad, kind: 'poison', receives: 0, visibleAt: t })
      if (arrivals - bad > 0) queue.push({ t, n: arrivals - bad, kind: 'good', receives: 0, visibleAt: t })
      queue.sort((a, b) => a.t - b.t)

      let remaining = active * rate
      const next: Cohort[] = []
      for (const c of queue) {
        if (c.visibleAt > t || remaining <= 0) {
          next.push(c)
          continue
        }
        if (c.kind === 'good') {
          const cost = 1 + extra
          const k = Math.min(c.n, Math.floor(remaining / cost))
          remaining -= k * cost
          stats.duplicates += k * extra
          completed += k
          if (c.n - k > 0) next.push({ ...c, n: c.n - k })
        } else {
          const k = Math.min(c.n, remaining)
          remaining -= k
          stats.poisonReceives += k
          if (c.n - k > 0) next.push({ ...c, n: c.n - k })
          const r = c.receives + 1
          stats.maxReceives = Math.max(stats.maxReceives, r)
          if (s.dlq && r >= s.maxReceiveCount) stats.dlq += k
          else next.push({ ...c, n: k, receives: r, visibleAt: t + hide })
        }
      }
      queue = next

      const visible = queue.filter((c) => c.visibleAt <= t + 1).reduce((sum, c) => sum + c.n, 0)
      if (s.autoScaling) {
        const desired = clamp(Math.ceil(visible / target), s.startConsumers, p.maxConsumers)
        const pendingTotal = pending.reduce((sum, l) => sum + l.n, 0)
        if (desired > active + pendingTotal) pending.push({ readyAt: t + 1 + p.warmupMinutes, n: desired - active - pendingTotal })
        else if (desired < active && pendingTotal === 0) active -= Math.min(2, active - desired)
      }
    }

    const depth = queue.reduce((sum, c) => sum + c.n, 0)
    const goodDepth = queue.filter((c) => c.kind === 'good').reduce((sum, c) => sum + c.n, 0)
    stats.dropped += dropped
    stats.completed += completed
    stats.peakDepth = Math.max(stats.peakDepth, depth)
    stats.peakConsumers = Math.max(stats.peakConsumers, active)
    stats.consumerMinutes += active
    if (s.mode === 'queue' && stats.drainedAt === null && t >= p.spikeStart + p.spikeLength && goodDepth === 0) stats.drainedAt = t
    minutes.push({ minute: t, arrivals, completed, dropped, depth, goodDepth, consumers: active, dlq: stats.dlq })
  }

  stats.oldestAge = queue.length === 0 ? 0 : p.minutes - Math.min(...queue.map((c) => c.t))
  return { minutes, stats, ratePerConsumer: rate, targetBacklog: target, extraReceives: extra }
}

/** For each fix the sim shows: a broken setup, the symptom it causes, and the setting that cures it. */
export const FIXES: Partial<Record<Option, { broken: Partial<Settings>; symptom: (r: Result, s: Settings) => boolean; fix: Partial<Settings> }>> = {
  buffer: { broken: { mode: 'direct' }, symptom: (r) => r.stats.dropped > 0, fix: { mode: 'queue' } },
  scaling: { broken: { mode: 'queue', autoScaling: false }, symptom: (r) => r.stats.drainedAt === null, fix: { autoScaling: true } },
  visibility: { broken: { processingSeconds: 90, visibilitySeconds: 30 }, symptom: (r) => r.stats.duplicates > 0, fix: { visibilitySeconds: 120 } },
  dlq: { broken: { poisonPercent: 5, dlq: false }, symptom: (r, s) => r.stats.maxReceives > s.maxReceiveCount, fix: { dlq: true } },
}

/** Whole-run status for the live region. */
export function headline(r: Result, s: Settings): string {
  if (s.mode === 'direct') return r.stats.dropped > 0 ? `${r.stats.dropped.toLocaleString()} orders dropped` : 'No orders dropped'
  if (r.stats.drainedAt === null) return 'The backlog is not empty at the end of the run'
  return `Backlog empty at minute ${r.stats.drainedAt}`
}
