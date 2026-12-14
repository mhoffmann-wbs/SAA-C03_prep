// Storage chooser: a rule that maps a workload's traits to a storage type (S3,
// an EBS volume type, EFS, an FSx file system or instance store), Brightwater
// workloads to place, and an EBS volume panel that shows which volume types
// can meet an IOPS and throughput need and which is the cheapest.
import { z } from 'zod'

const nonEmpty = z.string().trim().min(1)

export const OPTIONS = [
  's3',
  'ebs-gp3',
  'ebs-io2',
  'ebs-st1',
  'ebs-sc1',
  'efs',
  'fsx-windows',
  'fsx-lustre',
  'fsx-ontap',
  'fsx-openzfs',
  'instance-store',
] as const
export type Option = (typeof OPTIONS)[number]

export const TRAITS = ['objects', 'block', 'shared', 'windows', 'hpc', 'netapp', 'zfs', 'scratch', 'critical', 'sequential', 'cold'] as const
export type Trait = (typeof TRAITS)[number]

export const EBS_TYPES = ['gp3', 'io2', 'st1', 'sc1'] as const
export type EbsType = (typeof EBS_TYPES)[number]

export const paramsSchema = z.object({
  options: z
    .array(
      z.object({
        id: z.enum(OPTIONS),
        label: nonEmpty,
        what: nonEmpty,
        reached: nonEmpty,
        scales: nonEmpty,
        durability: nonEmpty,
      }),
    )
    .length(OPTIONS.length),
  traits: z.array(z.object({ id: z.enum(TRAITS), label: nonEmpty })).length(TRAITS.length),
  workloads: z
    .array(z.object({ id: z.string().regex(/^[a-z][a-z0-9-]*$/), text: nonEmpty, traits: z.array(z.enum(TRAITS)), answer: z.enum(OPTIONS), why: nonEmpty }))
    .min(11),
  /** The EBS volume panel. Limits are the lesson's; prices are illustrative. */
  ebs: z.object({
    gp3: z.object({ maxIops: z.number().int().positive(), maxMibps: z.number().int().positive(), baseIops: z.number().int().positive(), baseMibps: z.number().int().positive() }),
    /** Illustrative price per GiB-month for each volume type. Only the order is meant to be true. */
    pricePerGib: z.object({ gp3: z.number().positive(), io2: z.number().positive(), st1: z.number().positive(), sc1: z.number().positive() }),
    types: z.array(z.object({ id: z.enum(EBS_TYPES), label: nonEmpty, note: nonEmpty })).length(EBS_TYPES.length),
  }),
})

export type StorageParams = z.infer<typeof paramsSchema>

/**
 * The storage type a workload's traits point to. Temporary data that can be lost
 * goes on instance store. A named file system flavour wins next, in this
 * order: Windows and SMB, NetApp ONTAP, OpenZFS, then high-performance
 * computing (Lustre). Files shared by many Linux instances go to EFS, objects
 * to S3. What is left is a disk for one instance: io2 when it is critical
 * (consistent sub-millisecond latency or IOPS beyond gp3), sc1 for large data
 * that is rarely read, st1 for large sequential reads, otherwise gp3. With no
 * traits ticked there is nothing to recommend yet.
 */
export function recommend(traits: readonly Trait[]): Option | null {
  const has = (t: Trait) => traits.includes(t)
  if (traits.length === 0) return null
  if (has('scratch')) return 'instance-store'
  if (has('windows')) return 'fsx-windows'
  if (has('netapp')) return 'fsx-ontap'
  if (has('zfs')) return 'fsx-openzfs'
  if (has('hpc')) return 'fsx-lustre'
  if (has('shared')) return 'efs'
  if (has('objects')) return 's3'
  if (has('critical')) return 'ebs-io2'
  if (has('cold')) return 'ebs-sc1'
  if (has('sequential')) return 'ebs-st1'
  return 'ebs-gp3'
}

export interface VolumeNeed {
  iops: number
  mibps: number
  /** Large sequential reads (measured in MiB/s) rather than random I/O (measured in IOPS). */
  sequential: boolean
  /** Rarely read: the lowest price matters more than speed. */
  rarelyRead: boolean
  boot: boolean
  /** Consistent sub-millisecond latency is required. */
  lowLatency: boolean
}

/**
 * Which EBS volume types can meet the need. gp3 covers it up to its limits
 * (not when consistent sub-millisecond latency is asked for). io2 is the SSD
 * choice when gp3 isn't enough. The HDD types are for large sequential data
 * and can't boot an instance; they are rated in throughput, so IOPS doesn't
 * rule them out. sc1 is only for data that is rarely read.
 */
export function volumeOptions(p: StorageParams['ebs'], n: VolumeNeed): Record<EbsType, boolean> {
  const iops = n.sequential ? 0 : n.iops
  return {
    gp3: !n.lowLatency && iops <= p.gp3.maxIops && n.mibps <= p.gp3.maxMibps,
    io2: true,
    st1: n.sequential && !n.boot && !n.lowLatency,
    sc1: n.sequential && n.rarelyRead && !n.boot && !n.lowLatency,
  }
}

/** The cheapest type that meets the need, by the illustrative price per GiB. */
export function cheapest(p: StorageParams['ebs'], n: VolumeNeed): EbsType {
  const ok = volumeOptions(p, n)
  return EBS_TYPES.filter((t) => ok[t]).reduce((a, b) => (p.pricePerGib[b] < p.pricePerGib[a] ? b : a))
}

/** Illustrative monthly cost of a volume of `gib` GiB. */
export const monthlyCost = (p: StorageParams['ebs'], type: EbsType, gib: number) => p.pricePerGib[type] * gib
