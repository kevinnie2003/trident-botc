import { SKINS as BUBBLES, skinOf } from '../online/chatSkin'
import { FX_ART } from './lookPoolArt'
import { FRAMES } from './lookPoolArt'
import { rarityOf } from './lookRarity'
import { describe, expect, it } from 'vitest'
import type { PlayRecord } from '../net/protocol'
import { ROLES } from '../game/roleNames'
import { BADGES } from './achievements'
import { FX_SETS } from './lookFxArt'
import { GIFTS } from '../net/protocol'
import { bounces } from './giftItems'
import { ALL_PARTS, clampCrop, COLORS, DEFAULT_LOOK, decodeLook, encodeLook, FRAME_ITEMS, HAIR_COLORS, isLook, LOOK_ITEMS, LOOK_SLOTS, partItems, setFrame, SKINS, TINT } from './look'
import { artOf, colorKind, dollSvg, hasArt } from './lookArt'
import { TINT_MAIN } from './lookTint'
import { pixelSvg } from './lookPixel'
import { PIXELS } from './lookPixels'
import { canWear, lookRecord, newLooks, unlockProgress, myGifts } from './lookUnlock'

const play = (i: number, o: Partial<PlayRecord> = {}): PlayRecord => ({
gameId: `g${i}`, roomCode: '', playName: '暗流涌动', seat: 0, playerCount: 7, nickname: '', role: '厨师', team: 'townsfolk', evil: false, win: true, winner: 'good', endedAt: 1_700_000_000_000 + i * 86_400_000, ...o,
})

