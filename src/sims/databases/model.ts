// Databases and caching: a rule that maps what the data and its access pattern
// look like to the engine that fits (lesson 3.3), and an illustrative model of
// the Brightwater product catalogue under a flash sale, where read replicas
// and a cache take reads off the primary. The rules are the lesson's: replicas
// and caches scale reads, not writes; replication is asynchronous; lazy loading
// can serve stale data until the TTL ends and write-through never does, at the
// price of a second write for every write; a longer TTL raises the hit rate.
// Every rate and latency is illustrative; the model has no randomness.
import { z } from 'zod'

const nonEmpty = z.string().trim().min(1)
const id = z.string().regex(/^[a-z][a-z0-9-]*$/)

export const OPTIONS = ['rds', 'aurora', 'aurora-serverless', 'dynamodb', 'dax', 'elasticache', 'memorydb', 'redshift', 'neptune', 'documentdb', 'keyspaces', 'timeseries'] as const
export type Option = (typeof OPTIONS)[number]

export const TRAITS = ['licensed', 'relational', 'spiky', 'keyvalue', 'analytics', 'graph', 'mongo', 'cassandra', 'timeseries', 'dynamo-cache', 'cache', 'memory-primary'] as const
export type Trait = (typeof TRAITS)[number]

export const STORES = ['rds', 'aurora', 'dynamodb'] as const
export type Store = (typeof STORES)[number]

export const STRATEGIES = ['none', 'lazy', 'write-through'] as const
export type Strategy = (typeof STRATEGIES)[number]

export const paramsSchema = z.object({
  options: z.array(z.object({ id: z.enum(OPTIONS), label: nonEmpty, fit: nonEmpty, watch: nonEmpty })).length(OPTIONS.length),
  traits: z.array(z.object({ id: z.enum(TRAITS), label: nonEmpty })).length(TRAITS.length),
  workloads: z.array(z.object({ id, text: nonEmpty, traits: z.array(z.enum(TRAITS)), answer: z.enum(OPTIONS), why: nonEmpty })).min(12),
  /** The illustrative read-scaling model. Every number here is made up and labelled so. */
  reads: z.object({
    /** Illustrative reads and writes per second at the flash-sale peak. */
    readsPerSecond: z.number().int().positive(),
    writesPerSecond: z.number().int().min(0),
    /** Seconds between repeat reads of one hot item: the larger it is, the more a short TTL misses. */
    repeatGapSeconds: z.number().positive(),
    /** With write-through the cache is filled at write time, so the gap that matters is this many times shorter. */
    writeThroughGapFactor: z.number().gt(0).lt(1),
    /** A cache miss under lazy loading costs a check, a database read and a cache write: this many extra cache trips. */
    lazyMissTrips: z.number().int().min(0),
    stores: z
      .array(
        z.object({
          id: z.enum(STORES),
          label: nonEmpty,
          /** Reads per second one instance (or the table's capacity) serves at full load. */
          primaryCapacity: z.number().int().positive(),
          replicaCapacity: z.number().int().min(0),
          /** Reads a write costs the primary. */
          writeWeight: z.number().positive(),
          /** How many replicas the sim lets you add; 0 means the store has none. */
          maxReplicas: z.number().int().min(0),
          /** Milliseconds for one read when the node is idle. */
          readMs: z.number().positive(),
          cacheName: nonEmpty,
          cacheMs: z.number().positive(),
          strategies: z.array(z.enum(STRATEGIES)).min(1),
          /** What the lesson says about how current a replica is. */
          lagNote: nonEmpty,
        }),
      )
      .length(STORES.length),
  }),
})
export type DatabasesParams = z.infer<typeof paramsSchema>
export type ReadsParams = DatabasesParams['reads']
export type StoreParams = ReadsParams['stores'][number]

/**
 * The engine a workload's traits lead to. Analytics over large data is a
 * columnar warehouse. A special data model (graph, MongoDB documents, Cassandra,
 * time series) goes to its purpose-built service. A durable primary in memory is
 * MemoryDB; a cache in front of DynamoDB is DAX; a cache in front of anything
 * else is ElastiCache. Key-value at any scale is DynamoDB. Relational data is
 * Aurora, Aurora Serverless v2 when the load is spiky, and RDS when the
 * application needs an engine Aurora does not offer. Without a data model
 * there is nothing to recommend.
 */
export function recommend(traits: readonly Trait[]): Option | null {
  const has = (t: Trait) => traits.includes(t)
  if (has('analytics')) return 'redshift'
  if (has('graph')) return 'neptune'
  if (has('mongo')) return 'documentdb'
  if (has('cassandra')) return 'keyspaces'
  if (has('timeseries')) return 'timeseries'
  if (has('memory-primary')) return 'memorydb'
  if (has('dynamo-cache')) return 'dax'
  if (has('cache')) return 'elasticache'
  if (has('keyvalue')) return 'dynamodb'
  if (has('licensed')) return 'rds'
  if (has('relational')) return has('spiky') ? 'aurora-serverless' : 'aurora'
  return null
}

