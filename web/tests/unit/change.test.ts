import { describe, expect, it } from 'vitest'
import { changeBadge } from '@/lib/change'

describe('changeBadge', () => {
  it('tanpa pembanding → null', () => {
    expect(changeBadge(0.98, null, { mode: 'points', better: 'up' })).toBeNull()
  })
  it('akurasi naik 0,4 poin → baik (lime)', () => {
    expect(changeBadge(0.984, 0.98, { mode: 'points', better: 'up' }))
      .toEqual({ text: '0,4 poin', direction: 'up', tone: 'good' })
  })
  it('rusak/retur naik → buruk, tidak lime', () => {
    expect(changeBadge(0.012, 0.01, { mode: 'points', better: 'down' }))
      .toEqual({ text: '0,2 poin', direction: 'up', tone: 'bad' })
  })
  it('lead time turun 10% → baik', () => {
    expect(changeBadge(2.7, 3, { mode: 'relative', better: 'down' }))
      .toEqual({ text: '10,0%', direction: 'down', tone: 'good' })
  })
  it('lead time naik 12,3% → buruk', () => {
    expect(changeBadge(3.369, 3, { mode: 'relative', better: 'down' }))
      .toEqual({ text: '12,3%', direction: 'up', tone: 'bad' })
  })
  it('tanpa perubahan berarti → netral "tetap"', () => {
    expect(changeBadge(0.98, 0.98, { mode: 'points', better: 'up' }))
      .toEqual({ text: 'tetap', direction: 'flat', tone: 'neutral' })
    expect(changeBadge(3.001, 3, { mode: 'relative', better: 'down' }))
      .toEqual({ text: 'tetap', direction: 'flat', tone: 'neutral' })
  })
  it('better none → selalu netral', () => {
    expect(changeBadge(8, 4, { mode: 'relative', better: 'none' }))
      .toEqual({ text: '100,0%', direction: 'up', tone: 'neutral' })
  })
  it('relatif dari nol → null (tak terdefinisi)', () => {
    expect(changeBadge(5, 0, { mode: 'relative', better: 'up' })).toBeNull()
  })
})
