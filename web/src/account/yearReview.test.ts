import { describe, expect, it } from 'vitest'
import type { HostedGame, PlayRecord } from '../net/protocol'
import { isRare } from './achievements'
import type { LookSlot } from './look'
import { rarityOf } from './lookRarity'
import { partnerKind, yearReview } from './yearReview'
import { REVIEW_OPENS, REVIEW_TUCKED, yearRange } from './yearReviewTime'
import { reviewOpen, reviewTucked } from './yearReviewOpen'
import wrangler from '../../../relay/wrangler.jsonc?raw'

const at = (m: number, d: number, h = 21, min = 0) => new Date(2026, m - 1, d, h, min).getTime()
let n = 0
const play = (o: Partial<PlayRecord>): PlayRecord => ({
  gameId: `g${++n}`, roomCode: 'ABCD', playName: '暗流涌动', seat: 0, playerCount: 8, nickname: '我', role: '洗衣妇', evil: false,
  win: true, winner: 'good', endedAt: at(3, 1), team: 'townsfolk', ...o,
})
const perf = (o: Partial<NonNullable<PlayRecord['perf']>>) => ({ nominations: 0, nominated: 0, votes: 0, votedOut: 0, votedDemon: 0, days: 3, nights: 3, ...o })

it('开放时间是美西 12 月 31 日 18:00，中转的定时任务是同一刻', () => {
  const d = new Date(REVIEW_OPENS)
  expect(d.toLocaleString('sv-SE', { timeZone: 'America/Los_Angeles' })).toBe('2026-12-31 18:00:00')
  expect(wrangler).toContain(`"${d.getUTCMinutes()} ${d.getUTCHours()} ${d.getUTCDate()} ${d.getUTCMonth() + 1} *"`)
})

it('横幅在美西 1 月 10 日 0 点收起，之后照样能打开', () => {
  expect(new Date(REVIEW_TUCKED).toLocaleString('sv-SE', { timeZone: 'America/Los_Angeles' })).toBe('2027-01-10 00:00:00')
  expect([reviewTucked(REVIEW_TUCKED - 1), reviewTucked(REVIEW_TUCKED), reviewOpen(REVIEW_TUCKED)]).toEqual([false, true, true])
})

describe('yearReview', () => {
  it('只算这一年结束的局', () => {
    const [from, to] = yearRange(2026)
    const r = yearReview([play({ endedAt: from - 1 }), play({ endedAt: from }), play({ endedAt: to - 1 }), play({ endedAt: to })], [])
    expect(r.games).toBe(2)
  })

  it('开放那一刻就截止，之后到跨年的局算下一年', () => {
    expect(yearRange(2026)[1]).toBeLessThanOrEqual(REVIEW_OPENS)
    expect(yearRange(2027)[0]).toBe(yearRange(2026)[1])
    const late = [play({}), play({ endedAt: REVIEW_OPENS })]
    expect(yearReview(late, []).games).toBe(1)
    expect(yearReview(late, [], undefined, 2027).games).toBe(1)
  })

  it('本命角色、恶魔爪牙次数、最长、人最多的一局、举手次数、最晚结束的一局（凌晨算最晚）', () => {
    const r = yearReview([
      play({ role: '小恶魔', evil: true, team: 'demon', endedAt: at(5, 2, 23, 30), perf: perf({ minutes: 150, votes: 3 }) }),
      play({ role: '小恶魔', evil: true, team: 'demon', endedAt: at(5, 9, 1, 15), playName: '黯月初升', playerCount: 13, perf: perf({ minutes: 200, votes: 4 }) }),
      play({ role: '投毒者', evil: true, team: 'minion', win: false, endedAt: at(5, 20) }),
      play({ role: '洗衣妇', endedAt: at(2, 3) }),
    ], [])
    expect(r.topRole?.role).toBe('小恶魔')
    expect(r.demon).toBe(2)
    expect(r.minion).toBe(1)
    expect(r.longest).toEqual({ minutes: 200, name: '黯月初升' })
    expect(r.biggest).toEqual({ players: 13, name: '黯月初升' })
    expect(r.votes).toBe(7)
    expect(r.latest).toEqual({ hour: 1, minute: 15 })
    // 小镇广场从早到晚排
    expect(r.seats.map((x) => x.evil)).toEqual([false, true, true, true])
  })

  it('这一年解锁的成就：以前就达成、没升级的不算；别的年份的局不算；稀有的排最前', () => {
    const old = [play({ endedAt: new Date(2025, 5, 1).getTime() })]
    const firstYear = yearReview([play({})], []).unlocked.map((a) => a.id)
    expect(firstYear.length).toBeGreaterThan(0)
    // 去年已经打过一模一样的一局：今年再打一局，第一次的那些不再算
    const again = yearReview([play({}), ...old], []).unlocked
    expect(again.length).toBeLessThan(firstYear.length)
    // 今年没打，什么都没解锁
    expect(yearReview(old, []).unlocked).toEqual([])
    const r = yearReview(Array.from({ length: 40 }, (_, i) => play({ endedAt: at(1 + (i % 12), 1 + i % 28), peerMvp: true, peerVotes: 3 })), [])
    const flags = r.unlocked.map((a) => isRare(a.id, a.level))
    expect(r.rare).toBe(flags.filter((x) => x).length)
    expect(flags.indexOf(false)).toBe(r.rare)
  })

  it('小时数：没记时长的按平均估', () => {
    const r = yearReview([play({ perf: perf({ minutes: 90 }) }), play({ perf: perf({ minutes: 150 }) }), play({}), play({})], [])
    expect(r.hours).toBe(8)
  })

  it('最佳搭档至少一起玩两局', () => {
    const mate = { id: 'u2', evil: false, name: '小红' }
    expect(yearReview([play({ mates: [mate] })], []).partner).toBeUndefined()
    expect(yearReview([play({ mates: [mate] }), play({ mates: [mate] })], []).partner?.name).toBe('小红')
    // 删了账号的没有名字，不写
    expect(yearReview([play({ mates: [{ id: 'gone', evil: false }] }), play({ mates: [{ id: 'gone', evil: false }] })], []).partner).toBeUndefined()
  })

  it('最佳同桌的关系：一起当邪恶赢 2 局是共犯，至少 4 次对手、占六成是冤家', () => {
    // 每个字符是一局：E 一起当邪恶赢，S 同阵营，A 对手
    const kind = (games: string) => partnerKind(yearReview([...games].map((c) => play({
      evil: c === 'E', win: c !== 'A', mates: [{ id: 'u2', evil: c !== 'S', name: '小红' }],
    })), []).partner!)
    expect(kind('EE')).toBe('accomplice')
    expect(kind('ESS')).toBe('same')
    expect(kind('EAAA')).toBe('same')
    expect(kind('EAAAA')).toBe('rival')
    expect(kind('SSAAA')).toBe('same')
    expect(kind('SSSAAAA')).toBe('same')
    expect(kind('SSAAAA')).toBe('rival')
    expect(kind('AAA')).toBe('opposed')
  })

  it('说书人只算这一年结束了的、没设不计入的', () => {
    const g = (o: Partial<HostedGame>): HostedGame => ({ id: `h${++n}`, savedAt: at(6, 1), playName: '暗流涌动', players: 8, winner: 'good', days: 3, nights: 3, up: 2, ...o })
    const r = yearReview([], [g({}), g({ playName: '黯月初升', players: 10 }), g({ playName: '黯月初升' }), g({ winner: undefined }), g({ hidden: true }), g({ savedAt: at(1, 1) - 86400000 * 2 })])
    expect(r.host).toEqual({ games: 3, likes: 6, players: 26 })
  })
})

