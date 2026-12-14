import { describe, expect, it } from 'vitest'
import data from '../../content/sims/failure-map.json'
import { DB, DEFAULTS, DESIGN_IDS, FAILURES, NAT, type Failure, type Settings, WEB, meets, minimumDesign, paramsSchema, simulate } from './model'

const params = paramsSchema.parse(data.params)
const run = (o: Partial<Settings>, f: Failure) => simulate({ ...DEFAULTS, ...o }, f)
const state = (r: ReturnType<typeof run>, id: string) => r.components.find((c) => c.id === id)?.state
const MULTI_AZ: Partial<Settings> = { web: 'two-az', db: 'multi-az', nat: 'per-az' }

describe('failure map model', () => {
  it('has nothing failing when nothing fails', () => {
    for (const web of WEB) expect(run({ web, db: 'multi-az', nat: 'per-az' }, 'none').status).toBe('up')
  })

  it('replaces a failed instance without losing the shop, in any design', () => {
    for (const web of WEB) {
      const r = run({ web, db: 'multi-az' }, 'instance')
      expect(state(r, 'web-a')).toBe('recovering')
      expect(r.status).toBe('degraded')
    }
  })

  it('loses a single-AZ design with its AZ, and a two-AZ design survives', () => {
    expect(run({}, 'az-a').status).toBe('down')
    expect(run({}, 'az-a').headline).toBe('headline.noWeb')
    const r = run(MULTI_AZ, 'az-a')
    expect(r.status).toBe('degraded')
    expect(r.serving).toBe('r1')
    expect(state(r, 'web-b')).toBe('up')
    expect(state(r, 'db-b')).toBe('recovering')
  })

  it('loses the database with its AZ when it is single-AZ, even with web in two AZs', () => {
    const r = run({ web: 'two-az', nat: 'per-az' }, 'az-a')
    expect(state(r, 'db-a')).toBe('down')
    expect(r.status).toBe('down')
    expect(r.headline).toBe('headline.noDb')
  })

  it('fails over Multi-AZ and Aurora automatically when the primary fails', () => {
    for (const db of ['multi-az', 'aurora'] as const) {
      const r = run({ db }, 'database')
      expect(state(r, 'db-b')).toBe('recovering')
      expect(r.status).toBe('degraded')
      expect(r.needsPerson).toBe(false)
    }
    expect(run({ db: 'single' }, 'database').status).toBe('down')
  })

  it('does not hurt a single-AZ design when the AZ it does not use fails', () => {
    expect(run({}, 'az-b').status).toBe('up')
    expect(run({ db: 'multi-az' }, 'az-b').status).toBe('degraded') // standby lost
    expect(state(run({ db: 'multi-az' }, 'az-b'), 'db-b')).toBe('down')
  })

  it('cuts AZ B off when one shared NAT gateway sits in the failed AZ A', () => {
    const shared = run({ ...MULTI_AZ, nat: 'one' }, 'az-a')
    expect(state(shared, 'web-b')).toBe('cut-off')
    expect(shared.paymentsAtRisk).toBe(true)
    expect(shared.headline).toBe('headline.cutoff')
    for (const nat of ['per-az', 'regional'] as const) {
      const r = run({ ...MULTI_AZ, nat }, 'az-a')
      expect(state(r, 'web-b')).toBe('up')
      expect(r.paymentsAtRisk).toBe(false)
    }
    // Losing AZ B does not touch a NAT gateway that lives in AZ A.
    expect(run({ ...MULTI_AZ, nat: 'one' }, 'az-b').paymentsAtRisk).toBe(false)
  })

  it('survives no Region loss inside one Region', () => {
    for (const web of ['one-az', 'two-az'] as const) for (const db of DB) expect(run({ web, db, replica: true, promoted: true }, 'region').status).toBe('down')
  })

  it('survives a Region loss with web in two Regions only when a replica is promoted', () => {
    const base: Partial<Settings> = { web: 'two-region', db: 'multi-az', nat: 'per-az' }
    const noReplica = run(base, 'region')
    expect(noReplica.status).toBe('down')
    expect(noReplica.headline).toBe('headline.noDbR2')
    const waiting = run({ ...base, replica: true }, 'region')
    expect(waiting.status).toBe('down')
    expect(waiting.needsPerson).toBe(true)
    expect(state(waiting, 'db-r2')).toBe('manual')
    const promoted = run({ ...base, replica: true, promoted: true }, 'region')
    expect(promoted.status).toBe('degraded')
    expect(promoted.serving).toBe('r2')
    expect(state(promoted, 'web-r2')).toBe('recovering')
    expect(state(promoted, 'db-r2')).toBe('recovering')
  })

  it('keeps traffic in Region 1 on an AZ loss in the two-Region design', () => {
    const r = run({ web: 'two-region', db: 'multi-az', nat: 'per-az', replica: true }, 'az-a')
    expect(r.serving).toBe('r1')
    expect(state(r, 'web-r2')).toBe('standby')
    expect(r.needsPerson).toBe(false)
  })

  it('uses only notes the content defines, and defines no unused note', () => {
    const used = new Set<string>()
    for (const web of WEB) for (const db of DB) for (const nat of NAT) for (const replica of [false, true]) for (const promoted of [false, true]) for (const f of FAILURES) {
      const r = simulate({ web, db, nat, replica, promoted }, f)
      used.add(r.headline)
      for (const c of r.components) used.add(c.note)
    }
    expect([...used].filter((k) => !(k in params.notes))).toEqual([])
    expect(Object.keys(params.notes).filter((k) => !used.has(k))).toEqual([])
  })

  it('lists options in the model order and designs that use every option id', () => {
    expect(params.designs.map((d) => d.id)).toEqual([...DESIGN_IDS])
  })
})

describe('failure map placement round', () => {
  it('gives every card the simplest design that meets it', () => {
    expect(params.cards.filter((c) => minimumDesign(c, params.designs) !== c.answer).map((c) => c.id)).toEqual([])
  })

  it('uses every design at least once', () => {
    expect(new Set(params.cards.map((c) => c.answer))).toEqual(new Set(DESIGN_IDS))
  })

  it('has no design that survives a Region loss with no manual step', () => {
    const card = { failure: 'region' as const, allowManual: false, needsOutbound: false }
    expect(params.designs.some((d) => meets(d.settings, card))).toBe(false)
  })

  it('needs a NAT gateway per AZ for the outbound card, not just a second AZ', () => {
    const card = params.cards.find((c) => c.needsOutbound)!
    const shared = { ...params.designs[1]!.settings, nat: 'one' as const }
    expect(meets(shared, card)).toBe(false)
    expect(meets(params.designs[1]!.settings, card)).toBe(true)
  })
})
