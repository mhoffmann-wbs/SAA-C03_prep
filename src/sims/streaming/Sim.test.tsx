// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import data from '../../content/sims/streaming.json'
import Sim from './Sim'
import { paramsSchema } from './model'

const params = paramsSchema.parse(data.params)
const sizing = () => screen.getByRole('status', { name: 'Shard sizing' }).textContent ?? ''
const check = () => screen.getByRole('status', { name: 'Pipeline check' }).textContent ?? ''

describe('streaming sim', () => {
  it('lets reads decide the shard count until enhanced fan-out is on', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    expect(sizing()).toMatch(/Shards needed8/)
    expect(sizing()).toMatch(/read limit sets the shard count/)
    await user.click(screen.getByRole('checkbox', { name: /Enhanced fan-out/ }))
    expect(sizing()).toMatch(/Shards needed5/)
    expect(sizing()).toMatch(/write size limit/)
  })

  it('suggests on-demand mode for a spiky sale peak', () => {
    render(<Sim params={params} />)
    expect(screen.getByText(/On-demand mode/)).toBeTruthy()
    fireEvent.change(screen.getByRole('slider', { name: 'Flash-sale peak, as a multiple of normal' }), { target: { value: '1' } })
    expect(screen.getByText(/suits/).textContent).toMatch(/provisioned mode/)
  })

  it('meets a replay requirement only with Data Streams and a week of retention', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    await user.click(screen.getByRole('checkbox', { name: /Replay last week/ }))
    expect(check()).toMatch(/✗ Not met\.\s*Replay last week/)
    await user.click(screen.getAllByRole('button', { name: 'Kinesis Data Streams' })[0]!)
    await user.click(screen.getByRole('button', { name: '7 days' }))
    expect(check()).toMatch(/✓ Met\.\s*Replay last week/)
  })

  it('warns that Parquet conversion needs the catalogue', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    await user.click(screen.getByRole('button', { name: 'Firehose to S3, as Parquet' }))
    expect(check()).toMatch(/schema from the Glue Data Catalog/)
    await user.click(screen.getByRole('button', { name: 'Glue crawler and Data Catalog' }))
    expect(check()).not.toMatch(/schema from the Glue Data Catalog/)
  })
})
