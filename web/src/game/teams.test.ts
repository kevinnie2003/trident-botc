import { describe, expect, it } from 'vitest'
import { absentNames } from './teams'

describe('词块里不在场的角色', () => {
  it('不列场上有的和旅行者，传奇角色排最后', () => {
    const all = [
      { name: '乞丐', team: 'traveler' }, { name: '天使', team: 'fabled' }, { name: '占卜师', team: 'townsfolk' },
      { name: '小恶魔', team: 'demon' }, { name: '', team: 'townsfolk' }, { name: '投毒者', team: 'minion' },
    ]
    expect(absentNames(all, new Set(['小恶魔']))).toEqual(['占卜师', '投毒者', '天使'])
  })
})
