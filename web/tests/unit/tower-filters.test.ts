import { describe, expect, it } from 'vitest'
import { parseTowerFilters, towerHref } from '@/lib/queries/filters'

describe('parseTowerFilters', () => {
  it('default ALL / 30', () => {
    expect(parseTowerFilters({})).toEqual({ warehouse: 'ALL', rangeDays: 30 })
  })
  it('nilai sah dipakai', () => {
    expect(parseTowerFilters({ gudang: 'SDA', rentang: '7' })).toEqual({ warehouse: 'SDA', rangeDays: 7 })
    expect(parseTowerFilters({ gudang: 'sby', rentang: '14' })).toEqual({ warehouse: 'SBY', rangeDays: 14 })
    expect(parseTowerFilters({ gudang: 'ALL', rentang: '30' })).toEqual({ warehouse: 'ALL', rangeDays: 30 })
  })
  it('nilai tidak sah jatuh ke default', () => {
    expect(parseTowerFilters({ gudang: 'XYZ', rentang: '9' })).toEqual({ warehouse: 'ALL', rangeDays: 30 })
    expect(parseTowerFilters({ gudang: "SDA' or 1=1", rentang: '30abc' })).toEqual({ warehouse: 'ALL', rangeDays: 30 })
    expect(parseTowerFilters({ gudang: ['SDA', 'KJY'], rentang: ['7'] })).toEqual({ warehouse: 'SDA', rangeDays: 7 })
    expect(parseTowerFilters({ rentang: '' })).toEqual({ warehouse: 'ALL', rangeDays: 30 })
  })
  it('towerHref menghilangkan nilai default', () => {
    expect(towerHref({ warehouse: 'ALL', rangeDays: 30 })).toBe('/')
    expect(towerHref({ warehouse: 'SDA', rangeDays: 30 })).toBe('/?gudang=SDA')
    expect(towerHref({ warehouse: 'SDA', rangeDays: 7 })).toBe('/?gudang=SDA&rentang=7')
    expect(towerHref({ warehouse: 'ALL', rangeDays: 14 })).toBe('/?rentang=14')
  })
})
