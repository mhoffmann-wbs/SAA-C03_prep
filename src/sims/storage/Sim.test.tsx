// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import data from '../../content/sims/storage.json'
import Sim from './Sim'
import { paramsSchema } from './model'

const params = paramsSchema.parse(data.params)

describe('storage chooser sim', () => {
  it('moves from EFS to FSx for Windows when SMB is ticked', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    await user.click(screen.getByRole('checkbox', { name: /shared file system for many Linux/ }))
    expect(screen.getByRole('status', { name: 'Best fit' }).textContent).toMatch(/Amazon EFS/)
    await user.click(screen.getByRole('checkbox', { name: /SMB shares for Windows/ }))
    expect(screen.getByRole('status', { name: 'Best fit' }).textContent).toMatch(/FSx for Windows File Server/)
  })

  it('needs io2 once IOPS pass what gp3 can give, and st1 for sequential reads', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    const cheapest = () => screen.getByText('Cheapest that meets the need').parentElement!.textContent ?? ''
    expect(cheapest()).toMatch(/gp3/)
    fireEvent.change(screen.getByRole('slider', { name: 'IOPS needed' }), { target: { value: '90000' } })
    expect(cheapest()).toMatch(/io2/)
    await user.click(screen.getByRole('button', { name: 'Large sequential reads' }))
    expect(cheapest()).toMatch(/st1/)
    await user.click(screen.getByRole('checkbox', { name: 'It is a boot volume' }))
    expect(cheapest()).toMatch(/gp3/)
  })
})
