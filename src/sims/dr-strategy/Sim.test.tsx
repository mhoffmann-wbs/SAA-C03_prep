// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import data from '../../content/sims/dr-strategy.json'
import Sim from './Sim'
import { paramsSchema } from './model'

const params = paramsSchema.parse(data.params)
const status = () => screen.getAllByRole('status')[0]!.textContent ?? ''

describe('DR strategy sim', () => {
  it('moves the pick up as the RTO tightens, and keeps the pick when the budget is too low', () => {
    render(<Sim params={params} />)
    expect(status()).toMatch(/Warm standby/)
    fireEvent.change(screen.getByRole('slider', { name: /Required RTO/ }), { target: { value: String(params.rtoSteps.indexOf(15)) } })
    expect(status()).toMatch(/Multi-site active-active/)
    expect(status()).toMatch(/over the budget/)
    fireEvent.change(screen.getByRole('slider', { name: /Required RTO/ }), { target: { value: String(params.rtoSteps.indexOf(1440)) } })
    fireEvent.change(screen.getByRole('slider', { name: /Required RPO/ }), { target: { value: String(params.rpoSteps.indexOf(1440)) } })
    expect(status()).toMatch(/Backup and restore/)
  })

  it('plays the disaster for backup and restore and shows that it misses a 30-minute RTO', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    const panel = screen.getByRole('heading', { name: 'Play a Regional disaster' }).closest('section')!
    await user.click(within(panel).getByRole('button', { name: 'Backup and restore' }))
    await user.click(within(panel).getByRole('button', { name: 'The primary Region fails' }))
    for (let i = 1; i < params.strategies[0]!.steps.length; i++) await user.click(within(panel).getByRole('button', { name: 'Next step' }))
    expect(panel.textContent).toMatch(/misses the required RTO of 30 minutes/)
    expect(panel.textContent).toMatch(/Data lost, at most/)
  })
})
