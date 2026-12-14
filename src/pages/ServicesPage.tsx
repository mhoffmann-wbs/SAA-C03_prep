import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { TASK_BY_ID } from '../content/blueprint'
import { ITEMS } from '../content/bank'
import { SCENARIOS, scenarioServices } from '../content/builder'
import { COMPARATORS } from '../content/compare'
import { DRILL_DECKS } from '../content/drills'
import { LESSONS } from '../content/lessons'
import { type Service, SERVICES, SERVICE_BY_ID } from '../content/services'

export default function ServicesPage() {
  const { serviceId } = useParams()
  return serviceId ? <ServiceDetail serviceId={serviceId} /> : <ServiceIndex />
}

const KIND_LABEL: Record<Service['kind'], string> = { service: 'Service', feature: 'Feature', resource: 'Resource', related: 'Related service, not on the guide’s lists' }

/** Categories in catalog order. */
const CATEGORIES = [...new Set(SERVICES.map((s) => s.category))]

const matches = (s: Service, query: string) => {
  const q = query.trim().toLowerCase()
  return !q || s.name.toLowerCase().includes(q) || s.id.includes(q) || (s.oneLiner ?? '').toLowerCase().includes(q)
}

function ServiceIndex() {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const category = params.get('category') ?? ''
  const showOut = params.get('scope') === 'all'

  function update(key: string, value: string | null) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const shown = SERVICES.filter((s) => (showOut || s.inScope) && (!category || s.category === category || (s.alsoIn ?? []).includes(category)) && matches(s, query))
  const inScopeCount = SERVICES.filter((s) => s.inScope && s.kind === 'service').length
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">AWS services</h1>
      <p className="text-slate-600">
        The {inScopeCount} services the exam guide lists as in scope, plus the features and AWS resources its task statements name. Open one to
        see what it is often confused with and where it comes up in the lessons, drills and questions.
      </p>

      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-4">
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm">
            Search
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name or purpose"
              className="w-full min-w-0 rounded border border-slate-300 bg-white px-2 py-1 sm:w-64"
            />
          </label>
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm">
            Category
            <select
              value={category}
              onChange={(e) => update('category', e.target.value || null)}
              className="w-full min-w-0 rounded border border-slate-300 bg-white px-2 py-1 sm:w-auto"
            >
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showOut} onChange={(e) => update('scope', e.target.checked ? 'all' : null)} />
          Also show the services the exam guide lists as out of scope
        </label>
      </div>

      {shown.length === 0 && <p className="text-slate-500">No services match this filter.</p>}
      {CATEGORIES.map((c) => {
        const entries = shown.filter((s) => s.category === c || (s.alsoIn ?? []).includes(c))
        if (entries.length === 0) return null
        return (
          <section key={c} className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="font-semibold">{c}</h2>
            <ul className="mt-2 divide-y divide-slate-100">
              {entries.map((s) => (
                <li key={s.id} className="py-2 text-sm">
                  <Link to={`/services/${s.id}`} className="font-medium text-brand-dark underline-offset-2 hover:underline">
                    {s.name}
                  </Link>
                  {s.kind !== 'service' && <span className="ml-2 rounded border border-slate-300 px-1.5 py-0.5 text-xs text-slate-600">{KIND_LABEL[s.kind]}</span>}
                  {!s.inScope && <span className="ml-2 rounded border border-slate-300 px-1.5 py-0.5 text-xs text-slate-600">Out of scope</span>}
                  {s.oneLiner && <p className="mt-0.5 text-slate-600">{s.oneLiner}</p>}
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function ServiceDetail({ serviceId }: { serviceId: string }) {
  const s = SERVICE_BY_ID.get(serviceId)
  if (!s) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Service not found</h1>
        <Link to="/services" className="text-brand-dark underline">
          Back to all services
        </Link>
      </div>
    )
  }
  const parent = s.featureOf ? SERVICE_BY_ID.get(s.featureOf) : undefined
  const features = SERVICES.filter((f) => f.featureOf === s.id)
  const confused = (s.confusedWith ?? []).map((id) => SERVICE_BY_ID.get(id)!)
  const lessons = [...LESSONS.values()].filter((l) => l.meta.services.includes(s.id)).map((l) => TASK_BY_ID.get(l.meta.taskId)!)
  const questions = ITEMS.filter((i) => (i.services ?? []).includes(s.id)).length
  const drills = DRILL_DECKS.flatMap((d) =>
    d.kind === 'which' && d.cards.some((c) => c.answer === s.id || c.distractors.includes(s.id)) ? [d] : [],
  )
  const comparators = COMPARATORS.filter((c) => c.rows.some((r) => r.services.includes(s.id)))
  const scenarios = SCENARIOS.filter((sc) => scenarioServices(sc).includes(s.id))

  return (
    <article className="space-y-6">
      <p className="text-sm">
        <Link to="/services" className="text-brand-dark underline">
          All services
        </Link>
      </p>
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">{s.name}</h1>
        <p className="text-sm text-slate-600">
          {[s.category, ...(s.alsoIn ?? [])].join(', ')} · {KIND_LABEL[s.kind]} · {s.kind === 'related' ? 'Not on the SAA-C03 guide’s lists' : s.inScope ? 'In scope for SAA-C03' : 'Out of scope for SAA-C03'}
        </p>
        {s.oneLiner && <p className="text-lg">{s.oneLiner}</p>}
        {!s.inScope && <p className="text-slate-700">The exam guide lists this service as out of scope, so you don't need to study it.</p>}
      </header>

      {s.note && (
        <aside className="rounded-lg border-l-4 border-accent bg-white p-4">
          <p className="font-semibold">Good to know</p>
          <p className="mt-1 text-slate-700">{s.note}</p>
        </aside>
      )}

      {(parent || features.length > 0) && (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">Related</h2>
          {parent && (
            <p>
              Part of{' '}
              <Link to={`/services/${parent.id}`} className="text-brand-dark underline">
                {parent.name}
              </Link>
              .
            </p>
          )}
          {features.length > 0 && (
            <ul className="list-disc space-y-1 pl-5">
              {features.map((f) => (
                <li key={f.id}>
                  <Link to={`/services/${f.id}`} className="text-brand-dark underline">
                    {f.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {confused.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">Often confused with</h2>
          <ul className="space-y-2">
            {confused.map((c) => (
              <li key={c.id} className="rounded-lg border border-slate-200 bg-white p-3">
                <Link to={`/services/${c.id}`} className="font-medium text-brand-dark underline-offset-2 hover:underline">
                  {c.name}
                </Link>
                {c.oneLiner && <p className="mt-0.5 text-sm text-slate-600">{c.oneLiner}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {s.inScope && (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">Where it comes up</h2>
          <ul className="list-disc space-y-1 pl-5">
            {lessons.map((t) => (
              <li key={t.id}>
                Lesson:{' '}
                <Link to={`/learn/${t.id}`} className="text-brand-dark underline">
                  {t.id} {t.title}
                </Link>
              </li>
            ))}
            {questions > 0 && (
              <li>
                <Link to={`/questions?service=${s.id}`} className="text-brand-dark underline">
                  {questions === 1 ? '1 question' : `${questions} questions`} in the bank
                </Link>
              </li>
            )}
            {drills.map((d) => (
              <li key={d.id}>
                Drill:{' '}
                <Link to={`/explore/drills/${d.id}`} className="text-brand-dark underline">
                  {d.title}
                </Link>
              </li>
            ))}
            {comparators.map((c) => (
              <li key={c.id}>
                Compare:{' '}
                <Link to={`/explore/compare/${c.id}`} className="text-brand-dark underline">
                  {c.title}
                </Link>
              </li>
            ))}
            {scenarios.map((sc) => (
              <li key={sc.id}>
                Build:{' '}
                <Link to={`/explore/builder/${sc.id}`} className="text-brand-dark underline">
                  {sc.title}
                </Link>
              </li>
            ))}
            {lessons.length + drills.length + comparators.length + scenarios.length + questions === 0 && <li>Not used in the lessons, drills or questions yet.</li>}
          </ul>
        </section>
      )}

      {s.url && (
        <p>
          <a href={s.url} target="_blank" rel="noreferrer" className="text-brand-dark underline">
            Official AWS page
          </a>
        </p>
      )}
    </article>
  )
}
