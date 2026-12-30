// 打完的局的时间线和 AI 复盘：战绩里点开的（account/PlayDetail）、站长后台打开的只记在玩家战绩里的局（home/OwnerPage）。
// 没有说书人存着的局（AI 说书、说书人没登录）还没有 AI 复盘时，下面放按钮，用自己的 AI 补一份，大家的战绩里都有
import type { FinalInfo } from '../net/protocol'
import { playRecap } from '../net/account'
import { lazyPart } from '../ui/lazyPart'
import { t } from '../i18n'
import { FinalReview } from './FinalReview'
import { Rulings } from '../aist/ui/Rulings'
import type { GameSaveData } from '../game/types'
import { GroupChatView } from './GroupChatView'

const PlayerRecapMaker = lazyPart(() => import('./PlayerRecap').then((m) => m.PlayerRecapMaker))

/** gameId 是战绩里的编号；onDone：补好了，重新读这一局 */
export function PastReview({ final, gameId, onDone }: { final: FinalInfo; gameId: string; onDone: () => void }) {
  // 群聊只有站长打开的才带，玩家自己的战绩里没有
  const game = final.game as GameSaveData, groups = game.groupChats ?? []
  return <FinalReview final={final} noRecap={t('该局暂无 AI 复盘')} maker={final.noHost && !final.live ? <PlayerRecapMaker final={final} ai upload={(recap) => playRecap(gameId, recap)} onDone={onDone} /> : undefined}
    extra={[
      ...(final.rulings?.length ? [{ label: t('判定'), view: <Rulings list={final.rulings} /> }] : []),
      ...(groups.length ? [{ label: t('群聊'), view: <GroupChatView groups={groups} logs={game.allLogs} players={game.playersAssignedCharacters} names={final.names} plain /> }] : []),
    ]} />
}
