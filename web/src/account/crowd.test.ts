import { describe, expect, it } from 'vitest'
import { winnersOf } from '../online/WinPhoto'
import { crowdLayout, dressed, nameSize, RING_MIN, TAG, tagOf, TALL, TELLER_LOOK, townRing } from './crowd'
import { DEFAULT_LOOK, encodeLook, isLook } from './look'

it('几个人都排得下：不出框，前排不比后排少', () => {
  for (const w of [180, 319, 347, 828]) for (const h of [undefined, 160, 300, 492]) for (let n = 1; n <= 20; n++) {
    const { size, rows, height } = crowdLayout(n, w, h, 150)
    expect(rows.reduce((a, b) => a + b, 0)).toBe(n)
    expect(size * Math.max(...rows)).toBeLessThanOrEqual(w)
    if (h) expect(rows.length * (size * TALL + TAG)).toBeLessThanOrEqual(h)
    expect(height).toBeGreaterThan(0)
    for (let k = 1; k < rows.length; k++) expect(rows[k]).toBeGreaterThanOrEqual(rows[k - 1])
  }
})

it('没有人、没量出宽度时不画', () => {
  expect(crowdLayout(0, 300, 300, 100).rows).toEqual([])
  expect(crowdLayout(5, 0, 300, 100).size).toBe(0)
})

it('认得出穿了装扮的头像', () => {
  const code = encodeLook(DEFAULT_LOOK)
  expect(isLook(code) && dressed(code)).toBe(true)
  expect(dressed('moon') || dressed(undefined) || dressed('')).toBe(false)
})

describe('获胜方合影', () => {
  const look = 'look-x', names = ['甲', '乙', ''], roles = [{ name: '厨师', evil: false }, { name: '小恶魔', evil: true }, { name: '士兵', evil: false }]
  it('只有赢的人，没装扮的也在；没有一个穿装扮就不放', () => {
    expect(winnersOf('good', [true, false, true], roles, names, ['', look, look])).toEqual([{ seat: 0, name: '甲', avatar: undefined }, { seat: 2, name: '', avatar: look }])
    expect(winnersOf('good', [true, false, true], roles, names, ['owl', look, ''])).toEqual([])
    expect(winnersOf('good', [true, true, true], roles, names)).toEqual([])
  })
  it('没有每个人的输赢时按角色的阵营算', () => {
    expect(winnersOf('evil', undefined, roles, names, [look, look, look]).map((p) => p.seat)).toEqual([1])
  })
})

it('说书人：没穿装扮的戴礼帽，名字牌不写几号', () => {
  expect(TELLER_LOOK).toBe(encodeLook({ ...DEFAULT_LOOK, hat: 'top', face: 'smile' }))
  expect(tagOf({ seat: 21, name: '说书人' })).toBe('说书人')
  expect(tagOf({ seat: 4, name: '冷面' })).toBe('5 冷面')
})
it('名字写得下：人只小一点就多排一排，小太多就不换', () => {
  expect(crowdLayout(12, 343, 275, 118).rows).toEqual([6, 6])
  expect(crowdLayout(12, 343, 275, 118, true).rows).toEqual([4, 4, 4])
  expect(crowdLayout(12, 343, 190, 118, true).rows).toEqual([6, 6])
})

it('圆桌：自己在最下面，座位顺着一圈，15 人在普通手机上放得下、不重叠', () => {
  for (const n of [5, 8, 12, 15]) for (const from of [0, 3]) {
    const ring = townRing(n, 343, 333, 118, from)!
    expect(ring.size).toBeGreaterThanOrEqual(RING_MIN)
    // 自己在最下面正中，下一个在左边
    expect(ring.at[from].y).toBe(Math.max(...ring.at.map((p) => p.y)))
    expect(ring.at[from].x).toBeCloseTo(343 / 2, 0)
    expect(ring.at[(from + 1) % n].x).toBeLessThan(343 / 2)
    for (const [i, a] of ring.at.entries()) {
      expect(a.x - ring.cell / 2).toBeGreaterThanOrEqual(-0.5)
      expect(a.x + ring.cell / 2).toBeLessThanOrEqual(343.5)
      for (const [j, b] of ring.at.entries()) if (i !== j) expect(Math.abs(a.x - b.x) >= ring.cell - 1 || Math.abs(a.y - b.y) >= ring.size).toBe(true)
    }
    // 远的先画
    expect(ring.order.map((i) => ring.at[i].y)).toEqual(ring.at.map((p) => p.y).sort((a, b) => a - b))
  }
})

it('圆桌：太矮围不下给 null，一定要圆桌时硬排', () => {
  expect(townRing(15, 343, 180, 118)).toBeNull()
  expect(townRing(15, 343, 220, 104, 0, 26, true)?.at).toHaveLength(15)
  expect(townRing(12, 0, 0, 118)).toBeNull()
})

it('名字牌分两行时，常见的昵称 46 宽也写得全', () => {
  for (const name of ['学术垃圾', 'MoMo', 'Justin', '小鸭鸭']) expect(nameSize(name, 45)).toBeGreaterThan(8)
})
