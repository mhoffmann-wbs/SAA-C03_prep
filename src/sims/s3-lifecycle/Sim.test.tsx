// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import data from '../../content/sims/s3-lifecycle.json'
import Sim from './Sim'
import { paramsSchema } from './model'

const params = paramsSchema.parse(data.params)
const checks = () => screen.getByRole('status', { name: 'Lifecycle checks' }).textContent ?? ''

describe('S3 lifecycle and transfer sim', () => {
  it('flags Deep Archive for order exports as too slow, and shows the saving for Glacier Flexible Retrieval', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    await user.click(screen.getByRole('checkbox', { name: 'Move to S3 Glacier Deep Archive' }))
    expect(checks()).toMatch(/Deep Archive takes up to 48 hours to restore/)
    await user.click(screen.getByRole('checkbox', { name: 'Move to S3 Glacier Deep Archive' }))
    await user.click(screen.getByRole('checkbox', { name: 'Move to S3 Glacier Flexible Retrieval' }))
    await user.click(screen.getByRole('checkbox', { name: 'Expire (delete) the objects' }))
    expect(checks()).not.toMatch(/Problem/)
    expect(screen.getByText('All in Standard').nextElementSibling?.nextElementSibling?.textContent).toMatch(/% saved/)
  })

  it('picks DataSync for a link that carries the data and a Snow device when it cannot', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    const pick = () => screen.getByRole('status', { name: 'Transfer pick' }).textContent ?? ''
    expect(pick()).toMatch(/^AWS DataSync meets the deadline/)
    await user.click(screen.getByRole('button', { name: '100 Mbps' }))
    expect(pick()).toMatch(/^AWS Snow device/)
    expect(pick()).toMatch(/Side note: AWS has closed Snowball Edge/)
  })
})
