import { expect, test } from 'vitest'
import { usualAbility } from './sameAbility'

test('同名但能力不同的不照名字做，文字略有不同的照样认', () => {
  const is = (name: string, ability: string) => usualAbility({ name, ability })
  expect(is('理发师', '如果你死亡，在当晚恶魔可以选择两名玩家（不能选择其他恶魔）交换角色。')).toBe(true)
  expect(is('理发师', '每个夜晚*，你要选择一名玩家：他死亡。在夜晚时*，你可以选择交换两名玩家的角色，但每局游戏仅能交换一次。')).toBe(false)
  expect(is('帽匠', '如果你死亡，在当晚爪牙和恶魔玩家可以选择变成新的爪牙和恶魔角色。')).toBe(true)
  expect(is('镜像双子', '你知道一个爪牙角色，如果他在场且你被处决，你的阵营落败。')).toBe(false)
  expect(is('Barber', 'If you died today or tonight, the Demon may choose 2 players to swap characters.')).toBe(true)
})