export interface Settings {
  store: Store
  replicas: number
  /** Whether the application sends reads to the replica or reader endpoint. */
  routeReads: boolean
  strategy: Strategy
  ttlSeconds: number
  /** Share of reads that ask for an item that was read before, 0 to 1. */
  repeatShare: number
  readsPerSecond: number
  writesPerSecond: number
}

export const DEFAULTS = (r: ReadsParams): Settings => ({
  store: 'rds',
  replicas: 0,
  routeReads: true,
  strategy: 'none',
  ttlSeconds: 60,
  repeatShare: 0.9,
  readsPerSecond: r.readsPerSecond,
  writesPerSecond: r.writesPerSecond,
})

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

export const storeOf = (r: ReadsParams, which: Store): StoreParams => r.stores.find((s) => s.id === which)!

/** Keep a setting inside what the chosen store allows. */
export function normalize(s: Settings, r: ReadsParams): Settings {
  const st = storeOf(r, s.store)
  return {
    ...s,
    replicas: clamp(Math.round(s.replicas), 0, st.maxReplicas),
    strategy: st.strategies.includes(s.strategy) ? s.strategy : 'none',
    ttlSeconds: clamp(Math.round(s.ttlSeconds), 1, 3600),
    repeatShare: clamp(s.repeatShare, 0, 1),
    readsPerSecond: Math.max(0, Math.round(s.readsPerSecond)),
    writesPerSecond: Math.max(0, Math.round(s.writesPerSecond)),
  }
}

/**
 * Share of reads the cache answers. Only repeat reads can hit, and one is a
 * hit when the item was cached less than a TTL ago, which grows with the TTL
 * and levels off. Write-through fills the cache when data is written, so far
 * fewer first reads miss.
 */
export function hitRate(s: Settings, r: ReadsParams): number {
  if (s.strategy === 'none') return 0
  const gap = r.repeatGapSeconds * (s.strategy === 'write-through' ? r.writeThroughGapFactor : 1)
  return s.repeatShare * (s.ttlSeconds / (s.ttlSeconds + gap))
}

/** Latency of a node at a given load (1 = full): it climbs steeply as the node fills. */
export const loadFactor = (load: number) => 1 / (1 - 0.9 * Math.min(load, 1))

export interface Result {
  hitRate: number
  /** Reads per second that reach the database. */
  dbReads: number
  primaryReads: number
  /** Reads per second on each replica. */
  replicaReads: number
  /** Share of the primary's capacity in use, reads and writes together. Above 1 it is overloaded. */
  primaryLoad: number
  replicaLoad: number
  overloaded: boolean
  /** Average milliseconds per read, across cache hits and database reads. */
  latencyMs: number
  /** The longest a changed item can still be served old from the cache, in seconds. */
  staleSeconds: number
  /** Extra cache writes per second that write-through causes. */
  cacheWrites: number
  /** Database instances running, plus one for a cache. */
  instances: number
  /** True when reads can come back older than the primary's latest write. */
  replicaStale: boolean
}

export function simulate(input: Settings, r: ReadsParams): Result {
  const s = normalize(input, r)
  const st = storeOf(r, s.store)
  const hit = hitRate(s, r)
  const dbReads = s.readsPerSecond * (1 - hit)
  const routed = s.routeReads && s.replicas > 0
  const nodes = routed ? s.replicas + 1 : 1
  const primaryReads = dbReads / nodes
  const replicaReads = routed ? dbReads / nodes : 0
  const primaryLoad = (primaryReads + s.writesPerSecond * st.writeWeight) / st.primaryCapacity
  const replicaLoad = routed && st.replicaCapacity > 0 ? replicaReads / st.replicaCapacity : 0

  const fP = loadFactor(primaryLoad)
  const fR = loadFactor(replicaLoad)
  const dbMs = dbReads === 0 ? st.readMs : (st.readMs * (primaryReads * fP + replicaReads * s.replicas * fR)) / dbReads
  const missTrips = s.strategy === 'lazy' ? r.lazyMissTrips : 0
  const latencyMs = s.readsPerSecond === 0 ? 0 : hit * st.cacheMs + (1 - hit) * (dbMs + missTrips * st.cacheMs)

  return {
    hitRate: hit,
    dbReads,
    primaryReads,
    replicaReads,
    primaryLoad,
    replicaLoad,
    overloaded: primaryLoad > 1 || replicaLoad > 1,
    latencyMs,
    staleSeconds: s.strategy === 'lazy' ? s.ttlSeconds : 0,
    cacheWrites: s.strategy === 'write-through' ? s.writesPerSecond : 0,
    instances: 1 + s.replicas + (s.strategy === 'none' ? 0 : 1),
    replicaStale: routed,
  }
}

/** Whole-run status for the live region. */
export function headline(res: Result): string {
  if (res.overloaded) return 'The primary is overloaded: reads queue up and time out'
  return `Average read ${res.latencyMs < 1 ? res.latencyMs.toFixed(2) : res.latencyMs.toFixed(1)} ms, primary at ${Math.round(res.primaryLoad * 100)}% load`
}
