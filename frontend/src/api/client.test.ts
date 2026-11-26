import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vitest'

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
