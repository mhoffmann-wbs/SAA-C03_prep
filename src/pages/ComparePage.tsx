import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { OBJECTIVE_BY_ID, TASK_BY_ID } from '../content/blueprint'
import { COMPARATORS, COMPARATOR_BY_ID, compareTasks } from '../content/compare'
import type { Comparator } from '../content/schema'
import { recommend } from '../compare/recommend'
import { Placement } from '../sims/ui'

export default function ComparePage() {
  const { compareId } = useParams()
  if (!compareId) return <CompareList />
  const c = COMPARATOR_BY_ID.get(compareId)
  if (!c) return <h1 className="text-2xl font-semibold">No comparator called “{compareId}”</h1>
  // Keying on the id clears the ticked requirements when moving to another comparator.
  return <CompareView key={c.id} c={c} />
}

function CompareList() {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Trade-off comparators</h1>
      <p className="text-slate-600">
        Side-by-side tables of the services the exam asks you to choose between. Tick the requirements a question states to see which options
        still fit and which one is the simplest fit, then try a round of Brightwater needs.
      </p>
      <ul className="grid gap-4 sm:grid-cols-2">
        {COMPARATORS.map((c) => (
          <li key={c.id} className="flex flex-col rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Tasks {compareTasks(c).join(', ')}</p>
            <h2 className="mt-1 font-semibold">
              <Link to={`/explore/compare/${c.id}`} className="text-brand-dark underline-offset-2 hover:underline">
                {c.title}
              </Link>
            </h2>
            <p className="mt-1 text-sm text-slate-600">{c.description}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

function CompareView({ c }: { c: Comparator }) {
  const [required, setRequired] = useState<string[]>([])
  const toggle = (id: string) => setRequired((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]))
  const pick = required.length > 0 ? recommend(c.rows, required) : undefined
  const fitting = new Set(c.rows.filter((r) => required.every((q) => r.meets.includes(q))).map((r) => r.id))
  const reqLabel = new Map(c.requirements.map((q) => [q.id, q.label]))

  return (
    <article className="space-y-6">
      <Link to="/explore/compare" className="text-sm text-slate-600 hover:underline">
        ← Trade-off comparators
      </Link>
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">{c.title}</h1>
        <p className="text-lg text-slate-700">{c.intro}</p>
      </header>

      <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-semibold">What does the question require?</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Requirements">
          {c.requirements.map((q) => (
            <button
              key={q.id}
              type="button"
              aria-pressed={required.includes(q.id)}
              onClick={() => toggle(q.id)}
              className={`rounded border px-3 py-1 text-sm ${required.includes(q.id) ? 'border-brand bg-brand text-chalk' : 'border-slate-300'}`}
            >
              {q.label}
            </button>
          ))}
        </div>
        <p role="status" className="text-sm">
          {required.length === 0 ? (
            'Tick one or more requirements.'
          ) : pick ? (
            <>
              Simplest fit: <strong>{pick.label}</strong> ({fitting.size} of {c.rows.length} options meet {required.length === 1 ? 'it' : 'all of them'}).
            </>
          ) : (
            'No single option meets all of these. Drop one, or combine services.'
          )}
          {required.length > 0 && (
            <button type="button" onClick={() => setRequired([])} className="ml-3 rounded border px-2 py-0.5">
              Clear
            </button>
          )}
        </p>
      </section>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <caption className="sr-only">{c.title}: options compared</caption>
          <thead className="bg-slate-50">
            <tr>
              <th scope="col" className="sticky left-0 bg-slate-50 p-2">
                Option
              </th>
              {c.columns.map((col) => (
                <th key={col.id} scope="col" className="p-2">
                  {col.label}
                </th>
              ))}
              <th scope="col" className="p-2">
                Meets
              </th>
            </tr>
          </thead>
          <tbody>
            {c.rows.map((r) => {
              const out = required.length > 0 && !fitting.has(r.id)
              const best = pick?.id === r.id
              return (
                <tr key={r.id} className={`border-t border-slate-200 align-top ${best ? 'bg-brand/10' : ''} ${out ? 'text-slate-400' : ''}`}>
                  <th scope="row" className={`sticky left-0 p-2 font-semibold ${best ? 'bg-brand/10' : 'bg-white'}`}>
                    {r.label}
                    {best && <span className="ml-1 rounded bg-brand px-1.5 text-xs text-chalk">Pick</span>}
                    {out && <span className="sr-only"> (doesn't fit)</span>}
                    <a href={r.source.url} target="_blank" rel="noreferrer" className="block text-xs font-normal text-brand-dark underline">
                      Source
                    </a>
                  </th>
                  {c.columns.map((col) => (
                    <td key={col.id} className="p-2">
                      {r.cells[col.id]}
                    </td>
                  ))}
                  <td className="p-2 text-xs">{r.meets.map((m) => reqLabel.get(m)).join(' · ')}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <Placement
        title="Pick for me"
        noun="needs"
        options={c.rows.map((r) => ({ id: r.id, label: r.label }))}
        cards={c.cards.map((k) => ({ id: k.id, text: k.text, answer: k.answer, why: k.why }))}
      />

      <section className="rounded-lg border border-brand/40 bg-brand/5 p-4">
        <h2 className="mb-2 font-semibold">For the exam</h2>
        <ul className="list-disc space-y-1 pl-5">
          {c.takeaways.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>

      <footer className="space-y-3 border-t border-slate-200 pt-4 text-sm">
        <div>
          <h2 className="font-semibold">Exam guide objectives</h2>
          <ul className="mt-1 space-y-1">
            {c.objectives.map((id) => (
              <li key={id}>
                <span className="font-mono text-slate-500">{id}</span> {OBJECTIVE_BY_ID.get(id)?.text}
              </li>
            ))}
          </ul>
        </div>
        {c.links && (
          <div>
            <h2 className="font-semibold">More sources</h2>
            <ul className="mt-1 list-disc pl-5">
              {c.links.map((l) => (
                <li key={l.url}>
                  <a href={l.url} target="_blank" rel="noreferrer" className="text-brand-dark underline">
                    {l.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p className="flex flex-wrap gap-2">
          {compareTasks(c).map((t) => (
            <Link key={t} to={`/learn/${t}`} className="rounded border px-3 py-1">
              Lesson {t}: {TASK_BY_ID.get(t)?.title}
            </Link>
          ))}
        </p>
      </footer>
    </article>
  )
}
