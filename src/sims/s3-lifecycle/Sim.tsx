import { useState } from 'react'
import { Bar, Choice, Illustrative, Panel, Placement, Slider, Stat } from '../ui'
import {
  type ClassId, type Dataset, type LifecycleConfig, type LifecycleParams, type PathId, type StorageClass, type TransferKind, type Transition,
  COLD_CLASSES, fastestHours, formatDays, formatSize, lifecycleCost, pickTransfer, review, segments, standardCost, transferPaths, windowDays,
} from './model'

const usd = (x: number) => `$${Math.round(x).toLocaleString('en-US')}`
const hoursText = (h: number) => (h === 0 ? 'instant' : h < 1 ? `up to ${Math.round(h * 60)} min` : `up to ${h} h`)
const SHADE = ['bg-brand/10', 'bg-brand/25', 'bg-brand/40 text-chalk', 'bg-brand/60 text-chalk', 'bg-brand/80 text-chalk']

export default function S3LifecycleSim({ params }: { params: LifecycleParams }) {
  return (
    <div className="space-y-8">
      <Lifecycle params={params} />
      <Transfer params={params} />
      <Placement title="Pick the class or the service" noun="needs" options={params.options} cards={params.cards} />
    </div>
  )
}

type Enabled = Partial<Record<ClassId, number>>

