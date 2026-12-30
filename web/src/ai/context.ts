// 当前游戏的快照，交给 AI 当上下文。从存档拼的在 recapPrompt.ts
import { useGame } from '../game/store'
import type { AIGameContext } from './recapPrompt'

/** 从小镇现在的状态拼出上下文 */
export function makeAIContext(): AIGameContext {
  const s = useGame.getState()
  return {
    playName: s.playName,
    gameState: s.gameState,
    playableCharacters: s.playableCharacters,
    players: s.playersAssignedCharacters,
    alive: s.playersIsAlive,
    seem: s.seemSeats,
    deathVote: s.playersHasDeathVote,
    playerTags: s.playersStates,
    globalTags: s.globalStates,
    bluffs: s.notPresentedGoodCharacters,
    fabled: s.selectedFabledCharacters,
    jinxes: s.jinxList,
    logs: s.allLogs,
    allReminders: s.allReminders,
    setupNotes: s.aiSetupNotes,
    transcript: s.transcript,
    groupChats: s.groupChats,
  }
}
