import { useState } from 'react'
import { Bar, Choice, Illustrative, Panel, Placement, Slider, Stat } from '../ui'
import {
  type Binding,
  DEFAULT_PIPELINE,
  type Pipeline,
  type Requirement,
  type StreamingParams,
  meets,
  problems,
  recommendMode,
  sizeStream,
} from './model'

const num = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 2 })

const BINDING_TEXT: Record<Binding, string> = {
  'write-size': 'The write size limit sets the shard count.',
  'write-records': 'The 1,000 records per second limit sets the shard count.',
  read: 'The read limit sets the shard count, because the readers share it.',
}

export default function StreamingSim({ params }: { params: StreamingParams }) {
  return (
    <div className="space-y-6">
      <ShardSizing sp={params.sizing} />
      <PipelineBuilder params={params} />
      <Placement title="Place Brightwater's data needs" noun="data needs" options={params.services} cards={params.cards} />
    </div>
  )
}

function ShardSizing({ sp }: { sp: StreamingParams['sizing'] }) {
  const [events, setEvents] = useState(sp.defaults.eventsPerSec)
  const [kb, setKb] = useState(sp.defaults.recordKb)
  const [consumers, setConsumers] = useState(sp.defaults.consumers)
  const [efo, setEfo] = useState(false)
  const [peak, setPeak] = useState(sp.defaults.peakMultiple)
  const input = { eventsPerSec: events, recordKb: kb, consumers, enhancedFanOut: efo, writeMbPerShard: sp.writeMbPerShard }
  const now = sizeStream(sp, input)
  const atPeak = sizeStream(sp, { ...input, eventsPerSec: events * peak })
  const mode = recommendMode(sp, peak)
  const max = Math.max(now.byWriteSize, now.byWriteRecords, now.byRead)

  return (
    <Panel title="Size a Kinesis data stream">
      <p className="mb-4 text-sm text-slate-600">
        Brightwater's clickstream goes into a provisioned Kinesis data stream. How many shards does it need? Divide each demand by its per-shard limit,
        round up, and the biggest answer wins.
      </p>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <Slider label="Clickstream events per second" value={events} min={100} max={20000} step={100} onChange={setEvents} format={(v) => num(v)} />
          <Slider label="Average record size" value={kb} min={0.5} max={100} step={0.5} onChange={setKb} format={(v) => `${num(v)} KB`} />
          <Slider label="Standard consumers reading the stream" value={consumers} min={1} max={6} step={1} onChange={setConsumers} />
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={efo} onChange={(e) => setEfo(e.target.checked)} className="mt-1 accent-brand" />
            <span>Enhanced fan-out: each consumer gets its own read throughput</span>
          </label>
          <Slider
            label="Flash-sale peak, as a multiple of normal"
            value={peak}
            min={1}
            max={10}
            step={1}
            onChange={setPeak}
            format={(v) => `${v} times`}
          />
        </div>
        <div className="space-y-3">
          <div role="status" aria-label="Shard sizing" className="space-y-3">
            <Stat label="Shards needed" value={String(now.shards)} note={BINDING_TEXT[now.binding]} />
            <Bar label="Write size" fraction={now.byWriteSize / max} text={String(now.byWriteSize)} muted={now.binding !== 'write-size'} />
            <Bar label="Write records" fraction={now.byWriteRecords / max} text={String(now.byWriteRecords)} muted={now.binding !== 'write-records'} />
            <Bar label="Reads" fraction={now.byRead / max} text={String(now.byRead)} muted={now.binding !== 'read'} />
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>
                Writes: {num(events)} events x {num(kb)} KB = {num(now.writeMb)} MB per second. At {num(sp.writeMbPerShard)} MB per shard that is{' '}
                {now.byWriteSize} shards.
              </li>
              <li>
                Records: {num(events)} events per second at {num(sp.recordsPerShard)} records per shard is {now.byWriteRecords} shards.
              </li>
              <li>
                Reads:{' '}
                {efo
                  ? `with enhanced fan-out each consumer has its own ${num(sp.readMbPerShard)} MB per second per shard, so the stream's ${num(now.writeMb)} MB per second needs ${now.byRead} shards.`
                  : `${consumers} standard ${consumers === 1 ? 'consumer reads' : 'consumers read'} ${num(now.writeMb)} MB per second each, ${num(now.readDemandMb)} MB per second in total. They share ${num(sp.readMbPerShard)} MB per second per shard, so that is ${now.byRead} shards.`}
              </li>
            </ul>
          </div>
          <div aria-live="polite" className="rounded border border-brand bg-brand/10 p-3 text-sm">
            <p>
              At {peak} times normal ({num(events * peak)} events per second) the stream would need <strong>{atPeak.shards} shards</strong>.
            </p>
            {mode === 'on-demand' ? (
              <p className="mt-1">
                Sale traffic this spiky is unpredictable. <strong>On-demand mode</strong> avoids the planning: Kinesis manages shards and scales as traffic
                changes. A new on-demand stream starts at {sp.onDemandStart.writeMb} MB per second of writes and {sp.onDemandStart.readMb} MB per second
                of reads.
              </p>
            ) : (
              <p className="mt-1">
                Traffic this steady and predictable suits <strong>provisioned mode</strong>: you set {now.shards} shards and keep cost control. Raise the
                peak to {sp.spikyAt} times or more to see when on-demand is the better fit.
              </p>
            )}
          </div>
        </div>
      </div>
      <div className="mt-4">
        <Illustrative>
          Illustrative: the event rates and record sizes are made-up Brightwater numbers. The per-shard limits are AWS facts from the lessons, linked below.
          Sizes are treated as megabytes per second.
        </Illustrative>
      </div>
    </Panel>
  )
}

