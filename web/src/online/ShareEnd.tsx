// 结算页的“存图分享”：把胜负、MVP、全场表现画成一张图。说书人的结算页和 AI 说书的结算页（没有说书人替大家存图）都用。
// playId：AI 说书的房主也要能看到全场成就（2026-12-30 用户要的），存图时按各玩家的战绩现取；note 写在按钮旁边
import { useState } from 'react'
import { Share2 } from 'lucide-react'
import { ImagePreview } from '../account/ShareStats'
import { fetchEndNotes } from '../net/account'
import { showAlert } from '../ui/Alert'
import { Sheet } from '../ui/Sheet'
import { rounded, STChoice } from '../ui/kit'
import { t } from '../i18n'
import type { EndPosterData } from './EndPoster'

/** onPost：发到社区（分享的是座位、角色和胜负，不是这张图） */
export function ShareEnd({ playId, note, onPost, ...data }: EndPosterData & { playId?: string; note?: string; onPost?: () => void }) {
  const [busy, setBusy] = useState(false)
  const [image, setImage] = useState<Blob | null>(null)
  const share = async () => {
    if (busy) return
    setBusy(true)
    try {
      const [{ renderEndPoster }, notes] = await Promise.all([import('./EndPoster'), playId ? fetchEndNotes(playId) : null])
      const blob = await renderEndPoster(notes ? { ...data, achievements: data.names.map((_, i) => notes.seats[i] ?? null) } : data)
      if (blob) setImage(blob)
      else throw new Error('empty')
    } catch {
      showAlert({ title: t('图片生成失败'), message: t('请重试。'), buttons: [{ label: t('好') }] })
    }
    setBusy(false)
  }
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px', flexShrink: 0 }}>
        <STChoice selected={false} onClick={() => { void share() }} disabled={busy}>
          <span style={{ ...rounded(16, 800), display: 'flex', alignItems: 'center', gap: 6 }}>
            <Share2 size={16} strokeWidth={2.4} />{busy ? t('正在画…') : t('存图分享')}
          </span>
        </STChoice>
        {onPost ? <STChoice selected={false} onClick={onPost}><span style={rounded(16, 800)}>{t('发到社区')}</span></STChoice> : null}
        {note ? <span style={{ ...rounded(13, 700), color: 'color-mix(in srgb, currentColor 60%, transparent)', flex: 1, minWidth: 150, lineHeight: 1.35 }}>{note}</span> : null}
      </div>
      <Sheet open={!!image} onClose={() => setImage(null)} width="min(calc(100vw - 48px), 560px)">
        {image ? <ImagePreview image={image} name={t('{name}结算.png', { name: data.playName || t('说书人') })} title={t('结算图')} shareTitle={t('结算')} onClose={() => setImage(null)} /> : null}
      </Sheet>
    </>
  )
}