function Lifecycle({ params }: { params: LifecycleParams }) {
  const [dsId, setDsId] = useState(params.datasets[0]!.id)
  const [enabled, setEnabled] = useState<Enabled>({})
  const [expire, setExpire] = useState<number | null>(null)
  const [override, setOverride] = useState(false)
  const ds: Dataset = params.datasets.find((d) => d.id === dsId)!
  const win = windowDays(ds)
  const step = win > 600 ? 5 : 1
  const classOf = (cid: ClassId): StorageClass => params.classes.find((c) => c.id === cid)!
  const pick = (next: string) => {
    setDsId(next)
    setEnabled({})
    setExpire(null)
    setOverride(false)
  }
  const transitions: Transition[] = COLD_CLASSES.filter((c) => enabled[c] !== undefined).map((cls) => ({ cls, day: enabled[cls]! }))
  const cfg: LifecycleConfig = { transitions, expireDay: expire, overrideSize: override }
  const segs = segments(params, ds, cfg)
  const issues = review(params, ds, cfg)
  const cost = lifecycleCost(params, ds, cfg)
  const base = standardCost(params, ds, cfg)
  const saving = 1 - cost.total / base.total
  const end = segs[segs.length - 1]!.to
  const rows = [
    { label: 'Storage', value: cost.storage },
    { label: 'Retrieval', value: cost.retrieval },
    { label: 'Transition requests', value: cost.requests },
    { label: 'Monitoring', value: cost.monitoring },
    { label: 'Early deletion', value: cost.earlyDeletion },
  ]
  const biggest = Math.max(...rows.map((r) => r.value), 1)
  const used = [...new Set(segs.map((s) => s.cls))]
  const shown = segs.filter((s) => s.to > s.from)

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Build a lifecycle rule</h2>
      <Choice label="Data set" value={dsId} options={params.datasets.map((d) => ({ id: d.id, label: d.label }))} onChange={pick} />
      <p className="text-sm text-slate-700">{ds.text}</p>
      <p className="text-sm text-slate-600">
        Read often for the first {ds.hotDays} days. Keep for {ds.keepDays} days. After the hot period, a read may wait {ds.maxWaitHours === 0 ? 'no time at all (it must be instant)' : `up to ${ds.maxWaitHours} hours`}.
      </p>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Panel title="Rules">
          <div className="space-y-4">
            {COLD_CLASSES.map((c) => {
              const cls = classOf(c)
              const on = enabled[c] !== undefined
              return (
                <div key={c} className="space-y-1">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={(e) =>
                        setEnabled((m) => {
                          const next = { ...m }
                          if (e.target.checked) next[c] = Math.min(Math.max(30, cls.minDays), win - 1)
                          else delete next[c]
                          return next
                        })
                      }
                    />
                    Move to {cls.label}
                  </label>
                  {on && <Slider label={`Day to move to ${cls.label}`} value={enabled[c]!} min={0} max={win} step={step} onChange={(v) => setEnabled((m) => ({ ...m, [c]: v }))} format={(v) => `day ${v}`} />}
                </div>
              )
            })}
            <div className="space-y-1">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={expire !== null} onChange={(e) => setExpire(e.target.checked ? ds.keepDays : null)} />
                Expire (delete) the objects
              </label>
              {expire !== null && <Slider label="Day to expire the objects" value={expire} min={1} max={win} step={step} onChange={setExpire} format={(v) => `day ${v}`} />}
            </div>
            {ds.avgKb < 128 && (
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} />
                Add an object size filter so objects under 128 KB transition
              </label>
            )}
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Timeline">
            <div
              className="flex h-12 overflow-hidden rounded border border-slate-300"
              role="img"
              aria-label={`Timeline of ${end} days: ${shown.map((s) => `${classOf(s.cls).label} from day ${s.from} to day ${s.to}`).join(', ')}`}
            >
              {shown.map((s) => (
                <div key={`${s.cls}-${s.from}`} style={{ width: `${((s.to - s.from) / end) * 100}%` }} className={`flex min-w-0 items-center justify-center overflow-hidden px-1 text-[10px] leading-tight ${SHADE[classOf(s.cls).rank]}`}>
                  <span className="truncate">{classOf(s.cls).label.replace('S3 ', '')}</span>
                </div>
              ))}
            </div>
            <div className="relative mt-1 h-3 rounded bg-slate-100" aria-hidden="true">
              <span className="absolute inset-y-0 left-0 rounded bg-amber-300" style={{ width: `${Math.min(1, ds.hotDays / end) * 100}%` }} />
              <span className="absolute inset-y-0 border-l-2 border-brand-dark" style={{ left: `${Math.min(1, ds.keepDays / end) * 100}%` }} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Amber: read often (day 0 to {ds.hotDays}). Dark line: the keep period ends (day {ds.keepDays}).
            </p>
            <ol className="mt-2 space-y-0.5 text-sm">
              {shown.map((s) => (
                <li key={`${s.cls}-${s.from}`}>
                  Day {s.from} to {s.to}: <strong>{classOf(s.cls).label}</strong>
                </li>
              ))}
              <li>{expire === null ? `Day ${end}: nothing deletes the objects (the picture stops a year after the keep period)` : `Day ${end}: expire`}</li>
            </ol>
          </Panel>

          <Panel title="Checks">
            <div role="status" aria-label="Lifecycle checks" className="space-y-2">
              {issues.length === 0 ? (
                <p className="rounded border border-green-300 bg-green-50 p-3 text-sm">This rule follows the waterfall and the minimum durations, keeps every read fast enough, and deletes at the end of the keep period.</p>
              ) : (
                issues.map((i) => (
                  <p key={i.text} className={`rounded border p-3 text-sm ${i.severity === 'error' ? 'border-red-300 bg-red-50' : 'border-amber-300 bg-amber-50'}`}>
                    <strong>{i.severity === 'error' ? 'Problem: ' : 'Warning: '}</strong>
                    {i.text}
                  </p>
                ))
              )}
            </div>
          </Panel>

          <Panel title="Illustrative cost over the objects' life">
            <div className="space-y-3" aria-live="polite">
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Life total" value={usd(cost.total)} note={`${usd(cost.monthly)} a month on average`} />
                <Stat label="All in Standard" value={usd(base.total)} note={saving >= 0 ? `${Math.round(saving * 100)}% saved` : `${Math.round(-saving * 100)}% more with this rule`} />
              </div>
              {rows.map((r) => (
                <Bar key={r.label} label={r.label} fraction={r.value / biggest} text={usd(r.value)} muted={r.value === 0} />
              ))}
            </div>
            <ul className="mt-3 space-y-0.5 text-xs text-slate-600">
              {used.map((c) => {
                const cls = classOf(c)
                return (
                  <li key={c}>
                    {cls.label}: {cls.retrieval.map((r) => `${r.label} (${hoursText(r.maxHours)}${r.perGb === 0 && r.maxHours > 0 ? ', free' : ''})`).join(', ')}
                    {cls.minDays > 0 ? `; ${cls.minDays}-day minimum` : fastestHours(cls) === 0 ? '; no minimum duration' : ''}
                  </li>
                )
              })}
            </ul>
          </Panel>
        </div>
      </div>
      <Illustrative>
        Illustrative numbers: storage from ${params.classes.find((c) => c.id === 'deep-archive')!.storagePerGb} a GB-month in Deep Archive to ${params.classes[0]!.storagePerGb} in Standard, retrieval fees of a cent or three a GB, ${params.rates.transitionPer1000} per
        1,000 transition requests and ${params.rates.monitoringPer1000} per 1,000 objects for Intelligent-Tiering monitoring. Intelligent-Tiering is priced as if the objects that nobody reads reached its archive instant tier. The read volumes are made up.
        Only the rules (waterfall, minimum durations, restore times, the 128 KB behaviour) are AWS facts; check the S3 pricing page linked below.
      </Illustrative>
    </section>
  )
}

