// Building blocks shared by the concept simulators, so they look and behave
// alike: labelled sliders and choices that work with the keyboard, panels,
// bars and stats. Colours come from the theme tokens, so dark mode just works.
import { type ReactNode, useId, useState } from 'react'

export function Panel({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-slate-200 bg-white p-4 ${className}`}>
      {title && <h2 className="mb-3 font-semibold">{title}</h2>}
      {children}
    </section>
  )
}

interface SliderProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  /** Formats the value shown next to the label and read out by screen readers. */
  format?: (value: number) => string
  hint?: string
}

export function Slider({ label, value, min, max, step, onChange, format = String, hint }: SliderProps) {
  const id = useId()
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <span aria-hidden="true" className="font-mono text-sm">
          {format(value)}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-brand"
      />
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  )
}

interface ChoiceProps<T extends string> {
  label: string
  value: T
  options: readonly { id: T; label: string }[]
  onChange: (value: T) => void
}

/** A row of toggle buttons that behaves as a radio group. */
export function Choice<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={o.id === value}
            onClick={() => onChange(o.id)}
            className={`rounded border px-3 py-1 text-sm ${o.id === value ? 'border-brand bg-brand text-chalk' : 'border-slate-300'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

/** A horizontal bar for a value between 0 and 1. Muted bars are drawn grey. */
export function Bar({ label, fraction, text, muted = false }: { label: ReactNode; fraction: number; text: string; muted?: boolean }) {
  return (
    <div className={`grid grid-cols-[minmax(5rem,9rem)_1fr_3.5rem] items-center gap-2 text-sm ${muted ? 'text-slate-400' : ''}`}>
      <span className="truncate font-mono">{label}</span>
      <span className="h-3 rounded bg-slate-100" aria-hidden="true">
        <span className={`block h-3 rounded ${muted ? 'bg-slate-300' : 'bg-brand'}`} style={{ width: `${Math.max(0, Math.min(1, fraction)) * 100}%` }} />
      </span>
      <span className="text-right font-mono">{text}</span>
    </div>
  )
}

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded border border-slate-200 p-3">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="font-mono text-xl font-semibold">{value}</p>
      {note && <p className="text-xs text-slate-500">{note}</p>}
    </div>
  )
}

/** The label every made-up price, rate or model output carries. */
export function Illustrative({ children }: { children: ReactNode }) {
  return <p className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm">{children}</p>
}

export const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`

export interface PlacementCard<T extends string> {
  id: string
  text: string
  answer: T
  /** Shown once the card is placed, right or wrong. */
  why: string
}

interface PlacementProps<T extends string> {
  title: string
  /** Names the cards in the score line ("8 workloads"). */
  noun: string
  options: readonly { id: T; label: string }[]
  cards: readonly PlacementCard<T>[]
}

/** Cards to place on one of several options, each marked right or wrong with a reason. */
export function Placement<T extends string>({ title, noun, options, cards }: PlacementProps<T>) {
  const [picks, setPicks] = useState<Record<string, T>>({})
  const label = (id: T) => options.find((o) => o.id === id)?.label ?? id
  const answered = cards.filter((c) => picks[c.id])
  const right = answered.filter((c) => picks[c.id] === c.answer).length

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="text-sm text-slate-600" aria-live="polite">
          {answered.length === 0 ? `${cards.length} ${noun}` : `${right} of ${answered.length} right`}
          {answered.length > 0 && (
            <button type="button" onClick={() => setPicks({})} className="ml-3 rounded border px-2 py-0.5">
              Start over
            </button>
          )}
        </p>
      </div>
      <ol className="space-y-3">
        {cards.map((c) => {
          const pick = picks[c.id]
          return (
            <li key={c.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <p>{c.text}</p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`Choice for: ${c.text}`}>
                {options.map((o) => {
                  const tone =
                    pick === undefined
                      ? 'border-slate-300'
                      : o.id === c.answer
                        ? 'border-green-600 bg-green-50'
                        : o.id === pick
                          ? 'border-red-600 bg-red-50'
                          : 'border-slate-200 text-slate-400'
                  return (
                    <button
                      key={o.id}
                      type="button"
                      disabled={pick !== undefined}
                      aria-pressed={pick === o.id}
                      onClick={() => setPicks((p) => ({ ...p, [c.id]: o.id }))}
                      className={`rounded border px-3 py-1 text-sm ${tone}`}
                    >
                      {o.label}
                    </button>
                  )
                })}
              </div>
              {pick && (
                <p className="mt-2 text-sm">
                  <strong className={pick === c.answer ? 'text-green-600' : 'text-red-600'}>
                    {pick === c.answer ? '✓ Right.' : `✗ It's ${label(c.answer)}.`}
                  </strong>{' '}
                  {c.why}
                </p>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
