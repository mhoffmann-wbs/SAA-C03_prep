import { describe, expect, it } from 'vitest'
import data from '../../content/sims/s3-lifecycle.json'
import {
  CLASS_IDS, OPTIONS, type LifecycleConfig, type Transition, type TransferInput,
  lifecycleCost, paramsSchema, pickTransfer, recommend, review, segments, standardCost, transferPaths, transferTraits,
} from './model'

const p = paramsSchema.parse(data.params)
const ds = (id: string) => p.datasets.find((d) => d.id === id)!
const orders = ds('order-exports')
const photos = ds('product-photos')
const logs = ds('clickstream-logs')
const cfg = (transitions: Transition[], expireDay: number | null, overrideSize = false): LifecycleConfig => ({ transitions, expireDay, overrideSize })
const kinds = (d: typeof orders, c: LifecycleConfig) => review(p, d, c).map((i) => i.kind)
const cls = (id: string) => p.classes.find((c) => c.id === id)!

describe('class data matches the lesson table', () => {
  it('has the minimum durations, sizes and waterfall ranks', () => {
    expect(CLASS_IDS.map((id) => cls(id).minDays)).toEqual([0, 0, 30, 30, 90, 90, 180])
    expect(CLASS_IDS.map((id) => cls(id).sizeRule)).toEqual(['none', 'none', 'min128', 'min128', 'min128', 'plus40', 'plus40'])
    expect(cls('standard-ia').rank).toBe(cls('intelligent-tiering').rank)
    expect(cls('one-zone-ia').rank).toBe(cls('glacier-ir').rank)
    expect(cls('standard-ia').rank).toBeLessThan(cls('one-zone-ia').rank)
    expect(cls('one-zone-ia').rank).toBeLessThan(cls('glacier-fr').rank)
    expect(cls('glacier-fr').rank).toBeLessThan(cls('deep-archive').rank)
    expect(CLASS_IDS.filter((id) => !cls(id).multiAz)).toEqual(['one-zone-ia'])
  })
  it('has the restore times the lesson gives', () => {
    const fr = cls('glacier-fr').retrieval
    expect(fr.map((r) => [r.label, r.maxHours])).toEqual([['Expedited', 5 / 60], ['Standard', 5], ['Bulk', 12]].map(([l, h]) => [l, Math.round((h as number) * 1e4) / 1e4]))
    expect(fr.find((r) => r.label === 'Bulk')?.perGb).toBe(0)
    expect(cls('deep-archive').retrieval[0]?.maxHours).toBe(48)
    for (const id of ['standard', 'intelligent-tiering', 'standard-ia', 'one-zone-ia', 'glacier-ir']) expect(cls(id).retrieval[0]?.maxHours).toBe(0)
    expect(cls('intelligent-tiering').retrieval[0]?.perGb).toBe(0)
    expect(cls('standard-ia').retrieval[0]?.perGb).toBeGreaterThan(0)
  })
  it('keeps the illustrative prices in the right direction', () => {
    const price = (id: string) => cls(id).storagePerGb
    expect(price('standard')).toBeGreaterThan(price('standard-ia'))
    expect(price('standard-ia')).toBeGreaterThan(price('one-zone-ia'))
    expect(price('one-zone-ia')).toBeGreaterThan(price('glacier-ir'))
    expect(price('glacier-ir')).toBeGreaterThan(price('glacier-fr'))
    expect(price('glacier-fr')).toBeGreaterThan(price('deep-archive'))
  })
})

