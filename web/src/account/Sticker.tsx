// 装扮表情包：用发的人自己的小人画，做一个动作、换一个表情、配几个字。没装扮的画默认的小人
import { useMemo, type CSSProperties } from 'react'
import { STICKERS } from '../net/stickers'
import { rounded } from '../ui/kit'
import { dressed, TALL } from './crowd'
import { decodeLook, DEFAULT_LOOK, encodeLook } from './look'
import { MoveFigure } from './MoveFigure'
import './townStage.css'

type Mark = 'halo' | 'doubt' | 'alarm'
/** 每张做什么动作，编号和字在 net/stickers.ts */
const POSE: Record<string, { move: string; mark?: Mark; dead?: boolean }> = {
  good: { move: 'vow', mark: 'halo' }, trust: { move: 'heart' }, doubt: { move: 'eye', mark: 'doubt' }, vote: { move: 'raise' }, laugh: { move: 'cheer' }, cry: { move: 'cry' },
  rage: { move: 'rage' }, gasp: { move: 'gasp', mark: 'alarm' }, thanks: { move: 'bow' }, hi: { move: 'wave' }, doze: { move: 'doze' }, dead: { move: 'float', dead: true },
}
const BY_ID = new Map(STICKERS.map((s) => [s.id, { ...s, ...POSE[s.id] }]))

const mark = (k: Mark) => k === 'halo' ? <g className="sticker-mark"><ellipse cx="100" cy="0" rx="36" ry="10" fill="none" stroke="#e0a11b" strokeWidth="9" /><ellipse cx="100" cy="-1" rx="36" ry="10" fill="none" stroke="#ffe28a" strokeWidth="4" /></g>
  : [0, 1].map((i) => <g key={i} className="sticker-mark" style={{ '--i': i } as CSSProperties}><text x={i ? 172 : 150} y={i ? 58 : 30} fontSize={i ? 40 : 52} fontWeight="900" fill={k === 'doubt' ? '#4a6cc4' : '#e2503c'} stroke="#fff" strokeWidth="8" strokeLinejoin="round" paintOrder="stroke" textAnchor="middle">{k === 'doubt' ? '?' : '!'}</text></g>)

/** 一张表情。只露上半身，不画背上、手里的东西和宠物，脸看得清；字压在下面。still：不动 */
export function Sticker({ avatar, id, size, still }: { avatar?: string; id: string; size: number; still?: boolean }) {
  const s = BY_ID.get(id)
  const code = useMemo(() => encodeLook({ ...((dressed(avatar) && decodeLook(avatar)) || DEFAULT_LOOK), back: 'none', hand: 'none', pet: 'none' }), [avatar])
  if (!s) return null
  const man = size * 0.96, cut = size * 0.95
  return (
    <div role="img" aria-label={s.text()} className={still ? 'sticker-still' : undefined} style={{ position: 'relative', width: size, height: size * 1.04, flexShrink: 0 }}>
      <div className="sticker-man" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: cut, overflow: 'hidden', opacity: s.dead ? 0.85 : 1 }}>
        <div style={{ position: 'absolute', left: (size - man) / 2, top: size * 0.06, filter: s.dead ? 'grayscale(1) brightness(1.15)' : undefined }}>
          <MoveFigure code={code} move={s.move} size={man} />
          {s.mark ? <svg viewBox="0 -26 200 286" width={man} height={man * TALL} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }} aria-hidden>{mark(s.mark)}</svg> : null}
        </div>
      </div>
      <span className="sticker-say" style={rounded(Math.max(13, size * 0.16), 900)}>{s.text()}</span>
    </div>
  )
}

/** 挑一张发出去 */
export function StickerGrid({ avatar, onPick }: { avatar?: string; onPick: (id: string) => void }) {
  return (
    <div className="scroll-hidden" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px 4px', maxHeight: 270, overflowY: 'auto', justifyItems: 'center', padding: '4px 0' }}>
      {STICKERS.map((s) => <button key={s.id} onClick={() => onPick(s.id)} style={{ padding: 0, background: 'none' }}><Sticker avatar={avatar} id={s.id} size={74} still /></button>)}
    </div>
  )
}
