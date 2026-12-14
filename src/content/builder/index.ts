// Loads every architecture builder scenario in this folder (JSON files named
// <id>.json), sorted by first objective like the simulators. builder.test.ts
// checks the files and that each one's rules tell its story.
import { type BuilderScenario, builderSchema } from '../schema'

const files = import.meta.glob<unknown>('./*.json', { eager: true, import: 'default' })

export const BUILDER_FILES: Record<string, unknown> = Object.fromEntries(
  Object.entries(files).map(([path, data]) => [path.replace(/^.*\/(.+)\.json$/, '$1'), data]),
)

const objectiveOrder = (id: string) => id.split('.').map(Number)
const byFirstObjective = (a: BuilderScenario, b: BuilderScenario) => {
  const [x, y] = [objectiveOrder(a.objectives[0]!), objectiveOrder(b.objectives[0]!)]
  return x[0]! - y[0]! || x[1]! - y[1]! || x[2]! - y[2]! || a.id.localeCompare(b.id)
}

export const SCENARIOS: BuilderScenario[] = Object.values(BUILDER_FILES)
  .map((data) => builderSchema.parse(data))
  .sort(byFirstObjective)

export const SCENARIO_BY_ID = new Map(SCENARIOS.map((s) => [s.id, s]))

/** Task ids the scenario's objectives belong to, in blueprint order. */
export const scenarioTasks = (s: BuilderScenario): string[] => [...new Set(s.objectives.map((o) => o.split('.').slice(0, 2).join('.')))].sort()

/** Catalog ids on the scenario's palette, so the service catalog can link back. */
export const scenarioServices = (s: BuilderScenario): string[] => [...new Set(s.palette.map((p) => p.service))]
