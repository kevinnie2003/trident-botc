// 结算页的“存图分享”：把胜负、MVP、全场表现画成一张图。说书人的结算页和 AI 说书的结算页（没有说书人替大家存图）都用
import { useState } from 'react'
import { Share2 } from 'lucide-react'
import { ImagePreview } from '../account/ShareStats'
import { showAlert } from '../ui/Alert'
import { Sheet } from '../ui/Sheet'
import { rounded, STChoice } from '../ui/kit'
import { t } from '../i18n'
import type { EndPosterData } from './EndPoster'

export function ShareEnd(data: EndPosterData) {
  const [busy, setBusy] = useState(false)
  const [image, setImage] = useState<Blob | null>(null)
  const share = async () => {
    if (busy) return
    setBusy(true)
    try {
      const { renderEndPoster } = await import('./EndPoster')
      const blob = await renderEndPoster(data)
      if (blob) setImage(blob)
      else throw new Error('empty')
    } catch {
      showAlert({ title: t('图片生成失败'), message: t('请重试。'), buttons: [{ label: t('好') }] })
    }
    setBusy(false)
  }
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, flexShrink: 0 }}>
        <STChoice selected={false} onClick={() => { void share() }} disabled={busy}>
          <span style={{ ...rounded(16, 800), display: 'flex', alignItems: 'center', gap: 6 }}>
            <Share2 size={16} strokeWidth={2.4} />{busy ? t('正在画…') : t('存图分享')}
          </span>
        </STChoice>
      </div>
      <Sheet open={!!image} onClose={() => setImage(null)} width="min(calc(100vw - 48px), 560px)">
        {image ? <ImagePreview image={image} name={t('{name}结算.png', { name: data.playName || t('说书人') })} title={t('结算图')} shareTitle={t('结算')} onClose={() => setImage(null)} /> : null}
      </Sheet>
    </>
  )
}