function Transfer({ params }: { params: LifecycleParams }) {
  const t = params.transfer
  const [sizeIdx, setSizeIdx] = useState(4)
  const [deadline, setDeadline] = useState(30)
  const [linkId, setLinkId] = useState('gbps-1')
  const [kind, setKind] = useState<TransferKind>('one-time')
  const input = { sizeGb: t.sizeStopsGb[sizeIdx]!, deadlineDays: deadline, linkMbps: t.links.find((l) => l.id === linkId)!.mbps, kind }
  const paths = transferPaths(params, input)
  const picked: PathId = pickTransfer(params, input)
  const label = (pid: string) => params.options.find((o) => o.id === pid)!.label
  const result = paths.find((r) => r.id === picked)!
  const longest = Math.max(...paths.map((r) => r.days ?? 0), deadline)

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Pick a transfer path</h2>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Panel title="The transfer">
          <div className="space-y-4">
            <Slider label="Data size" value={sizeIdx} min={0} max={t.sizeStopsGb.length - 1} step={1} onChange={setSizeIdx} format={(v) => formatSize(t.sizeStopsGb[v]!)} />
            <Slider label="Deadline" value={deadline} min={1} max={t.maxDeadlineDays} step={1} onChange={setDeadline} format={(v) => `${v} days`} />
            <Choice label="Existing link" value={linkId} options={t.links} onChange={setLinkId} />
            <Choice label="What kind of transfer" value={kind} options={t.kinds} onChange={setKind} />
          </div>
        </Panel>
        <div className="space-y-4">
          <Panel title="Time for each path">
            <div className="space-y-2">
              {paths.map((r) => (
                <div key={r.id}>
                  <Bar
                    label={label(r.id).replace('S3 ', '').replace('AWS ', '')}
                    fraction={r.days === null ? 0 : r.days / longest}
                    text={r.days === null ? 'n/a' : r.days < 1 ? '<1 d' : `${Math.round(r.days)} d`}
                    muted={r.days === null || !r.meets}
                  />
                  <p className="pl-1 text-xs text-slate-500">
                    {r.days === null ? '' : `${formatDays(r.days)}${r.meets ? ', meets the deadline' : ', misses the deadline'}: `}
                    {r.note}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">Deadline: {deadline} days. Data going into AWS has no transfer charge.</p>
          </Panel>
          <Panel title="Pick">
            <div role="status" aria-label="Transfer pick" className="space-y-2 text-sm">
              <p>
                <strong>{label(picked)}</strong>
                {result.days !== null && (result.meets ? ' meets the deadline.' : ' still misses the deadline: ask for more time, more devices or a faster link.')}
              </p>
              <p>{params.options.find((o) => o.id === picked)!.fit}</p>
              {picked === 'snowball' && (
                <p className="text-slate-600">Side note: AWS has closed Snowball Edge to new customers and ends support for Snowball devices on 31 December 2026. The exam guide still lists the Snow Family, so on the exam pick it when the link can't carry the data in time.</p>
              )}
              {picked === 'direct-connect' && <p className="text-slate-600">A circuit takes time to set up, so Direct Connect doesn't suit a copy that must start this week.</p>}
            </div>
          </Panel>
        </div>
      </div>
      <Illustrative>
        Illustrative arithmetic: days = size in gigabits divided by the usable bandwidth, with {Math.round(t.usableShare * 100)}% of the link usable, so a real link will be slower. Snow device turnaround ({t.snowball.turnaroundDays} days,{' '}
        {formatSize(t.snowball.capacityGb)} a device), Direct Connect set-up ({t.directConnect.leadDays} days, {t.directConnect.portMbps / 1000} Gbps) and the Transfer Acceleration speed-up ({t.acceleration.speedup}x) are made up. An ongoing flow counts as large from{' '}
        {formatSize(t.largeOngoingGb)} a run.
      </Illustrative>
    </section>
  )
}
