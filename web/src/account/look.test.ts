import { FX_ART } from './lookPoolArt'
import { rarityOf } from './lookRarity'
import { describe, expect, it } from 'vitest'
import type { PlayRecord } from '../net/protocol'
import { ROLES } from '../game/roleNames'
import { BADGES } from './achievements'
import { COLORS, DEFAULT_LOOK, decodeLook, encodeLook, HAIR_COLORS, isLook, LOOK_ITEMS, LOOK_SLOTS, SKINS } from './look'
import { hasArt, dollSvg } from './lookArt'
import { pixelSvg } from './lookPixel'
import { PIXELS } from './lookPixels'
import { canWear, lookRecord, newLooks, unlockProgress } from './lookUnlock'

const play = (i: number, o: Partial<PlayRecord> = {}): PlayRecord => ({
gameId: `g${i}`, roomCode: '', playName: '暗流涌动', seat: 0, playerCount: 7, nickname: '', role: '厨师', team: 'townsfolk', evil: false, win: true, winner: 'good', endedAt: 1_700_000_000_000 + i * 86_400_000, ...o,
})

describe('装扮', () => {
  it('存下来的编号不能变：只能往后加', () => {
    expect(Object.fromEntries(LOOK_SLOTS.map((s) => [s, LOOK_ITEMS[s].map((x) => x.id).join(' ')]))).toMatchSnapshot()
    expect([SKINS.length, HAIR_COLORS.length, COLORS.length]).toEqual([6, 12, 14])
    expect(encodeLook(DEFAULT_LOOK)).toBe('look-q000101000000000100010000')
  })
  it('同一个部位里编号不重复，名字全都不一样（重了就穿不上后面那件）', () => {
    for (const s of LOOK_SLOTS) { const ids = LOOK_ITEMS[s].map((x) => x.id); expect(ids.filter((x, i) => ids.indexOf(x) !== i), s).toEqual([]) }
    const names = LOOK_SLOTS.flatMap((s) => LOOK_ITEMS[s].filter((x) => x.id !== 'none').map((x) => x.name()))
    expect(names.filter((x, i) => names.indexOf(x) !== i)).toEqual([])
  })
  it('存了能读回来，认不出的用默认，严格时不收', () => {
    const l = { ...DEFAULT_LOOK, style: 'p' as const, hat: 'crown', pet: 'mouse', bg: 'forest', hatColor: 13 }
    expect(decodeLook(encodeLook(l), true)).toEqual(l)
    const odd = encodeLook(l).slice(0, -2) + 'zz'
    expect(decodeLook(odd, true)).toBeNull()
    expect(decodeLook(odd)?.bg).toBe('night')
    expect(isLook('owl')).toBe(false)
    expect(decodeLook('look-x00')).toBeNull()
  })
  it('每样东西两种画风都有图，像素的画没有跟丢', () => {
    for (const s of LOOK_SLOTS) for (const x of LOOK_ITEMS[s]) {
      expect(hasArt(s, x.id), `${s}.${x.id}`).toBe(true)
      if (x.id !== 'none') expect(!!PIXELS[`${s}.${x.id}`], `像素 ${s}.${x.id}，跑一遍 tools/looks/pixel.cjs`).toBe(true)
    }
    const l = { ...DEFAULT_LOOK, hat: 'crown', wear: 'royal' }
    expect(dollSvg(l, 'u')).not.toMatch(/[@$][a-zA-Z]?["\s;)]|undefined|NaN/)
    expect(pixelSvg(l)).not.toMatch(/@|undefined|NaN/)
  })
  it('稀有度：免费的是普通，要解锁的至少稀有；四档都有', () => {
    const seen = new Set<number>()
    for (const s of LOOK_SLOTS) for (const { id, unlock } of LOOK_ITEMS[s]) {
      const r = rarityOf(s, id)
      seen.add(r)
      expect(r > 0, `${s}.${id}`).toBe(!!unlock)
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3])
  })
  it('解锁条件里的成就、级数、角色都是有的', () => {
    for (const s of LOOK_SLOTS) for (const { id, unlock: u } of LOOK_ITEMS[s]) {
      if (u?.by === 'badge') { const b = BADGES[u.id]; expect(!!b && u.level <= (Array.isArray(b) ? b.length : 1), `${s}.${id} ${u.id} ${u.level}`).toBe(true) }
      if (u?.by === 'role') expect(ROLES[u.role], `${s}.${id} ${u.role}`).toBeTruthy()
    }
  })
  it('按战绩解锁，差多少写得出来', () => {
    const r = lookRecord([play(1), play(2, { role: 'Imp', team: 'demon', evil: true })], [])
    const need = (s: 'hat' | 'pet' | 'hand', id: string) => unlockProgress(LOOK_ITEMS[s].find((x) => x.id === id)!.unlock, r)
    expect(need('hat', 'chefhat').done).toBe(true)
    // 英文剧本的角色也认
    expect(need('pet', 'imp').done).toBe(true)
    expect(need('hand', 'trident')).toEqual({ have: 1, need: 3, done: false })
    expect(unlockProgress(LOOK_ITEMS.hat.find((x) => x.id === 'chefhat')!.unlock, null).done).toBe(false)
  })
  it('没解锁的存不上；原来就穿着的留着', () => {
    const crown = encodeLook({ ...DEFAULT_LOOK, hat: 'crown' }), chef = encodeLook({ ...DEFAULT_LOOK, hat: 'chefhat' })
    expect(canWear(encodeLook(DEFAULT_LOOK), undefined, [], [])).toBe(true)
    expect(canWear(crown, undefined, [play(1)], [])).toBe(false)
    expect(canWear(chef, 'owl', [play(1)], [])).toBe(true)
    expect(canWear(encodeLook({ ...DEFAULT_LOOK, hat: 'crown', wear: 'coat' }), crown, [], [])).toBe(true)
  })
  it('这一局新解锁的：以前就有的不算', () => {
    const got = newLooks([play(1), play(2, { role: '士兵' })], [], 'g2').map((x) => `${x.slot}.${x.item.id}`)
    expect(got).toContain('hat.helm')
    expect(got).toContain('wear.armor')
    expect(got).not.toContain('hat.chefhat')
  })

  it('不同部位的装扮里，渐变的编号不重名（一起穿时会串色）', () => {
    const owner = new Map<string, string>()
    for (const [id, a] of Object.entries(FX_ART)) {
      const slot = id.split('.')[0]
      for (const m of [a.art, a.art2, a.behind, a.front, a.pxArt].join('').matchAll(/ id="([^"]+)"/g)) {
        expect([id, m[1], owner.get(m[1]) ?? slot]).toEqual([id, m[1], slot])
        owner.set(m[1], slot)
      }
    }
  })
})
