import { describe, expect, it } from 'vitest'
import data from '../../content/sims/decoupling.json'
import { DEFAULTS, FIXES, OPTIONS, type Settings, arrivalsAt, consumerRate, extraReceives, headline, paramsSchema, simulate, targetBacklog } from './model'

const params = paramsSchema.parse(data.params)
const run = (o: Partial<Settings> = {}) => simulate({ ...DEFAULTS, ...o }, params)

describe('decoupling model', () => {
  it('is deterministic', () => {
    expect(run({ poisonPercent: 5, autoScaling: true })).toEqual(run({ poisonPercent: 5, autoScaling: true }))
  })

  it('follows the spike profile', () => {
    expect(arrivalsAt(0, DEFAULTS, params)).toBe(params.baseArrivals)
    expect(arrivalsAt(params.spikeStart, DEFAULTS, params)).toBe(params.baseArrivals * DEFAULTS.spike)
    expect(arrivalsAt(params.spikeStart + params.spikeLength, DEFAULTS, params)).toBe(params.baseArrivals)
  })

  it('drops orders in a direct call during the spike, and the queue drops none', () => {
    const direct = run({ mode: 'direct' })
    expect(direct.stats.dropped).toBeGreaterThan(0)
    expect(direct.minutes.filter((m) => m.dropped > 0).every((m) => m.minute >= params.spikeStart && m.minute < params.spikeStart + params.spikeLength)).toBe(true)
    expect(run({ mode: 'direct', spike: 1 }).stats.dropped).toBe(0)
    expect(run().stats.dropped).toBe(0)
    expect(run({ autoScaling: true, spike: 8 }).stats.dropped).toBe(0)
    expect(headline(direct, { ...DEFAULTS, mode: 'direct' })).toMatch(/dropped/)
  })

  it('buffers the spike in the queue and loses no order', () => {
    const r = run()
    const sent = r.minutes.reduce((sum, m) => sum + m.arrivals, 0)
    expect(r.stats.peakDepth).toBeGreaterThan(params.baseArrivals * 4)
    expect(r.stats.completed + r.minutes.at(-1)!.depth).toBe(sent)
  })

  it('empties the backlog sooner with auto scaling on backlog per consumer', () => {
    const fixed = run({ autoScaling: false })
    const scaled = run({ autoScaling: true })
    expect(fixed.stats.drainedAt).toBeNull()
    expect(scaled.stats.drainedAt).not.toBeNull()
    expect(scaled.stats.peakConsumers).toBeGreaterThan(DEFAULTS.startConsumers)
    expect(scaled.stats.peakConsumers).toBeLessThanOrEqual(params.maxConsumers)
    expect(scaled.stats.oldestAge).toBeLessThan(fixed.stats.oldestAge)
    expect(scaled.minutes.at(-1)!.consumers).toBeLessThan(scaled.stats.peakConsumers)
  })

  it('waits for the warm-up before new consumers take work', () => {
    const scaled = run({ autoScaling: true })
    const first = scaled.minutes.find((m) => m.consumers > DEFAULTS.startConsumers)!
    expect(first.minute).toBeGreaterThanOrEqual(params.spikeStart + 1 + params.warmupMinutes)
  })

  it('sets the scaling target to the acceptable wait divided by the time per message', () => {
    // 20 s per message across 20 threads is 1 s each, so a 120 s wait allows 120 per consumer.
    expect(targetBacklog(DEFAULTS, params)).toBe(120)
    expect(consumerRate(DEFAULTS, params)).toBe(60)
    expect(targetBacklog({ ...DEFAULTS, processingSeconds: 10 }, params)).toBe(240)
  })

  it('causes duplicates only when the visibility timeout is shorter than the processing time', () => {
    expect(run({ processingSeconds: 20, visibilitySeconds: 10 }).stats.duplicates).toBeGreaterThan(0)
    expect(run({ processingSeconds: 20, visibilitySeconds: 30 }).stats.duplicates).toBe(0)
    expect(run({ processingSeconds: 20, visibilitySeconds: 20 }).stats.duplicates).toBe(0)
    expect(extraReceives({ ...DEFAULTS, processingSeconds: 90, visibilitySeconds: 30 })).toBe(2)
    expect(extraReceives({ ...DEFAULTS, processingSeconds: 40, visibilitySeconds: 30 })).toBe(1)
  })

  it('keeps receiving poison orders without a dead-letter queue, and parks them with one', () => {
    const without = run({ poisonPercent: 5, dlq: false })
    const withDlq = run({ poisonPercent: 5, dlq: true, maxReceiveCount: 5 })
    expect(without.stats.dlq).toBe(0)
    expect(without.stats.maxReceives).toBeGreaterThan(5)
    expect(withDlq.stats.maxReceives).toBe(5)
    expect(withDlq.stats.dlq).toBeGreaterThan(0)
    expect(withDlq.stats.poisonReceives).toBeLessThan(without.stats.poisonReceives)
    expect(withDlq.stats.completed).toBeGreaterThan(without.stats.completed)
    expect(run({ poisonPercent: 0, dlq: true }).stats.dlq).toBe(0)
  })

  it('moves a poison order after exactly maxReceiveCount receives', () => {
    const r = run({ spike: 1, startConsumers: 10, poisonPercent: 10, dlq: true, maxReceiveCount: 3 })
    expect(r.stats.maxReceives).toBe(3)
    expect(r.stats.poisonReceives).toBeGreaterThanOrEqual(r.stats.dlq * 3)
  })

  it('shows each symptom in the broken setup and removes it with the fix', () => {
    const base: Settings = { ...DEFAULTS, startConsumers: 4 }
    for (const [id, f] of Object.entries(FIXES)) {
      const broken = { ...base, ...f.broken }
      expect(f.symptom(simulate(broken, params), broken), `${id} broken`).toBe(true)
      const fixed = { ...broken, ...f.fix }
      expect(f.symptom(simulate(fixed, params), fixed), `${id} fixed`).toBe(false)
    }
  })
})

describe('decoupling cards', () => {
  it('has at least 8 cards with unique ids and uses every option', () => {
    expect(params.cards.length).toBeGreaterThanOrEqual(8)
    expect(new Set(params.cards.map((c) => c.id)).size).toBe(params.cards.length)
    expect(new Set(params.cards.map((c) => c.answer))).toEqual(new Set(OPTIONS))
    expect(params.options.map((o) => o.id)).toEqual([...OPTIONS])
  })

  it('has a simulated fix for every card whose answer the sim can show', () => {
    const simulated = params.cards.filter((c) => c.answer in FIXES)
    expect(simulated.length).toBeGreaterThanOrEqual(6)
  })
})
