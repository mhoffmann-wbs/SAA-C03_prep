// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import data from '../../content/sims/failure-map.json'
import Sim from './Sim'
import { paramsSchema } from './model'

const params = paramsSchema.parse(data.params)
const status = () => screen.getByRole('status', { name: 'Shop status' }).textContent ?? ''

describe('failure map sim', () => {
  it('takes a one-AZ shop down with its AZ and keeps a two-AZ shop selling', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    await user.click(screen.getByRole('button', { name: 'AZ A goes down' }))
    expect(status()).toMatch(/Shop: down/)
    await user.click(screen.getByRole('button', { name: 'Two AZs behind a load balancer' }))
    await user.click(screen.getByRole('button', { name: 'RDS Multi-AZ' }))
    expect(status()).toMatch(/Shop: degraded/)
  })

  it('cuts AZ B off from the payment provider with one shared NAT gateway', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    await user.click(screen.getByRole('button', { name: 'Two AZs behind a load balancer' }))
    await user.click(screen.getByRole('button', { name: 'RDS Multi-AZ' }))
    await user.click(screen.getByRole('button', { name: 'AZ A goes down' }))
    expect(status()).toMatch(/cannot reach the card payment provider/)
    await user.click(screen.getByRole('button', { name: 'One NAT gateway per AZ' }))
    expect(status()).not.toMatch(/cannot reach the card payment provider/)
  })

  it('needs a person to promote the replica after a Region failure', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    await user.click(screen.getByRole('button', { name: 'Two Regions with Route 53 failover' }))
    await user.click(screen.getByRole('checkbox', { name: /Cross-Region read replica/ }))
    await user.click(screen.getByRole('button', { name: 'Region goes down' }))
    expect(status()).toMatch(/until a person promotes the replica/)
    await user.click(screen.getByRole('checkbox', { name: /A person promotes the replica/ }))
    expect(status()).toMatch(/Shop: degraded/)
  })
})
