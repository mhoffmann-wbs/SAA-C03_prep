import { useState } from 'react'
import { Choice, Illustrative, Panel, Placement } from '../ui'
import { type Az, type Component, DEFAULTS, type Db, type Failure, type FailureMapParams, type Nat, STATE_LABEL, type Settings, type State, type Web, minimumDesign, simulate } from './model'

const KIND: Record<Component['kind'], string> = { lb: 'Load balancer node', web: 'Web servers', nat: 'NAT gateway', db: 'Database', replica: 'Database replica' }
const TONE: Record<State, string> = {
  up: 'border-green-600 bg-green-50',
  standby: 'border-slate-300 bg-slate-50',
  recovering: 'border-amber-400 bg-amber-50',
  manual: 'border-amber-600 bg-amber-50',
  'cut-off': 'border-amber-600 bg-amber-50',
  down: 'border-red-600 bg-red-50',
}

function Box({ c, params, s }: { c: Component; params: FailureMapParams; s: Settings }) {
  const name =
    c.kind === 'db'
      ? `${s.db === 'aurora' ? (c.role === 'primary' ? 'Aurora writer' : 'Aurora replica') : c.role === 'primary' ? 'RDS primary' : 'RDS standby'}`
      : c.id === 'web-r2'
        ? 'Web servers in two AZs behind a load balancer'
        : KIND[c.kind]
  return (
    <li className={`rounded border p-2 text-sm ${TONE[c.state]}`}>
      <p className="font-medium">
        {name}: <span className="font-mono">{STATE_LABEL[c.state]}</span>
      </p>
      <p className="text-xs text-slate-600">{params.notes[c.note]}</p>
    </li>
  )
}

function AzBox({ az, comps, down, params, s }: { az: Az; comps: Component[]; down: boolean; params: FailureMapParams; s: Settings }) {
  return (
    <div className={`rounded-lg border-2 p-3 ${down ? 'border-red-600 bg-red-50' : 'border-slate-300'}`}>
      <h4 className="mb-2 font-semibold">
        AZ {az.toUpperCase()}
        {down && <span className="ml-2 font-mono text-sm text-red-600">(down)</span>}
      </h4>
      {comps.length === 0 ? (
        <p className="text-sm text-slate-500">Nothing of Brightwater's runs here.</p>
      ) : (
        <ul className="space-y-2">
          {comps.map((c) => (
            <Box key={c.id} c={c} params={params} s={s} />
          ))}
        </ul>
      )}
    </div>
  )
}

export default function FailureMapSim({ params }: { params: FailureMapParams }) {
  const [s, setS] = useState<Settings>(DEFAULTS)
  const [failure, setFailure] = useState<Failure>('none')
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setS((cur) => ({ ...cur, [key]: value }))
  const r = simulate(s, failure)
  const r1 = r.components.filter((c) => c.region === 'r1')
  const r2 = r.components.filter((c) => c.region === 'r2')
  const regionDown = failure === 'region'
  const inAz = (az: Az) => r1.filter((c) => c.az === az)
  const shown: Az[] = ['a', 'b']

  return (
    <div className="space-y-6">
      <Panel title="Place the shop">
        <div className="grid gap-4 md:grid-cols-2">
          <Choice label="Web tier" value={s.web} options={params.webOptions} onChange={(v: Web) => set('web', v)} />
          <Choice label="Database" value={s.db} options={params.dbOptions} onChange={(v: Db) => set('db', v)} />
          <Choice label="NAT gateway for outbound traffic" value={s.nat} options={params.natOptions} onChange={(v: Nat) => set('nat', v)} />
          <div className="space-y-2">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={s.replica} onChange={(e) => set('replica', e.target.checked)} className="mt-1 accent-brand" />
              <span>Cross-Region read replica of the database</span>
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={s.promoted} onChange={(e) => set('promoted', e.target.checked)} className="mt-1 accent-brand" />
              <span>
                A person promotes the replica after a Region failure
                <span className="block text-xs text-slate-500">Failover to a replica is not automatic.</span>
              </span>
            </label>
          </div>
        </div>
        <div className="mt-4">
          <Choice label="What breaks" value={failure} options={params.failureOptions} onChange={setFailure} />
        </div>
      </Panel>

      <Panel title="What stays up">
        <p
          role="status"
          aria-label="Shop status"
          className={`mb-3 rounded border p-3 font-medium ${r.status === 'up' ? 'border-green-600 bg-green-50' : r.status === 'degraded' ? 'border-amber-400 bg-amber-50' : 'border-red-600 bg-red-50'}`}
        >
          Shop: {r.status === 'up' ? 'up' : r.status === 'degraded' ? 'degraded' : 'down'}. {params.notes[r.headline]}
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <section className={`rounded-lg border-2 p-3 ${regionDown ? 'border-red-600 bg-red-50' : 'border-brand'}`} aria-label="Region 1">
            <h3 className="mb-2 font-semibold">
              Region 1 (main){regionDown && <span className="ml-2 font-mono text-sm text-red-600">(down)</span>}
            </h3>
            {r1.filter((c) => c.az === null).length > 0 && (
              <ul className="mb-3 space-y-2">
                {r1
                  .filter((c) => c.az === null)
                  .map((c) => (
                    <Box key={c.id} c={c} params={params} s={s} />
                  ))}
              </ul>
            )}
            <div className="grid gap-3">
              {shown.map((az) => (
                <AzBox key={az} az={az} comps={inAz(az)} down={regionDown || failure === `az-${az}`} params={params} s={s} />
              ))}
            </div>
          </section>
          <section className="rounded-lg border-2 border-brand p-3" aria-label="Region 2">
            <h3 className="mb-2 font-semibold">Region 2 (standby)</h3>
            {r2.length === 0 ? (
              <p className="text-sm text-slate-500">Nothing of Brightwater's runs here. Choose two Regions or a cross-Region replica to place something.</p>
            ) : (
              <ul className="space-y-2">
                {r2.map((c) => (
                  <Box key={c.id} c={c} params={params} s={s} />
                ))}
              </ul>
            )}
          </section>
        </div>
        <div className="mt-4">
          <Illustrative>
            The map shows what each part does, not how long it takes. Real failover times vary: RDS flips the database name to the standby, a replica promotion takes a few minutes and includes a reboot, and Route 53 users move when cached answers expire after the TTL.
          </Illustrative>
        </div>
      </Panel>

      <Placement
        title="Which design is the minimum?"
        noun="requirements"
        options={params.designs}
        cards={params.cards.map((c) => ({ id: c.id, text: c.text, answer: minimumDesign(c, params.designs) ?? c.answer, why: c.why }))}
      />
    </div>
  )
}
