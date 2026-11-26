import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ApiError, tokenStore } from '../api/client'
import { authApi } from '../api/endpoints'
import { renderApp, makeUser } from '../test/utils'
import { LoginPage } from './LoginPage'

describe('LoginPage', () => {
  it('shows a friendly message for wrong credentials', async () => {
    vi.spyOn(authApi, 'login').mockRejectedValue(new ApiError(401, 'no_active_account', 'No active account found'))
    renderApp(<LoginPage />, { role: null })

    await userEvent.type(screen.getByLabelText('Username'), 'sales')
    await userEvent.type(screen.getByLabelText('Password'), 'wrong')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid username or password.')
    expect(tokenStore.access).toBeNull()
  })

  it('requires both fields', async () => {
    const login = vi.spyOn(authApi, 'login')
    renderApp(<LoginPage />, { role: null })
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter your username and password.')
    expect(login).not.toHaveBeenCalled()
  })

  it('stores tokens and leaves the login page on success', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue({ access: 'a-token', refresh: 'r-token' })
    vi.spyOn(authApi, 'me').mockResolvedValue(makeUser('Sales User'))
    renderApp(<LoginPage />, { role: null, path: '/login', route: '/login' })

    await userEvent.type(screen.getByLabelText('Username'), 'sales')
    await userEvent.type(screen.getByLabelText('Password'), 'Passw0rd!')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('other page')).toBeInTheDocument()
    expect(tokenStore.access).toBe('a-token')
    expect(tokenStore.refresh).toBe('r-token')
  })
})
