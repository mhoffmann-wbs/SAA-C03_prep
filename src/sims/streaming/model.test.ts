import { describe, expect, it } from 'vitest'
import data from '../../content/sims/streaming.json'
import {
  CATALOG,
  DEFAULT_PIPELINE,
  DELIVER,
  INGEST,
  NEEDS,
  PROBLEMS,
  PROCESS,
  QUERY,
  type Pipeline,
  REQUIREMENTS,
  SERVICES,
  meets,
  paramsSchema,
  problems,
  recommend,
  recommendMode,
  sizeStream,
} from './model'

const params = paramsSchema.parse(data.params)
const sp = params.sizing
const size = (o: Partial<Parameters<typeof sizeStream>[1]>) =>
  sizeStream(sp, { eventsPerSec: 1000, recordKb: 1, consumers: 1, enhancedFanOut: false, writeMbPerShard: 1, ...o })
const pipe = (o: Partial<Pipeline>): Pipeline => ({ ...DEFAULT_PIPELINE, ...o })
const full = pipe({ ingest: 'kds', retention: '365d', process: 'flink', deliver: 'firehose-parquet', catalog: 'glue', query: 'quick' })

describe('shard sizing', () => {
  it("matches lesson 3.5's worked examples", () => {
    // 6 MB per second in 2,500 records per second: size needs 6 shards, records need 3, so 6.
    const a = size({ eventsPerSec: 2500, recordKb: 2.4 })
    expect(a.byWriteSize).toBe(6)
    expect(a.byWriteRecords).toBe(3)
    expect(a.shards).toBe(6)
    // 3,200 small records per second, about 0.8 MB per second: records decide, 4 shards.
    const b = size({ eventsPerSec: 3200, recordKb: 0.25 })
    expect(b.byWriteSize).toBe(1)
    expect(b.shards).toBe(4)
    expect(b.binding).toBe('write-records')
  })

  it('lets standard consumers share the read limit, and enhanced fan-out lift it', () => {
    const shared = size({ eventsPerSec: 2000, recordKb: 2, consumers: 3 })
    expect(shared.readDemandMb).toBe(12)
    expect(shared.byRead).toBe(6)
    expect(shared.binding).toBe('read')
    const efo = size({ eventsPerSec: 2000, recordKb: 2, consumers: 3, enhancedFanOut: true })
    expect(efo.byRead).toBe(2)
    expect(efo.shards).toBeLessThan(shared.shards)
    expect(efo.binding).toBe('write-size')
  })

  it('takes the largest of the three demands and never fewer than one shard', () => {
    for (const eventsPerSec of [100, 900, 2500, 20000]) {
      for (const consumers of [1, 3, 6]) {
        const r = size({ eventsPerSec, recordKb: 3, consumers })
        expect(r.shards).toBe(Math.max(r.byWriteSize, r.byWriteRecords, r.byRead))
        expect(r.shards).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it('has defaults where reads decide, and enhanced fan-out moves the limit to writes', () => {
    const input = { eventsPerSec: sp.defaults.eventsPerSec, recordKb: sp.defaults.recordKb, consumers: sp.defaults.consumers, writeMbPerShard: sp.writeMbPerShard }
    expect(sizeStream(sp, { ...input, enhancedFanOut: false }).binding).toBe('read')
    expect(sizeStream(sp, { ...input, enhancedFanOut: true }).binding).toBe('write-size')
  })

  it('suggests on-demand for spiky traffic and provisioned for steady traffic', () => {
    expect(recommendMode(sp, 1)).toBe('provisioned')
    expect(recommendMode(sp, sp.spikyAt)).toBe('on-demand')
    expect(recommendMode(sp, sp.defaults.peakMultiple)).toBe('on-demand')
  })
})

describe('pipeline checker', () => {
  it('lists every stage option and requirement in the model order', () => {
    expect(params.stages.ingest.map((o) => o.id)).toEqual([...INGEST])
    expect(params.stages.process.map((o) => o.id)).toEqual([...PROCESS])
    expect(params.stages.deliver.map((o) => o.id)).toEqual([...DELIVER])
    expect(params.stages.catalog.map((o) => o.id)).toEqual([...CATALOG])
    expect(params.stages.query.map((o) => o.id)).toEqual([...QUERY])
    expect(params.requirements.map((r) => r.id)).toEqual([...REQUIREMENTS])
    expect(params.problems.map((r) => r.id)).toEqual([...PROBLEMS])
  })

  it('meets no-code delivery with Firehose alone, and breaks it with code in the path', () => {
    expect(meets('lake-no-code', DEFAULT_PIPELINE)).toBe(true)
    expect(meets('lake-no-code', pipe({ process: 'lambda' }))).toBe(false)
    expect(meets('lake-no-code', pipe({ deliver: 'none' }))).toBe(false)
  })

  it('cannot both have no code and transform each record', () => {
    for (const ingest of INGEST) {
      for (const process of PROCESS) {
        for (const deliver of DELIVER) {
          const p = pipe({ ingest, process, deliver })
          expect(meets('lake-no-code', p) && meets('transform', p)).toBe(false)
        }
      }
    }
  })

  it('needs Data Streams with a week of retention to replay a week', () => {
    expect(meets('replay-week', pipe({ ingest: 'kds', retention: '24h' }))).toBe(false)
    expect(meets('replay-week', pipe({ ingest: 'kds', retention: '7d' }))).toBe(true)
    expect(meets('replay-week', pipe({ ingest: 'firehose', retention: '365d' }))).toBe(false)
  })

  it('needs a stream for several readers and for continuous metrics', () => {
    expect(meets('many-readers', DEFAULT_PIPELINE)).toBe(false)
    expect(meets('many-readers', pipe({ ingest: 'kds' }))).toBe(true)
    expect(meets('live-metrics', pipe({ ingest: 'kds', process: 'flink' }))).toBe(true)
    expect(meets('live-metrics', pipe({ ingest: 'kds', process: 'lambda' }))).toBe(false)
    expect(meets('kafka', pipe({ ingest: 'msk' }))).toBe(true)
    expect(meets('kafka', pipe({ ingest: 'kds' }))).toBe(false)
  })

  it('needs data in S3 and the catalogue for SQL, and Quick Sight on top for dashboards', () => {
    const lake = pipe({ ingest: 'kds', catalog: 'glue', query: 'athena' })
    expect(meets('sql-lake', lake)).toBe(true)
    expect(meets('sql-lake', { ...lake, catalog: 'none' })).toBe(false)
    expect(meets('sql-lake', { ...lake, deliver: 'none' })).toBe(false)
    expect(meets('sql-lake', { ...lake, query: 'redshift' })).toBe(false)
    expect(meets('dashboards', lake)).toBe(false)
    expect(meets('dashboards', { ...lake, query: 'quick' })).toBe(true)
    expect(meets('warehouse-bi', { ...lake, query: 'redshift' })).toBe(true)
    expect(meets('cheap-queries', lake)).toBe(false)
    expect(meets('cheap-queries', { ...lake, deliver: 'firehose-parquet' })).toBe(true)
  })

  it('reports choices that cannot work together', () => {
    expect(problems(DEFAULT_PIPELINE)).toEqual([])
    expect(problems(full)).toEqual([])
    expect(problems(pipe({ process: 'flink' }))).toContain('flink-source')
    expect(problems(pipe({ deliver: 'firehose-parquet' }))).toContain('parquet-schema')
    expect(problems(pipe({ deliver: 'none', query: 'athena' }))).toContain('query-needs-data')
    expect(problems(pipe({ query: 'athena' }))).toContain('query-needs-catalog')
    expect(problems(pipe({ ingest: 'msk' }))).toContain('firehose-from-kafka')
  })

  it('has one full path that meets every requirement but no code, and the default list can be met together', () => {
    const wanted = REQUIREMENTS.filter((r) => r !== 'lake-no-code' && r !== 'kafka' && r !== 'warehouse-bi')
    expect(wanted.filter((r) => !meets(r, full))).toEqual([])
    expect(params.defaultRequirements.filter((r) => !meets(r, pipe({ catalog: 'glue', deliver: 'firehose-parquet', query: 'athena' })))).toEqual([])
    expect(params.defaultRequirements.every((r) => REQUIREMENTS.includes(r))).toBe(true)
  })
})

describe('placement', () => {
  it('points each need to its service', () => {
    expect(recommend(['deliver-to-lake'])).toBe('firehose')
    expect(recommend(['kafka'])).toBe('msk')
    expect(recommend(['several-readers'])).toBe('kds')
    expect(recommend(['several-readers', 'live-aggregates'])).toBe('flink')
    expect(recommend(['record-code'])).toBe('lambda')
    expect(recommend(['schema-discovery'])).toBe('glue')
    expect(recommend(['adhoc-sql'])).toBe('athena')
    expect(recommend(['warehouse'])).toBe('redshift')
    expect(recommend(['dashboards', 'adhoc-sql'])).toBe('quick')
    expect(recommend(['column-permissions', 'adhoc-sql'])).toBe('lake-formation')
  })

  it('gives every card the service its needs lead to, and uses every option and need', () => {
    expect(params.cards.filter((c) => recommend(c.needs) !== c.answer).map((c) => c.id)).toEqual([])
    expect(new Set(params.cards.map((c) => c.answer))).toEqual(new Set(SERVICES))
    expect(new Set(params.cards.flatMap((c) => c.needs))).toEqual(new Set(NEEDS))
    expect(params.services.map((s) => s.id)).toEqual([...SERVICES])
    expect(params.needs.map((n) => n.id)).toEqual([...NEEDS])
  })
})
