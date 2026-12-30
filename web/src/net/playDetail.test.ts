import { expect, it } from 'vitest'
import type { FinalInfo } from './protocol'
import { withWinner } from './playDetail'

it('改胜负：输赢、结束那句、AI 复盘的胜方和 MVP 一起改，再改一次不会换回去', () => {
  const role = (name: string, evil: boolean) => ({ name, team: '', icon: '', evil })
  const final = {
    winner: 'good', results: [true, true, false], roles: [role('士兵', false), role('通灵师', false), role('寡妇', true)],
    recap: { winner: '善良', mvpWinPlayer: '2号通灵师', mvpWinReason: '甲', mvpLosePlayer: '3号寡妇', mvpLoseReason: '乙' },
    game: { winner: 'good', allLogs: [{ message: '游戏结束：善良阵营胜利', logText: '游戏结束：善良阵营胜利' }] },
  } as unknown as FinalInfo
  const evil = withWinner(final, 'evil')
  expect(evil).toMatchObject({
    winner: 'evil', results: [false, false, true], game: { winner: 'evil', allLogs: [{ message: '游戏结束：邪恶阵营胜利' }] },
    recap: { winner: '邪恶', mvpWinPlayer: '3号寡妇', mvpWinReason: '乙', mvpLosePlayer: '2号通灵师', mvpLoseReason: '甲' },
  })
  expect(withWinner(evil, 'evil')).toEqual(evil)
  expect(withWinner(evil, 'good')).toEqual(final)
})
