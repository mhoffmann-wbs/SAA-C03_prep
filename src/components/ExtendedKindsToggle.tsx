import { setExtended, useProgress } from '../progress/store'

const COPY = {
  practice: {
    key: 'extendedInPractice',
    label: 'Include ordering, matching and case-study questions in practice',
  },
  mock: {
    key: 'extendedInMock',
    label: 'Include ordering, matching and case-study questions in the mock exam',
  },
} as const

/**
 * The learner's choice to see the extended question kinds. The SAA-C03 guide
 * lists only multiple choice and multiple response, so these are on by default in
 * practice (extra ways to learn) and off by default in the mock exam.
 */
export function ExtendedKindsToggle({ part }: { part: keyof typeof COPY }) {
  const progress = useProgress()
  const { key, label } = COPY[part]
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" checked={progress[key]} onChange={(e) => setExtended(key, e.target.checked)} className="mt-1 accent-brand" />
      <span>
        {label}
        <span className="block text-xs text-slate-500">
          The exam itself uses only multiple choice and multiple response; these formats are extra practice. Each is scored all or
          nothing; each case-study question counts separately.
        </span>
      </span>
    </label>
  )
}
