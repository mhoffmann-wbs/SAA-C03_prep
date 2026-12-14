// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import data from '../../content/sims/vpc-cost.json'
import Sim from './Sim'
import { paramsSchema } from './model'

const params = paramsSchema.parse(data.params)
const total = () => Number((screen.getByText('Monthly total').nextElementSibling?.textContent ?? '').replace(/[$,]/g, ''))

describe('VPC and network cost sim', () => {
  it('cuts the bill with gateway endpoints for S3 and DynamoDB', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    const before = total()
    const s3 = screen.getByRole('group', { name: 'S3 traffic' })
    await user.click(s3.querySelector('button[aria-pressed="false"]') as HTMLElement)
    const ddb = screen.getByRole('group', { name: 'DynamoDB traffic' })
    await user.click(ddb.querySelector('button[aria-pressed="false"]') as HTMLElement)
    expect(total()).toBeLessThan(before / 2)
  })

  it('cuts AZ B and AZ C off with one shared NAT gateway, and not with one per AZ', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    const status = () => screen.getByRole('status', { name: 'Availability' }).textContent ?? ''
    expect(status()).toMatch(/AZ B and AZ C lose outbound internet/)
    await user.click(screen.getByRole('button', { name: 'One NAT gateway per AZ' }))
    expect(status()).toMatch(/Each AZ has its own way out/)
  })

  it('counts peering connections as the VPCs grow', async () => {
    render(<Sim params={params} />)
    expect(screen.getByRole('status', { name: 'VPC link' }).textContent).toMatch(/15 peering connections for 6 VPCs/)
    await userEvent.setup().click(within(screen.getByRole('group', { name: 'Joining the VPCs' })).getByRole('button', { name: 'Transit Gateway' }))
    expect(screen.getByRole('status', { name: 'VPC link' }).textContent).toMatch(/6 Transit Gateway attachments/)
  })
})
