// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import data from '../../content/sims/guardrails.json'
import Sim from './Sim'
import { paramsSchema } from './model'

afterEach(cleanup)

describe('guardrails sim', () => {
  it('shows an explicit deny in an SCP on the root blocking an admin', async () => {
    const user = userEvent.setup()
    render(<Sim params={paramsSchema.parse(data.params)} />)
    const status = () => screen.getByRole('status')
    expect(status().textContent).toContain('Allowed')
    await user.click(screen.getByRole('button', { name: /Organization root/ }))
    await user.click(screen.getByRole('checkbox', { name: /Deny actions outside approved Regions/ }))
    expect(status().textContent).toContain('Denied by an SCP')
    expect(within(status()).getByText(/Explicit deny/)).toBeTruthy()
  })

  it('does not limit the management account', async () => {
    const user = userEvent.setup()
    render(<Sim params={paramsSchema.parse(data.params)} />)
    await user.click(screen.getByRole('button', { name: "Load Aiko's guardrails" }))
    expect(screen.getByRole('status').textContent).toContain('Denied by an SCP')
    await user.click(screen.getByRole('button', { name: 'Admin role in the management account' }))
    expect(screen.getByRole('status').textContent).toContain('Allowed')
  })
})
