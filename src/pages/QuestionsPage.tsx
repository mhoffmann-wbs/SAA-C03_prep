import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ExtendedKindsToggle } from '../components/ExtendedKindsToggle'
import { Inline } from '../components/Inline'
import { DOMAINS, TASKS, tasksOf } from '../content/blueprint'
import { ITEMS } from '../content/bank'
import { type Item, itemSummary } from '../content/schema'
import { SERVICE_BY_ID } from '../content/services'
import { MASTERY_LEVELS, type Mastery, masteryOf } from '../progress/readiness'
import { type Progress, recordAnswer, useProgress } from '../progress/store'
import { freshResponse } from '../quiz/answer'
import { grade, isAnswered } from '../quiz/grade'
import { ItemView, KIND_LABELS } from '../quiz/ItemView'
import { practicePool } from '../quiz/pools'
import { ShortcutHint } from '../quiz/ShortcutHint'
import { useShortcuts } from '../quiz/shortcuts'

export default function QuestionsPage() {
  const { itemId } = useParams()
  // Keying on the id resets the answer state when moving to another item.
  return itemId ? <ItemDetail key={itemId} itemId={itemId} /> : <ItemIndex />
}

/** Items matching the topic (`?task=` or `?domain=`), kind (`?kind=`) and service (`?service=`) filters, in bank order. */
function topicPool(params: URLSearchParams, progress: Progress): Item[] {
  const taskId = params.get('task')
  const domainId = params.get('domain')
  const kind = params.get('kind')
  const service = params.get('service')
  return practicePool(ITEMS, progress.extendedInPractice).filter(
    (i) =>
      (taskId ? i.taskId === taskId : domainId ? i.taskId.startsWith(`${domainId}.`) : true) &&
      (!kind || i.kind === kind) &&
      (!service || (i.services ?? []).includes(service)),
  )
}

function filtered(params: URLSearchParams, progress: Progress): Item[] {
  const mastery = params.get('mastery')
  const pool = topicPool(params, progress)
  return mastery ? pool.filter((i) => masteryOf(progress.items[i.id]) === mastery) : pool
}

function MasteryBadge({ mastery }: { mastery: Mastery }) {
  const level = MASTERY_LEVELS.find((l) => l.id === mastery)!
  return <span className={`shrink-0 rounded border px-1.5 py-0.5 text-xs ${level.tone}`}>{level.label}</span>
}