describe('lifecycle review', () => {
  const goodOrders = cfg([{ cls: 'glacier-fr', day: 30 }], 2555)

  it('accepts the lesson-shaped rule for order exports', () => {
    expect(review(p, orders, goodOrders).filter((i) => i.severity === 'error')).toEqual([])
    expect(review(p, orders, cfg([{ cls: 'standard-ia', day: 30 }, { cls: 'glacier-fr', day: 180 }, { cls: 'deep-archive', day: 730 }], 2555)).map((i) => i.kind)).toContain('too-slow')
  })
  it('flags a move out of a class before its minimum duration', () => {
    expect(kinds(orders, cfg([{ cls: 'standard-ia', day: 30 }, { cls: 'glacier-fr', day: 50 }], 2555))).toContain('too-soon')
    expect(kinds(orders, cfg([{ cls: 'standard-ia', day: 30 }, { cls: 'glacier-fr', day: 60 }], 2555))).not.toContain('too-soon')
    expect(kinds(orders, cfg([{ cls: 'glacier-fr', day: 30 }, { cls: 'deep-archive', day: 100 }], 2555))).toContain('too-soon')
  })
  it('flags a move back up the waterfall', () => {
    expect(kinds(orders, cfg([{ cls: 'glacier-ir', day: 30 }, { cls: 'standard-ia', day: 200 }], 2555))).toContain('order')
    expect(kinds(orders, cfg([{ cls: 'intelligent-tiering', day: 30 }, { cls: 'standard-ia', day: 100 }], 2555))).toContain('order')
    expect(kinds(orders, cfg([{ cls: 'glacier-fr', day: 30 }, { cls: 'one-zone-ia', day: 200 }], 2555))).toContain('order')
    expect(kinds(orders, cfg([{ cls: 'standard-ia', day: 30 }, { cls: 'glacier-ir', day: 100 }], 2555))).not.toContain('order')
  })
  it('warns about an early deletion charge at expiry', () => {
    expect(kinds(logs, cfg([], 90))).not.toContain('early-deletion')
    expect(kinds(logs, cfg([{ cls: 'standard-ia', day: 80 }], 90, true))).toContain('early-deletion')
    expect(kinds(orders, cfg([{ cls: 'standard-ia', day: 30 }], 40))).toContain('early-deletion')
  })
  it('flags restores that are too slow or start too early', () => {
    expect(kinds(orders, cfg([{ cls: 'deep-archive', day: 30 }], 2555))).toContain('too-slow')
    expect(kinds(orders, cfg([{ cls: 'glacier-fr', day: 10 }], 2555))).toContain('hot-too-cold')
    expect(kinds(photos, cfg([{ cls: 'glacier-fr', day: 30 }], 1095))).toContain('too-slow')
    expect(kinds(orders, cfg([{ cls: 'glacier-fr', day: 30 }], 2555))).not.toContain('too-slow')
  })
  it('flags expiry before retention, no expiry, and one AZ for data that must survive an AZ loss', () => {
    expect(kinds(orders, cfg([], 1000))).toContain('expires-early')
    expect(kinds(orders, cfg([], null))).toContain('never-expires')
    expect(kinds(orders, cfg([{ cls: 'one-zone-ia', day: 30 }], 2555))).toContain('one-zone')
    expect(kinds(logs, cfg([{ cls: 'one-zone-ia', day: 30 }], 90, true))).not.toContain('one-zone')
  })
  it('skips objects under 128 KB by default', () => {
    const c = cfg([{ cls: 'standard-ia', day: 30 }], 90)
    expect(kinds(logs, c)).toContain('small-skipped')
    expect(segments(p, logs, c)).toEqual([{ cls: 'standard', from: 0, to: 90 }])
    expect(segments(p, logs, { ...c, overrideSize: true })).toHaveLength(2)
    expect(kinds(logs, { ...c, overrideSize: true })).toContain('small-billed')
  })
  it('suggests Intelligent-Tiering for an unknown pattern', () => {
    expect(kinds(photos, cfg([{ cls: 'standard-ia', day: 30 }], 1095))).toContain('unknown-pattern')
    expect(kinds(photos, cfg([{ cls: 'intelligent-tiering', day: 0 }], 1095))).not.toContain('unknown-pattern')
  })
})

describe('lifecycle cost', () => {
  it('saves money against all-Standard for the order exports', () => {
    const c = cfg([{ cls: 'glacier-fr', day: 30 }], 2555)
    expect(lifecycleCost(p, orders, c).total).toBeLessThan(standardCost(p, orders, c).total / 2)
  })
  it('bills the rest of the minimum when objects leave early', () => {
    const early = cfg([{ cls: 'standard-ia', day: 5 }], 20)
    expect(lifecycleCost(p, orders, early).earlyDeletion).toBeGreaterThan(0)
    expect(lifecycleCost(p, orders, early).total).toBeGreaterThan(standardCost(p, orders, early).total)
    expect(lifecycleCost(p, orders, cfg([{ cls: 'standard-ia', day: 30 }], 2555)).earlyDeletion).toBe(0)
  })
  it('makes the cold classes costly when the data is read often', () => {
    const hotReads = { ...orders, hotDays: 600, hotReadsPerMonth: 3 }
    const c = cfg([{ cls: 'standard-ia', day: 0 }], 600)
    expect(lifecycleCost(p, hotReads, c).total).toBeGreaterThan(standardCost(p, hotReads, c).total)
  })
  it('lets Intelligent-Tiering beat fixed rules when the pattern is unknown', () => {
    const exp = 1095
    const tiered = lifecycleCost(p, photos, cfg([{ cls: 'intelligent-tiering', day: 0 }], exp)).total
    expect(tiered).toBeLessThan(standardCost(p, photos, cfg([], exp)).total)
    for (const c of ['standard-ia', 'glacier-ir'] as const) expect(tiered).toBeLessThan(lifecycleCost(p, photos, cfg([{ cls: c, day: 30 }], exp)).total)
  })
  it('does not help to move small, short-lived logs', () => {
    const base = standardCost(p, logs, cfg([], 90)).total
    for (const c of ['standard-ia', 'glacier-ir'] as const) expect(lifecycleCost(p, logs, cfg([{ cls: c, day: 30 }], 90, true)).total).toBeGreaterThan(base)
  })
  it('bills Intelligent-Tiering monitoring only for objects of 128 KB or more', () => {
    expect(lifecycleCost(p, photos, cfg([{ cls: 'intelligent-tiering', day: 0 }], 365)).monitoring).toBeGreaterThan(0)
    expect(lifecycleCost(p, logs, cfg([{ cls: 'intelligent-tiering', day: 0 }], 90, true)).monitoring).toBe(0)
  })
})

