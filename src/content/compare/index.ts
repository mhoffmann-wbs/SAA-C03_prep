// Loads every trade-off comparator in this folder (JSON files named <id>.json),
// in the order of COMPARE_ORDER. compare.test.ts checks the files.
import { type Comparator, compareSchema } from '../schema'

const files = import.meta.glob<unknown>('./*.json', { eager: true, import: 'default' })

export const COMPARE_FILES: Record<string, unknown> = Object.fromEntries(
  Object.entries(files).map(([path, data]) => [path.replace(/^.*\/(.+)\.json$/, '$1'), data]),
)

/** The list order (PLAN.md §6b). Files not listed sort last. */
export const COMPARE_ORDER = ['messaging', 'databases', 'storage', 'edge', 'hybrid', 'compute', 'dr', 'secrets'] as const

const rank = (id: string) => {
  const i = (COMPARE_ORDER as readonly string[]).indexOf(id)
  return i < 0 ? COMPARE_ORDER.length : i
}

export const COMPARATORS: Comparator[] = Object.values(COMPARE_FILES)
  .map((data) => compareSchema.parse(data))
  .sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id))

export const COMPARATOR_BY_ID = new Map(COMPARATORS.map((c) => [c.id, c]))

/** Task ids the comparator's objectives belong to, in blueprint order. */
export const compareTasks = (c: Comparator): string[] => [...new Set(c.objectives.map((o) => o.split('.').slice(0, 2).join('.')))].sort()
