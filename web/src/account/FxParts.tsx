// 装扮里不是衣服的几样怎么给人看：小图（装扮页、卡池、结算页的新解锁）和装扮页上面的大图。衣服类的小图照旧用 LookFigure
import { t } from '../i18n'
import { rounded } from '../ui/kit'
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
import { Bed } from './Bed'
import { MvpArt } from './MvpArt'
import { PlateFrame, plateStyle } from './Plate'
import { crowdTag } from './LookCrowd'
import '../online/chatSkin.css'
import { Raised, RaiseIcon } from './RaiseFx'

const DUSK = 'linear-gradient(#4b3a52, #8d5355)'
const isGift = (id: string): id is GiftKind => (GIFTS as readonly string[]).includes(id)

/** 名牌的样子；k 是放大几倍 */
const PlateSample = ({ id, k }: { id: string; k: number }) => (
  <PlateFrame id={id} k={k}><span style={{ ...crowdTag, ...rounded(12 * k, 800), lineHeight: `${18 * k}px`, padding: `0 ${9 * k}px`, ...plateStyle(id) }}>{t('5 昵称')}</span></PlateFrame>
)
/** 气泡的样子 */
const BubbleSample = ({ id, text, size }: { id: string; text: string; size: number }) => (
  <span className={`cb cb-${id}`} style={{ ...rounded(size, 700), display: 'block', lineHeight: 1.35, padding: '8px 12px', borderRadius: 14, whiteSpace: 'nowrap', ...(id === 'none' ? { background: 'var(--ink)', color: 'var(--paper)' } : null) }}>{text}</span>
)
/** 一样东西的小图，方的。look 是穿着的样子，要看的那样已经换上 */
export function PartThumb({ part, id, look, size, radius, bare }: { part: AnyPart; id: string; look: Look; size: number; radius: number; /** 道具不要自己的底色 */ bare?: boolean }) {
  if (part in LOOK_ITEMS) return <LookFigure code={encodeLook({ ...look, [part]: id })} slot={part as LookSlot} size={size} radius={radius} />
  if (part === 'frame') return <span style={{ display: 'grid', placeItems: 'center', width: size, height: size }}><LookFigure code={encodeLook({ ...look, frame: id })} size={size * 0.68} crop="round" /></span>
  const gift = part === 'gift', s = Math.floor(size * 0.6), code = encodeLook(look)
  return (
    <span aria-hidden style={{ position: 'relative', display: 'grid', placeItems: 'center', width: size, height: size, borderRadius: radius, overflow: 'hidden', background: gift ? (bare ? 'none' : 'var(--panel2)') : DUSK, flexShrink: 0 }}>
      {gift ? (isGift(id) ? <GiftIcon what={id} size={size * (bare ? 0.5 : 0.62)} /> : null) : part === 'move' ? <MoveFigure code={code} move={id} size={s} /> : part === 'accuse' ? <StrikeIcon id={id} size={size * 0.84} /> : part === 'raise' ? <RaiseIcon id={id} size={size * 0.84} /> : part === 'sleep' ? <span className="bed-still"><Bed look={look} id={id} size={size * 0.88} /></span>
        : part === 'plate' ? <PlateSample id={id} k={size / 76} />
        : part === 'bubble' ? <span style={{ scale: `${size / 92}` }}><BubbleSample id={id} size={15} text={t('你好##装扮')} /></span>
        : part === 'mvp' ? <span className="ma-still" style={{ position: 'absolute', inset: 0 }}>{id === 'none' ? <LookScene code={encodeLook({ ...look, bg: 'stage' })} part="bg" /> : <MvpArt id={id} uid={`t${id}`} w={size} h={size} floor={size * 0.86} />}<span style={{ position: 'absolute', left: size * 0.27, bottom: size * 0.06 }}><LookFigure bare code={code} size={Math.floor(size * 0.46)} radius={0} /></span></span>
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
export function PartStage({ part, id, look, width }: { part: 'move' | 'death' | 'enter' | 'accuse' | 'accused' | 'raise' | 'sleep' | 'plate' | 'bubble' | 'mvp' | 'gift'; id: string; look: Look; width: number }) {
  const code = encodeLook(look), h = width * TALL, small = Math.floor(width * 0.6), man = Math.floor(width * 0.86), duo = Math.floor(width * 0.46)
  return (
    <span style={{ position: 'relative', display: 'block', width, height: h, borderRadius: 18, overflow: 'hidden' }}>
      <span style={{ position: 'absolute', inset: 0 }}><LookScene code={code} part="bg" /></span>
      {part === 'mvp' ? (
        <>
          {id === 'none' ? <span style={{ position: 'absolute', inset: 0 }}><LookScene code={encodeLook({ ...look, bg: 'stage' })} part="bg" /></span> : <MvpArt id={id} uid="stage" w={width} h={h} floor={h * 0.88} />}
          <span style={{ position: 'absolute', left: width * 0.17, bottom: h * 0.085 }}><MoveFigure code={code} move={look.move} size={width * 0.66} /></span>
          <MvpArt id={id} uid="front" w={width} h={h} floor={h * 0.88} front />
        </>
      ) : part === 'plate' ? (
        <span style={{ position: 'absolute', inset: '0 0 26px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end' }}><LookFigure bare code={code} size={Math.floor(width * 0.7)} radius={0} /><span style={{ marginTop: -8, position: 'relative' }}><PlateSample id={id} k={width / 110} /></span></span>
      ) : part === 'bubble' ? (
        <>
          <span style={{ position: 'absolute', left: (width - small) / 2, bottom: h * 0.02 }}><LookFigure bare code={code} size={small} radius={0} /></span>
          <span style={{ position: 'absolute', left: 0, right: 0, top: h * 0.08, display: 'flex', justifyContent: 'center' }}><span style={{ scale: `${width / 190}` }}><BubbleSample id={id} size={19} text={t('我是好人##装扮')} /></span></span>
        </>
      ) : part === 'death' ? (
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
      ) : part === 'sleep' ? (
        <span style={{ position: 'absolute', left: width * 0.07, bottom: h * 0.08 }}><Bed look={look} id={id} size={width * 0.86} /></span>
      ) : part === 'raise' ? (
        <span style={{ position: 'absolute', left: (width - small) / 2 + width * 0.05, bottom: h * 0.07 }}><Raised id={id} size={small} pixel={look.style === 'p'} front={look.back !== 'none'}><MoveFigure code={code} move="raise" size={small} /></Raised></span>
      ) : (
        <span style={{ position: 'absolute', left: (width - man) / 2, bottom: 0 }}>
          {part === 'move' ? <MoveFigure code={code} move={id} size={man} /> : part === 'enter' ? <Entrance id={id} size={man}><LookFigure bare code={code} size={man} radius={0} /></Entrance>
            : isGift(id) ? <><style>{GIFT_CSS}</style><GiftTarget avatar={code} what={id} size={man} n={9} ms={620} /></> : null}
        </span>
      )}
    </span>
  )
}
