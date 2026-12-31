// 抽卡的整屏动画：布袋停在那里，点一下才开始抽，不写提示文字（用户定的）；晃几下抽出角色标记，翻开是装扮。
// 传说的先响钟、放光，再整套亮相。抽的过程中再点一下直接看结果
import { useEffect, useMemo, useState } from 'react'
import './draw.css'
import { rounded } from '../ui/kit'
import { t } from '../i18n'
import { type AnyPart, encodeLook, type Look } from './look'
import { PartThumb } from './FxParts'
import { LookFigure } from './LookFigure'
import type { FxSet } from './lookFxArt'
import { FRAMES } from './lookPoolArt'
import { RARITY_COLOR, RARITY_NAME, type Rarity } from './lookRarity'

export interface DrawPrize { name: string; rarity: Rarity; /** 换上它的样子 */ wear: Partial<Look>; /** 单件的是哪个部位的哪一件；整套没有 */ slot?: AnyPart; id?: string; set?: FxSet; /** 已经有了，换成几片碎片 */ shards?: number }
type Step = 'idle' | 'bag' | 'fly' | 'cards' | 'grand' | 'done'

const Rays = ({ color }: { color: string }) => (
  <svg className="dw-rays" viewBox="-100 -100 200 200" aria-hidden>
    {Array.from({ length: 18 }, (_, i) => <path key={i} d={i % 2 ? 'M-5 0L-13 -100H13L5 0Z' : 'M-2 0L-5 -100H5L2 0Z'} fill={color} opacity={i % 2 ? 0.28 : 0.5} transform={`rotate(${i * 20})`} />)}
  </svg>
)
/** 布袋：抽绳收口，正面一个钟楼 */
export const Bag = ({ glow, id = 'dw' }: { glow: string; id?: string }) => (
  <svg viewBox="0 0 200 220" className="dw-bagart" aria-hidden style={{ display: 'block', width: '100%' }}>
    <defs><radialGradient id={`${id}-bag`} cx=".38" cy=".35" r=".8"><stop offset="0" stopColor="#7a3344" /><stop offset=".6" stopColor="#4c1a2a" /><stop offset="1" stopColor="#260b15" /></radialGradient></defs>
    <ellipse cx="100" cy="206" rx="76" ry="10" fill="#000" opacity=".45" />
    <path d="M62 60C10 92 2 206 40 206H160C198 206 190 92 138 60Z" fill={`url(#${id}-bag)`} />
    <path d="M66 62C48 42 46 24 54 14c8 10 14 4 20 0 6 8 14 6 20-2 8 8 14 8 22 0 6 6 14 8 20 2 8 12 14 28-2 48Z" fill="#5c2233" />
    <ellipse className="dw-mouth" cx="100" cy="20" rx="40" ry="9" fill={glow} />
    <path d="M60 62q40 14 80 0" fill="none" stroke="#e9c36a" strokeWidth="6" strokeLinecap="round" /><path d="M128 66q22 10 16 40M134 64q30 4 30 30" fill="none" stroke="#e9c36a" strokeWidth="4" strokeLinecap="round" /><circle cx="144" cy="109" r="6" fill="#e9c36a" /><circle cx="164" cy="98" r="6" fill="#e9c36a" />
    <path d="M100 92l12 26v52H88v-52Z" fill="#e9c36a" /><circle cx="100" cy="132" r="8" fill="#4c1a2a" /><path d="M100 132v-5M100 132l4 2" stroke="#e9c36a" strokeWidth="2" strokeLinecap="round" /><path d="M82 170h36v6H82Z" fill="#e9c36a" />
    <path d="M36 110q-14 40 0 78M58 88q-14 22-18 50" fill="none" stroke="#8f4356" strokeWidth="4" strokeLinecap="round" opacity=".6" />
  </svg>
)
/** 标记的背面 */
const TokenBack = () => (
  <svg viewBox="0 0 100 100" aria-hidden style={{ display: 'block', width: '100%', height: '100%' }}>
    <circle cx="50" cy="50" r="49" fill="#d9c7a2" /><circle cx="50" cy="50" r="44" fill="#ece0c4" /><circle cx="50" cy="50" r="40" fill="none" stroke="#8c7650" strokeWidth="1.6" strokeDasharray="3 4" />
    <path d="M50 20l9 20v34H41V40Z" fill="#6b5535" /><circle cx="50" cy="48" r="6" fill="#ece0c4" /><path d="M34 74h32v5H34Z" fill="#6b5535" />
  </svg>
)

