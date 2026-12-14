// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import data from '../../content/sims/decoupling.json'
import Sim from './Sim'
import { paramsSchema } from './model'

const params = paramsSchema.parse(data.params)
const stat = (label: string) => screen.getByText(label).parentElement!.textContent ?? ''

describe('decoupling sim', () => {
  it('drops orders in a direct call and none with the queue', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    expect(stat('Orders dropped')).toContain('0')
    await user.click(screen.getByRole('button', { name: 'Direct call' }))
    expect(screen.getByRole('status', { name: 'Run summary' }).textContent).toMatch(/orders dropped/)
    expect(stat('Orders dropped')).not.toMatch(/\b0$/)
    await user.click(screen.getByRole('button', { name: 'SQS queue' }))
    expect(screen.getByRole('status', { name: 'Run summary' }).textContent).toMatch(/backlog/i)
  })

  it('shows duplicates when the visibility timeout is shorter than the processing time', () => {
    render(<Sim params={params} />)
    expect(stat('Duplicates')).toMatch(/^Duplicates0/)
    fireEvent.change(screen.getByRole('slider', { name: 'Visibility timeout' }), { target: { value: '10' } })
    expect(screen.getByText(/is shorter than the processing time/)).toBeTruthy()
    expect(stat('Duplicates')).not.toMatch(/^Duplicates0/)
  })

  it('keeps poison orders out of the way with a dead-letter queue', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    fireEvent.change(screen.getByRole('slider', { name: 'Poison orders' }), { target: { value: '5' } })
    expect(stat('In the dead-letter queue')).toMatch(/queue0/)
    await user.click(screen.getByRole('checkbox', { name: /Dead-letter queue/ }))
    expect(stat('In the dead-letter queue')).not.toMatch(/queue0/)
  })
})
