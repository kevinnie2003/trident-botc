// 试玩局的 AI 复盘：点了才生成，提示词和联机时一样，用看页面的人的 Claude 额度
import { useEffect, useState } from 'react'
import { AIBusy, AIButton, aiCard, AIErrorText } from '../../ai/common'
import { rounded } from '../../ui/kit'
import { makeRecap, stopRecap, useTrial } from './game'

export function TrialRecap() {
  const { recap } = useTrial()
  const [, tick] = useState(0)
  useEffect(() => { if (!recap.since) return; const timer = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(timer) }, [recap.since])
  return (
    <div style={{ ...aiCard, padding: 14, display: 'flex', flexDirection: 'column', gap: 12, flexShrink: 0 }}>
      {recap.since ? <AIBusy since={recap.since} text="正在生成复盘…" onStop={stopRecap} note="可先查看时间线，生成完成后自动展示。" /> : <>
        <div style={{ ...rounded(15), lineHeight: 1.5 }}>尚未生成 AI 复盘，生成约需一两分钟。</div>
        <AIErrorText text={recap.error} />
        <div style={{ display: 'flex' }}><AIButton filled text="生成 AI 复盘" onClick={() => void makeRecap()} /></div>
      </>}
    </div>
  )
}