function PipelineBuilder({ params }: { params: StreamingParams }) {
  const [p, setP] = useState<Pipeline>(DEFAULT_PIPELINE)
  const [wanted, setWanted] = useState<Requirement[]>(params.defaultRequirements)
  const set = <K extends keyof Pipeline>(key: K, value: Pipeline[K]) => setP((x) => ({ ...x, [key]: value }))
  const toggle = (id: Requirement) => setWanted((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]))
  const issues = problems(p)
  const st = params.stages
  const note = (opts: readonly { id: string; note: string }[], id: string) => opts.find((o) => o.id === id)!.note
  const chosen = params.requirements.filter((r) => wanted.includes(r.id))
  const metCount = chosen.filter((r) => meets(r.id, p)).length

  return (
    <Panel title="Build a pipeline from ingest to query">
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-4">
          <div>
            <Choice label="1. Ingest" value={p.ingest} options={st.ingest} onChange={(v) => set('ingest', v)} />
            <p className="mt-1 text-xs text-slate-500">{note(st.ingest, p.ingest)}</p>
          </div>
          <div>
            <Choice label="Data Streams retention" value={p.retention} options={st.retention} onChange={(v) => set('retention', v)} />
            <p className="mt-1 text-xs text-slate-500">Used only when you ingest with Data Streams.</p>
          </div>
          <div>
            <Choice label="2. Process" value={p.process} options={st.process} onChange={(v) => set('process', v)} />
            <p className="mt-1 text-xs text-slate-500">{note(st.process, p.process)}</p>
          </div>
          <div>
            <Choice label="3. Deliver" value={p.deliver} options={st.deliver} onChange={(v) => set('deliver', v)} />
            <p className="mt-1 text-xs text-slate-500">{note(st.deliver, p.deliver)}</p>
          </div>
          <div>
            <Choice label="4. Catalog" value={p.catalog} options={st.catalog} onChange={(v) => set('catalog', v)} />
            <p className="mt-1 text-xs text-slate-500">{note(st.catalog, p.catalog)}</p>
          </div>
          <div>
            <Choice label="5. Query" value={p.query} options={st.query} onChange={(v) => set('query', v)} />
            <p className="mt-1 text-xs text-slate-500">{note(st.query, p.query)}</p>
          </div>
        </div>
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium">What must the pipeline do?</legend>
            {params.requirements.map((r) => (
              <label key={r.id} className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={wanted.includes(r.id)} onChange={() => toggle(r.id)} className="mt-1 accent-brand" />
                <span>{r.label}</span>
              </label>
            ))}
          </fieldset>
          <div role="status" aria-label="Pipeline check" className="space-y-3">
            <p className="font-semibold">{chosen.length === 0 ? 'Tick at least one requirement.' : `${metCount} of ${chosen.length} requirements met`}</p>
            {issues.length > 0 && (
              <ul className="space-y-1 rounded border border-red-300 bg-red-50 p-3 text-sm">
                {issues.map((i) => (
                  <li key={i}>{params.problems.find((x) => x.id === i)!.text}</li>
                ))}
              </ul>
            )}
            <ul className="space-y-2">
              {chosen.map((r) => {
                const ok = meets(r.id, p)
                return (
                  <li key={r.id} className={`rounded border p-2 text-sm ${ok ? 'border-green-600 bg-green-50' : 'border-red-600 bg-red-50'}`}>
                    <strong className={ok ? 'text-green-600' : 'text-red-600'}>{ok ? '✓ Met.' : '✗ Not met.'}</strong> <em>{r.label}.</em> {ok ? r.met : r.miss}
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      </div>
    </Panel>
  )
}
