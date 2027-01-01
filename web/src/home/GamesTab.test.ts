// “对局”页：本机存档和账号里的记录合成一份
import { describe, expect, it } from 'vitest'
import type { HostedGame } from '../net/protocol'
import type { ArchiveEntry } from '../game/persistence'
import { mergeHosted } from './GamesTab'

const local = (id: string, over: Partial<ArchiveEntry> = {}) => ({ id, savedAt: 200, endedAt: 0, playName: '暗流涌动', playerCount: 8, winner: '', ...over }) as ArchiveEntry
const hosted = (id: string, over: Partial<HostedGame> = {}) => ({ id, savedAt: 100, playName: '暗流涌动', players: 8, winner: 'good', ...over }) as HostedGame

describe('对局列表', () => {
  it('同一局本机和账号里都有时只留一行，以本机的为准', () => {
    const list = mergeHosted([local('a', { winner: 'evil', endedAt: 150 })], [hosted('a'), hosted('b')])
    expect(list.map((g) => g.id).sort()).toEqual(['a', 'b'])
    const a = list.find((g) => g.id === 'a')
    expect(a).toMatchObject({ at: 150, winner: 'evil' })
    expect(a?.local && a?.hosted).toBeTruthy()
  })
  it('没结束的局没有输赢，按存档时间排', () => {
    expect(mergeHosted([local('a')], [])[0]).toMatchObject({ at: 200, winner: undefined })
  })
})
