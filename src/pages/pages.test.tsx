// @vitest-environment jsdom
// UI tests run against the real routes and the real question bank, so keep them
// independent of item order and pool size.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../app/routes'
import { TASKS } from '../content/blueprint'
import { SCENARIOS, SCENARIO_BY_ID } from '../content/builder'
import { COMPARATORS } from '../content/compare'
import { SIMS } from '../content/sims'
import { WALKTHROUGHS } from '../content/walkthroughs'
import { createDeck, getProgress, resetProgress } from '../progress/store'

/** Renders the real routes at `path` and waits for the lazy page's h1. */
async function renderAt(path: string) {
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />)
  return screen.findByRole('heading', { level: 1 }, { timeout: 10_000 })
}

beforeEach(() => {
  localStorage.clear()
  resetProgress()
})

describe('pages', () => {
  it('shows the blueprint with all four domains on the home page', async () => {
    expect(await renderAt('/')).toHaveTextContent('SAA-C03')
    expect(screen.getByText(/Domain 2: Design Resilient Architectures/)).toBeInTheDocument()
    expect(screen.getAllByText(/^Domain \d:/)).toHaveLength(4)
    expect(screen.getByText(/Not affiliated with or endorsed by Amazon Web Services/)).toBeInTheDocument()
    expect(screen.getByText(/Brightwater Outfitters and everyone at it are invented/)).toBeInTheDocument()
  })

  it('shows a not-found page for unknown paths', async () => {
    expect(await renderAt('/nope')).toHaveTextContent('Page not found')
  })

  it('opens the phone menu and closes it after following a link', async () => {
    const user = userEvent.setup()
    await renderAt('/')
    const menu = screen.getByRole('button', { name: 'Menu' })
    await user.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('link', { name: 'Practice' }))
    expect(await screen.findByRole('heading', { level: 1, name: /Practice/ }, { timeout: 10_000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens a nav group and closes it with Escape or a link', async () => {
    const user = userEvent.setup()
    await renderAt('/')
    const quiz = screen.getByRole('button', { name: /^Quiz/ })
    await user.click(quiz)
    expect(quiz).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    expect(quiz).toHaveAttribute('aria-expanded', 'false')
    expect(quiz).toHaveFocus()
    await user.click(quiz)
    await user.click(within(document.getElementById('nav-quiz')!).getByRole('link', { name: 'Mock exam' }))
    expect(screen.getByRole('button', { name: /^Quiz/ })).toHaveAttribute('aria-expanded', 'false')
  })

  it('renders a lesson with its diagram, service cards and section list, and marks it read', async () => {
    const user = userEvent.setup()
    expect(await renderAt('/learn/3.1')).toHaveTextContent('3.1')
    expect(screen.getByRole('heading', { name: 'Exam traps' })).toBeInTheDocument()
    expect(screen.getByText(/What the exam guide covers/)).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Head office' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Amazon EFS' }).map((a) => a.getAttribute('href'))).toContain('/services/efs')
    await user.click(await screen.findByText('On this page'))
    expect(screen.getByRole('link', { name: 'Exam traps' })).toHaveAttribute('href', '#exam-traps')
    await user.click(screen.getByRole('button', { name: 'Mark as read' }))
    expect(getProgress().lessonsRead).toEqual(['3.1'])
  })

  it.each(TASKS.map((t) => t.id))('renders lesson %s with its diagram and exam traps', async (taskId) => {
    expect(await renderAt(`/learn/${taskId}`)).toHaveTextContent(taskId)
    expect(screen.getByRole('heading', { name: 'Exam traps' })).toBeInTheDocument()
    expect(document.querySelectorAll('figure')).toHaveLength(1)
  })

  it('links tasks on the Learn index to their lessons', async () => {
    expect(await renderAt('/learn')).toHaveTextContent('Learn')
    expect(screen.getByRole('link', { name: /3\.1 Determine high-performing and\/or scalable storage solutions/ })).toBeInTheDocument()
  })

  it('lists every domain on the practice picker', async () => {
    expect(await renderAt('/practice')).toHaveTextContent('Practice')
    expect(screen.getAllByText(/^Domain \d:/)).toHaveLength(4)
  })

  it('checks a practice answer, reveals explanations and records the attempt', async () => {
    const user = userEvent.setup()
    await renderAt('/questions/1.1-001')
    const check = screen.getByRole('button', { name: 'Check answer' })
    expect(check).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: /IAM role in the production account/ }))
    await user.click(check)
    expect(screen.getByRole('status')).toHaveTextContent('Correct')
    expect(screen.getByText('Explanation')).toBeInTheDocument()
    expect(getProgress().items['1.1-001']).toMatchObject({ attempts: 1, lastCorrect: true })
  })

  it('answers a matching item with dropdowns', async () => {
    const user = userEvent.setup()
    await renderAt('/questions/4.1-001')
    for (const [prompt, answer] of [
      [/Boot volumes/, 'General Purpose SSD (gp3)'],
      [/high IOPS/, 'Provisioned IOPS SSD (io2)'],
      [/clickstream log/, 'Throughput Optimized HDD (st1)'],
    ] as const)
      await user.selectOptions(screen.getByRole('combobox', { name: prompt }), answer)
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(screen.getByRole('status')).toHaveTextContent('Correct')
    // Right and wrong are said in text, not only by the border colour.
    expect(screen.getAllByText('Right:')).toHaveLength(3)
  })

  it('grades each part of a case study', async () => {
    const user = userEvent.setup()
    await renderAt('/questions/4.2-001')
    const first = screen.getByRole('region', { name: /Question 1 of 2/ })
    const second = screen.getByRole('region', { name: /Question 2 of 2/ })
    await user.click(within(first).getByRole('radio', { name: /Spot Instances/ }))
    await user.click(within(second).getByRole('checkbox', { name: /Compute Savings Plan/ }))
    await user.click(within(second).getByRole('checkbox', { name: /Dedicated Hosts/ }))
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(within(first).getByText('✓ Correct')).toBeInTheDocument()
    expect(within(second).getByText('✗ Not quite')).toBeInTheDocument()
  })

  it('reorders an ordering item with the arrow buttons', async () => {
    const user = userEvent.setup()
    await renderAt('/questions/1.3-001')
    const list = screen.getByRole('list', { name: 'Steps in your order' })
    const first = within(list).getAllByRole('listitem')[0]!
    await user.click(within(first).getByRole('button', { name: /down$/ }))
    expect(within(list).getAllByRole('listitem')[1]).toBe(first)
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    const marks = within(list).getAllByText(/^(Right|Wrong):$/)
    expect(marks).toHaveLength(within(list).getAllByRole('listitem').length)
  })

  it('runs a mock exam to its score report', async () => {
    const user = userEvent.setup()
    expect(await renderAt('/mock')).toHaveTextContent('Mock exam')
    await user.click(screen.getByRole('button', { name: 'Start the mock exam' }))
    expect(screen.getByLabelText('time remaining')).toBeInTheDocument()
    // Step to the review screen without answering, then submit.
    while (!screen.queryByRole('button', { name: 'Submit exam' })) await user.click(screen.getByRole('button', { name: /^(Next|Review)$/ }))
    await user.click(screen.getByRole('button', { name: 'Submit exam' }))
    expect(screen.getByText(/Estimated scaled score/)).toBeInTheDocument()
    expect(getProgress().mockResults).toHaveLength(1)
    expect(getProgress().mockResults[0]).toMatchObject({ correct: 0, scaled: 100, passed: false })
  })

  it('shows readiness by domain and the extended-kinds toggles on the progress page', async () => {
    expect(await renderAt('/progress')).toHaveTextContent('Progress')
    expect(screen.getByText('By domain')).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox', { name: /ordering, matching and case-study/ })).toHaveLength(2)
  })
})

