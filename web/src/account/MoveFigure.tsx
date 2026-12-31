// 会做动作的小人；点宠物，它自己动一下、叫一声。只在自己手机上动，不发给别人
import { useId, useMemo, useState, type CSSProperties } from 'react'
import { t } from '../i18n'
import { rounded } from '../ui/kit'
import { TALL } from './crowd'
import { decodeLook } from './look'
import { MOVES, moveSvg, PET_SOUNDS } from './lookMoves'
import './lookFx.css'
import './lookMoves.css'

const PLAYS = ['pt-hop', 'pt-roll', 'pt-shake']
/** move 是动作的编号，不给就是他自己选的。live：身上的特效也动；pets：能点宠物 */
export function MoveFigure({ code, move, size, live, pets }: { code: string; move?: string; size: number; live?: boolean; pets?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [n, setN] = useState(0)
  const look = useMemo(() => decodeLook(code), [code]), id = move ?? look?.move ?? 'none'
  const html = useMemo(() => moveSvg(code, id, uid), [code, id, uid])
  if (!look) return null
  const pet = look.pet !== 'none', play = n ? PLAYS[n % 3] : ''
  return (
    <span style={{ position: 'relative', display: 'block', width: size, height: size * TALL, flexShrink: 0 }}>
      <svg key={n} className={`mv mv-${id} ${look.style === 'p' ? 'mv-px' : ''} ${live ? 'fx-on' : ''} ${play}`} width={size} height={size * TALL} viewBox="0 -26 200 286" aria-hidden
        style={{ display: 'block', overflow: 'visible', '--s': `${(MOVES[id] ?? MOVES.none).s}s` } as CSSProperties} dangerouslySetInnerHTML={{ __html: html }} />
      {pets && pet ? <button aria-label={t('宠物')} onClick={(e) => { e.stopPropagation(); setN(n + 1) }} style={{ position: 'absolute', left: '4%', bottom: '2%', width: '36%', height: '30%', padding: 0, background: 'none', pointerEvents: 'auto' }} /> : null}
      {n && pet ? <span key={`s${n}`} className="pt-say" style={{ left: '24%', top: '46%', zIndex: 1, ...rounded(Math.max(12, size * 0.075), 900), background: '#fff', color: '#1d1a22', borderRadius: 99, padding: '2px 9px', whiteSpace: 'nowrap', boxShadow: '0 2px 8px rgba(0,0,0,.25)', pointerEvents: 'none' }}>{PET_SOUNDS[look.pet]?.() ?? '♥'}</span> : null}
    </span>
  )
}
