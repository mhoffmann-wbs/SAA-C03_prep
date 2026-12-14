import { describe, expect, it } from 'vitest'
import data from '../../content/sims/storage.json'
import { EBS_TYPES, OPTIONS, TRAITS, type VolumeNeed, cheapest, monthlyCost, paramsSchema, recommend, volumeOptions } from './model'

const params = paramsSchema.parse(data.params)
const need = (n: Partial<VolumeNeed>): VolumeNeed => ({ iops: 3000, mibps: 125, sequential: false, rarelyRead: false, boot: false, lowLatency: false, ...n })

describe('storage chooser', () => {
  it('maps traits to the storage type the lesson names', () => {
    expect(recommend([])).toBeNull()
    expect(recommend(['objects'])).toBe('s3')
    expect(recommend(['block'])).toBe('ebs-gp3')
    expect(recommend(['block', 'critical'])).toBe('ebs-io2')
    expect(recommend(['block', 'sequential'])).toBe('ebs-st1')
    expect(recommend(['block', 'sequential', 'cold'])).toBe('ebs-sc1')
    expect(recommend(['shared'])).toBe('efs')
    expect(recommend(['shared', 'windows'])).toBe('fsx-windows')
    expect(recommend(['hpc', 'objects'])).toBe('fsx-lustre')
    expect(recommend(['netapp'])).toBe('fsx-ontap')
    expect(recommend(['zfs'])).toBe('fsx-openzfs')
    expect(recommend(['block', 'scratch', 'critical'])).toBe('instance-store')
  })

  it('gives every workload the option its traits lead to, and uses every option', () => {
    expect(params.workloads.filter((w) => recommend(w.traits) !== w.answer).map((w) => w.id)).toEqual([])
    expect(new Set(params.workloads.map((w) => w.answer))).toEqual(new Set(OPTIONS))
  })

  it('lists options and traits in the model order', () => {
    expect(params.options.map((o) => o.id)).toEqual([...OPTIONS])
    expect(params.traits.map((t) => t.id)).toEqual([...TRAITS])
    expect(params.ebs.types.map((t) => t.id)).toEqual([...EBS_TYPES])
  })

  it('uses the lesson limits for gp3', () => {
    expect(params.ebs.gp3).toEqual({ maxIops: 80000, maxMibps: 2000, baseIops: 3000, baseMibps: 125 })
    expect(volumeOptions(params.ebs, need({ iops: 80000, mibps: 2000 })).gp3).toBe(true)
    expect(volumeOptions(params.ebs, need({ iops: 81000 })).gp3).toBe(false)
    expect(cheapest(params.ebs, need({ iops: 20000 }))).toBe('gp3')
    expect(cheapest(params.ebs, need({ iops: 100000 }))).toBe('io2')
  })

  it('needs io2 for sub-millisecond latency, and keeps HDD out of random I/O and boot volumes', () => {
    expect(cheapest(params.ebs, need({ lowLatency: true }))).toBe('io2')
    expect(volumeOptions(params.ebs, need({})).st1).toBe(false)
    expect(volumeOptions(params.ebs, need({ sequential: true, boot: true })).st1).toBe(false)
    expect(cheapest(params.ebs, need({ sequential: true, boot: true }))).toBe('gp3')
  })

  it('picks st1 for frequent sequential reads and sc1 for rarely read data', () => {
    expect(cheapest(params.ebs, need({ sequential: true, mibps: 500 }))).toBe('st1')
    expect(cheapest(params.ebs, need({ sequential: true, rarelyRead: true }))).toBe('sc1')
    expect(volumeOptions(params.ebs, need({ sequential: true })).sc1).toBe(false)
  })

  it('keeps the illustrative price order and cost scales with size', () => {
    const p = params.ebs.pricePerGib
    expect(p.sc1).toBeLessThan(p.st1)
    expect(p.st1).toBeLessThan(p.gp3)
    expect(p.gp3).toBeLessThan(p.io2)
    expect(monthlyCost(params.ebs, 'gp3', 2000)).toBe(2 * monthlyCost(params.ebs, 'gp3', 1000))
  })
})
