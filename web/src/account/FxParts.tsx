// 装扮里不是衣服的几样怎么给人看：小图（装扮页、卡池、结算页的新解锁）和装扮页上面的大图。衣服类的小图照旧用 LookFigure
import { GiftIcon } from '../ui/GiftArt'
import { GIFT_CSS } from '../ui/giftCss'
import { GIFTS, type GiftKind } from '../net/protocol'
import { TALL } from './crowd'
import { DeathFigure } from './DeathScene'
import { type AnyPart, DEFAULT_LOOK, encodeLook, type Look, LOOK_ITEMS, type LookSlot } from './look'
import { GiftTarget } from './GiftTarget'
import { EffectBack, EffectFront, Entrance } from './lookEffects'
import { LookFigure, LookScene } from './LookFigure'
import { MoveFigure } from './MoveFigure'
import { Accused, CALM, Strike, StrikeIcon } from './NominateFx'

const DUSK = 'linear-gradient(#4b3a52, #8d5355)'
const isGift = (id: string): id is GiftKind => (GIFTS as readonly string[]).includes(id)

/** 一样东西的小图，方的。look 是穿着的样子，要看的那样已经换上 */
export function PartThumb({ part, id, look, size, radius, bare }: { part: AnyPart; id: string; look: Look; size: number; radius: number; /** 道具不要自己的底色 */ bare?: boolean }) {
  if (part in LOOK_ITEMS) return <LookFigure code={encodeLook({ ...look, [part]: id })} slot={part as LookSlot} size={size} radius={radius} />
  if (part === 'frame') return <span style={{ display: 'grid', placeItems: 'center', width: size, height: size }}><LookFigure code={encodeLook({ ...look, frame: id })} size={size * 0.68} crop="round" /></span>
  const gift = part === 'gift', s = Math.floor(size * 0.6), code = encodeLook(look)
  return (
    <span aria-hidden style={{ position: 'relative', display: 'grid', placeItems: 'center', width: size, height: size, borderRadius: radius, overflow: 'hidden', background: gift ? (bare ? 'none' : 'var(--panel2)') : DUSK, flexShrink: 0 }}>
      {gift ? (isGift(id) ? <GiftIcon what={id} size={size * (bare ? 0.5 : 0.62)} /> : null) : part === 'move' ? <MoveFigure code={code} move={id} size={s} /> : part === 'accuse' ? <StrikeIcon id={id} size={size * 0.84} />
        : part === 'accused' ? <span className="nm-still" style={{ marginTop: size * 0.12 }}><Accused id={id} size={Math.floor(size * 0.5)}><LookFigure bare code={code} size={Math.floor(size * 0.5)} radius={0} /></Accused></span> : (
        <span className={part === 'death' ? `ef-still gx-${id}` : 'ef-still ef-late'} style={{ position: 'relative', display: 'block', width: s, height: s * TALL }}>
          <EffectBack id={id} size={s} />
          <span className={part === 'death' ? 'gx-body' : undefined} style={{ position: 'relative', display: 'block', ...(part === 'death' ? { filter: 'grayscale(1) brightness(1.22)', opacity: 0.9 } : {}) }}><LookFigure bare code={code} size={s} radius={0} /></span>
          <EffectFront id={id} size={s} />
        </span>
      )}
    </span>
  )
}

/** 装扮页上面的大图：在自己的背景前演一遍。换一样、再点一次那一样就重演（外面换 key） */
export function PartStage({ part, id, look, width }: { part: 'move' | 'death' | 'enter' | 'accuse' | 'accused' | 'gift'; id: string; look: Look; width: number }) {
  const code = encodeLook(look), h = width * TALL, small = Math.floor(width * 0.6), man = Math.floor(width * 0.86), duo = Math.floor(width * 0.46)
  return (
    <span style={{ position: 'relative', display: 'block', width, height: h, borderRadius: 18, overflow: 'hidden' }}>
      <span style={{ position: 'absolute', inset: 0 }}><LookScene code={code} part="bg" /></span>
      {part === 'death' ? (
        <span className="dt dt-executed" style={{ position: 'absolute', inset: '0 0 10px', justifyContent: 'flex-end', '--d': '.3s', '--s': 1 } as React.CSSProperties}>
          <DeathFigure p={{ seat: 0, name: '', avatar: code, cause: 'executed', text: '', fx: id }} size={small} height={h - 10} />
        </span>
      ) : part === 'accuse' ? (
        // 自己站左边出手，右边是个灰色的人
        <span style={{ position: 'absolute', left: 0, right: 0, bottom: h * 0.14, display: 'flex', justifyContent: 'space-between', '--n': '.45s' } as React.CSSProperties}>
          <MoveFigure code={encodeLook({ ...look, hand: 'none' })} move="point" size={duo} />
          <Accused id="spotless" size={duo} hit={950}><span style={{ display: 'block', transform: 'scaleX(-1)', filter: 'grayscale(1) brightness(.55)' }}><LookFigure bare code={encodeLook(DEFAULT_LOOK)} size={duo} radius={0} /></span></Accused>
          <Strike id={id} size={duo} left={duo * 0.78} width={width - duo * 1.3} />
        </span>
      ) : part === 'accused' ? (
        <span style={{ position: 'absolute', left: (width - small) / 2, bottom: h * 0.09 }}><Accused id={id} size={small} hit={450}><MoveFigure code={code} move={CALM.has(id) ? 'vow' : 'gasp'} size={small} /></Accused></span>
      ) : (
        <span style={{ position: 'absolute', left: (width - man) / 2, bottom: 0 }}>
          {part === 'move' ? <MoveFigure code={code} move={id} size={man} /> : part === 'enter' ? <Entrance id={id} size={man}><LookFigure bare code={code} size={man} radius={0} /></Entrance>
            : isGift(id) ? <><style>{GIFT_CSS}</style><GiftTarget avatar={code} what={id} size={man} n={9} ms={620} /></> : null}
        </span>
      )}
    </span>
  )
}
