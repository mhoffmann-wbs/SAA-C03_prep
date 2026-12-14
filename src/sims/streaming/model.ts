// Streaming ingestion: (1) the shard arithmetic for a provisioned Kinesis data
// stream, using the per-shard limits the lessons state, (2) a pipeline checker
// that says which Brightwater requirements a chosen ingest, process, deliver,
// catalogue and query path meets or breaks, and (3) a rule that maps a data
// need to the service that fits it. Event rates and record sizes are
// illustrative Brightwater numbers; only the per-shard limits and the service
// behaviour are AWS facts, and they come from lessons 3.5 and 2.1.
import { z } from 'zod'

const nonEmpty = z.string().trim().min(1)
const id = z.string().regex(/^[a-z][a-z0-9-]*$/)

// ---------------------------------------------------------------- shard sizing

export const sizingSchema = z.object({
  /** Megabytes per second one provisioned shard accepts for writes. */
  writeMbPerShard: z.number().positive(),
  /** Records per second one shard accepts. */
  recordsPerShard: z.number().int().positive(),
  /** Megabytes per second one shard serves to readers (shared, or per fan-out consumer). */
  readMbPerShard: z.number().positive(),
  /** What a new on-demand stream starts with, per second. */
  onDemandStart: z.object({ writeMb: z.number().positive(), readMb: z.number().positive() }),
  /** The sale peak is this many times normal or more: traffic is unpredictable and spiky. */
  spikyAt: z.number().gt(1),
  /** Illustrative Brightwater defaults. */
  defaults: z.object({
    eventsPerSec: z.number().positive(),
    recordKb: z.number().positive(),
    consumers: z.number().int().min(1),
    peakMultiple: z.number().min(1),
  }),
})
export type Sizing = z.infer<typeof sizingSchema>

export interface SizingInput {
  eventsPerSec: number
  recordKb: number
  consumers: number
  enhancedFanOut: boolean
  /** Megabytes per second one shard accepts for writes. */
  writeMbPerShard: number
}

export type Binding = 'write-size' | 'write-records' | 'read'

export interface SizingResult {
  writeMb: number
  byWriteSize: number
  byWriteRecords: number
  /** Total megabytes per second the readers need from the stream. */
  readDemandMb: number
  byRead: number
  shards: number
  binding: Binding
}

const ceil = (x: number) => Math.max(1, Math.ceil(x - 1e-9))

/**
 * Shards for a provisioned stream: divide each demand by its per-shard limit,
 * round up, and the largest figure wins. Standard readers share a shard's read
 * limit, so their demand adds up. With enhanced fan-out each consumer has its
 * own read throughput per shard, so reads need only the stream's own rate.
 */
export function sizeStream(sp: Sizing, input: SizingInput): SizingResult {
  const writeMb = (input.eventsPerSec * input.recordKb) / 1000
  const byWriteSize = ceil(writeMb / input.writeMbPerShard)
  const byWriteRecords = ceil(input.eventsPerSec / sp.recordsPerShard)
  const readDemandMb = input.enhancedFanOut ? writeMb : writeMb * input.consumers
  const byRead = ceil(readDemandMb / sp.readMbPerShard)
  const shards = Math.max(byWriteSize, byWriteRecords, byRead)
  const binding: Binding = byWriteSize === shards ? 'write-size' : byWriteRecords === shards ? 'write-records' : 'read'
  return { writeMb, byWriteSize, byWriteRecords, readDemandMb, byRead, shards, binding }
}

/** On-demand mode for spiky, unpredictable traffic; provisioned for steady, predictable traffic. */
export function recommendMode(sp: Sizing, peakMultiple: number): 'on-demand' | 'provisioned' {
  return peakMultiple >= sp.spikyAt ? 'on-demand' : 'provisioned'
}

// ------------------------------------------------------------ pipeline builder

export const INGEST = ['kds', 'firehose', 'msk'] as const
export const PROCESS = ['none', 'lambda', 'flink'] as const
export const DELIVER = ['none', 'firehose-json', 'firehose-parquet'] as const
export const CATALOG = ['none', 'glue'] as const
export const QUERY = ['none', 'athena', 'redshift', 'quick'] as const
export const RETENTION = ['24h', '7d', '365d'] as const
export const RETENTION_DAYS: Record<(typeof RETENTION)[number], number> = { '24h': 1, '7d': 7, '365d': 365 }

export type Pipeline = {
  ingest: (typeof INGEST)[number]
  retention: (typeof RETENTION)[number]
  process: (typeof PROCESS)[number]
  deliver: (typeof DELIVER)[number]
  catalog: (typeof CATALOG)[number]
  query: (typeof QUERY)[number]
}

export const REQUIREMENTS = [
  'lake-no-code',
  'replay-week',
  'many-readers',
  'live-metrics',
  'transform',
  'kafka',
  'sql-lake',
  'dashboards',
  'cheap-queries',
  'warehouse-bi',
] as const
export type Requirement = (typeof REQUIREMENTS)[number]

export const PROBLEMS = ['flink-source', 'parquet-schema', 'query-needs-data', 'query-needs-catalog', 'firehose-from-kafka'] as const
export type Problem = (typeof PROBLEMS)[number]

const fromStream = (p: Pipeline) => p.ingest === 'kds' || p.ingest === 'msk'
const delivers = (p: Pipeline) => p.deliver !== 'none'

