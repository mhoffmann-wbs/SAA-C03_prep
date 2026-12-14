import { useState } from 'react'
import { Bar, Choice, Illustrative, Panel, Placement, Slider, Stat } from '../ui'
import { type DrParams, type StrategyId, formatMinutes, judge, monthlyCost, recommend, recoveryTime, rpoWorst } from './model'

const usd = (x: number) => `$${Math.round(x).toLocaleString('en-US')}`
const nearest = (steps: readonly number[], v: number) => Math.max(0, steps.indexOf(v))

export default function DrStrategySim({ params }: { params: DrParams }) {
  const [rtoIdx, setRtoIdx] = useState(nearest(params.rtoSteps, 30))
  const [rpoIdx, setRpoIdx] = useState(nearest(params.rpoSteps, 5))
  const [budget, setBudget] = useState(params.budget.initial)
  const [backupInterval, setBackupInterval] = useState(params.defaultBackupInterval)
  const req = { rtoMinutes: params.rtoSteps[rtoIdx]!, rpoMinutes: params.rpoSteps[rpoIdx]!, budget, backupInterval }
  const verdicts = judge(params, req)
  const rec = recommend(params, req)
  const label = (id: StrategyId) => params.strategies.find((s) => s.id === id)!.label

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Panel title="What does the business need?">
          <div className="space-y-4">
            <Slider
              label="Required RTO (how long it may be down)"
              value={rtoIdx}
              min={0}
              max={params.rtoSteps.length - 1}
              step={1}
              onChange={setRtoIdx}
              format={(i) => formatMinutes(params.rtoSteps[i]!)}
            />
            <Slider
              label="Required RPO (how much data it may lose)"
              value={rpoIdx}
              min={0}
              max={params.rpoSteps.length - 1}
              step={1}
              onChange={setRpoIdx}
              format={(i) => formatMinutes(params.rpoSteps[i]!)}
            />
            <Slider
              label="Monthly budget for the recovery Region"
              value={budget}
              min={params.budget.min}
              max={params.budget.max}
              step={params.budget.step}
              onChange={setBudget}
              format={usd}
            />
            <Choice
              label="How often backups are copied to the recovery Region"
              value={String(backupInterval)}
              options={params.backupIntervals.map((i) => ({ id: String(i.minutes), label: i.label }))}
              onChange={(v) => setBackupInterval(Number(v))}
            />
          </div>
          <div role="status" className="mt-4 rounded border border-brand bg-brand/10 p-3 text-sm">
            {rec ? (
              <>
                <p>
                  Cheapest strategy that meets both targets: <strong>{label(rec.id)}</strong>, about {usd(rec.cost)} a month.
                </p>
                {rec.overBudget && (
                  <p className="mt-2 font-medium">
                    That is {usd(rec.cost - budget)} over the budget. The targets win: raise the budget or relax the RTO or RPO. A cheaper strategy
                    would miss a target.
                  </p>
                )}
              </>
            ) : (
              <p>No strategy meets both targets.</p>
            )}
          </div>
        </Panel>

        <Panel title="The four strategies">
          <ul className="space-y-2">
            {params.strategies.map((s) => {
              const v = verdicts.find((x) => x.id === s.id)!
              const isPick = rec?.id === s.id
              const tag = (ok: boolean, yes: string, no: string) => (
                <span className={`rounded border px-2 py-0.5 text-xs ${ok ? 'border-green-600 bg-green-50' : 'border-red-600 bg-red-50'}`}>{ok ? yes : no}</span>
              )
              return (
                <li key={s.id} aria-current={isPick ? 'true' : undefined} className={`rounded border p-3 text-sm ${isPick ? 'border-brand bg-brand/10' : 'border-slate-200'}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold">
                      {s.label}
                      {isPick && <span className="ml-2 rounded bg-brand px-2 py-0.5 text-xs text-chalk">Recommended</span>}
                    </p>
                    <p className="font-mono">{usd(v.cost)} a month</p>
                  </div>
                  <div className="my-2 flex flex-wrap gap-2">
                    {tag(v.meetsRto, 'Meets RTO', 'Misses RTO')}
                    {tag(v.meetsRpo, 'Meets RPO', 'Misses RPO')}
                    {tag(v.withinBudget, 'Within budget', 'Over budget')}
                  </div>
                  <p>
                    <span className="text-slate-500">Recovery time:</span> {formatMinutes(s.rto.best)} to {formatMinutes(s.rto.worst)}.{' '}
                    <span className="text-slate-500">Data loss:</span> up to {formatMinutes(rpoWorst(params, s, backupInterval))}.
                  </p>
                  <p>
                    <span className="text-slate-500">Runs in the recovery Region:</span> {s.runs}
                  </p>
                  <p>
                    <span className="text-slate-500">Data gets there by:</span> {s.dataPath}
                  </p>
                  <p>
                    <span className="text-slate-500">Services:</span> {s.services.map((x) => x.label).join('; ')}.
                  </p>
                </li>
              )
            })}
          </ul>
          <div className="mt-3">
            <Illustrative>
              Illustrative numbers: the times and monthly costs are made up to show the order of the strategies, not AWS figures. A requirement is checked
              against a strategy's worst case. Real recovery times depend on your design and your tests.
            </Illustrative>
          </div>
        </Panel>
      </div>

      <Disaster params={params} requiredRto={req.rtoMinutes} backupInterval={backupInterval} />

      <Placement
        title="Place Brightwater's workloads"
        noun="workloads"
        options={params.strategies}
        cards={params.workloads.map((w) => ({ id: w.id, text: w.text, answer: w.answer, why: w.why }))}
      />
    </div>
  )
}

function Disaster({ params, requiredRto, backupInterval }: { params: DrParams; requiredRto: number; backupInterval: number }) {
  const [id, setId] = useState<StrategyId>('warm-standby')
  const [shown, setShown] = useState(0)
  const s = params.strategies.find((x) => x.id === id)!
  const done = shown >= s.steps.length
  const end = recoveryTime(s)
  const loss = rpoWorst(params, s, backupInterval)
  const cost = monthlyCost(params, s, backupInterval)

  return (
    <Panel title="Play a Regional disaster">
      <div className="space-y-4">
        <Choice
          label="Strategy to test"
          value={id}
          options={params.strategies}
          onChange={(v) => {
            setId(v)
            setShown(0)
          }}
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setShown(1)} disabled={shown > 0} className="rounded border border-brand bg-brand px-3 py-1 text-sm text-chalk disabled:opacity-50">
            The primary Region fails
          </button>
          <button type="button" onClick={() => setShown((n) => n + 1)} disabled={shown === 0 || done} className="rounded border border-slate-300 px-3 py-1 text-sm disabled:opacity-50">
            Next step
          </button>
          <button type="button" onClick={() => setShown(0)} disabled={shown === 0} className="rounded border border-slate-300 px-3 py-1 text-sm disabled:opacity-50">
            Reset
          </button>
        </div>
        <div aria-live="polite" className="space-y-3">
          {shown > 0 && (
            <ol className="space-y-1 text-sm">
              {s.steps.slice(0, shown).map((st, i) => (
                <li key={i} className="grid grid-cols-[5.5rem_1fr] gap-2">
                  <span className="font-mono text-slate-500">+{formatMinutes(st.at)}</span>
                  <span>{st.text}</span>
                </li>
              ))}
            </ol>
          )}
          {shown > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Downtime so far" value={formatMinutes(s.steps[shown - 1]!.at)} note={done ? 'Recovered' : 'Still down'} />
              <Stat label="Data lost, at most" value={formatMinutes(loss)} note={s.lossSource} />
              <Stat label="Extra cost" value={`${usd(cost)} a month`} note="Illustrative" />
            </div>
          )}
          {shown > 0 && (
            <Bar label="Downtime vs RTO" fraction={s.steps[shown - 1]!.at / Math.max(end, requiredRto)} text={formatMinutes(s.steps[shown - 1]!.at)} />
          )}
          {done && (
            <p className={`rounded border p-3 text-sm ${end <= requiredRto ? 'border-green-600 bg-green-50' : 'border-red-600 bg-red-50'}`}>
              {end <= requiredRto
                ? `Back after ${formatMinutes(end)}, inside the required RTO of ${formatMinutes(requiredRto)}.`
                : `Back after ${formatMinutes(end)}, which misses the required RTO of ${formatMinutes(requiredRto)}.`}
            </p>
          )}
        </div>
        <p className="text-sm text-slate-600">
          How it recovers: {s.recover} Where data loss comes from: {s.lossSource}
        </p>
        <Illustrative>Illustrative timeline: the minutes are made up to show the order of the steps. Only the steps and their order follow AWS guidance.</Illustrative>
      </div>
    </Panel>
  )
}