function ItemIndex() {
  const progress = useProgress()
  const [params, setParams] = useSearchParams()
  const pool = topicPool(params, progress)
  const shown = filtered(params, progress)
  const mastery = params.get('mastery')
  const topic = params.get('task') ? `task=${params.get('task')}` : params.get('domain') ? `domain=${params.get('domain')}` : ''
  const all = practicePool(ITEMS, progress.extendedInPractice)
  const kinds = (Object.keys(KIND_LABELS) as Item['kind'][]).filter((k) => all.some((i) => i.kind === k))
  const serviceName = SERVICE_BY_ID.get(params.get('service') ?? '')?.name

  function update(key: string, value: string | null) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  function setTopic(value: string) {
    const next = new URLSearchParams(params)
    next.delete('task')
    next.delete('domain')
    if (value) {
      const [key, id] = value.split('=') as [string, string]
      next.set(key, id)
    }
    setParams(next, { replace: true })
  }

  const search = params.toString()
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Question bank</h1>
      <p className="text-slate-600">
        Every question with your mastery of it. Open one to answer it on its own; the answer counts toward your progress like any practice
        question.
      </p>

      <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-4">
          <label className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-sm">
            Topic
            <select value={topic} onChange={(e) => setTopic(e.target.value)} className="w-full min-w-0 rounded border border-slate-300 bg-white px-2 py-1 sm:w-auto sm:max-w-md">
              <option value="">All topics ({all.length})</option>
              {DOMAINS.map((d) => (
                <optgroup key={d.id} label={`Domain ${d.id}: ${d.title}`}>
                  <option value={`domain=${d.id}`}>All of domain {d.id}</option>
                  {tasksOf(d.id).map((t) => (
                    <option key={t.id} value={`task=${t.id}`}>
                      {t.id} {t.title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="flex flex-wrap items-center gap-2 text-sm">
            Format
            <select
              value={params.get('kind') ?? ''}
              onChange={(e) => update('kind', e.target.value || null)}
              className="rounded border border-slate-300 bg-white px-2 py-1"
            >
              <option value="">All formats</option>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {serviceName && (
          <p className="text-sm">
            Only questions about <strong>{serviceName}</strong>.{' '}
            <button type="button" onClick={() => update('service', null)} className="text-brand-dark underline">
              Show all services
            </button>
          </p>
        )}
        <ExtendedKindsToggle part="practice" />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Mastery filter">
          {MASTERY_LEVELS.map((level) => {
            const count = pool.filter((i) => masteryOf(progress.items[i.id]) === level.id).length
            const active = mastery === level.id
            return (
              <button
                key={level.id}
                type="button"
                aria-pressed={active}
                onClick={() => update('mastery', active ? null : level.id)}
                className={`rounded border px-2 py-1 text-sm ${level.tone} ${active ? 'ring-2 ring-brand' : ''}`}
              >
                {level.label} ({count})
              </button>
            )
          })}
        </div>
      </div>

      {shown.length === 0 && <p className="text-slate-500">No questions match this filter.</p>}
      {TASKS.map((t) => {
        const items = shown.filter((i) => i.taskId === t.id)
        if (items.length === 0) return null
        return (
          <section key={t.id} className="rounded-lg border border-slate-200 bg-white p-4">
            <h2 className="font-semibold">
              {t.id} {t.title}
            </h2>
            <ul className="mt-2 divide-y divide-slate-100">
              {items.map((i) => (
                <li key={i.id}>
                  <Link to={`/questions/${i.id}${search ? `?${search}` : ''}`} className="flex items-start justify-between gap-3 py-2 text-sm hover:text-brand-dark">
                    <span className="line-clamp-2">
                      <span className="text-slate-500">{KIND_LABELS[i.kind]} · </span>
                      <Inline text={itemSummary(i)} />
                    </span>
                    <MasteryBadge mastery={masteryOf(progress.items[i.id])} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function ItemDetail({ itemId }: { itemId: string }) {
  const progress = useProgress()
  const [params] = useSearchParams()
  const item = ITEMS.find((i) => i.id === itemId)
  const [response, setResponse] = useState(() => (item ? freshResponse(item) : null))
  const [revealed, setRevealed] = useState(false)
  const navigate = useNavigate()
  const search = params.toString() ? `?${params}` : ''

  // Prev/next walk the filtered list. Answering can move this item out of a
  // mastery filter, so it stays in the list for navigation.
  const list = filtered(params, progress)
  const nav = item && !list.some((i) => i.id === item.id) ? ITEMS.filter((i) => i.id === item.id || list.includes(i)) : list
  const index = item ? nav.findIndex((i) => i.id === item.id) : -1
  const prev = index > 0 ? nav[index - 1] : undefined
  const next = index >= 0 ? nav[index + 1] : undefined

  // Declared before the early return below, so the handlers guard against a missing item.
  useShortcuts({
    Enter: () => {
      if (item && response && !revealed && isAnswered(item, response)) check()
    },
    ArrowLeft: () => prev && navigate(`/questions/${prev.id}${search}`),
    ArrowRight: () => next && navigate(`/questions/${next.id}${search}`),
  })

  if (!item || !response) {
    return (
      <p>
        No such question.{' '}
        <Link to="/questions" className="underline">
          Back to the question bank
        </Link>
      </p>
    )
  }

  function check() {
    recordAnswer(item!.id, grade(item!, response!))
    setRevealed(true)
  }

  const correct = revealed && grade(item, response)
  return (
    <div className="space-y-6">
      <h1 className="sr-only">Question {item.id}</h1>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm text-slate-600">
        <Link to={`/questions${search}`} className="hover:underline">
          ← Question bank
        </Link>
        <span className="flex items-center gap-2">
          {index + 1} of {nav.length} · <MasteryBadge mastery={masteryOf(progress.items[item.id])} />
        </span>
      </div>
      <ItemView item={item} response={response} onChange={setResponse} revealed={revealed} keyboard />
      {revealed && (
        <p role="status" className={`text-lg font-semibold ${correct ? 'text-green-600' : 'text-red-600'}`}>
          {correct ? '✓ Correct' : '✗ Not quite'}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-3 text-sm">
          {prev && (
            <Link to={`/questions/${prev.id}${search}`} className="rounded border px-3 py-2">
              ← Previous
            </Link>
          )}
          {next && (
            <Link to={`/questions/${next.id}${search}`} className="rounded border px-3 py-2">
              Next →
            </Link>
          )}
        </div>
        {!revealed && (
          <button onClick={check} disabled={!isAnswered(item, response)} className="rounded bg-brand px-4 py-2 font-medium text-chalk disabled:opacity-40">
            Check answer
          </button>
        )}
      </div>
      <ShortcutHint items={[['1–6', 'or A–F select'], ['Enter', 'check'], ['← →', 'previous / next']]} />
    </div>
  )
}
