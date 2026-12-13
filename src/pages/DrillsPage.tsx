import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { DRILL_DECKS, DRILL_DECK_BY_ID, cardIds } from '../content/drills'
import type { DrillDeck } from '../content/schema'
import { SERVICE_BY_ID } from '../content/services'
import { type DrillQuestion, ROUND_SIZE, buildRound } from '../drills/round'
import { getProgress, recordDrillRound, useProgress } from '../progress/store'
import { ShortcutHint } from '../quiz/ShortcutHint'
import { useShortcuts } from '../quiz/shortcuts'

export default function DrillsPage() {
  const { deckId } = useParams()
  const [params] = useSearchParams()
  const deck = deckId ? DRILL_DECK_BY_ID.get(deckId) : undefined
  // Bumping the round re-samples the deck and remounts the runner.
  const [round, setRound] = useState(0)
  if (!deckId) return <DeckList />
  if (!deck) return <h1 className="text-2xl font-semibold">No drill called “{deckId}”</h1>
  const misses = params.get('misses') === '1'
  return <DrillRunner key={`${deck.id}|${misses}|${round}`} deck={deck} misses={misses} onAgain={() => setRound((r) => r + 1)} />
}

function missesOf(deck: DrillDeck, missed: readonly string[]): string[] {
  const ids = new Set(cardIds(deck))
  return missed.filter((id) => ids.has(id))
}

const KIND_LABEL: Record<DrillDeck['kind'], string> = { which: 'Which service?', sort: 'Sorter', cue: 'Requirement cues' }

