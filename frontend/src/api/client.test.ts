import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it, vi } from 'vitest'

import { ApiError, cleanParams, toApiError } from './client'

function axiosError(status: number, data: unknown) {
  const config = { headers: new AxiosHeaders() }
  return new AxiosError('Request failed', 'ERR', config, null, { status, statusText: '', headers: {}, config, data })
}

describe('toApiError', () => {
  it('maps the backend error shape', () => {
    const err = toApiError(axiosError(409, { code: 'invalid_status_transition', message: 'Cannot change', details: { allowed: [] } }))
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 409, code: 'invalid_status_transition', message: 'Cannot change' })
  })

  it('exposes field errors for validation failures', () => {
    const err = toApiError(axiosError(400, { code: 'validation_error', message: 'sku: exists', details: { sku: ['exists'], items: [{ quantity: ['bad'] }] } }))
    expect(err.fieldErrors).toEqual({ sku: ['exists'] })
  })

  it('handles network failures', () => {
    const config = { headers: new AxiosHeaders() }
    const err = toApiError(new AxiosError('Network Error', 'ERR_NETWORK', config))
    expect(err.code).toBe('network_error')
  })
})

describe('cleanParams', () => {
  it('drops empty filter values', () => {
    expect(cleanParams({ search: '', status: 'DRAFT', page: 2, customer: undefined, flag: false })).toEqual({ status: 'DRAFT', page: 2, flag: false })
  })
})

describe('revokeSession', () => {
  it('clears tokens and blacklists the refresh token', async () => {
    const { default: axios } = await import('axios')
    const { revokeSession, tokenStore } = await import('./client')
    const postSpy = vi.spyOn(axios, 'post').mockResolvedValue({ data: {} })
    tokenStore.set('access-1', 'refresh-1')

    revokeSession()

    expect(tokenStore.access).toBeNull()
    expect(tokenStore.refresh).toBeNull()
    expect(postSpy).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/logout\/$/), { refresh: 'refresh-1' })
    postSpy.mockRestore()
  })

  it('skips the server call when there is no refresh token', async () => {
    const { default: axios } = await import('axios')
    const { revokeSession, tokenStore } = await import('./client')
    const postSpy = vi.spyOn(axios, 'post')
    tokenStore.clear()

    revokeSession()

    expect(postSpy).not.toHaveBeenCalled()
    postSpy.mockRestore()
  })
})