/** Does the pipeline meet the requirement? Each rule is a fact from lesson 3.5. */
export function meets(req: Requirement, p: Pipeline): boolean {
  switch (req) {
    // Firehose delivers to S3 with nothing to write or run; Lambda or Flink is code to own.
    case 'lake-no-code':
      return delivers(p) && p.ingest !== 'msk' && p.process === 'none'
    // Records stay in a Data Streams stream for the retention period; the default is 24 hours.
    case 'replay-week':
      return p.ingest === 'kds' && RETENTION_DAYS[p.retention] >= 7
    // Several consumers reading the same data need a stream, not a direct Firehose put.
    case 'many-readers':
      return fromStream(p)
    case 'live-metrics':
      return p.process === 'flink' && fromStream(p)
    case 'transform':
      return p.process === 'lambda' || p.process === 'flink'
    case 'kafka':
      return p.ingest === 'msk'
    // Athena reads S3 through the Glue Data Catalog.
    case 'sql-lake':
      return (p.query === 'athena' || p.query === 'quick') && delivers(p) && p.catalog === 'glue' && p.ingest !== 'msk'
    case 'dashboards':
      return p.query === 'quick' && meets('sql-lake', p)
    case 'cheap-queries':
      return p.deliver === 'firehose-parquet'
    case 'warehouse-bi':
      return p.query === 'redshift' && delivers(p)
  }
}

/** Choices that can't work together, each with a reason from the lesson. */
export function problems(p: Pipeline): Problem[] {
  const out: Problem[] = []
  if (p.process === 'flink' && p.ingest === 'firehose') out.push('flink-source')
  if (p.deliver === 'firehose-parquet' && p.catalog !== 'glue') out.push('parquet-schema')
  if (p.query !== 'none' && !delivers(p)) out.push('query-needs-data')
  if ((p.query === 'athena' || p.query === 'quick') && delivers(p) && p.catalog !== 'glue') out.push('query-needs-catalog')
  if (p.ingest === 'msk' && delivers(p)) out.push('firehose-from-kafka')
  return out
}

// ---------------------------------------------------------------- placement

export const SERVICES = [
  'kds',
  'firehose',
  'flink',
  'msk',
  'lambda',
  'glue',
  'athena',
  'redshift',
  'quick',
  'lake-formation',
] as const
export type Service = (typeof SERVICES)[number]

export const NEEDS = [
  'kafka',
  'column-permissions',
  'dashboards',
  'warehouse',
  'adhoc-sql',
  'schema-discovery',
  'live-aggregates',
  'several-readers',
  'record-code',
  'deliver-to-lake',
] as const
export type Need = (typeof NEEDS)[number]

/**
 * The service a data need points to. Kafka means MSK. Column-level permissions
 * are Lake Formation. Dashboards without SQL are Quick Sight; heavy repeated
 * BI on a warehouse is Redshift; ad hoc SQL on S3 is Athena; discovering a
 * schema is Glue. On a stream, continuous computation is Flink, several readers
 * or replay is Data Streams, per-record code is Lambda, and plain delivery to
 * the lake is Firehose.
 */
export function recommend(needs: readonly Need[]): Service {
  const has = (n: Need) => needs.includes(n)
  if (has('kafka')) return 'msk'
  if (has('column-permissions')) return 'lake-formation'
  if (has('dashboards')) return 'quick'
  if (has('warehouse')) return 'redshift'
  if (has('adhoc-sql')) return 'athena'
  if (has('schema-discovery')) return 'glue'
  if (has('live-aggregates')) return 'flink'
  if (has('several-readers')) return 'kds'
  if (has('record-code')) return 'lambda'
  return 'firehose'
}

// ------------------------------------------------------------------- params

const stageOption = <T extends readonly [string, ...string[]]>(ids: T) =>
  z.array(z.object({ id: z.enum(ids), label: nonEmpty, note: nonEmpty })).length(ids.length)

export const paramsSchema = z.object({
  sizing: sizingSchema,
  stages: z.object({
    ingest: stageOption(INGEST),
    retention: z.array(z.object({ id: z.enum(RETENTION), label: nonEmpty })).length(RETENTION.length),
    process: stageOption(PROCESS),
    deliver: stageOption(DELIVER),
    catalog: stageOption(CATALOG),
    query: stageOption(QUERY),
  }),
  requirements: z.array(z.object({ id: z.enum(REQUIREMENTS), label: nonEmpty, met: nonEmpty, miss: nonEmpty })).length(REQUIREMENTS.length),
  problems: z.array(z.object({ id: z.enum(PROBLEMS), text: nonEmpty })).length(PROBLEMS.length),
  defaultRequirements: z.array(z.enum(REQUIREMENTS)).min(1),
  services: z.array(z.object({ id: z.enum(SERVICES), label: nonEmpty })).length(SERVICES.length),
  needs: z.array(z.object({ id: z.enum(NEEDS), label: nonEmpty })).length(NEEDS.length),
  cards: z.array(z.object({ id, text: nonEmpty, needs: z.array(z.enum(NEEDS)).min(1), answer: z.enum(SERVICES), why: nonEmpty })).min(8),
})
export type StreamingParams = z.infer<typeof paramsSchema>

export const DEFAULT_PIPELINE: Pipeline = {
  ingest: 'firehose',
  retention: '24h',
  process: 'none',
  deliver: 'firehose-json',
  catalog: 'none',
  query: 'none',
}
