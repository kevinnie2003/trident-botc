import { describe, expect, it } from 'vitest'
import type { HostedGame, PlayRecord } from '../net/protocol'
import { DAILY_TICKETS, DRAW_SINCE, drawOne, EPIC_PITY, LEGEND_PITY, ODDS, OLD_TICKETS, POOL, PRICE, SHARDS, ticketsDue, type TicketRow, WELCOME_TICKETS } from './drawPool'
import { achievements, gameAchievements, isRare } from './achievements'
import { ALL_PARTS, partItems } from './look'
import { playStats } from './stats'

const HOUR = 3_600_000
const play = (id: string, at: number, o: Partial<PlayRecord> = {}): PlayRecord => ({ gameId: id, playName: '暗流涌动', endedAt: at, playerCount: 8, role: '厨师', team: 'townsfolk', evil: false, won: false, perf: { minutes: 60 }, ...o }) as PlayRecord
const host = (id: string, at: number, o: Partial<HostedGame> = {}): HostedGame => ({ id, savedAt: at, playName: '暗流涌动', players: 8, winner: 'good', days: 3, nights: 3, minutes: 60, ...o })
const now = DRAW_SINCE + 10 * HOUR
const n = (rows: TicketRow[], id: string) => rows.find((r) => r.id === id)?.n
/** 先把“首次”一类的成就都用掉，后面的局才只剩底数 */
const old = Array.from({ length: 3 }, (_, i) => play(`o${i}`, DRAW_SINCE - (i + 1) * 24 * HOUR))

describe('抽卡', () => {
  it('卡池：十五套传说各五六件，都有价，成就解锁的不在里面', () => {
    expect(POOL.filter((p) => p.rarity === 3).map((p) => p.items.length).sort()).toEqual([...Array(13).fill(5), 6, 6])
    expect(POOL.reduce((s, p) => s + p.items.length, 0)).toBe(ALL_PARTS.filter((s) => s !== 'frame').flatMap((s) => partItems(s)).filter((x) => x.unlock?.by === 'draw').length)
    expect(ODDS[1] + ODDS[2] + ODDS[3]).toBe(100)
    for (const k of [1, 2, 3] as const) { expect(POOL.some((p) => p.rarity === k)).toBe(true); expect(PRICE[k]).toBeGreaterThan(SHARDS[k]) }
  })
  it('按概率出，保底一定出，传说集齐前不重复', () => {
    const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length] }
    expect(drawOne(seq(0.029, 0), 0, 0, new Set()).rarity).toBe(3)
    expect(drawOne(seq(0.031, 0), 0, 0, new Set()).rarity).toBe(2)
    expect(drawOne(seq(0.181, 0.999), 0, 0, new Set()).rarity).toBe(1)
    expect(drawOne(seq(0.99), EPIC_PITY - 2, 0, new Set()).rarity).toBe(1)
    expect(drawOne(seq(0.99), EPIC_PITY - 1, 0, new Set()).rarity).toBe(2)
    expect(drawOne(seq(0.99), 0, LEGEND_PITY - 1, new Set()).rarity).toBe(3)
    const sets = POOL.filter((p) => p.rarity === 3).map((p) => p.id)
    expect(drawOne(seq(0, 0.5), 0, 0, new Set(sets.slice(0, -1))).id).toBe(sets[sets.length - 1])
    expect(drawOne(seq(0, 0), 0, 0, new Set(sets)).id).toBe(sets[0])
  })
  it('新手 20 张只送一次；上线前的局合成一笔，那时达成的成就也补，有上限', () => {
    const first = ticketsDue([], [], [], now)
    expect(first).toEqual([{ id: 'new', at: now, n: WELCOME_TICKETS }])
    expect(ticketsDue([], [], first, now)).toEqual([])
    const badges = achievements(playStats(old), null, old).flatMap((a) => Array.from({ length: a.level }, (_, i) => (isRare(a.id, i + 1) ? 2 : 1))).reduce((s, x) => s + x, 0)
    expect(badges).toBeGreaterThan(0)
    expect(n(ticketsDue(old, [], first, now), 'old')).toBe(3 + badges)
    expect(n(ticketsDue(old, [host('h', DRAW_SINCE - HOUR)], first, now), 'old')).toBeGreaterThan(3 + badges)
    expect(n(ticketsDue(Array.from({ length: 320 }, (_, i) => play(`x${i}`, DRAW_SINCE - (i + 1) * HOUR)), [], first, now), 'old')).toBe(OLD_TICKETS)
  })
  it('一局 1 张，MVP 加 1 张，新成就按稀有度加，后来才评上的补上；太短、人太少、不计入、没结束的不给', () => {
    const base = ticketsDue(old, [], [], now)
    const g = play('a', DRAW_SINCE + HOUR), one = ticketsDue([...old, g], [], base, now)
    const got = n(one, 'p:a')!
    expect(got).toBeGreaterThanOrEqual(1)
    const have = [...base, ...one]
    expect(ticketsDue([...old, g], [], have, now)).toEqual([])
    expect(got - 1).toBe(gameAchievements([...old, g], [], 'a').reduce((s, a) => s + (isRare(a.id, a.level) ? 2 : 1), 0))
    expect(n(ticketsDue([...old, { ...g, peerMvp: true }], [], have, now), 'p:a')).toBeGreaterThanOrEqual(got + 1)
    // 过了几天再改就不再补
    expect(ticketsDue([...old, { ...g, peerMvp: true }], [], have, now + 5 * 24 * HOUR)).toEqual([])
    expect(ticketsDue([...old, play('b', now, { playerCount: 4 }), play('c', now, { perf: { minutes: 5 } } as Partial<PlayRecord>)], [host('d', now, { hidden: true }), host('e', now, { winner: undefined })], base, now)).toEqual([])
    expect(n(ticketsDue(old, [host('f', now)], base, now), 'h:f')).toBeGreaterThanOrEqual(1)
  })
  it('一天有上限，第二天重新算', () => {
    const base = ticketsDue(old, [], [], now)
    const many = Array.from({ length: 30 }, (_, i) => play(`m${i}`, DRAW_SINCE + (i + 1) * 60_000)), rows = ticketsDue([...old, ...many], [], base, now)
    expect(rows.reduce((s, r) => s + r.n, 0)).toBe(DAILY_TICKETS)
    const next = ticketsDue([...old, ...many, play('t', DRAW_SINCE + 30 * HOUR)], [], [...base, ...rows], DRAW_SINCE + 31 * HOUR)
    expect(next.some((r) => r.id === 'p:t')).toBe(true)
  })
})
