// 说书人把场上情况发给所有人（存活几人、几票上处决台）：每个人手机上弹一张卡片，和入夜、天亮的一样，看 10 秒自己关
import { useEffect, useState } from 'react'
import { Vote } from 'lucide-react'
import { usePlayer } from '../net/player'
import { countLines } from '../net/noticeText'
import { phaseText } from '../game/phase'
import { rounded } from '../ui/kit'
import { PopCard, useAutoClose } from './PhaseBanner'
import { t } from '../i18n'

/** 多久以内发的才弹：刷新、断线重连时，早先的就不弹了 */
const FRESH_MS = 30_000
/** 弹过的最后一张 */
let seen = ''

export function NoticeBanner() {
  const notice = usePlayer((s) => s.room?.notice)
  const phase = usePlayer((s) => s.room?.phase ?? '')
  const offset = usePlayer((s) => s.clockOffset)
  const [shown, setShown] = useState('')
  const id = notice?.id ?? '', at = notice?.at ?? 0
  useEffect(() => {
    if (!id || id === seen) return
    seen = id
    if (Date.now() + offset - at < FRESH_MS) setShown(id)
  }, [id, at, offset])
  const open = !!notice && shown === id
  useAutoClose(open ? shown : '', setShown)
  if (!open) return null
  return (
    <PopCard icon={Vote} title={t('存活 {n} 人', { n: notice.alive })} at={phaseText(phase)} onClose={() => setShown('')}>
      {countLines(notice).map((l) => <div key={l} style={{ ...rounded(19, 800), textAlign: 'center', lineHeight: 1.35 }}>{l}</div>)}
    </PopCard>
  )
}
