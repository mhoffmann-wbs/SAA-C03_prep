import { useState } from 'react'
import { Bar, Illustrative, Panel, Placement, Slider, Stat, pct } from '../ui'
import { type Levers, NO_LEVERS, type PurchasingParams, type Trait, monthlyBill, recommend } from './model'

const usd = (x: number) => `$${Math.round(x).toLocaleString('en-US')}`

export default function PurchasingSim({ params }: { params: PurchasingParams }) {
  const [traits, setTraits] = useState<Trait[]>([])
  const rec = recommend(traits)
  const toggle = (id: Trait) => setTraits((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]))

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Panel title="What is the workload like?">
          <fieldset className="space-y-3">
            <legend className="sr-only">Workload traits</legend>
            {params.traits.map((t) => (
              <label key={t.id} className="flex items-start gap-2">
                <input type="checkbox" checked={traits.includes(t.id)} onChange={() => toggle(t.id)} className="mt-1 accent-brand" />
                <span>{t.label}</span>
              </label>
            ))}
          </fieldset>
          <p role="status" className="mt-4 rounded border border-brand bg-brand/10 p-3">
            Best fit: <strong>{params.options.find((o) => o.id === rec)!.label}</strong>
          </p>
        </Panel>

        <Panel title="The options">
          <ul className="space-y-2">
            {params.options.map((o) => (
              <li
                key={o.id}
                aria-current={o.id === rec ? 'true' : undefined}
                className={`rounded border p-3 text-sm ${o.id === rec ? 'border-brand bg-brand/10' : 'border-slate-200'}`}
              >
                <p className="font-semibold">{o.label}</p>
                <p>
                  <span className="text-slate-500">You promise:</span> {o.promise}
                </p>
                <p>
                  <span className="text-slate-500">You get:</span> {o.gets}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Placement title="Place Brightwater's workloads" noun="workloads" options={params.options} cards={params.workloads} />

      <FleetBill fleet={params.fleet} />
    </div>
  )
}

function FleetBill({ fleet }: { fleet: PurchasingParams['fleet'] }) {
  const [levers, setLevers] = useState<Levers>(NO_LEVERS)
  const set = <K extends keyof Levers>(key: K, value: Levers[K]) => setLevers((l) => ({ ...l, [key]: value }))
  const before = monthlyBill(fleet, NO_LEVERS)
  const now = monthlyBill(fleet, levers)
  const rows = [
    { label: 'Web baseline', value: now.baseline },
    { label: 'Flash-sale peak', value: now.peak },
    { label: 'Dev and test', value: now.dev },
  ]

  const check = (key: 'rightSized' | 'graviton' | 'devScheduled' | 'committedFirst', label: string, disabled = false) => (
    <label className={`flex items-start gap-2 ${disabled ? 'text-slate-400' : ''}`}>
      <input type="checkbox" checked={levers[key]} disabled={disabled} onChange={(e) => set(key, e.target.checked)} className="mt-1 accent-brand" />
      <span>{label}</span>
    </label>
  )

  return (
    <Panel title="Cut the web fleet's bill">
      <p className="mb-4 text-sm text-slate-600">
        Brightwater runs {fleet.baseline} web instances around the clock, adds {fleet.peak} more for about {fleet.peakHours} hours a month of flash
        sales, and keeps {fleet.dev} dev and test instances running day and night. Compute Optimizer says the web instances are one size too big.
      </p>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          {check('rightSized', 'Right-size: one size down, as Compute Optimizer recommends')}
          {check('graviton', 'Move to Graviton (the code runs on arm64)')}
          <Slider
            label="Savings Plan covers this much of the baseline"
            value={levers.coverage}
            min={0}
            max={1}
            step={0.25}
            onChange={(v) => setLevers((l) => ({ ...l, coverage: v, committedFirst: v === 0 ? false : l.committedFirst }))}
            format={(v) => pct(v)}
          />
          {check('committedFirst', 'The Savings Plan was bought before right-sizing', levers.coverage === 0)}
          <Slider
            label="Share of the flash-sale peak on Spot"
            value={levers.spotShare}
            min={0}
            max={1}
            step={0.25}
            onChange={(v) => set('spotShare', v)}
            format={(v) => pct(v)}
            hint="The baseline stays On-Demand or committed, so a Spot interruption never takes the shop down."
          />
          {check('devScheduled', `Schedule dev and test off outside working hours (${fleet.scheduledHours} of 168 hours a week)`)}
        </div>
        <div className="space-y-3" aria-live="polite">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Monthly bill" value={usd(now.total)} note={`was ${usd(before.total)}`} />
            <Stat label="Saved" value={pct(1 - now.total / before.total)} />
          </div>
          {rows.map((r) => (
            <Bar key={r.label} label={r.label} fraction={r.value / before.total} text={usd(r.value)} />
          ))}
          {now.wasted > 0 && (
            <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm">
              {usd(now.wasted)} a month of the Savings Plan goes unused. It was sized on the old, larger instances, and a commitment can't be
              changed after purchase. Right-size first, then commit.
            </p>
          )}
        </div>
      </div>
      <div className="mt-4">
        <Illustrative>
          Illustrative numbers: an instance at ${fleet.hourly.toFixed(2)} an hour On-Demand, a Savings Plan {pct(fleet.savingsPlan)} off, Spot{' '}
          {pct(fleet.spot)} off and Graviton {pct(fleet.graviton)} cheaper. Real rates vary by instance, Region and term; see the AWS pricing pages
          linked below.
        </Illustrative>
      </div>
    </Panel>
  )
}
