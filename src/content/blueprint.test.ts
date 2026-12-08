import { describe, expect, it } from 'vitest'
import {
  BANK_TARGET,
  DOMAINS,
  MIN_ITEMS_PER_OBJECTIVE,
  MOCK,
  OBJECTIVE_BY_ID,
  QUESTION_TARGETS,
  TASKS,
  allocateItems,
  estimateScaledScore,
  largestRemainder,
  questionTarget,
} from './blueprint'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

describe('blueprint', () => {
  it('matches the guide: 4 domains weighted 30/26/24/20, 14 tasks, 189 objectives', () => {
    expect(DOMAINS.map((d) => d.weight)).toEqual([30, 26, 24, 20])
    expect(TASKS.map((t) => t.id)).toEqual([
      ...['1.1', '1.2', '1.3'],
      ...['2.1', '2.2'],
      ...['3.1', '3.2', '3.3', '3.4', '3.5'],
      ...['4.1', '4.2', '4.3', '4.4'],
    ])
    expect(TASKS.map((t) => t.objectives.length)).toEqual([11, 10, 11, 23, 20, 5, 10, 13, 8, 14, 21, 15, 14, 14])
    expect(TASKS.flatMap((t) => t.objectives).filter((o) => o.kind === 'knowledge')).toHaveLength(107)
    expect(OBJECTIVE_BY_ID.size).toBe(189)
  })

  it('numbers objectives within their task, knowledge bullets before skills', () => {
    for (const t of TASKS) {
      expect(t.id.startsWith(`${t.domainId}.`)).toBe(true)
      t.objectives.forEach((o, i) => expect(o.id).toBe(`${t.id}.${i + 1}`))
      const kinds = t.objectives.map((o) => o.kind)
      expect(kinds[0]).toBe('knowledge')
      expect(kinds.lastIndexOf('knowledge')).toBeLessThan(kinds.indexOf('skill'))
    }
  })

  it('splits by largest remainder, deterministically', () => {
    expect(largestRemainder(10, [1, 1, 1])).toEqual([4, 3, 3])
    expect(sum(largestRemainder(65, [30, 26, 24, 20]))).toBe(65)
  })

  it('allocates the 65-item mock as 19 · 17 · 16 · 13', () => {
    expect([...allocateItems().values()]).toEqual([19, 17, 16, 13])
    expect(MOCK).toEqual({ items: 65, minutes: 130 })
  })

  it('sets per-task question targets that sum to the bank target (PLAN.md §4)', () => {
    expect([...QUESTION_TARGETS.values()]).toEqual([103, 94, 103, 139, 121, 24, 48, 63, 38, 67, 65, 47, 44, 44])
    expect(sum([...QUESTION_TARGETS.values()])).toBe(BANK_TARGET)
    for (const t of TASKS) expect(questionTarget(t.id)).toBeGreaterThanOrEqual(t.objectives.length * MIN_ITEMS_PER_OBJECTIVE)
  })

  it('estimates the scaled score linearly on 100–1,000', () => {
    expect(estimateScaledScore(0)).toBe(100)
    expect(estimateScaledScore(1)).toBe(1000)
    expect(estimateScaledScore(0.7)).toBe(730)
  })
})
