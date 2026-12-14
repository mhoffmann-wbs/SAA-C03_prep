// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import data from '../../content/sims/databases.json'
import Sim from './Sim'
import { paramsSchema } from './model'

const params = paramsSchema.parse(data.params)
const summary = () => screen.getByRole('status', { name: 'Read scaling summary' }).textContent ?? ''

describe('databases sim', () => {
  it('recommends the engine the traits lead to', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    await user.click(screen.getByRole('checkbox', { name: /Relational data/ }))
    await user.click(screen.getByRole('checkbox', { name: /Spiky or unpredictable/ }))
    expect(screen.getByRole('status', { name: 'Best fit' }).textContent).toContain('Aurora Serverless v2')
  })

  it('shows an overloaded primary that replicas and a cache relieve', async () => {
    const user = userEvent.setup()
    render(<Sim params={params} />)
    expect(summary()).toMatch(/overloaded/)
    fireEvent.change(screen.getByRole('slider', { name: 'Read replicas' }), { target: { value: '5' } })
    expect(summary()).not.toMatch(/overloaded/)
    fireEvent.change(screen.getByRole('slider', { name: 'Read replicas' }), { target: { value: '0' } })
    await user.click(screen.getByRole('button', { name: 'Lazy loading' }))
    fireEvent.change(screen.getByRole('slider', { name: 'Cache TTL' }), { target: { value: '600' } })
    expect(summary()).not.toMatch(/overloaded/)
    expect(screen.getByText(/can be served old for up to 600 s/)).toBeTruthy()
  })
})
