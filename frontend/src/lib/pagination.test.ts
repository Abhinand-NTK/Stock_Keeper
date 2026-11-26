import { describe, expect, it } from 'vitest'

import { pageCount, pageList, rangeOf } from './pagination'
import { nextOrdering } from './sorting'

describe('pageList', () => {
  it('lists every page when there are few', () => {
    expect(pageList(1, 5)).toEqual([1, 2, 3, 4, 5])
  })

  it('collapses distant pages into gaps around the current page', () => {
    expect(pageList(1, 20)).toEqual([1, 2, 'gap', 20])
    expect(pageList(10, 20)).toEqual([1, 'gap', 9, 10, 11, 'gap', 20])
    expect(pageList(20, 20)).toEqual([1, 'gap', 19, 20])
  })
})

describe('pageCount and rangeOf', () => {
  it('computes totals and the visible range', () => {
    expect(pageCount(0, 10)).toBe(1)
    expect(pageCount(53, 10)).toBe(6)
    expect(rangeOf(2, 10, 53)).toEqual({ from: 11, to: 20 })
    expect(rangeOf(6, 10, 53)).toEqual({ from: 51, to: 53 })
    expect(rangeOf(1, 10, 0)).toEqual({ from: 0, to: 0 })
  })
})

describe('nextOrdering', () => {
  it('cycles none -> ascending -> descending -> none', () => {
    expect(nextOrdering('', 'name')).toBe('name')
    expect(nextOrdering('name', 'name')).toBe('-name')
    expect(nextOrdering('-name', 'name')).toBe('')
    expect(nextOrdering('-sku', 'name')).toBe('name')
  })
})