describe('年度称号', () => {
  it('没有对局是“明年见”，局数少是“初来乍到”（几局都被处决也不给“绞架熟面孔”）', () => {
    expect(yearReview([], []).title.id).toBe('none')
    expect(yearReview([play({})], []).title.id).toBe('newcomer')
    expect(yearReview([1, 2, 3].map(() => play({ perf: perf({ death: 'executed' }) })), []).title.id).toBe('newcomer')
  })

  it('邪恶胜率高是“月黑风高”', () => {
    const evil = Array.from({ length: 6 }, () => play({ evil: true, team: 'minion', role: '投毒者' }))
    const lost = Array.from({ length: 3 }, () => play({ win: false }))
    expect(yearReview([...evil, ...lost], []).title.id).toBe('shadow')
  })

  it('当善良时投死 3 个恶魔是“恶魔克星”，当邪恶时投死的不算', () => {
    const games = (evil: number) => Array.from({ length: 7 }, (_, i) => play({
      evil: i < evil, win: i % 2 === 0, perf: perf({ votedDemon: i < 3 ? 1 : 0, death: (['night', 'day', undefined] as const)[i % 3] }),
    }))
    expect(yearReview(games(0), []).title).toMatchObject({ id: 'hunter', why: '亲手投出 3 个恶魔' })
    const r = yearReview(games(1), [])
    expect(r.votedDemon).toBe(2)
    expect(r.title.id).not.toBe('hunter')
  })

  it('玩满 20 局、没有别的称号是“住在钟楼里”；有别的称号先给别的', () => {
    const games = (n: number, o: Partial<PlayRecord> = {}) => Array.from({ length: n }, (_, i) => play({ win: i % 2 === 0, ...(i < 3 ? o : {}) }))
    expect(yearReview(games(19), []).title.id).toBe('villager')
    expect(yearReview(games(20), []).title).toMatchObject({ id: 'regular', why: '一年玩了 20 局' })
    expect(yearReview(games(20, { peerMvp: true }), []).title.id).toBe('mvp')
  })

  it('夜里死得多是“恶魔的夜宵”', () => {
    const night = Array.from({ length: 6 }, (_, i) => play({ win: i < 2, perf: perf({ death: 'night', nominations: 1 }) }))
    const alive = Array.from({ length: 3 }, () => play({ perf: perf({ nominations: 1 }) }))
    expect(yearReview([...night, ...alive], []).title.id).toBe('prey')
    // 正好一半也给
    const half = Array.from({ length: 8 }, (_, i) => play({ win: i % 2 === 0, perf: perf({ death: i < 4 ? 'night' : i < 6 ? 'executed' : undefined, nominations: 1 }) }))
    expect(yearReview(half, []).title).toMatchObject({ id: 'prey', why: '夜里被杀 4 次，恶魔都记住你了' })
  })

  it('被处决 30% 就给“绞架熟面孔”，但先让给别的称号；提名平均 1.5 次才是“提名机关枪”', () => {
    // 6 局里 2 局被处决
    const games = (nominations: number) => Array.from({ length: 6 }, (_, i) => play({
      win: i % 2 === 0, perf: perf({ nominations, death: (['executed', 'night', 'day'] as const)[i % 3] }),
    }))
    expect(yearReview(games(1), []).title).toMatchObject({ id: 'gallows', why: '被处决 2 次' })
    expect(yearReview(games(2), []).title).toMatchObject({ id: 'nominator', why: '一年提名 12 次' })
  })

  it('偏负面的称号只在没有别的称号时给', () => {
    // 6 局全被处决；举手 31% 是“有手就举”，分低得多也先给
    const games = (votes: number) => Array.from({ length: 6 }, (_, i) => play({ win: i % 2 === 0, perf: perf({ death: 'executed', votes, nomsTotal: 16 }) }))
    expect(yearReview(games(1), []).title.id).toBe('gallows')
    expect(yearReview(games(5), []).title.id).toBe('raiser')
  })

  it('一半的局活到最后是“钟楼钉子户”', () => {
    const games = (alive: number) => Array.from({ length: 8 }, (_, i) => play({ win: i % 2 === 0, perf: perf({ death: i < alive ? undefined : i % 2 ? 'night' : 'day' }) }))
    expect(yearReview(games(4), []).title).toMatchObject({ id: 'survivor', why: '4 局活到了最后' })
    expect(yearReview(games(3), []).title.id).not.toBe('survivor')
  })

  it('看这一年的倾向：被提名多是“众矢之的”', () => {
    const death = (i: number) => (['night', 'executed', undefined] as const)[i % 3]
    const many = Array.from({ length: 6 }, (_, i) => play({ win: i % 2 === 0, perf: perf({ nominations: 1, nominated: 2, death: death(i) }) }))
    expect(yearReview(many, []).title.id).toBe('target')
  })

  it('输了 65% 以上是“屡败屡战”；玩过很多剧本不给称号', () => {
    const games = (wins: number) => Array.from({ length: 15 }, (_, i) => play({ win: i % 3 === 0 && i / 3 < wins, playName: `剧本${i}`, role: `角色${i}` }))
    expect(yearReview(games(5), []).title).toMatchObject({ id: 'undaunted', why: '输了 10 局，还在钟楼里' })
    expect(yearReview([...games(5), play({}), play({})], []).title.id).toBe('villager')
    // 输得不算多，又三次当选全场 MVP：给“镇长人选”
    expect(yearReview(games(5).map((p, i) => (i < 3 ? { ...p, peerMvp: true } : p)), []).title.id).toBe('mvp')
  })

  it('解锁的装扮：稀有的在前，同样稀有的先放解锁的人少的；没读到人数就照原来的顺序，件数不变', () => {
    const plays = Array.from({ length: 30 }, (_, i) => play({ endedAt: at(1 + (i % 12), 1 + i % 28), peerMvp: true, peerVotes: 3, playName: `剧本${i % 12}` }))
    const plain = yearReview(plays, []), rarity = (key: string) => { const [slot, id] = key.split('.'); return rarityOf(slot as LookSlot, id) }
    const top = plain.looks.filter((k) => rarity(k) === rarity(plain.looks[0]))
    expect(top.length).toBeGreaterThan(2)
    const last = top[top.length - 1], counts = Object.fromEntries(plain.looks.map((k) => [k, k === last ? 2 : 9]))
    const r = yearReview(plays, [], counts)
    expect(r.looks[0]).toBe(last)
    expect(r.looks.map(rarity)).toEqual([...r.looks.map(rarity)].sort((a, b) => b - a))
    expect([...r.looks].sort()).toEqual([...plain.looks].sort())
    // 中转还没数到的，按只有我一个算
    const { [top[1]]: _, ...missing } = counts
    expect(yearReview(plays, [], missing).looks[0]).toBe(top[1])
  })

  it('说书人带得比玩得多是“钟楼之主”', () => {
    const hosted = Array.from({ length: 12 }, (_, i): HostedGame => ({ id: `s${i}`, savedAt: at(4, 1), playName: '暗流涌动', players: 8, winner: 'evil', days: 3, nights: 3 }))
    expect(yearReview([play({})], hosted).title.id).toBe('storyteller')
    // 只带了几局、没怎么玩：不说成“初来乍到”
    expect(yearReview([], hosted.slice(0, 6)).title).toMatchObject({ id: 'teller', why: '带了 6 局' })
    expect(yearReview([play({}), play({})], hosted.slice(0, 1)).title.id).toBe('newcomer')
  })
})
