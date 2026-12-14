// The one rule every comparator uses: of the rows (simplest or cheapest
// first), the first that meets every requirement asked for. A row that meets
// more than is asked costs more or does more than needed, so it comes later.
import type { Comparator } from '../content/schema'

type Row = Comparator['rows'][number]

/** Rows that meet every requirement in `required`. */
export const fits = (rows: readonly Row[], required: readonly string[]): Row[] => rows.filter((r) => required.every((q) => r.meets.includes(q)))

/** The row the rule picks, or undefined when no row meets them all. */
export const recommend = (rows: readonly Row[], required: readonly string[]): Row | undefined => fits(rows, required)[0]
