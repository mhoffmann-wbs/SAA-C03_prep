import { useState } from 'react'
import { Bar, Choice, Illustrative, Panel, Placement, Slider, Stat, pct } from '../ui'
import { DEFAULTS, type DatabasesParams, type Settings, type Store, type Strategy, type Trait, headline, normalize, recommend, simulate, storeOf } from './model'

const STRATEGY_LABELS: Record<Strategy, string> = { none: 'No cache', lazy: 'Lazy loading', 'write-through': 'Write-through' }
const ms = (x: number) => (x < 1 ? `${x.toFixed(2)} ms` : `${x.toFixed(1)} ms`)

export default function DatabasesSim({ params }: { params: DatabasesParams }) {
  const [traits, setTraits] = useState<Trait[]>([])
  const rec = recommend(traits)
  const toggle = (id: Trait) => setTraits((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]))

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Panel title="What does the data look like?">
          <fieldset className="space-y-3">
            <legend className="sr-only">Data and access traits</legend>
            {params.traits.map((t) => (
              <label key={t.id} className="flex items-start gap-2">
                <input type="checkbox" checked={traits.includes(t.id)} onChange={() => toggle(t.id)} className="mt-1 accent-brand" />
                <span>{t.label}</span>
              </label>
            ))}
          </fieldset>
          <p role="status" aria-label="Best fit" className="mt-4 rounded border border-brand bg-brand/10 p-3">
            {rec ? (
              <>
                Best fit: <strong>{params.options.find((o) => o.id === rec)!.label}</strong>
              </>
            ) : (
              'Tick what the data looks like to see a best fit.'
            )}
          </p>
        </Panel>

        <Panel title="The options">
          <ul className="space-y-2">
            {params.options.map((o) => (
              <li key={o.id} aria-current={o.id === rec ? 'true' : undefined} className={`rounded border p-3 text-sm ${o.id === rec ? 'border-brand bg-brand/10' : 'border-slate-200'}`}>
                <p className="font-semibold">{o.label}</p>
                <p>
                  <span className="text-slate-500">Pick it when:</span> {o.fit}
                </p>
                <p>
                  <span className="text-slate-500">Watch out:</span> {o.watch}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Placement title="Place Brightwater's workloads" noun="workloads" options={params.options} cards={params.workloads} />

      <ReadScaling reads={params.reads} />
    </div>
  )
}

function ReadScaling({ reads }: { reads: DatabasesParams['reads'] }) {
  const [raw, setRaw] = useState<Settings>(DEFAULTS(reads))
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setRaw((cur) => ({ ...cur, [key]: value }))
  const s = normalize(raw, reads)
  const st = storeOf(reads, s.store)
  const r = simulate(s, reads)
  const cached = s.strategy !== 'none'

  return (
    <Panel title="Scale the product catalogue's reads">
      <p className="mb-4 text-sm text-slate-600">
        During a flash sale the catalogue gets heavy reads and some writes. Add read replicas or a cache and watch the primary.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <Choice
          label="Database"
          value={s.store}
          options={reads.stores.map((x) => ({ id: x.id, label: x.label }))}
          onChange={(v: Store) => setRaw((cur) => ({ ...cur, store: v, replicas: 0 }))}
        />
        <Choice label="Cache strategy" value={s.strategy} options={st.strategies.map((x) => ({ id: x, label: STRATEGY_LABELS[x] }))} onChange={(v: Strategy) => set('strategy', v)} />
        <Slider label="Reads per second" value={s.readsPerSecond} min={500} max={6000} step={100} format={(v) => v.toLocaleString()} onChange={(v) => set('readsPerSecond', v)} />
        <Slider label="Writes per second" value={s.writesPerSecond} min={0} max={300} step={10} onChange={(v) => set('writesPerSecond', v)} hint="Replicas and caches do not take writes off the primary." />
        <Slider label="Share of repeated reads" value={Math.round(s.repeatShare * 100)} min={0} max={100} step={5} format={(v) => `${v}%`} onChange={(v) => set('repeatShare', v / 100)} hint="Reads of an item that was read before." />
        {cached && (
          <Slider label="Cache TTL" value={s.ttlSeconds} min={5} max={900} step={5} format={(v) => `${v} s`} onChange={(v) => set('ttlSeconds', v)} hint="Time to live: how long an item stays in the cache." />
        )}
        {st.maxReplicas > 0 ? (
          <>
            <Slider label="Read replicas" value={s.replicas} min={0} max={st.maxReplicas} step={1} onChange={(v) => set('replicas', v)} />
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={s.routeReads} onChange={(e) => set('routeReads', e.target.checked)} className="mt-1 accent-brand" />
              <span>
                The application sends reads to the replica or reader endpoint
                <span className="block text-xs text-slate-500">Nothing routes reads for you in plain RDS. Aurora has a reader endpoint.</span>
              </span>
            </label>
          </>
        ) : (
          <p className="text-sm text-slate-600">This database has no read replicas to add. {st.cacheName} is the way to cut repeated reads.</p>
        )}
      </div>

      <p role="status" aria-label="Read scaling summary" className={`mt-4 rounded border p-3 font-medium ${r.overloaded ? 'border-amber-500 bg-amber-50' : 'border-brand bg-brand/10'}`}>
        {headline(r)}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat label="Cache hit rate" value={cached ? pct(r.hitRate) : 'n/a'} note={cached ? st.cacheName : 'no cache'} />
        <Stat label="Average read time" value={ms(r.latencyMs)} />
        <Stat label="Reads reaching the database" value={`${Math.round(r.dbReads).toLocaleString()} /s`} />
        <Stat label="Instances to pay for" value={String(r.instances)} note="database nodes plus a cache" />
      </div>
      <div className="mt-3 space-y-2">
        <Bar label="Primary load" fraction={r.primaryLoad} text={pct(r.primaryLoad)} />
        {s.replicas > 0 && <Bar label="Each replica" fraction={r.replicaLoad} text={pct(r.replicaLoad)} />}
      </div>

      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
        <li>{st.lagNote}</li>
        {s.replicas > 0 && r.replicaStale && <li>Replicas are eventually consistent: send a read that must see a fresh write to the writer.</li>}
        {s.strategy === 'lazy' && (
          <li>
            Lazy loading: a changed item can be served old for up to {s.ttlSeconds} s. A miss costs a cache check, a database read and a cache write. A longer TTL means more hits and older data.
          </li>
        )}
        {s.strategy === 'write-through' && (
          <li>
            Write-through: the cache is never stale from writes, but every write is two writes ({r.cacheWrites} extra cache writes a second). The TTL only trims unused data.
          </li>
        )}
        {r.overloaded && s.writesPerSecond > 0 && s.replicas > 0 && <li>Writes still all land on the primary, so more replicas cannot fix a write bottleneck.</li>}
      </ul>

      <div className="mt-4">
        <Illustrative>
          Every number here is made up to show the shape of the idea: {reads.readsPerSecond.toLocaleString()} reads and {reads.writesPerSecond} writes a second at the peak, a primary that serves about {st.primaryCapacity.toLocaleString()} reads a second, a cache read of about {st.cacheMs} ms. Real figures depend on the workload. The rules are the lesson's: replicas and caches scale reads, replication is asynchronous, and write-through never goes stale.
        </Illustrative>
      </div>
    </Panel>
  )
}
