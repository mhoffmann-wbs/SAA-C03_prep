// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import data from '../../content/sims/edge-protection.json'
import Sim from './Sim'
import { paramsSchema } from './model'

const params = paramsSchema.parse(data.params)
const attack = (label: string) => screen.getByText(label, { selector: 'p.font-semibold' }).closest('li') as HTMLElement

describe('edge protection sim', () => {
  it('lets a leaked origin address through until the origin is locked to CloudFront', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    expect(within(attack('Leaked origin address')).getByText(/Gets through/)).toBeTruthy()
    await user.click(screen.getByRole('checkbox', { name: /CloudFront in front of the shop/ }))
    await user.click(screen.getByRole('checkbox', { name: /accepts traffic from CloudFront only/ }))
    expect(within(attack('Leaked origin address')).getByText(/Stopped by Locked origin/)).toBeTruthy()
  })

  it('needs both Shield Advanced and a support plan for expert help', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    await user.click(screen.getByRole('checkbox', { name: /Shield Advanced subscription/ }))
    expect(within(attack('Expert help during an attack')).getByText(/needs a Business or Enterprise Support plan/)).toBeTruthy()
    await user.click(screen.getByRole('checkbox', { name: /Business or Enterprise Support plan/ }))
    expect(within(attack('Expert help during an attack')).getByText(/Stopped by Shield Response Team/)).toBeTruthy()
  })
})
