import { describe, expect, it } from 'vitest'
import data from '../../content/sims/databases.json'
import { DEFAULTS, OPTIONS, STORES, TRAITS, type Settings, headline, hitRate, paramsSchema, recommend, simulate, storeOf } from './model'

const params = paramsSchema.parse(data.params)
const reads = params.reads
const base = DEFAULTS(reads)
const run = (o: Partial<Settings> = {}) => simulate({ ...base, ...o }, reads)

describe('engine rule', () => {
  it('maps traits to engines', () => {
    expect(recommend([])).toBeNull()
    expect(recommend(['spiky'])).toBeNull()
    expect(recommend(['relational'])).toBe('aurora')
    expect(recommend(['relational', 'spiky'])).toBe('aurora-serverless')
    expect(recommend(['relational', 'licensed'])).toBe('rds')
    expect(recommend(['keyvalue', 'spiky'])).toBe('dynamodb')
    expect(recommend(['keyvalue', 'dynamo-cache'])).toBe('dax')
    expect(recommend(['relational', 'cache'])).toBe('elasticache')
    expect(recommend(['analytics', 'relational'])).toBe('redshift')
  })

  it('gives every workload the engine its traits lead to, and uses every option', () => {
    expect(params.workloads.filter((w) => recommend(w.traits) !== w.answer).map((w) => w.id)).toEqual([])
    expect(new Set(params.workloads.map((w) => w.answer)).size).toBe(OPTIONS.length)
  })

  it('lists options and traits in the model order', () => {
    expect(params.options.map((o) => o.id)).toEqual([...OPTIONS])
    expect(params.traits.map((t) => t.id)).toEqual([...TRAITS])
    expect(reads.stores.map((s) => s.id)).toEqual([...STORES])
  })
})

describe('read scaling model', () => {
  it('is deterministic and starts with an overloaded primary', () => {
    expect(run()).toEqual(run())
    expect(run().overloaded).toBe(true)
    expect(headline(run())).toMatch(/overloaded/)
  })

  it('lowers the primary load with every replica when reads are routed to them', () => {
    let prev = run().primaryLoad
    for (let n = 1; n <= storeOf(reads, 'rds').maxReplicas; n++) {
      const load = run({ replicas: n }).primaryLoad
      expect(load, `${n} replicas`).toBeLessThan(prev)
      prev = load
    }
    expect(run({ replicas: 5 }).overloaded).toBe(false)
    expect(run({ replicas: 5 }).latencyMs).toBeLessThan(run().latencyMs)
  })

  it('does nothing for the primary when the application does not use the replicas', () => {
    expect(run({ replicas: 4, routeReads: false }).primaryLoad).toBe(run().primaryLoad)
  })

  it('cannot fix a write bottleneck with replicas', () => {
    const writes = { writesPerSecond: 280, readsPerSecond: 0 }
    expect(run({ ...writes, replicas: 5 }).primaryLoad).toBe(run({ ...writes }).primaryLoad)
    expect(run({ ...writes, replicas: 5 }).overloaded).toBe(true)
  })

  it('has a cache with a higher hit rate lower latency and load', () => {
    const low = run({ strategy: 'lazy', repeatShare: 0.3 })
    const high = run({ strategy: 'lazy', repeatShare: 0.9 })
    expect(high.hitRate).toBeGreaterThan(low.hitRate)
    expect(high.latencyMs).toBeLessThan(low.latencyMs)
    expect(high.primaryLoad).toBeLessThan(low.primaryLoad)
    expect(run({ strategy: 'lazy' }).primaryLoad).toBeLessThan(run().primaryLoad)
    expect(run({ strategy: 'none' }).hitRate).toBe(0)
  })

  it('has a small cache do the work of several replicas for repeated reads', () => {
    expect(run({ strategy: 'lazy', ttlSeconds: 300, replicas: 0 }).overloaded).toBe(false)
    expect(run({ replicas: 3 }).overloaded).toBe(true)
  })

  it('raises hit rate and staleness with a longer TTL under lazy loading', () => {
    const short = run({ strategy: 'lazy', ttlSeconds: 15 })
    const long = run({ strategy: 'lazy', ttlSeconds: 600 })
    expect(long.hitRate).toBeGreaterThan(short.hitRate)
    expect(long.staleSeconds).toBeGreaterThan(short.staleSeconds)
    expect(long.dbReads).toBeLessThan(short.dbReads)
  })

  it('keeps a write-through cache fresh at the cost of a second write', () => {
    const lazy = run({ strategy: 'lazy' })
    const wt = run({ strategy: 'write-through' })
    expect(wt.staleSeconds).toBe(0)
    expect(lazy.staleSeconds).toBeGreaterThan(0)
    expect(wt.cacheWrites).toBe(base.writesPerSecond)
    expect(lazy.cacheWrites).toBe(0)
    expect(wt.hitRate).toBeGreaterThan(lazy.hitRate)
    expect(hitRate({ ...base, strategy: 'write-through' }, reads)).toBeLessThanOrEqual(base.repeatShare)
  })

  it('makes a hit faster than a database read, and a lazy miss slower than a plain read', () => {
    const st = storeOf(reads, 'rds')
    const idle = { readsPerSecond: 10, writesPerSecond: 0 }
    expect(run({ ...idle, strategy: 'lazy', repeatShare: 1, ttlSeconds: 3600 }).latencyMs).toBeLessThan(st.readMs)
    expect(run({ ...idle, strategy: 'lazy', repeatShare: 0 }).latencyMs).toBeGreaterThan(run({ ...idle }).latencyMs)
  })

  it('limits each store to what it offers', () => {
    const dyn = run({ store: 'dynamodb', replicas: 5, strategy: 'lazy' })
    expect(dyn.instances).toBe(1)
    expect(dyn.replicaStale).toBe(false)
    expect(run({ store: 'dynamodb', strategy: 'write-through' }).latencyMs).toBeLessThan(run({ store: 'dynamodb' }).latencyMs)
    expect(run({ store: 'aurora', replicas: 99 }).instances).toBe(1 + storeOf(reads, 'aurora').maxReplicas)
  })
})
