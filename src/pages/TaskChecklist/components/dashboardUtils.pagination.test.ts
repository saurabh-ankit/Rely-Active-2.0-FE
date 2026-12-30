import { describe, expect, it } from 'vitest'
import { pageWindow } from './dashboardUtils'

describe('pageWindow', () => {
  it('lists every page when there are few', () => {
    expect(pageWindow(1, 1)).toEqual([1])
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5])
  })

  it('collapses the middle of a long range', () => {
    expect(pageWindow(1, 20)).toEqual([1, 2, 3, 4, null, 20])
    expect(pageWindow(10, 20)).toEqual([1, null, 9, 10, 11, null, 20])
    expect(pageWindow(20, 20)).toEqual([1, null, 17, 18, 19, 20])
  })
})
