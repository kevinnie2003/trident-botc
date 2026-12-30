// 试玩局的页面：开始页、对局、出错重试
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import type { RolePlan, Script } from '../types'
import { viewOf } from '../view'
import { PlayTable } from '../ui/PlayTable'
import { rounded } from '../../ui/kit'
import { bigButton, headerButton, page } from '../../player/styles'
import { CachedImage } from '../../ui/CachedImage'
import { SFIcon } from '../../ui/SFIcon'
import { roleOf } from '../table'
import { getSample, retryAll, usage, useTrouble } from './claude'
import { finalOf } from '../record'
import { act, endTrial, speakUp, startTrial, talkMore, talkOf, useTrial } from './game'
import { TrialRecap } from './Recap'
import { ME, NAMES } from './players'
import { syncRoom } from './room'
import { AlertHost } from '../../ui/Alert'

const faint: React.CSSProperties = { ...rounded(15, 700), color: 'var(--muted)', lineHeight: 1.5 }

function Trouble() {
  const { text } = useTrouble()
  if (!text) return null
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 14, background: 'var(--ink)', color: 'var(--paper)', flexShrink: 0 }}>
      <span style={{ ...rounded(15, 800), flex: 1, lineHeight: 1.35 }}>{text}</span>
      <button onClick={retryAll} style={{ ...rounded(15, 900), padding: '6px 14px', borderRadius: 10, background: 'var(--paper)', color: 'var(--ink)', flexShrink: 0 }}>重试</button>
    </div>
  )
}

export function App({ script, plans }: { script: Script; plans: RolePlan[] }) {
  const { id, game, lines, end, dealing, talking, thinking, version } = useTrial()
  // 结束后只有更正、复盘会改它
  const final = useMemo(() => { const f = game && finalOf(game, id, NAMES, talkOf(game, lines)); return f && { ...f, recap: end.recap } }, [id, game, game?.over, game?.log.length, end.recap]) // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { if (game) syncRoom(id, viewOf(game, ME), script, final) }, [id, game, script, version, final])
  const [leaving, setLeaving] = useState(false)
  const [can, setCan] = useState<boolean | null>(null)
  useEffect(() => { void getSample().then((f) => setCan(!!f)) }, [])

  if (!game) {
    const show = ['占卜师', '共情者', '猎手', '圣徒', '投毒者', '小恶魔']
    return (
      <div style={{ ...page, gap: 16 }}>
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 6 }}>{show.map((r) => <CachedImage key={r} url={roleOf(script, r)?.imageURL ?? ''} size={48} disc />)}</div>
          <div style={{ textAlign: 'center' }}>
            <div style={rounded(30, 900)}>AI 说书试玩</div>
            <div style={{ ...rounded(17, 800), marginTop: 6 }}>暗流涌动 · 7 人</div>
          </div>
          <div style={{ ...faint, textAlign: 'center' }}>
            你坐 1号，其余 6 名玩家由 AI 扮演。<br />试玩时打字发言，正式对局由玩家当面交流。<br />使用你的 Claude 额度，不需要 API Key。
          </div>
        </div>
        <Trouble />
        {dealing ? <div style={{ ...faint, textAlign: 'center' }}>{dealing}，约需一两分钟</div> : null}
        {can === false ? <div style={{ ...faint, textAlign: 'center' }}>请在 claude.ai 中打开此页面</div> : null}
        <button style={bigButton(true, !!dealing || can === false)} disabled={!!dealing || can === false} onClick={() => void startTrial(script, plans)}>{dealing ? '请稍候…' : '开始'}</button>
      </div>
    )
  }
  const minutes = Math.round(usage.ms / 60000)
  return (
    <>
      <PlayTable
        key={id} id={id} view={viewOf(game, ME)} script={script} plans={plans} names={NAMES} me={ME} send={act}
        talk={(window as unknown as { live?: boolean }).live ? undefined : { lines, say: speakUp, typing: talking, more: talkMore }}
        corner={<button aria-label="退出" style={{ ...headerButton, width: 42, height: 42 }} onClick={() => setLeaving(true)}><SFIcon name="xmark" size={18} weight="bold" /></button>}
        notice={() => <><Trouble />{thinking ? <div style={{ ...faint, textAlign: 'center', flexShrink: 0 }}>{thinking}…</div> : null}</>}
        end={{ trial: true, maker: <TrialRecap />, foot: <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 8, flexShrink: 0 }}>
          <div style={{ ...faint, textAlign: 'center' }}>本局共调用 Claude {usage.calls} 次，累计等待约 {minutes} 分钟</div>
          <button style={bigButton()} onClick={endTrial}>再来一局</button>
        </div> }}
      />
      <AlertHost />
      {leaving ? (
        <div style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'color-mix(in srgb, #000 45%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }} onClick={() => setLeaving(false)}>
          <div className="st-raised" style={{ background: 'var(--paper)', borderRadius: 22, padding: 20, width: '100%', maxWidth: 340, display: 'flex', flexDirection: 'column', gap: 12 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ ...rounded(19, 900), textAlign: 'center' }}>退出并结束这一局？</div>
            <button style={bigButton()} onClick={() => { setLeaving(false); endTrial() }}>退出</button>
            <button style={bigButton(false)} onClick={() => setLeaving(false)}>取消</button>
          </div>
        </div>
      ) : null}
    </>
  )
}
