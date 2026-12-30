// 提名走到哪一步：提名投票面板（panels/VotingView）和官方魔典样式的圆桌（town/RingTokens）都从这里改。
// votingPhase、nominationPhase 照旧跟着变：旁边“相克和提示”的页签、教程看它们
import { setGame, type GameState } from './store'

/** 选好了提名的人，接着选被提名的人 */
export const nominateFrom = (from: number) => setGame({ voteDraft: { from, to: -1, votes: [] }, nominationPhase: 1, votingPhase: 0 })
/** 选好了被提名的人，开始记票 */
export const nominateTo = (to: number) => setGame((s) => ({ voteDraft: { from: s.voteDraft.from, to, votes: [], at: Date.now() }, nominationPhase: 0, votingPhase: 1 }))
/** 白天正在等着选被提名的人 */
export const pickingNominee = (s: GameState) => s.gameState === 2 && !s.gameWinner && s.votingPhase !== 2 && s.voteDraft.from >= 0 && s.voteDraft.to < 0
/** 现在能不能从座位上发起提名：白天，没有正在记票的 */
export const canNominate = (s: GameState) => s.gameState === 2 && !s.gameWinner && s.voteDraft.to < 0
