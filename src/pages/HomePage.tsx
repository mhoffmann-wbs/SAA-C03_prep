import { Link } from 'react-router'
import { DOMAINS, EXAM_FORMAT, GUIDE, MOCK, allocateItems, tasksOf } from '../content/blueprint'

const PILLARS = [
  { to: '/learn', title: 'Learn', text: 'One lesson per exam task, built around one online retailer redesigning its architecture on AWS.' },
  { to: '/practice', title: 'Check', text: 'Practice questions in the exam’s formats with full explanations, and a timed 65-question mock exam, plus spaced-review flashcards.' },
  { to: '/explore', title: 'Explore', text: 'Concept simulators, trade-off comparators, an architecture builder, service drills, a service catalog and optional walkthroughs in the AWS console.' },
]

export default function HomePage() {
  const mockItems = allocateItems()
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-3xl font-bold">AWS Certified Solutions Architect – Associate (SAA-C03)</h1>
        <p className="text-lg text-slate-700">
          A free self-study course for the exam: {EXAM_FORMAT.items} questions in {EXAM_FORMAT.minutes} minutes, scored{' '}
          {EXAM_FORMAT.scaleMin}–{EXAM_FORMAT.scaleMax.toLocaleString('en')}, {EXAM_FORMAT.passScore} to pass. Built for learners who know
          the Cloud Practitioner basics; no AWS account needed.
        </p>
      </section>
      <section className="grid gap-4 sm:grid-cols-3">
        {PILLARS.map((p) => (
          <Link key={p.to} to={p.to} className="rounded-lg border border-slate-200 bg-white p-4 hover:border-brand">
            <h2 className="text-lg font-semibold text-brand-dark">{p.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{p.text}</p>
          </Link>
        ))}
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">The exam blueprint</h2>
        <p className="text-sm text-slate-600">
          Weights are percent of scored content; question counts are this app’s {MOCK.items}-question mock exam.{' '}
          <a href={GUIDE.url} className="underline">
            Official exam guide v{GUIDE.version}
          </a>
        </p>
        {DOMAINS.map((d) => (
          <details key={d.id} className="rounded-lg border border-slate-200 bg-white p-4">
            <summary className="flex cursor-pointer justify-between gap-4 font-semibold">
              <span>
                Domain {d.id}: {d.title}
              </span>
              <span className="shrink-0 font-normal text-slate-500">
                {d.weight}% · {mockItems.get(d.id)} questions
              </span>
            </summary>
            <ul className="mt-2 space-y-1 text-sm">
              {tasksOf(d.id).map((t) => (
                <li key={t.id}>
                  <Link to={`/learn/${t.id}`} className="text-brand-dark hover:underline">
                    <span className="font-medium">Task {t.id}</span> {t.title}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </section>
    </div>
  )
}