/** started：点“再抽一次”过来的，不用再点一下布袋 */
export function DrawStage({ prizes, base, started = false, onClose, onAgain }: { prizes: DrawPrize[]; base: Look; started?: boolean; onClose: () => void; onAgain?: () => void }) {
  const best = Math.max(...prizes.map((p) => p.rarity)) as Rarity, grand = useMemo(() => prizes.filter((p) => p.set), [prizes])
  const [step, setStep] = useState<Step>(started ? 'bag' : 'idle')
  const [open, setOpen] = useState(0)
  const [showing, setShowing] = useState(0)
  const one = prizes.length === 1
  useEffect(() => {
    const wait = step === 'bag' ? (best === 3 ? 2100 : 1000) : step === 'fly' ? 700 : step === 'cards' ? (open < prizes.length ? (prizes[open].rarity >= 2 ? 620 : 210) : 700) : 0
    if (!wait) return
    const id = setTimeout(() => {
      if (step === 'bag') setStep('fly')
      else if (step === 'fly') setStep('cards')
      else if (open < prizes.length) setOpen(open + 1)
      else setStep(grand.length ? 'grand' : 'done')
    }, wait)
    return () => clearTimeout(id)
  }, [step, open, best, prizes, grand.length])
  const tap = () => {
    if (step === 'done') return
    if (step === 'idle') { setStep('bag'); return }
    if (step === 'grand') { if (showing + 1 < grand.length) setShowing(showing + 1); else setStep('done'); return }
    setOpen(prizes.length); setStep(grand.length ? 'grand' : 'done')
  }
  // 还没开始抽时不能从颜色看出抽到什么
  const idle = step === 'idle', color = idle ? '#e9c36a' : RARITY_COLOR[best], star = grand[showing]
  const look = (p: DrawPrize) => encodeLook({ ...base, ...p.wear })
  return (
    <div className="dw" role="dialog" aria-label={t('抽卡')} onClick={tap} style={{ '--c': color } as React.CSSProperties}>
      {idle || step === 'bag' || step === 'fly' ? (
        <div className={`dw-bag dw-${step} dw-r${idle ? 0 : best}`}>
          {!idle && best >= 2 ? <Rays color={color} /> : null}
          {!idle && best === 3 ? <><i className="dw-wave" /><i className="dw-wave" style={{ animationDelay: '.65s' }} /><i className="dw-wave" style={{ animationDelay: '1.3s' }} /></> : null}
          <Bag glow={color} />
          {step === 'fly' ? <i className="dw-flash" /> : null}
        </div>
      ) : null}
      {step === 'cards' || step === 'done' ? (
        <div className={one ? 'dw-one' : 'dw-ten'}>
          {prizes.map((p, i) => {
            const up = i < open || step === 'done'
            return (
              <div key={i} className={`dw-cell${up ? ' dw-up' : ''}${p.set ? ' dw-set' : ''}`} style={{ '--c': RARITY_COLOR[p.rarity], '--i': i } as React.CSSProperties}>
                <div className="dw-token">
                  {up && p.rarity >= 2 ? <Rays color={RARITY_COLOR[p.rarity]} /> : null}
                  <div className="dw-flip"><div className="dw-face"><TokenBack /></div>
                    <div className="dw-face dw-front">{p.slot && p.id ? <PartThumb part={p.slot} id={p.id} look={{ ...base, ...p.wear }} size={one ? 190 : 84} radius={999} /> : <LookFigure code={look(p)} size={one ? 190 : 73} crop="head" radius={999} />}</div></div>
                  {up && p.set ? <svg className="dw-frame fx-on" viewBox="-60 -60 120 120" aria-hidden dangerouslySetInnerHTML={{ __html: FRAMES[p.set].replaceAll('$', `dw${i}`) }} /> : null}
                </div>
                <div className="dw-name" style={rounded(one ? 22 : 12.5, 900)}>{p.name}</div>
                <div className="dw-rare" style={rounded(one ? 14 : 11, 900)}>{p.shards ? t('碎片 +{n}', { n: p.shards }) : RARITY_NAME[p.rarity]()}</div>
              </div>
            )
          })}
        </div>
      ) : null}
      {step === 'grand' && star ? (
        <div key={showing} className="dw-grand" style={{ '--c': RARITY_COLOR[3] } as React.CSSProperties}>
          <i className="dw-flash" /><Rays color="#ffd46a" />
          <div className="dw-hero"><LookFigure live code={look(star)} size={248} radius={22} /></div>
          <div className="dw-title" style={rounded(30, 900)}>{star.name}</div>
          <div className="dw-sub" style={rounded(15, 900)}>{t('传说套装')}</div>
        </div>
      ) : null}
      {step === 'done' ? (
        <div className="dw-foot" onClick={(e) => e.stopPropagation()}>
          <button data-close onClick={onClose} style={{ ...rounded(16, 900), background: 'rgba(255,255,255,.16)', color: '#fff' }}>{t('完成')}</button>
          {onAgain ? <button onClick={onAgain} style={{ ...rounded(16, 900), background: '#fff', color: '#111' }}>{one ? t('再抽一次') : t('再抽十次')}</button> : null}
        </div>
      ) : null}
    </div>
  )
}
