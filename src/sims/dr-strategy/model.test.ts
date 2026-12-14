import { describe, expect, it } from 'vitest'
import data from '../../content/sims/dr-strategy.json'
import { SERVICE_BY_ID } from '../../content/services'
import { STRATEGIES, formatMinutes, judge, monthlyCost, paramsSchema, recommend, recoveryTime, rpoWorst } from './model'

const p = paramsSchema.parse(data.params)
const req = (rtoMinutes: number, rpoMinutes: number, budget = 100000, backupInterval?: number) => ({ rtoMinutes, rpoMinutes, budget, backupInterval })
const pick = (...a: Parameters<typeof req>) => recommend(p, req(...a))?.id

describe('DR strategy model', () => {
  it('lists the strategies from cheapest and slowest to dearest and fastest', () => {
    expect(p.strategies.map((s) => s.id)).toEqual([...STRATEGIES])
  })

  it('costs more and recovers faster with every step up, at every backup interval', () => {
    for (const i of p.backupIntervals) {
      const costs = p.strategies.map((s) => monthlyCost(p, s, i.minutes))
      for (let k = 1; k < costs.length; k++) expect(costs[k]).toBeGreaterThan(costs[k - 1]!)
    }
    for (let k = 1; k < p.strategies.length; k++) {
      expect(p.strategies[k]!.rto.worst, p.strategies[k]!.id).toBeLessThan(p.strategies[k - 1]!.rto.worst)
      expect(p.strategies[k]!.rto.best).toBeLessThanOrEqual(p.strategies[k]!.rto.worst)
      // Each step up loses no more data than the one before; the jump from backups to replication is large.
      expect(rpoWorst(p, p.strategies[k]!)).toBeLessThanOrEqual(rpoWorst(p, p.strategies[k - 1]!))
    }
    expect(rpoWorst(p, p.strategies[0]!)).toBeGreaterThan(rpoWorst(p, p.strategies[1]!) * 10)
  })

  it('follows the lesson words: hours for backup and restore, minutes for warm standby, near zero for active-active', () => {
    const [br, pl, ws, aa] = p.strategies
    expect(br!.rto.best).toBeGreaterThanOrEqual(60)
    expect(pl!.rto.worst).toBeLessThanOrEqual(120)
    expect(ws!.rto.worst).toBeLessThanOrEqual(30)
    expect(aa!.rto.worst).toBeLessThanOrEqual(1)
    expect(aa!.rpo.worst).toBeLessThanOrEqual(1)
  })

  it('makes the backup interval the RPO of backup and restore only', () => {
    const [br, pl] = p.strategies
    for (const i of p.backupIntervals) expect(rpoWorst(p, br!, i.minutes)).toBe(i.minutes)
    expect(rpoWorst(p, pl!, 60)).toBe(pl!.rpo.worst)
    expect(rpoWorst(p, br!)).toBe(br!.rpo.worst)
    expect(pick(1440, 60, 100000, 1440)).toBe('pilot-light')
    expect(pick(1440, 60, 100000, 60)).toBe('backup-restore')
  })

  it('picks the cheapest strategy that meets both targets', () => {
    expect(pick(4320, 1440)).toBe('backup-restore')
    expect(pick(240, 15)).toBe('pilot-light')
    expect(pick(30, 5)).toBe('warm-standby')
    expect(pick(15, 5)).toBe('active-active')
    expect(pick(1, 1)).toBe('active-active')
    // A tight RPO alone is enough to leave backup and restore.
    expect(pick(4320, 5)).toBe('pilot-light')
    // A tight RTO alone is enough to leave pilot light.
    expect(pick(30, 1440)).toBe('warm-standby')
  })

  it('always finds a strategy for every slider position', () => {
    for (const rto of p.rtoSteps) for (const rpo of p.rpoSteps) for (const i of p.backupIntervals) expect(pick(rto, rpo, 0, i.minutes)).toBeDefined()
  })

  it('never lets the budget change the pick, only flag it', () => {
    const cheap = recommend(p, req(30, 5, 500))!
    const rich = recommend(p, req(30, 5, 100000))!
    expect(cheap.id).toBe(rich.id)
    expect(cheap.overBudget).toBe(true)
    expect(rich.overBudget).toBe(false)
    const v = judge(p, req(30, 5, 500))
    expect(v.find((x) => x.id === 'backup-restore')!.withinBudget).toBe(true)
    expect(v.find((x) => x.id === 'backup-restore')!.meetsRpo).toBe(false)
  })

  it('gives every workload the strategy the rule picks, and uses every strategy', () => {
    const wrong = p.workloads.filter((w) => pick(w.rtoMinutes, w.rpoMinutes, w.budget) !== w.answer).map((w) => w.id)
    expect(wrong).toEqual([])
    expect(new Set(p.workloads.map((w) => w.answer)).size).toBe(STRATEGIES.length)
    expect(p.workloads.some((w) => recommend(p, req(w.rtoMinutes, w.rpoMinutes, w.budget))!.overBudget)).toBe(true)
  })

  it('ends every timeline inside the strategy range, in time order', () => {
    for (const s of p.strategies) {
      expect(recoveryTime(s), s.id).toBeGreaterThanOrEqual(s.rto.best)
      expect(recoveryTime(s), s.id).toBeLessThanOrEqual(s.rto.worst)
      const times = s.steps.map((x) => x.at)
      expect(times).toEqual([...times].sort((a, b) => a - b))
    }
  })

  it('uses real catalog ids, and slider steps that are increasing', () => {
    for (const s of p.strategies) for (const x of s.services) expect(SERVICE_BY_ID.has(x.id), x.id).toBe(true)
    for (const steps of [p.rtoSteps, p.rpoSteps]) expect(steps).toEqual([...steps].sort((a, b) => a - b))
    expect(p.rtoSteps).toContain(30)
    expect(p.rpoSteps).toContain(5)
    expect(p.backupIntervals.map((i) => i.minutes)).toContain(p.defaultBackupInterval)
  })

  it('formats times in plain words', () => {
    expect(formatMinutes(1)).toBe('1 minute')
    expect(formatMinutes(90)).toBe('1.5 hours')
    expect(formatMinutes(1440)).toBe('1 day')
    expect(formatMinutes(0.1)).toBe('6 seconds')
  })
})