function DeckList() {
  const progress = useProgress()
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Service drills</h1>
      <p className="text-slate-600">
        Fast rounds of {ROUND_SIZE} cards. <strong>Which service?</strong> decks give a Brightwater requirement and four AWS services to pick from;{' '}
        <strong>sorters</strong> put each item in the right group; <strong>requirement cues</strong> ask you to find the phrase in a stem that decides the
        design, then the pattern it points to. Cards you miss are kept, so you can replay just those.
      </p>
      <ul className="grid gap-4 sm:grid-cols-2">
        {DRILL_DECKS.map((deck) => {
          const stat = progress.drills[deck.id]
          const misses = missesOf(deck, progress.drillMisses).length
          const size = cardIds(deck).length
          return (
            <li key={deck.id} className="flex flex-col rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs uppercase tracking-wide text-slate-500">
                {KIND_LABEL[deck.kind]} · {size} cards{deck.tasks.length > 0 && ` · tasks ${deck.tasks.join(', ')}`}
              </p>
              <h2 className="mt-1 font-semibold">{deck.title}</h2>
              <p className="mt-1 flex-1 text-sm text-slate-600">{deck.description}</p>
              <p className="mt-2 text-xs text-slate-500">
                {stat ? `Best ${stat.best}% · longest run ${stat.bestStreak} · ${stat.rounds} ${stat.rounds === 1 ? 'round' : 'rounds'}` : 'Not played yet'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to={`/explore/drills/${deck.id}`} className="rounded bg-brand px-3 py-1 text-sm font-medium text-chalk">
                  Play a round<span className="sr-only">: {deck.title}</span>
                </Link>
                {misses > 0 && (
                  <Link to={`/explore/drills/${deck.id}?misses=1`} className="rounded border border-brand px-3 py-1 text-sm text-brand-dark">
                    Replay {misses} missed<span className="sr-only">: {deck.title}</span>
                  </Link>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function useElapsed(running: boolean) {
  const [start] = useState(() => Date.now())
  const [now, setNow] = useState(start)
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [running])
  return now - start
}

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function choiceLabel(deck: DrillDeck, id: string): string {
  if (deck.kind === 'which') return SERVICE_BY_ID.get(id)?.name ?? id
  if (deck.kind === 'cue') return deck.patterns.find((p) => p.id === id)?.label ?? id
  return deck.buckets.find((b) => b.id === id)?.label ?? id
}

/** What a choice is, shown under the answer: a service's one-liner or a pattern's line. */
function choiceText(deck: DrillDeck, id: string): string | undefined {
  if (deck.kind === 'which') return SERVICE_BY_ID.get(id)?.oneLiner
  if (deck.kind === 'cue') return deck.patterns.find((p) => p.id === id)?.text
  return undefined
}

/** The stem with the deciding phrase marked. */
function Stem({ text, mark }: { text: string; mark?: string }) {
  const at = mark ? text.indexOf(mark) : -1
  if (!mark || at < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded bg-accent/40 px-0.5 text-inherit">{mark}</mark>
      {text.slice(at + mark.length)}
    </>
  )
}

const isRight = (q: DrillQuestion, pick: string | undefined, cuePick: string | undefined) => pick === q.answer && (!q.cue || cuePick === q.cue.answer)

function DrillRunner({ deck, misses, onAgain }: { deck: DrillDeck; misses: boolean; onAgain: () => void }) {
  const [questions] = useState<DrillQuestion[]>(() =>
    buildRound(deck, misses ? { only: new Set(missesOf(deck, getProgress().drillMisses)) } : {}),
  )
  const [index, setIndex] = useState(0)
  const [picks, setPicks] = useState<string[]>([])
  // Cue cards: the phrase picked first, per card index.
  const [cuePicks, setCuePicks] = useState<string[]>([])
  const [done, setDone] = useState(false)
  const elapsed = useElapsed(!done)
  const q = questions[index]
  const picked = picks[index]
  const cuePicked = cuePicks[index]
  const onCueStep = q?.cue !== undefined && cuePicked === undefined
  const stepChoices = (onCueStep ? q?.cue?.choices : q?.choices) ?? []

  useShortcuts(
    {
      ...Object.fromEntries(stepChoices.map((id, i) => [String(i + 1), () => (onCueStep ? pickCue(id) : picked === undefined && pick(id))])),
      Enter: () => picked !== undefined && next(),
    },
    !done,
  )

  if (questions.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">{deck.title}</h1>
        <p>
          No missed cards left in this deck.{' '}
          <Link to="/explore/drills" className="underline">
            Back to the drills
          </Link>
        </p>
      </div>
    )
  }

  function pick(id: string) {
    setPicks((p) => [...p, id])
  }

  function pickCue(phrase: string) {
    setCuePicks((p) => [...p, phrase])
  }

  function next() {
    if (index + 1 < questions.length) {
      setIndex((i) => i + 1)
      return
    }
    const right = questions.filter((x, i) => isRight(x, picks[i], cuePicks[i]))
    let streak = 0
    let run = 0
    questions.forEach((x, i) => {
      run = isRight(x, picks[i], cuePicks[i]) ? run + 1 : 0
      streak = Math.max(streak, run)
    })
    recordDrillRound(deck.id, {
      correct: right.length,
      total: questions.length,
      streak,
      hit: right.map((x) => x.id),
      missed: questions.filter((x, i) => !isRight(x, picks[i], cuePicks[i])).map((x) => x.id),
    })
    setDone(true)
  }

  const correctSoFar = questions.filter((x, i) => isRight(x, picks[i], cuePicks[i])).length

  if (done) {
    const missed = questions.filter((x, i) => !isRight(x, picks[i], cuePicks[i]))
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Round complete: {deck.title}</h1>
        <p>
          {correctSoFar} / {questions.length} correct in {clock(elapsed)}.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <button onClick={onAgain} className="rounded bg-brand px-4 py-2 font-medium text-chalk">
            {misses ? 'Replay misses again' : 'Play another round'}
          </button>
          <Link to="/explore/drills" className="underline">
            Back to the drills
          </Link>
        </div>
        {missed.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Missed cards</h2>
            {missed.map((x) => {
              const i = questions.indexOf(x)
              return (
                <div key={x.id} className="rounded border border-slate-200 bg-white p-3 text-sm">
                  <p>
                    <Stem text={x.prompt} mark={x.cue?.answer} />
                  </p>
                  {x.cue && cuePicks[i] !== x.cue.answer && (
                    <p className="mt-1">
                      <span className="text-red-600">You picked “{cuePicks[i]}”</span> ·{' '}
                      <span className="text-green-700">Deciding phrase: “{x.cue.answer}”</span>
                    </p>
                  )}
                  {picks[i] !== x.answer && (
                    <p className="mt-1">
                      <span className="text-red-600">You picked {choiceLabel(deck, picks[i]!)}</span> ·{' '}
                      <span className="text-green-700">Answer: {choiceLabel(deck, x.answer)}</span>
                    </p>
                  )}
                </div>
              )
            })}
          </section>
        )}
      </div>
    )
  }

  const revealed = picked !== undefined
  const right = picked === q!.answer
  const cueRight = cuePicked === q!.cue?.answer
  return (
    <div className="space-y-6">
      <h1 className="sr-only">{deck.title}</h1>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm text-slate-600">
        <span>
          {deck.title}
          {misses && ': missed cards'}
        </span>
        <span>
          Card {index + 1} of {questions.length} · {correctSoFar} correct ·{' '}
          <span aria-label="time elapsed">{clock(elapsed)}</span>
        </span>
      </div>
      <p className="text-lg">
        <Stem text={q!.prompt} mark={cuePicked !== undefined ? q!.cue?.answer : undefined} />
      </p>
      {q!.cue && (
        <section aria-labelledby="cue-step" className="space-y-2">
          <h2 id="cue-step" className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Step 1: which phrase decides the design?
          </h2>
          <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="Phrases">
            {q!.cue.choices.map((phrase, i) => {
              const isAnswer = cuePicked !== undefined && phrase === q!.cue!.answer
              const isWrongPick = cuePicked === phrase && !cueRight
              return (
                <button
                  key={phrase}
                  type="button"
                  disabled={cuePicked !== undefined}
                  onClick={() => pickCue(phrase)}
                  className={`rounded border px-3 py-2 text-left ${
                    isAnswer ? 'border-green-600 bg-green-600/10' : isWrongPick ? 'border-red-600 bg-red-600/10' : 'border-slate-300 bg-white'
                  } ${cuePicked !== undefined ? '' : 'hover:border-brand'}`}
                >
                  <span className="mr-2 font-mono text-xs text-slate-500">{i + 1}</span>“{phrase}”
                </button>
              )
            })}
          </div>
          {cuePicked !== undefined && (
            <p role="status" className={`font-semibold ${cueRight ? 'text-green-600' : 'text-red-600'}`}>
              {cueRight ? '✓ That phrase decides it' : `✗ The deciding phrase is “${q!.cue.answer}”`}
            </p>
          )}
        </section>
      )}
      {!onCueStep && q!.cue && (
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Step 2: which pattern does it point to?</h2>
      )}
      {!onCueStep && (
      <div className={`grid gap-2 ${deck.kind !== 'sort' ? 'sm:grid-cols-2' : 'sm:grid-flow-col sm:auto-cols-fr'}`} role="group" aria-label="Choices">
        {q!.choices.map((id, i) => {
          const isAnswer = revealed && id === q!.answer
          const isWrongPick = revealed && id === picked && !right
          return (
            <button
              key={id}
              type="button"
              disabled={revealed}
              onClick={() => pick(id)}
              className={`rounded border px-3 py-2 text-left ${
                isAnswer ? 'border-green-600 bg-green-600/10' : isWrongPick ? 'border-red-600 bg-red-600/10' : 'border-slate-300 bg-white'
              } ${revealed ? '' : 'hover:border-brand'}`}
            >
              <span className="mr-2 font-mono text-xs text-slate-500">{i + 1}</span>
              {choiceLabel(deck, id)}
            </button>
          )
        })}
      </div>
      )}
      {revealed && (
        <div className="space-y-2">
          <p role="status" className={`text-lg font-semibold ${right ? 'text-green-600' : 'text-red-600'}`}>
            {right ? '✓ Correct' : `✗ It's ${choiceLabel(deck, q!.answer)}`}
          </p>
          {q!.why && <p className="text-slate-700">{q!.why}</p>}
          {deck.kind !== 'sort' && (
            <dl className="space-y-1 text-sm">
              {[...new Set([q!.answer, picked])].map((id) => (
                <div key={id}>
                  <dt className="inline font-medium">{choiceLabel(deck, id)}: </dt>
                  <dd className="inline text-slate-600">{choiceText(deck, id)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <ShortcutHint items={[[`1–${stepChoices.length}`, 'pick'], ['Enter', 'next']]} />
        {revealed && (
          <button onClick={next} className="rounded bg-brand px-4 py-2 font-medium text-chalk">
            {index + 1 === questions.length ? 'Finish' : 'Next card'}
          </button>
        )}
      </div>
    </div>
  )
}