describe('drills', () => {
  it('plays a drill round to the end and keeps the misses', async () => {
    const user = userEvent.setup()
    expect(await renderAt('/explore/drills')).toHaveTextContent('Service drills')
    await user.click(screen.getByRole('link', { name: /Play a round: Storage: which service\?/ }))
    await screen.findByRole('heading', { level: 1, name: 'Storage: which service?' })
    // Always pick the first choice; with four choices some answers are wrong.
    while (!screen.queryByText(/Round complete/)) {
      await user.click(within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button')[0]!)
      expect(screen.getByRole('status')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: /^(Next card|Finish)$/ }))
    }
    const stat = getProgress().drills['storage']
    expect(stat?.rounds).toBe(1)
    expect(getProgress().drillMisses.length).toBe(10 - Math.round((stat!.best / 100) * 10))
  })

  it('asks a cue card in two steps and marks the deciding phrase in the stem', async () => {
    const user = userEvent.setup()
    await renderAt('/explore/drills/cues-cost')
    expect(screen.queryByRole('group', { name: 'Choices' }), 'patterns wait for the phrase').not.toBeInTheDocument()
    await user.keyboard('1')
    expect(screen.getByRole('status')).toHaveTextContent(/deciding phrase|decides it/)
    expect(document.querySelector('mark')).not.toBeNull()
    await user.click(within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button')[0]!)
    expect(screen.getAllByRole('status')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Next card' }))
    expect(screen.getByRole('heading', { name: /Step 1/ })).toBeInTheDocument()
  })

  it('links a lesson to its drills', async () => {
    await renderAt('/learn/1.2')
    expect(screen.getByRole('link', { name: /Drill: Security group or network ACL\?/ })).toBeInTheDocument()
  })
})

describe('flashcards', () => {
  it('reviews a deck: answer hidden until shown, ratings scheduled, misses come back', async () => {
    const user = userEvent.setup()
    await renderAt('/flashcards/review?deck=services')
    expect(screen.getByText(/^Card 1 of 10/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Answer' })).not.toBeInTheDocument()
    const first = document.querySelector('[data-card-id]')!.getAttribute('data-card-id')!
    await user.keyboard(' ')
    expect(screen.getByRole('region', { name: 'Answer' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Again/ }))
    expect(getProgress().cards[first]).toMatchObject({ box: 0, reviews: 1 })
    expect(screen.getByText(/^Card 2 of 11/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show answer' }))
    await user.keyboard('2')
    expect(Object.values(getProgress().cards).map((c) => c.box)).toEqual([0, 1])
  })

  it('creates a deck, adds a card, downloads and re-uploads it', async () => {
    const user = userEvent.setup()
    const deckId = createDeck('Network terms')
    await renderAt(`/flashcards/deck/${deckId}`)
    await user.type(screen.getByRole('textbox', { name: 'Front (the question)' }), 'What does GWLB stand for?')
    await user.type(screen.getByRole('textbox', { name: 'Back (the answer)' }), 'Gateway Load Balancer.')
    await user.click(screen.getByRole('button', { name: 'Add card' }))
    expect(getProgress().myCards).toMatchObject([{ deckId, front: 'What does GWLB stand for?' }])
    expect(within(screen.getByRole('list', { name: 'Cards' })).getByText('Gateway Load Balancer.')).toBeInTheDocument()

    cleanup()
    const blobs: Blob[] = []
    const createObjectURL = vi.fn<(b: Blob) => string>((b) => (blobs.push(b), 'blob:x'))
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn<() => void>() })
    await renderAt('/flashcards')
    await user.click(screen.getByRole('button', { name: 'Download' }))
    const file = await blobs[0]!.text()
    expect(JSON.parse(file).decks[0]).toMatchObject({ name: 'Network terms', cards: [{ front: 'What does GWLB stand for?' }] })

    await user.upload(screen.getByLabelText('Upload a deck file'), new File([file], 'network.json', { type: 'application/json' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Added 0 cards (1 you already had were skipped).')
    await user.upload(screen.getByLabelText('Upload a deck file'), new File(['{"app":"x"}'], 'bad.json', { type: 'application/json' }))
    expect(await screen.findByRole('status')).toHaveTextContent("isn't an SAA-C03 Prep flashcard file")
  })

  it('links a lesson to its flashcards', async () => {
    await renderAt('/learn/3.1')
    expect(screen.getByRole('link', { name: 'Flashcards for this task' })).toHaveAttribute('href', '/flashcards/review?task=3.1')
  })
})

describe('service catalog', () => {
  it('searches the catalog and shows the out-of-scope list on request', async () => {
    const user = userEvent.setup()
    expect(await renderAt('/services')).toHaveTextContent('AWS services')
    await user.type(screen.getByRole('searchbox', { name: /Search/ }), 'macie')
    expect(screen.getByRole('link', { name: 'Amazon Macie' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Amazon EC2' })).not.toBeInTheDocument()
    expect(screen.queryByText('Out of scope')).not.toBeInTheDocument()
    await user.clear(screen.getByRole('searchbox', { name: /Search/ }))
    await user.click(screen.getByRole('checkbox', { name: /out of scope/ }))
    expect(screen.getAllByText('Out of scope').length).toBeGreaterThan(0)
  })

  it('lists Amazon Redshift under both of its guide categories', async () => {
    await renderAt('/services')
    expect(screen.getAllByRole('link', { name: 'Amazon Redshift' })).toHaveLength(2)
  })

  it('shows an entry with its confusable services, lessons and questions', async () => {
    const user = userEvent.setup()
    expect(await renderAt('/services/efs')).toHaveTextContent('Amazon EFS')
    const confused = screen.getByRole('heading', { name: 'Often confused with' }).parentElement!
    expect(within(confused).getByRole('link', { name: 'Amazon FSx (for all types)' })).toHaveAttribute('href', '/services/fsx')
    expect(screen.getByRole('link', { name: /3\.1 / })).toHaveAttribute('href', '/learn/3.1')
    await user.click(screen.getByRole('link', { name: 'All services' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'AWS services' }, { timeout: 10_000 })).toBeInTheDocument()
  })
})

describe('concept simulators', () => {
  it.each(SIMS.map((s) => [s.id, s.title]))('loads the %s simulator', async (id, title) => {
    expect(await renderAt(`/explore/sims/${id}`)).toHaveTextContent(title)
    await waitFor(() => expect(screen.queryByText('Loading the simulator…')).not.toBeInTheDocument(), { timeout: 10_000 })
    expect(screen.queryByText(/data is invalid/)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Now you try' })).toBeInTheDocument()
  })

  it('lists the simulators and links lessons to theirs', async () => {
    expect(await renderAt('/explore/sims')).toHaveTextContent('Concept simulators')
    expect(within(screen.getByRole('main')).getAllByRole('heading', { level: 2 })).toHaveLength(SIMS.length)
    expect(screen.getByRole('link', { name: 'Compute purchasing' })).toHaveAttribute('href', '/explore/sims/purchasing')
    cleanup()
    await renderAt('/learn/4.2')
    expect(screen.getByRole('link', { name: 'Simulator: Compute purchasing' })).toBeInTheDocument()
  })

  it('marks a misplaced card in a placement round', async () => {
    const user = userEvent.setup()
    await renderAt('/explore/sims/purchasing')
    const group = await screen.findByRole('group', { name: /nightly data-lake compaction job/ })
    await user.click(within(group).getByRole('button', { name: 'On-Demand' }))
    expect(screen.getByText(/It's Spot\./)).toBeInTheDocument()
    expect(screen.getByText('0 of 1 right')).toBeInTheDocument()
  })

  it('warns when the Savings Plan was bought before right-sizing', async () => {
    const user = userEvent.setup()
    await renderAt('/explore/sims/purchasing')
    fireEvent.change(await screen.findByRole('slider', { name: /Savings Plan covers/ }), { target: { value: '1' } })
    await user.click(screen.getByRole('checkbox', { name: /^Right-size: one size down/ }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /bought before right-sizing/ }))
    expect(screen.getByRole('alert')).toHaveTextContent(/Right-size first, then commit/)
  })

  it('records a "Now you try" answer like a practice answer', async () => {
    const user = userEvent.setup()
    await renderAt('/explore/sims/purchasing')
    const first = await screen.findByRole('listitem', { name: 'Question 1 of 3' })
    await user.click(within(first).getAllByRole('radio')[0]!)
    await user.click(within(first).getByRole('button', { name: 'Check answer' }))
    expect(within(first).getByRole('status')).toHaveTextContent(/Correct|Not quite/)
    expect(getProgress().items['4.2-010']).toMatchObject({ attempts: 1 })
  })
})

describe('trade-off comparators', () => {
  it.each(COMPARATORS.map((c) => [c.id, c.title]))('loads the %s comparator', async (id, title) => {
    expect(await renderAt(`/explore/compare/${id}`)).toHaveTextContent(title)
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Pick for me' })).toBeInTheDocument()
  })

  it('lists the comparators and links lessons and services to them', async () => {
    expect(await renderAt('/explore/compare')).toHaveTextContent('Trade-off comparators')
    expect(within(screen.getByRole('main')).getAllByRole('heading', { level: 2 })).toHaveLength(COMPARATORS.length)
    cleanup()
    await renderAt('/learn/2.1')
    expect(screen.getByRole('link', { name: 'Compare: Messaging and events' })).toHaveAttribute('href', '/explore/compare/messaging')
    cleanup()
    await renderAt('/services/mq')
    expect(screen.getByRole('link', { name: 'Messaging and events' })).toBeInTheDocument()
  })

  it('narrows the table as requirements are ticked', async () => {
    const user = userEvent.setup()
    await renderAt('/explore/compare/messaging')
    const reqs = screen.getByRole('group', { name: 'Requirements' })
    await user.click(within(reqs).getByRole('button', { name: 'Every consumer gets every message' }))
    expect(screen.getByRole('status')).toHaveTextContent('Simplest fit: SNS standard topic')
    await user.click(within(reqs).getByRole('button', { name: 'Strict order' }))
    expect(screen.getByRole('status')).toHaveTextContent('Simplest fit: SNS FIFO topic → SQS FIFO queues')
    await user.click(within(reqs).getByRole('button', { name: 'Keep JMS, AMQP or MQTT clients unchanged' }))
    expect(screen.getByRole('status')).toHaveTextContent('No single option meets all of these')
  })
})

describe('architecture builder', () => {
  it.each(SCENARIOS.map((s) => [s.id, s.title]))('loads the %s scenario', async (id, title) => {
    expect(await renderAt(`/explore/builder/${id}`)).toHaveTextContent(title)
    expect(screen.getByRole('heading', { name: 'Your design' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Check design' })).toBeDisabled()
  })

  it('lists the scenarios and links lessons and services to them', async () => {
    expect(await renderAt('/explore/builder')).toHaveTextContent('Architecture builder')
    expect(within(screen.getByRole('main')).getAllByRole('heading', { level: 2 })).toHaveLength(SCENARIOS.length)
    cleanup()
    await renderAt('/learn/2.2')
    expect(screen.getByRole('link', { name: 'Build: A storefront that survives an AZ failure' })).toHaveAttribute('href', '/explore/builder/multi-az-storefront')
    cleanup()
    await renderAt('/services/nat-gateway')
    expect(screen.getByRole('link', { name: 'A storefront that survives an AZ failure' })).toBeInTheDocument()
  })

  it('builds a board slot by slot, explains misses, and records a solve', async () => {
    const user = userEvent.setup()
    const s = SCENARIO_BY_ID.get('multi-az-storefront')!
    await renderAt('/explore/builder/multi-az-storefront')
    const label = new Map(s.palette.map((p) => [p.id, p.label]))
    const place = async (slotLabel: string, ids: string[]) => {
      await user.click(screen.getByRole('button', { name: (n) => n.startsWith(`${slotLabel}:`) }))
      const choices = screen.getByRole('list', { name: `Choices for ${slotLabel}` })
      for (const id of ids) await user.click(within(choices).getByRole('button', { name: (n) => n.startsWith(label.get(id)!) }))
      await user.click(screen.getByRole('button', { name: 'Done' }))
    }
    // Everything but the data tier first: four of five requirements.
    for (const slot of s.slots.filter((x) => x.id !== 'data')) await place(slot.label, s.reference.board[slot.id] ?? [])
    await user.click(screen.getByRole('button', { name: 'Check design' }))
    expect(screen.getByRole('status')).toHaveTextContent('4 of 5 requirements met')
    expect(screen.getByText(s.requirements.find((q) => q.id === 'db-failover')!.miss)).toBeInTheDocument()
    expect(getProgress().builder['multi-az-storefront']).toMatchObject({ checks: 1, best: 4, total: 5 })
    await place('Private data subnets, AZ a and AZ b', ['rds-multi-az'])
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Check design' }))
    expect(screen.getByRole('status')).toHaveTextContent('All 5 requirements met')
    expect(getProgress().builder['multi-az-storefront']?.solvedAt).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Show a reference design' }))
    expect(screen.getByRole('heading', { name: 'Designs that look right but miss' })).toBeInTheDocument()
  })
})

describe('guides and walkthroughs', () => {
  it('renders both guides with the exam facts and their sources', async () => {
    expect(await renderAt('/guides/exam-day')).toHaveTextContent('Exam day')
    expect(screen.getByText(/65: 50 scored and 15 unscored/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Qualifier → pattern' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'cheat sheet' })[0]).toHaveAttribute('href', '/guides/cheat-sheet')
    cleanup()
    expect(await renderAt('/guides/cheat-sheet')).toHaveTextContent('Cheat sheet')
    expect(screen.getByRole('heading', { name: 'Sources' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Lesson 3.5' })).toHaveAttribute('href', '/learn/3.5')
  })

  it('renders every walkthrough with a teardown', async () => {
    for (const { meta } of WALKTHROUGHS) {
      expect(await renderAt(`/explore/walkthroughs/${meta.id}`)).toHaveTextContent(meta.title)
      expect(screen.getByRole('heading', { level: 2, name: 'Teardown' })).toBeInTheDocument()
      cleanup()
    }
  })

  it('lists the walkthroughs and keeps a ticked checklist step', async () => {
    const user = userEvent.setup()
    expect(await renderAt('/explore/walkthroughs')).toHaveTextContent('Console walkthroughs')
    await user.click(screen.getByRole('link', { name: 'SQS to Lambda with a dead-letter queue' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'SQS to Lambda with a dead-letter queue' })).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /Delete the function and its logs/ }))
    expect(getProgress().walkthroughs.decoupling).toEqual([6])
    expect(screen.getByText('Checklist (1 of 8)')).toBeInTheDocument()
    cleanup()
    await renderAt('/learn/2.1')
    expect(screen.getByRole('link', { name: 'Walkthrough: SQS to Lambda with a dead-letter queue' })).toHaveAttribute('href', '/explore/walkthroughs/decoupling')
  })
})
