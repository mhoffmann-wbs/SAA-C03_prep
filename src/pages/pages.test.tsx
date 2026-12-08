// @vitest-environment jsdom
// UI tests run against the real routes and the real question bank, so keep them
// independent of item order and pool size.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { routes } from '../app/routes'
import { TASKS } from '../content/blueprint'
import { getProgress, resetProgress } from '../progress/store'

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