describe('transfer picker', () => {
  const base: TransferInput = { sizeGb: 10000, deadlineDays: 30, linkMbps: 1000, kind: 'one-time' }
  const stops = p.transfer.sizeStopsGb
  const links = p.transfer.links.map((l) => l.mbps)

  it('chooses DataSync when the link can carry the data in time, and a Snow device when it cannot', () => {
    for (const sizeGb of stops) for (const linkMbps of links) for (const deadlineDays of [3, 14, 30, 90]) {
      const input: TransferInput = { sizeGb, deadlineDays, linkMbps, kind: 'one-time' }
      const online = transferPaths(p, input).find((x) => x.id === 'datasync')!
      expect(pickTransfer(p, input)).toBe(online.meets ? 'datasync' : 'snowball')
    }
    expect(pickTransfer(p, { ...base, sizeGb: 500000, linkMbps: 1000, deadlineDays: 30 })).toBe('snowball')
    expect(pickTransfer(p, { ...base, sizeGb: 2000 })).toBe('datasync')
  })
  it('does the arithmetic from the lesson: 100 TB at 1 Gbps takes about 9 days when fully used', () => {
    const ideal = { ...p, transfer: { ...p.transfer, usableShare: 1 } }
    const days = transferPaths(ideal, { ...base, sizeGb: 100000 }).find((x) => x.id === 'datasync')!.days!
    expect(days).toBeGreaterThan(9)
    expect(days).toBeLessThan(10)
  })
  it('uses Direct Connect for large ongoing flows and counts its lead time', () => {
    expect(pickTransfer(p, { ...base, kind: 'ongoing', sizeGb: 50000 })).toBe('direct-connect')
    expect(pickTransfer(p, { ...base, kind: 'ongoing', sizeGb: 500 })).toBe('datasync')
    const dx = transferPaths(p, { ...base, sizeGb: 500, deadlineDays: 7 }).find((x) => x.id === 'direct-connect')!
    expect(dx.meets).toBe(false)
    expect(dx.days).toBeGreaterThan(p.transfer.directConnect.leadDays)
  })
  it('uses Transfer Acceleration only for far-away clients', () => {
    expect(pickTransfer(p, { ...base, kind: 'far-clients' })).toBe('transfer-acceleration')
    expect(transferPaths(p, base).find((x) => x.id === 'transfer-acceleration')!.days).toBeNull()
    const far = transferPaths(p, { ...base, kind: 'far-clients' })
    expect(far.find((x) => x.id === 'transfer-acceleration')!.days!).toBeLessThan(far.find((x) => x.id === 'datasync')!.days!)
  })
  it('counts one Snow device per capacity', () => {
    expect(transferPaths(p, { ...base, sizeGb: 500000 }).find((x) => x.id === 'snowball')!.note).toMatch(/7 devices/)
    expect(transferTraits(p, { ...base, sizeGb: 500000 })).toEqual(['link-too-slow'])
  })
})

describe('Brightwater cards', () => {
  it('has at least 8 cards that use every option', () => {
    expect(p.cards.length).toBeGreaterThanOrEqual(8)
    expect(new Set(p.cards.map((c) => c.answer))).toEqual(new Set(OPTIONS))
    expect(p.options.map((o) => o.id).sort()).toEqual([...OPTIONS].sort())
  })
  it('has every card agree with the rule', () => {
    for (const c of p.cards) expect(recommend(c.traits), c.id).toBe(c.answer)
    expect(new Set(p.cards.map((c) => c.id)).size).toBe(p.cards.length)
  })
  it('names no gendered pronouns', () => {
    expect(JSON.stringify(data)).not.toMatch(/\b(he|she|his|her|him|hers)\b/i)
  })
})
