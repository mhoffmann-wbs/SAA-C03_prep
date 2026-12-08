import { describe, expect, it } from 'vitest'
import { CONFUSABLE_GROUPS, IN_SCOPE_SERVICES, OUT_OF_SCOPE_SERVICES, SERVICES, SERVICE_BY_ID } from './services'

const countBy = (xs: string[]) => xs.reduce<Record<string, number>>((acc, x) => ({ ...acc, [x]: (acc[x] ?? 0) + 1 }), {})

describe('service catalog', () => {
  it('has unique ids and names', () => {
    expect(SERVICE_BY_ID.size).toBe(SERVICES.length)
    expect(new Set(SERVICES.map((s) => s.name)).size).toBe(SERVICES.length)
    for (const s of SERVICES) expect(s.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })

  it('lists the guide v1.1 services: 118 in scope in 16 categories (119 listings), 35 out of scope plus all IoT', () => {
    expect(IN_SCOPE_SERVICES).toHaveLength(118)
    const listings = countBy(IN_SCOPE_SERVICES.flatMap((s) => [s.category, ...(s.alsoIn ?? [])]))
    expect(Object.keys(listings)).toHaveLength(16)
    expect(Object.values(listings).reduce((a, b) => a + b, 0)).toBe(119)
    expect(listings).toMatchObject({ Analytics: 11, Database: 9, 'Management and Governance': 18, 'Security, Identity, and Compliance': 19 })
    expect(OUT_OF_SCOPE_SERVICES).toHaveLength(36)
    for (const s of OUT_OF_SCOPE_SERVICES) expect(s.kind).toBe('service')
  })

  it('describes and links every in-scope service, feature and resource', () => {
    for (const s of SERVICES.filter((x) => x.inScope)) {
      expect(s.oneLiner, s.id).toBeTruthy()
      expect(s.url, s.id).toMatch(/^https:\/\//)
    }
  })

  it('points every feature at an in-scope parent service', () => {
    for (const s of SERVICES.filter((x) => x.featureOf !== undefined)) {
      expect(s.kind, s.id).toBe('feature')
      expect(SERVICE_BY_ID.get(s.featureOf!)?.kind, s.id).toBe('service')
    }
  })

  it('builds confusable groups from in-scope entries, listed both ways', () => {
    for (const group of CONFUSABLE_GROUPS) {
      expect(new Set(group).size, group.join()).toBe(group.length)
      for (const id of group) expect(SERVICE_BY_ID.get(id)?.inScope, id).toBe(true)
    }
    for (const s of SERVICES)
      for (const other of s.confusedWith ?? []) expect(SERVICE_BY_ID.get(other)?.confusedWith, `${other} → ${s.id}`).toContain(s.id)
  })
})
