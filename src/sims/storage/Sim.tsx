import { useState } from 'react'
import { Bar, Choice, Illustrative, Panel, Placement, Slider, Stat } from '../ui'
import { EBS_TYPES, type StorageParams, type Trait, type VolumeNeed, cheapest, monthlyCost, recommend, volumeOptions } from './model'

const num = (x: number) => x.toLocaleString('en-US')
const usd = (x: number) => `$${Math.round(x).toLocaleString('en-US')}`

export default function StorageSim({ params }: { params: StorageParams }) {
  const [traits, setTraits] = useState<Trait[]>([])
  const rec = recommend(traits)
  const toggle = (id: Trait) => setTraits((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]))

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Panel title="What is the workload like?">
          <fieldset className="space-y-3">
            <legend className="sr-only">Workload traits</legend>
            {params.traits.map((t) => (
              <label key={t.id} className="flex items-start gap-2">
                <input type="checkbox" checked={traits.includes(t.id)} onChange={() => toggle(t.id)} className="mt-1 accent-brand" />
                <span>{t.label}</span>
              </label>
            ))}
          </fieldset>
          <p role="status" aria-label="Best fit" className="mt-4 rounded border border-brand bg-brand/10 p-3">
            {rec ? (
              <>
                Best fit: <strong>{params.options.find((o) => o.id === rec)!.label}</strong>
              </>
            ) : (
              'Tick a trait to see the best fit.'
            )}
          </p>
        </Panel>

        <Panel title="The options">
          <ul className="space-y-2">
            {params.options.map((o) => (
              <li
                key={o.id}
                aria-current={o.id === rec ? 'true' : undefined}
                className={`rounded border p-3 text-sm ${o.id === rec ? 'border-brand bg-brand/10' : 'border-slate-200'}`}
              >
                <p className="font-semibold">{o.label}</p>
                <p>{o.what}</p>
                <p>
                  <span className="text-slate-500">Reached by:</span> {o.reached}
                </p>
                <p>
                  <span className="text-slate-500">Scales:</span> {o.scales}
                </p>
                <p>
                  <span className="text-slate-500">Durability:</span> {o.durability}
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Placement title="Place Brightwater's workloads" noun="workloads" options={params.options} cards={params.workloads} />

      <VolumePanel ebs={params.ebs} />
    </div>
  )
}

function VolumePanel({ ebs }: { ebs: StorageParams['ebs'] }) {
  const [iops, setIops] = useState(3000)
  const [mibps, setMibps] = useState(125)
  const [gib, setGib] = useState(1000)
  const [shape, setShape] = useState<'random' | 'sequential'>('random')
  const [rare, setRare] = useState(false)
  const [boot, setBoot] = useState(false)
  const [lowLatency, setLowLatency] = useState(false)

  const need: VolumeNeed = { iops, mibps, sequential: shape === 'sequential', rarelyRead: rare, boot, lowLatency }
  const ok = volumeOptions(ebs, need)
  const best = cheapest(ebs, need)
  const maxPrice = Math.max(...EBS_TYPES.map((t) => ebs.pricePerGib[t]))
  const label = (id: (typeof EBS_TYPES)[number]) => ebs.types.find((t) => t.id === id)!

  return (
    <Panel title="Pick an EBS volume type">
      <p className="mb-4 text-sm text-slate-600">
        Set what the application needs from one volume. The panel shows which volume types can meet it and which is the cheapest of those.
      </p>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <Choice
            label="How is the volume used?"
            value={shape}
            options={[
              { id: 'random', label: 'Many small random reads and writes' },
              { id: 'sequential', label: 'Large sequential reads' },
            ]}
            onChange={setShape}
          />
          <Slider
            label="IOPS needed"
            value={iops}
            min={0}
            max={100000}
            step={1000}
            onChange={setIops}
            format={(v) => num(v)}
            hint={shape === 'sequential' ? 'Sequential jobs are measured in MiB/s, so IOPS does not limit the choice.' : `gp3 comes with ${num(ebs.gp3.baseIops)} IOPS and goes up to ${num(ebs.gp3.maxIops)}.`}
          />
          <Slider
            label="Throughput needed (MiB/s)"
            value={mibps}
            min={0}
            max={2500}
            step={125}
            onChange={setMibps}
            format={(v) => num(v)}
            hint={`gp3 comes with ${num(ebs.gp3.baseMibps)} MiB/s and goes up to ${num(ebs.gp3.maxMibps)}.`}
          />
          <Slider label="Volume size (GiB)" value={gib} min={100} max={10000} step={100} onChange={setGib} format={(v) => num(v)} />
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={rare} onChange={(e) => setRare(e.target.checked)} className="mt-1 accent-brand" />
            <span>The data is rarely read</span>
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={boot} onChange={(e) => setBoot(e.target.checked)} className="mt-1 accent-brand" />
            <span>It is a boot volume</span>
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={lowLatency} onChange={(e) => setLowLatency(e.target.checked)} className="mt-1 accent-brand" />
            <span>It needs consistent sub-millisecond latency</span>
          </label>
        </div>
        <div className="space-y-3" aria-live="polite">
          <Stat label="Cheapest that meets the need" value={label(best).label} note={`${usd(monthlyCost(ebs, best, gib))} a month for ${num(gib)} GiB (illustrative)`} />
          <ul className="space-y-2">
            {EBS_TYPES.map((t) => (
              <li key={t} aria-label={`${label(t).label}: ${ok[t] ? 'can meet the need' : 'cannot meet the need'}`} className={`rounded border p-2 text-sm ${ok[t] ? 'border-brand' : 'border-slate-200 text-slate-400'}`}>
                <Bar label={label(t).label} fraction={ebs.pricePerGib[t] / maxPrice} text={usd(monthlyCost(ebs, t, gib))} muted={!ok[t]} />
                <p className="mt-1">
                  {ok[t] ? (t === best ? 'Meets the need, and the cheapest.' : 'Meets the need.') : 'Does not meet the need.'} {label(t).note}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-4">
        <Illustrative>
          Illustrative prices per GiB-month, made up to show the order: sc1 is the cheapest EBS type, then st1, then gp3, with io2 the most expensive. Real
          prices vary by Region, and IOPS and throughput above the included amounts cost extra. gp3a and io2a, which bill for the storage you use, are
          not modelled here.
        </Illustrative>
      </div>
    </Panel>
  )
}