describe('装扮', () => {
  it('动作、特效的编号不能改，只能往后加；道具和联机协议里的一样多', () => {
    const ids = (p: Parameters<typeof partItems>[0]) => partItems(p).map((x) => x.id).join(' ')
    expect(ids('move')).toBe('none wave bow jump cheer cry rage doze dance spin heart swing float dead flip kiss aura clones laugh')
    expect(ids('death')).toBe('none bats pumpkin petals ice angel stars ash portrait reaper blackhole')
    expect(ids('enter')).toBe('none drop smoke portal swarm bolt coffin blossom meteor rebirth')
    expect(ids('accuse')).toBe('none beam arrow writ gavel crows dragon cards')
    expect(ids('accused')).toBe('none spot rain cage shield hands eye throne web')
    expect(ids('raise')).toBe('none glow flag balloon torch wisp sword sparkler')
    expect(ids('sleep')).toBe('none cloud tent nest moon coffin dragon tub')
    expect(ids('plate')).toBe('none wood ribbon leaf gold bat crown paw')
    expect(ids('bubble')).toBe('none paper note cloud pixel wax starry candy')
    expect(ids('mvp')).toBe('none carpet firework petals throne laurel galaxy disco')
    expect(partItems('gift').map((x) => x.id).sort()).toEqual([...GIFTS].sort())
  })
  it('没选动作、特效时那串字和以前一样长；选了的存得下、读得回', () => {
    const plain = encodeLook(DEFAULT_LOOK), crop = { x: 10, y: 20, s: 100 }
    for (const l of [{ ...DEFAULT_LOOK, move: 'wave' }, { ...DEFAULT_LOOK, death: 'ice', enter: 'bolt', frame: 'neon' }, { ...DEFAULT_LOOK, crop, enter: 'drop' }]) {
      const code = encodeLook(l)
      expect(code.length).toBe(plain.length + 14)
      expect(isLook(code)).toBe(true)
      expect(decodeLook(code, true)).toEqual(l)
    }
    expect(decodeLook(`${plain}zzzzzz000099`, true)).toBeNull()
    // 提名的两样是后来加的：选了才多四位，以前存的照样读
    for (const l of [{ ...DEFAULT_LOOK, accuse: 'dragon' }, { ...DEFAULT_LOOK, crop, move: 'wave', frame: 'neon', accused: 'throne' }]) {
      const code = encodeLook(l)
      expect(code.length).toBe(plain.length + 18)
      expect(decodeLook(code, true)).toEqual(l)
    }
    expect(decodeLook(`${plain}zzzzzz000000000099`, true)).toBeNull()
    // 举手、床、名牌、气泡、MVP 舞台又是后来加的，再多十位
    for (const l of [{ ...DEFAULT_LOOK, raise: 'flag' }, { ...DEFAULT_LOOK, crop, accuse: 'dragon', raise: 'sword', sleep: 'moon' }, { ...DEFAULT_LOOK, sleep: 'tub' }, { ...DEFAULT_LOOK, plate: 'paw', mvp: 'galaxy' }]) {
      const code = encodeLook(l)
      expect(code.length).toBe(plain.length + 28)
      expect(decodeLook(code, true)).toEqual(l)
    }
    expect(decodeLook(`${plain}zzzzzz0000000000000000000099`, true)).toBeNull()
    // 聊天页不带装扮清单，按位置读气泡
    expect(BUBBLES).toEqual(partItems('bubble').map((x) => x.id))
    for (const id of BUBBLES) expect(skinOf(encodeLook({ ...DEFAULT_LOOK, crop, bubble: id }))).toBe(id)
    expect(skinOf(plain)).toBe('none')
    expect(skinOf(undefined)).toBe('none')
    expect(decodeLook(`${plain}zzzzzz00000000000003`, true)).toBeNull()
  })
  it('道具：免费的都能扔，其余看战绩和抽卡', () => {
    const none = { plays: [], hosted: [], owned: [] as string[] }
    expect(myGifts(lookRecord(none.plays, none.hosted, none.owned))).toEqual(['egg', 'tomato', 'flower', 'pie', 'confetti', 'bucket', 'highfive', 'cheers'])
    expect(myGifts(lookRecord(none.plays, none.hosted, ['gift.bomb']))).toContain('bomb')
  })
  it('弹力球再弹一两个别的人，回旋镖有时砸到自己，别的不弹', () => {
    const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length] }
    expect(bounces('ball', 0, 2, [0, 1, 2, 3], seq(0.4, 0))).toEqual([0])
    expect(bounces('ball', 0, 2, [0, 1, 2, 3], seq(0.6, 0.99, 0.99))).toEqual([3, 1])
    expect(bounces('ball', 0, 21, [0], seq(0.6, 0))).toEqual([0])
    expect(bounces('ball', 0, 1, [1], seq(0.6, 0))).toEqual([])
    expect(bounces('boomerang', 4, 2, [2, 4], seq(0.3))).toEqual([4])
    expect(bounces('boomerang', 4, 2, [2, 4], seq(0.4))).toEqual([])
    expect(bounces('egg', 4, 2, [1, 2, 4])).toEqual([])
  })
  it('存下来的编号不能变：只能往后加', () => {
    expect(Object.fromEntries(LOOK_SLOTS.map((s) => [s, LOOK_ITEMS[s].map((x) => x.id).join(' ')]))).toMatchSnapshot()
    expect(FRAME_ITEMS.map((x) => x.id).join(' ')).toBe('none fiend seer lord abyss frost forest phoenix seraph reaper neon immortal thunder summer patcher ronin legend victor tenstreak scholar archfiend slayer renown raconteur volt')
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
  it('每件衣服、帽子都能换色：画里留了颜色，或者写了主色而且真的画着；没换过的还是原色', () => {
    for (const slot of ['wear', 'hat'] as const) for (const { id } of LOOK_ITEMS[slot]) {
      if (id === 'none') continue
      const kind = colorKind(slot, id), l = { ...DEFAULT_LOOK, [slot]: id }, key = `${slot}Color` as const
      expect(kind, `${slot}.${id}`).not.toBeNull()
      if (kind !== 'tint') continue
      expect(artOf(slot, id).toLowerCase(), `${slot}.${id}`).toContain(TINT_MAIN[`${slot}.${id}`])
      expect(dollSvg({ ...l, [key]: 3 }, 'u', ['body', 'hat'])).toBe(dollSvg({ ...l, [key]: 5 }, 'u', ['body', 'hat']))
      for (const draw of [(x: typeof l) => dollSvg(x, 'u', ['body', 'hat']), (x: typeof l) => pixelSvg(x, ['body', 'hat'])]) {
        const [a, b] = [3, 5].map((n) => draw({ ...l, [key]: n + TINT }))
        expect(a === b, `${slot}.${id}`).toBe(false)
        expect(a + b).not.toMatch(/undefined|NaN/)
      }
    }
    const dyed = { ...DEFAULT_LOOK, wear: 'chef', wearColor: 3 + TINT }
    expect(decodeLook(encodeLook(dyed), true)).toEqual(dyed)
    expect(decodeLook(encodeLook({ ...dyed, wearColor: 14 + TINT }), true)).toBeNull()
  })
  it('稀有度：免费的是普通，要解锁的至少稀有；四档都有', () => {
    const seen = new Set<number>()
    for (const s of ALL_PARTS) for (const { id, unlock } of partItems(s)) {
      const r = rarityOf(s, id)
      seen.add(r)
      expect(r > 0, `${s}.${id}`).toBe(!!unlock)
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3])
  })
  it('头像范围：存了读出来一样；出了边的收回来，乱写的存不上；没选过的和以前一样', () => {
    const plain = encodeLook(DEFAULT_LOOK)
    expect(decodeLook(plain, true)).toEqual(DEFAULT_LOOK)
    for (const c of [{ x: 34, y: 14, s: 132 }, { x: 0, y: -26, s: 60 }, { x: 999, y: 999, s: 75 }, { x: -9, y: -99, s: 201 }, { x: 0, y: 0, s: 255 }, { x: 0, y: 0, s: 999 }]) {
      const look = { ...DEFAULT_LOOK, crop: clampCrop(c) }
      expect(encodeLook(look).startsWith(plain)).toBe(true)
      expect(decodeLook(encodeLook(look), true)).toEqual(look)
    }
    for (const bad of ['zzzzzz', '000001', '5k0060', 'zz', '0000']) {
      expect(decodeLook(plain + bad, true)).toBeNull()
      expect(decodeLook(plain + bad)).toEqual(DEFAULT_LOOK)
    }
  })
  it('解锁条件里的成就、级数、角色都是有的', () => {
    for (const s of ALL_PARTS) for (const { id, unlock: u } of partItems(s)) {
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
  it('头像框：没选过的穿齐一套才有，存的字和以前一样；选过的穿什么都戴着，也能不戴', () => {
    for (const [id, set] of Object.entries(FX_SETS)) {
      const full = { ...DEFAULT_LOOK, ...set, frame: id }, old = encodeLook(full)
      expect(old).toHaveLength(encodeLook(DEFAULT_LOOK).length)
      expect(decodeLook(old, true)).toEqual(full)
      expect(setFrame({ ...full, back: 'none' })).toBe('none')
      // 发型是后来补的：以前穿着五件的，框还在
      if ('hat' in set && 'hair' in set) expect(setFrame({ ...full, hair: 'short' })).toBe(id)
      for (const l of [{ ...full, back: 'none' }, { ...full, frame: 'none' }, { ...DEFAULT_LOOK, frame: id, crop: clampCrop({ x: 34, y: 14, s: 132 }) }]) expect(decodeLook(encodeLook(l), true)).toEqual(l)
    }
    expect(Object.keys(FX_SETS).sort()).toEqual(FRAME_ITEMS.filter((x) => x.unlock?.by === 'draw').map((x) => x.id).sort())
    expect(setFrame(DEFAULT_LOOK)).toBe('none')
  })
  it('成就送的头像框：达成了才能戴，每个都有画', () => {
    const mine = FRAME_ITEMS.filter((x) => x.unlock?.by === 'badge')
    for (const x of mine) { expect(FRAMES[x.id], x.id).toContain('<'); expect(rarityOf('frame', x.id)).toBe(3) }
    const l = encodeLook({ ...DEFAULT_LOOK, frame: 'legend' }), many = Array.from({ length: 100 }, (_, i) => play(i + 1))
    expect(decodeLook(l, true)?.frame).toBe('legend')
    expect(canWear(l, undefined, many.slice(1), [])).toBe(false)
    expect(canWear(l, undefined, many, [])).toBe(true)
    expect(newLooks(many, [], 'g100').map((x) => `${x.slot}.${x.item.id}`)).toContain('frame.legend')
  })
  it('头像框要有那一套才能戴，已经戴着的留着', () => {
    const l = encodeLook({ ...DEFAULT_LOOK, frame: 'neon' })
    expect(canWear(l, undefined, [], [])).toBe(false)
    expect(canWear(l, undefined, [], [], ['set.seer'])).toBe(false)
    expect(canWear(l, undefined, [], [], ['set.neon'])).toBe(true)
    expect(canWear(encodeLook({ ...DEFAULT_LOOK, frame: 'neon', hat: 'none' }), l, [], [])).toBe(true)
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
