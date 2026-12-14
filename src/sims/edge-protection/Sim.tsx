import { useState } from 'react'
import { Illustrative, Panel, Placement, Stat } from '../ui'
import { ATTACKS, BRIGHTWATER, type DefenceId, type Defences, type EdgeParams, NONE, type Status, evaluate, normalize, recommend, tally } from './model'
import type { Trait } from './model'

const START: Defences = { ...NONE, sg: true }

const MARK: Record<Status, { icon: string; word: string; tone: string }> = {
  stopped: { icon: '✓', word: 'Stopped', tone: 'border-green-600 bg-green-50' },
  reduced: { icon: '~', word: 'Reduced', tone: 'border-amber-400 bg-amber-50' },
  through: { icon: '✗', word: 'Gets through', tone: 'border-red-600 bg-red-50' },
}

export default function EdgeProtectionSim({ params }: { params: EdgeParams }) {
  const [on, setOn] = useState<Defences>(START)
  const [traits, setTraits] = useState<Trait[]>([])
  const d = normalize(on)
  const set = (id: DefenceId, value: boolean) => setOn((cur) => normalize({ ...cur, [id]: value }))
  const outcomes = ATTACKS.map((a) => evaluate(a, d))
  const t = tally(outcomes)
  const layer = (id: string | null) => params.layers.find((l) => l.id === id)?.label
  const rec = recommend(traits)
  const toggle = (id: Trait) => setTraits((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  const needsCloudFront: DefenceId[] = ['waf-edge', 'origin-lock']

  const group = (id: string) => params.defences.filter((x) => x.group === id)

  return (
    <div className="space-y-6">
      <Panel title="Brightwater's storefront path">
        <div className="mb-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setOn(BRIGHTWATER)} className="rounded border border-brand px-3 py-1 text-sm">
            Load Brightwater's design
          </button>
          <button type="button" onClick={() => setOn(START)} className="rounded border border-slate-300 px-3 py-1 text-sm">
            Reset
          </button>
        </div>
        <p className="mb-3 text-sm text-slate-600">Internet → edge → load balancer → subnet → instances. Tick a defence to switch it on.</p>
        <ol className="space-y-2">
          {params.groups
            .filter((g) => g.id !== 'rules')
            .map((g, i) => (
              <li key={g.id} className="space-y-1">
                {i > 0 && (
                  <p aria-hidden="true" className="text-center text-slate-400">
                    ↓
                  </p>
                )}
                <Layer title={g.label} note={g.note}>
                  {g.id === 'edge' && <p className="mb-2 rounded bg-brand/10 px-2 py-1 text-sm">Shield Standard: always on, no charge.</p>}
                  <Boxes items={group(g.id)} d={d} set={set} locked={needsCloudFront} />
                  {g.id === 'edge' && (
                    <div className="mt-3 rounded border border-dashed border-slate-300 p-3">
                      <p className="text-sm font-medium">{params.groups.find((x) => x.id === 'rules')!.label}</p>
                      <p className="mb-2 text-xs text-slate-500">{params.groups.find((x) => x.id === 'rules')!.note}</p>
                      <Boxes items={group('rules')} d={d} set={set} locked={[]} />
                    </div>
                  )}
                </Layer>
              </li>
            ))}
        </ol>
      </Panel>

      <Panel title="Ten attacks">
        <div role="status" className="mb-3 grid grid-cols-3 gap-2" aria-label="Attack summary">
          <Stat label="Stopped" value={String(t.stopped)} />
          <Stat label="Reduced" value={String(t.reduced)} />
          <Stat label="Get through" value={String(t.through)} />
        </div>
        <ul className="grid gap-2 md:grid-cols-2">
          {params.attacks.map((a, i) => {
            const o = outcomes[i]!
            const m = MARK[o.status]
            return (
              <li key={a.id} className={`rounded border p-3 text-sm ${m.tone}`}>
                <p className="font-semibold">{a.label}</p>
                <p className="text-slate-600">{a.text}</p>
                <p className="mt-1">
                  <strong>
                    <span aria-hidden="true">{m.icon} </span>
                    {m.word}
                    {o.layer && ` by ${layer(o.layer)}`}.
                  </strong>{' '}
                  {a.reasons[o.reason]}
                </p>
              </li>
            )
          })}
        </ul>
        <div className="mt-4">
          <Illustrative>
            This is a simplified model of the rules the lesson states, not a test of real traffic. Real attacks vary, and a real web ACL needs tuning.
          </Illustrative>
        </div>
      </Panel>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="What does the incident look like?">
          <fieldset className="space-y-3">
            <legend className="sr-only">Incident traits</legend>
            {params.traits.map((tr) => (
              <label key={tr.id} className="flex items-start gap-2">
                <input type="checkbox" checked={traits.includes(tr.id)} onChange={() => toggle(tr.id)} className="mt-1 accent-brand" />
                <span>{tr.label}</span>
              </label>
            ))}
          </fieldset>
        </Panel>
        <Panel title="Best control">
          <p role="status" className="rounded border border-brand bg-brand/10 p-3">
            {rec ? (
              <>
                Best fit: <strong>{params.options.find((o) => o.id === rec)!.label}</strong>
              </>
            ) : (
              'Tick a trait to see the control that fits.'
            )}
          </p>
        </Panel>
      </div>

      <Placement title="Place Brightwater's incidents" noun="incidents" options={params.options} cards={params.incidents} />
    </div>
  )
}

function Layer({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-brand/40 bg-brand/5 p-3">
      <p className="font-semibold">{title}</p>
      <p className="mb-2 text-xs text-slate-500">{note}</p>
      {children}
    </div>
  )
}

function Boxes({ items, d, set, locked }: { items: EdgeParams['defences']; d: Defences; set: (id: DefenceId, v: boolean) => void; locked: DefenceId[] }) {
  return (
    <div className="grid gap-2 md:grid-cols-2">
      {items.map((x) => {
        const blocked = locked.includes(x.id) && !d.cloudfront
        return (
          <label key={x.id} className={`flex items-start gap-2 rounded border p-2 text-sm ${d[x.id] ? 'border-brand bg-white' : 'border-slate-200 bg-white'} ${blocked ? 'text-slate-400' : ''}`}>
            <input type="checkbox" checked={d[x.id]} disabled={blocked} onChange={(e) => set(x.id, e.target.checked)} className="mt-1 accent-brand" />
            <span>
              {x.label}
              <span className="block text-xs text-slate-500">{x.hint}</span>
            </span>
          </label>
        )
      })}
    </div>
  )
}

