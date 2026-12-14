import { useState } from 'react'
import { Choice, Illustrative, Panel, Placement, Slider, Stat } from '../ui'
import { DEFAULTS, type DecouplingParams, type Minute, type Mode, type Settings, headline, simulate } from './model'

const MODES = [
  { id: 'direct' as const, label: 'Direct call' },
  { id: 'queue' as const, label: 'SQS queue' },
]

export default function DecouplingSim({ params }: { params: DecouplingParams }) {
  const [s, setS] = useState<Settings>(DEFAULTS)
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setS((cur) => ({ ...cur, [key]: value }))
  const r = simulate(s, params)
  const queue = s.mode === 'queue'
  const slow = queue && s.visibilitySeconds < s.processingSeconds

  return (
    <div className="space-y-6">
      <Panel title="Flash sale settings">
        <div className="grid gap-4 md:grid-cols-2">
          <Choice label="How orders reach the order service" value={s.mode} options={MODES} onChange={(v: Mode) => set('mode', v)} />
          <Slider label="Spike size" value={s.spike} min={1} max={8} step={1} format={(v) => (v === 1 ? 'no spike' : `${v} times normal`)} onChange={(v) => set('spike', v)} hint={`Minutes ${params.spikeStart} to ${params.spikeStart + params.spikeLength - 1} of the run.`} />
        </div>
        {!queue && (
          <p className="mt-3 text-sm text-slate-600">
            The order service handles up to {params.directCapacity} orders a minute. Anything above that gets an error: the order is dropped.
          </p>
        )}
        {queue && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Slider label="Consumers at the start" value={s.startConsumers} min={1} max={params.maxConsumers} step={1} onChange={(v) => set('startConsumers', v)} hint={`Each finishes about ${r.ratePerConsumer} orders a minute.`} />
            <Slider label="Processing time per order" value={s.processingSeconds} min={5} max={120} step={5} format={(v) => `${v} s`} onChange={(v) => set('processingSeconds', v)} />
            <Slider label="Visibility timeout" value={s.visibilitySeconds} min={5} max={180} step={5} format={(v) => `${v} s`} onChange={(v) => set('visibilitySeconds', v)} hint="The queue default is 30 seconds." />
            <Slider label="Poison orders" value={s.poisonPercent} min={0} max={10} step={1} format={(v) => `${v}%`} onChange={(v) => set('poisonPercent', v)} hint="Orders that fail every time they are tried." />
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={s.autoScaling} onChange={(e) => set('autoScaling', e.target.checked)} className="mt-1 accent-brand" />
              <span>
                Auto scaling on backlog per consumer
                <span className="block text-xs text-slate-500">
                  Target {r.targetBacklog} messages per consumer (acceptable wait {params.acceptableWaitSeconds} s divided by {(s.processingSeconds / params.threadsPerConsumer).toFixed(1)} s per message). New consumers take work after {params.warmupMinutes} minutes, up to {params.maxConsumers}.
                </span>
              </span>
            </label>
            <div className="space-y-2">
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={s.dlq} onChange={(e) => set('dlq', e.target.checked)} className="mt-1 accent-brand" />
                <span>
                  Dead-letter queue
                  <span className="block text-xs text-slate-500">A message moves there after maxReceiveCount receives. Give it a longer retention than the source queue.</span>
                </span>
              </label>
              {s.dlq && <Slider label="maxReceiveCount" value={s.maxReceiveCount} min={1} max={10} step={1} onChange={(v) => set('maxReceiveCount', v)} />}
            </div>
          </div>
        )}
        {slow && (
          <p className="mt-3 rounded border border-amber-400 bg-amber-50 p-2 text-sm">
            The visibility timeout ({s.visibilitySeconds} s) is shorter than the processing time ({s.processingSeconds} s), so each order reappears before it is deleted and another consumer takes it too.
          </p>
        )}
      </Panel>

      <Panel title="What happened">
        <p role="status" aria-label="Run summary" className="mb-3 rounded border border-brand bg-brand/10 p-3 font-medium">
          {headline(r, s)}
        </p>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          <Stat label="Orders dropped" value={r.stats.dropped.toLocaleString()} />
          <Stat label="Duplicates" value={queue ? r.stats.duplicates.toLocaleString() : 'n/a'} note="orders handled more than once" />
          <Stat label="Oldest message age" value={queue ? `${r.stats.oldestAge} min` : 'n/a'} note="at the end of the run" />
          <Stat label="In the dead-letter queue" value={queue ? r.stats.dlq.toLocaleString() : 'n/a'} />
          <Stat label="Poison receives" value={queue ? r.stats.poisonReceives.toLocaleString() : 'n/a'} note="each used consumer time" />
          <Stat label="Peak queue depth" value={queue ? r.stats.peakDepth.toLocaleString() : 'n/a'} />
        </div>
      </Panel>

      <Panel title="Minute by minute">
        <div className="space-y-4">
          <Columns title="Orders arriving per minute" minutes={r.minutes} pick={(m) => m.arrivals} mark={(m) => m.dropped > 0} markLabel="dropped some" />
          <Columns title="Messages in the queue" minutes={r.minutes} pick={(m) => m.depth} />
          <Columns title="Consumers running" minutes={r.minutes} pick={(m) => m.consumers} />
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer">Show the numbers</summary>
          <div className="overflow-x-auto">
            <table className="mt-2 w-full text-right font-mono text-xs">
              <thead>
                <tr>
                  {['Minute', 'Arrivals', 'Finished', 'Dropped', 'Queue', 'Consumers', 'DLQ'].map((h) => (
                    <th key={h} scope="col" className="px-2 py-1">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.minutes.map((m) => (
                  <tr key={m.minute}>
                    <th scope="row" className="px-2 py-1">
                      {m.minute}
                    </th>
                    <td>{m.arrivals}</td>
                    <td>{m.completed}</td>
                    <td>{m.dropped}</td>
                    <td>{m.depth}</td>
                    <td>{m.consumers}</td>
                    <td>{m.dlq}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <div className="mt-4">
          <Illustrative>
            Every rate here is made up to show the shape of the idea: {params.baseArrivals} orders a minute normally, a service that handles {params.directCapacity} a minute, consumers that each finish about {r.ratePerConsumer}. Real numbers depend on your workload. Queued orders also wait only a few minutes here; a queue keeps messages for 4 days by default.
          </Illustrative>
        </div>
      </Panel>

      <Placement title="Which fix matches the symptom?" noun="symptoms" options={params.options} cards={params.cards} />
    </div>
  )
}

function Columns({ title, minutes, pick, mark, markLabel }: { title: string; minutes: Minute[]; pick: (m: Minute) => number; mark?: (m: Minute) => boolean; markLabel?: string }) {
  const max = Math.max(1, ...minutes.map(pick))
  return (
    <figure>
      <figcaption className="mb-1 flex flex-wrap justify-between gap-2 text-sm font-medium">
        <span>{title}</span>
        <span className="font-mono text-xs text-slate-500">peak {max.toLocaleString()}</span>
      </figcaption>
      <div className="flex h-20 items-end gap-px" role="img" aria-label={`${title}, ${minutes.length} minutes, peak ${max}. The table below has the numbers.`}>
        {minutes.map((m) => {
          const flagged = mark?.(m)
          return <span key={m.minute} title={`Minute ${m.minute}: ${pick(m)}${flagged ? ` (${markLabel})` : ''}`} className={`block flex-1 rounded-t ${flagged ? 'bg-amber-400' : 'bg-brand'}`} style={{ height: `${Math.max(2, (pick(m) / max) * 100)}%` }} />
        })}
      </div>
      {mark && <p className="mt-1 text-xs text-slate-500">Amber bars are minutes when orders were dropped.</p>}
    </figure>
  )
}
