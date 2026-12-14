import { Fragment, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { type Board, type RequirementResult, checkBoard, entriesFor } from '../builder/rules'
import { OBJECTIVE_BY_ID, TASK_BY_ID } from '../content/blueprint'
import { SCENARIOS, SCENARIO_BY_ID, scenarioTasks } from '../content/builder'
import { BUILDER_ZONES, type BuilderScenario, type BuilderSlot, type BuilderZone } from '../content/schema'
import { recordBuilderCheck, useProgress } from '../progress/store'
import { TryItems } from '../sims/TryItems'

export default function BuilderPage() {
  const { scenarioId } = useParams()
  if (!scenarioId) return <BuilderList />
  const s = SCENARIO_BY_ID.get(scenarioId)
  if (!s) return <h1 className="text-2xl font-semibold">No builder scenario called “{scenarioId}”</h1>
  // Keying on the id gives each scenario a fresh board.
  return <BuilderView key={s.id} s={s} />
}

function BuilderList() {
  const progress = useProgress()
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Architecture builder</h1>
      <p className="text-slate-600">
        Read a Brightwater brief, then fill the slots of a fixed board (the edge, the VPC's subnets in two Availability Zones, Regional services and
        sometimes a second Region) with services and features. Check the design to see which requirements it meets, and why each miss misses.
      </p>
      <ul className="grid gap-4 sm:grid-cols-2">
        {SCENARIOS.map((s) => {
          const stat = progress.builder[s.id]
          return (
            <li key={s.id} className="flex flex-col rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs uppercase tracking-wide text-slate-500">Tasks {scenarioTasks(s).join(', ')}</p>
              <h2 className="mt-1 font-semibold">
                <Link to={`/explore/builder/${s.id}`} className="text-brand-dark underline-offset-2 hover:underline">
                  {s.title}
                </Link>
              </h2>
              <p className="mt-1 text-sm text-slate-600">{s.description}</p>
              {stat && (
                <p className="mt-2 text-sm font-medium">
                  {stat.solvedAt ? '✓ Solved' : `Best: ${stat.best} of ${stat.total} requirements met`}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const ZONE_LABEL: Record<BuilderZone, string> = {
  edge: 'Edge and DNS',
  vpc: 'VPC-wide',
  public: 'Public subnets',
  private: 'Private subnets',
  data: 'Data subnets',
  regional: 'Regional services, outside the VPC',
  controls: 'Accounts, identity and security',
  onprem: 'On premises and connections',
}

const ZONE_STYLE: Record<BuilderZone, string> = {
  edge: 'border-accent border-dotted',
  vpc: 'border-slate-400 border-dashed',
  public: 'border-green-600 border-dashed bg-green-50',
  private: 'border-slate-400 border-dashed bg-slate-50',
  data: 'border-slate-400 border-dashed bg-slate-50',
  regional: 'border-brand border-dotted',
  controls: 'border-slate-400 border-solid',
  onprem: 'border-amber-300 border-solid bg-amber-50',
}

const IN_VPC: BuilderZone[] = ['vpc', 'public', 'private', 'data']

/** The saved board, keeping only slots and entries the scenario still has. */
function savedBoard(s: BuilderScenario, saved: Board | undefined): Board {
  if (!saved) return {}
  return Object.fromEntries(
    s.slots.map((slot) => {
      const allowed = new Set(entriesFor(s, slot).map((p) => p.id))
      return [slot.id, (saved[slot.id] ?? []).filter((id) => allowed.has(id)).slice(0, slot.max)]
    }),
  )
}

function BuilderView({ s }: { s: BuilderScenario }) {
  const progress = useProgress()
  const [board, setBoard] = useState<Board>(() => savedBoard(s, progress.builder[s.id]?.board))
  const [selected, setSelected] = useState<string | null>(null)
  const [results, setResults] = useState<RequirementResult[] | null>(null)
  const [showReference, setShowReference] = useState(false)
  const entryLabel = new Map(s.palette.map((p) => [p.id, p.label]))
  const placed = Object.values(board).flat().length

  function change(next: Board) {
    setBoard(next)
    setResults(null)
  }

  function toggle(slot: BuilderSlot, entryId: string) {
    const current = board[slot.id] ?? []
    change({ ...board, [slot.id]: current.includes(entryId) ? current.filter((x) => x !== entryId) : [...current, entryId] })
  }

  function check() {
    const r = checkBoard(s, board)
    setResults(r)
    setSelected(null)
    recordBuilderCheck(s.id, board, r.filter((x) => x.met).length, r.length)
  }

  const met = results?.filter((r) => r.met).length ?? 0
  const regions = (['primary', 'secondary'] as const).filter((r) => s.slots.some((slot) => slot.region === r))

  return (
    <article className="space-y-6">
      <Link to="/explore/builder" className="text-sm text-slate-600 hover:underline">
        ← Architecture builder
      </Link>
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">{s.title}</h1>
        <p className="text-lg text-slate-700">{s.brief}</p>
      </header>

      <section className="space-y-2 rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-semibold">Requirements</h2>
        <ol className="list-decimal space-y-1 pl-5">
          {s.requirements.map((q, i) => {
            const r = results?.[i]
            return (
              <li key={q.id}>
                {r && <span className={`mr-1 font-semibold ${r.met ? 'text-green-600' : 'text-red-600'}`}>{r.met ? '✓' : '✗'}</span>}
                {q.text}
                {r && <span className="sr-only">{r.met ? ' (met)' : ' (missed)'}</span>}
              </li>
            )
          })}
        </ol>
      </section>

      <section className="space-y-3" aria-labelledby="board-heading">
        <h2 id="board-heading" className="text-xl font-semibold">
          Your design
        </h2>
        <p className="text-sm text-slate-600">Choose a slot, then choose what goes in it. Choose the slot again to close its list.</p>
        {regions.map((region) => (
          <div
            key={region}
            role="group"
            aria-label={s.regions?.[region] ?? 'Region'}
            className="space-y-3 rounded-lg border-2 border-brand p-2 sm:p-3"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">{s.regions?.[region] ?? 'Region'}</p>
            <RegionBoard
              s={s}
              slots={s.slots.filter((slot) => slot.region === region)}
              board={board}
              selected={selected}
              onSelect={(id) => setSelected((cur) => (cur === id ? null : id))}
              onToggle={toggle}
              entryLabel={entryLabel}
            />
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={check} disabled={placed === 0} className="rounded bg-brand px-4 py-2 font-medium text-chalk disabled:opacity-40">
            Check design
          </button>
          <button type="button" onClick={() => change({})} disabled={placed === 0} className="rounded border px-4 py-2 disabled:opacity-40">
            Clear board
          </button>
          <button type="button" aria-expanded={showReference} onClick={() => setShowReference((v) => !v)} className="rounded border px-4 py-2">
            {showReference ? 'Hide the reference design' : 'Show a reference design'}
          </button>
        </div>
      </section>

      {results && (
        <section className="space-y-3" aria-labelledby="results-heading">
          <h2 id="results-heading" className="text-xl font-semibold">
            Check
          </h2>
          <p role="status" className={`font-semibold ${met === results.length ? 'text-green-600' : ''}`}>
            {met === results.length ? `✓ All ${met} requirements met.` : `${met} of ${results.length} requirements met.`}
          </p>
          <ul className="space-y-2">
            {s.requirements.map((q, i) => (
              <li key={q.id} className={`rounded-lg border-l-4 bg-white p-3 ${results[i]?.met ? 'border-green-600' : 'border-red-600'}`}>
                <p className="font-medium">
                  {results[i]?.met ? '✓' : '✗'} {q.text}
                </p>
                <p className="mt-1 text-sm text-slate-700">{results[i]?.met ? q.pass : q.miss}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {showReference && <Reference s={s} entryLabel={entryLabel} />}

      {(results || showReference) && (
        <section className="rounded-lg border border-brand/40 bg-brand/5 p-4">
          <h2 className="mb-2 font-semibold">For the exam</h2>
          <ul className="list-disc space-y-1 pl-5">
            {s.takeaways.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      )}

      <TryItems itemIds={s.tryItems} />

      <footer className="space-y-3 border-t border-slate-200 pt-4 text-sm">
        <div>
          <h2 className="font-semibold">Exam guide objectives</h2>
          <ul className="mt-1 space-y-1">
            {s.objectives.map((id) => (
              <li key={id}>
                <span className="font-mono text-slate-500">{id}</span> {OBJECTIVE_BY_ID.get(id)?.text}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="font-semibold">Sources</h2>
          <ul className="mt-1 list-disc pl-5">
            {s.links.map((l) => (
              <li key={l.url}>
                <a href={l.url} target="_blank" rel="noreferrer" className="text-brand-dark underline">
                  {l.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <p className="flex flex-wrap gap-2">
          {scenarioTasks(s).map((t) => (
            <Link key={t} to={`/learn/${t}`} className="rounded border px-3 py-1">
              Lesson {t}: {TASK_BY_ID.get(t)?.title}
            </Link>
          ))}
        </p>
      </footer>
    </article>
  )
}

interface RegionBoardProps {
  s: BuilderScenario
  slots: BuilderSlot[]
  board: Board
  selected: string | null
  onSelect: (slotId: string) => void
  onToggle: (slot: BuilderSlot, entryId: string) => void
  entryLabel: Map<string, string>
}

/** One Region's zones in board order; the VPC's zones sit inside one VPC frame. */
function RegionBoard(props: RegionBoardProps) {
  const zones = BUILDER_ZONES.filter((z) => props.slots.some((slot) => slot.zone === z))
  const zone = (z: BuilderZone) => <ZoneRow key={z} zone={z} {...props} slots={props.slots.filter((slot) => slot.zone === z)} />
  const vpcZones = zones.filter((z) => IN_VPC.includes(z))
  const firstVpc = zones.findIndex((z) => IN_VPC.includes(z))
  return (
    <>
      {zones.map((z, i) =>
        IN_VPC.includes(z) ? (
          i === firstVpc && (
            <div key="vpc-frame" role="group" aria-label="VPC" className="space-y-2 rounded-lg border-2 border-slate-500 p-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">VPC</p>
              {vpcZones.map(zone)}
            </div>
          )
        ) : (
          <Fragment key={z}>{zone(z)}</Fragment>
        ),
      )}
    </>
  )
}

function ZoneRow({ zone, slots, s, board, selected, onSelect, onToggle, entryLabel }: RegionBoardProps & { zone: BuilderZone }) {
  const open = slots.find((slot) => slot.id === selected)
  return (
    <div role="group" aria-label={ZONE_LABEL[zone]} className={`space-y-2 rounded-lg border-2 p-2 ${ZONE_STYLE[zone]}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">{ZONE_LABEL[zone]}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {slots.map((slot) => {
          const ids = board[slot.id] ?? []
          const names = ids.map((id) => entryLabel.get(id) ?? id)
          return (
            <button
              key={slot.id}
              type="button"
              aria-pressed={selected === slot.id}
              aria-label={`${slot.label}: ${names.length ? names.join(', ') : 'empty'}`}
              onClick={() => onSelect(slot.id)}
              className={`min-h-16 rounded border bg-white p-2 text-left text-sm ${slot.az ? '' : 'sm:col-span-2'} ${selected === slot.id ? 'border-brand ring-2 ring-brand' : 'border-slate-300'}`}
            >
              <span className="block text-xs text-slate-500">{slot.label}</span>
              {names.length === 0 ? (
                <span className="text-slate-400">Empty</span>
              ) : (
                <span className="mt-1 flex flex-wrap gap-1">
                  {names.map((n) => (
                    <span key={n} className="rounded bg-brand/10 px-1.5 py-0.5 text-brand-dark">
                      {n}
                    </span>
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>
      {open && <Palette key={open.id} s={s} slot={open} placed={board[open.id] ?? []} onToggle={(id) => onToggle(open, id)} onClose={() => onSelect(open.id)} />}
    </div>
  )
}

function Palette({ s, slot, placed, onToggle, onClose }: { s: BuilderScenario; slot: BuilderSlot; placed: string[]; onToggle: (id: string) => void; onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  // Keyed on the slot, so this moves focus to the list each time a slot opens.
  useEffect(() => heading.current?.focus(), [])
  const full = placed.length >= slot.max
  return (
    <div className="space-y-2 rounded border border-brand bg-white p-3">
      <h3 ref={heading} tabIndex={-1} className="font-semibold outline-none">
        Choose for: {slot.label}
      </h3>
      <p className="text-xs text-slate-500" aria-live="polite">
        {placed.length} of at most {slot.max} placed{full ? '. Remove one to add another.' : '.'}
      </p>
      <ul className="grid gap-2 sm:grid-cols-2" aria-label={`Choices for ${slot.label}`}>
        {entriesFor(s, slot).map((p) => {
          const on = placed.includes(p.id)
          return (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={on}
                disabled={!on && full}
                onClick={() => onToggle(p.id)}
                className={`h-full w-full rounded border p-2 text-left text-sm disabled:opacity-40 ${on ? 'border-brand bg-brand/10' : 'border-slate-300'}`}
              >
                <span className="font-medium">{on ? '✓ ' : ''}{p.label}</span>
                {p.note && <span className="block text-xs text-slate-600">{p.note}</span>}
              </button>
            </li>
          )
        })}
      </ul>
      <button type="button" onClick={onClose} className="rounded border px-3 py-1 text-sm">
        Done
      </button>
    </div>
  )
}

function Reference({ s, entryLabel }: { s: BuilderScenario; entryLabel: Map<string, string> }) {
  const service = new Map(s.palette.map((p) => [p.id, p.service]))
  const reqText = new Map(s.requirements.map((q, i) => [q.id, `${i + 1}`]))
  return (
    <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4" aria-labelledby="reference-heading">
      <h2 id="reference-heading" className="text-xl font-semibold">
        A reference design
      </h2>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[minmax(10rem,auto)_1fr]">
        {s.slots
          .filter((slot) => (s.reference.board[slot.id] ?? []).length > 0)
          .map((slot) => (
            <Fragment key={slot.id}>
              <dt className="text-slate-500">{slot.label}</dt>
              <dd>
                {(s.reference.board[slot.id] ?? []).map((id, i) => (
                  <Fragment key={id}>
                    {i > 0 && ', '}
                    <Link to={`/services/${service.get(id)}`} className="text-brand-dark underline">
                      {entryLabel.get(id)}
                    </Link>
                  </Fragment>
                ))}
              </dd>
            </Fragment>
          ))}
      </dl>
      <p>{s.reference.why}</p>
      {s.alternatives.length > 0 && (
        <div>
          <h3 className="font-semibold">Also correct</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {s.alternatives.map((a) => (
              <li key={a.id}>{a.label}</li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <h3 className="font-semibold">Designs that look right but miss</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {s.traps.map((t) => (
            <li key={t.id}>
              {t.label} <span className="text-slate-500">(misses requirement {t.fails.map((f) => reqText.get(f)).join(' and ')})</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
