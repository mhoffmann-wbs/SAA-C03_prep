import { describe, expect, it } from 'vitest'
import data from '../../content/sims/purchasing.json'
import { type Levers, NO_LEVERS, OPTIONS, TRAITS, monthlyBill, paramsSchema, recommend } from './model'

const params = paramsSchema.parse(data.params)
const bill = (l: Partial<Levers>) => monthlyBill(params.fleet, { ...NO_LEVERS, ...l })

describe('compute purchasing', () => {
  it('defaults to On-Demand and separates discounts from capacity', () => {
    expect(recommend([])).toBe('on-demand')
    expect(recommend(['steady'])).toBe('compute-sp')
    expect(recommend(['steady', 'one-family'])).toBe('instance-sp')
    expect(recommend(['capacity'])).toBe('capacity-reservation')
    expect(recommend(['steady', 'capacity'])).toBe('zonal-ri')
    expect(recommend(['interruptible', 'steady'])).toBe('spot')
    expect(recommend(['licence', 'interruptible'])).toBe('dedicated-host')
    expect(recommend(['events', 'steady'])).toBe('lambda')
  })

  it('gives every workload the option its traits lead to, and uses every option', () => {
    expect(params.workloads.filter((w) => recommend(w.traits) !== w.answer).map((w) => w.id)).toEqual([])
    expect(new Set(params.workloads.map((w) => w.answer)).size).toBe(OPTIONS.length)
  })

  it('lists options and traits in the model order', () => {
    expect(params.options.map((o) => o.id)).toEqual([...OPTIONS])
    expect(params.traits.map((t) => t.id)).toEqual([...TRAITS])
  })

  it('lowers the bill with every lever', () => {
    const base = bill({}).total
    for (const l of [{ rightSized: true }, { graviton: true }, { coverage: 1 }, { spotShare: 1 }, { devScheduled: true }]) {
      expect(bill(l).total, JSON.stringify(l)).toBeLessThan(base)
    }
  })

  it('wastes commitment when the Savings Plan is bought before right-sizing', () => {
    const rightFirst = bill({ rightSized: true, coverage: 1 })
    const commitFirst = bill({ rightSized: true, coverage: 1, committedFirst: true })
    expect(rightFirst.wasted).toBe(0)
    expect(commitFirst.wasted).toBeGreaterThan(0)
    expect(commitFirst.total).toBeGreaterThan(rightFirst.total)
    // Committing first on a fleet that then shrinks costs more than not committing at all.
    expect(commitFirst.total).toBeGreaterThan(bill({ rightSized: true }).total)
  })

  it('makes scheduling dev and test off hours cut its cost by about 70 percent', () => {
    const ratio = bill({ devScheduled: true }).dev / bill({}).dev
    expect(ratio).toBeCloseTo(50 / 168, 5)
    expect(1 - ratio).toBeGreaterThan(0.65)
  })
})
