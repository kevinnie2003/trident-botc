// 被扔了道具的人，画得大：对局里砸到自己（ui/GiftLayer.tsx）、装扮页点一样道具看效果
import type { CSSProperties } from 'react'
import { GiftIcon, GiftSplat } from '../ui/GiftArt'
import { SPELLS } from '../net/gifts'
import { type GiftKind, INVITES } from '../net/protocol'
import { TALL } from './crowd'
import { Ducks, Fireworks, PairScene, Spelled } from './GiftScenes'
import { decodeLook, encodeLook } from './look'
import { Person } from './LookCrowd'

/** 鸡蛋、番茄砸在身上，花拿在手里，药水砸中就变样子。n 用来让每次砸的地方不一样；ms 飞过来要多久 */
export function GiftTarget({ avatar, what, size, n, ms }: { avatar: string; what: GiftKind; size: number; n: number; ms: number }) {
  const look = decodeLook(avatar)
  if (!look) return null
  const h = size * TALL
  // 装扮页里看的：两个人的，另一个是灰的
  if (INVITES.includes(what)) return <div style={{ width: size, height: h, display: 'flex', justifyContent: 'center', alignItems: 'flex-end' }}><PairScene what={what} a={{ avatar }} b={{}} size={size * 0.56} /></div>
  if (what === 'fireworks') return <div style={{ position: 'relative', width: size, height: h }}><Person avatar={avatar} size={size} live /><Fireworks w={size} h={h} n={6} k={1.5} /></div>
  if (what === 'ducks') return <div style={{ position: 'relative', width: size, height: h }}><Person avatar={avatar} size={size} live /><Ducks w={size} y={h * 0.98} size={size * 0.27} /></div>
  const flower = what === 'flower', spell = SPELLS.includes(what), code = flower ? encodeLook({ ...look, hand: 'none' }) : avatar
  // 手在画面的 (150, 170)；脸和胸口在 (100, 90) 到 (100, 180)
  // 水桶、咖啡杯扣在头上，王冠戴在头顶
  const at = flower ? { x: 0.75, y: 0.66 } : spell ? { x: 0.5, y: 0.55 } : what === 'bucket' ? { x: 0.5, y: 0.35 } : what === 'crown' ? { x: 0.5, y: 0.2 } : what === 'cappuccino' ? { x: 0.5, y: 0.27 } : { x: 0.36 + (n % 29) / 100, y: 0.36 + (n % 23) / 100 }
  const s = size * (flower ? 0.46 : spell ? 0.95 : what === 'meteor' ? 0.66 : 0.62), icon = Math.max(30, size * (what === 'meteor' ? 0.5 : 0.34)), side = n % 2 ? 1 : -1
  const place = (k: number): CSSProperties => ({ position: 'absolute', left: size * at.x - k / 2, top: h * at.y - k / 2, width: k, height: k })
  // 陨石从天上掉下来，别的从下面扔上来
  const fly = what === 'meteor' ? { '--dx': `${size * 0.9}px`, '--dy': `${-h * 0.9}px` } : { '--dx': `${side * size * 1.3}px`, '--dy': `${size * 1.1}px` }
  const back = what === 'ball' ? { '--dx': `${-side * size * 1.2}px`, '--dy': `${-size * 0.6}px` } : { '--dx': `${side * size * 1.3}px`, '--dy': `${size * 0.8}px` }
  const gone = what === 'ball' || what === 'boomerang'
  return (
    <div style={{ position: 'relative', width: size, height: h }}>
      {spell ? <>
        <div style={{ position: 'absolute', inset: 0, animation: `gift-hide 1ms ${ms}ms forwards` }}><Person avatar={code} size={size} live /></div>
        <div style={{ position: 'absolute', inset: 0, animation: `gift-stick .3s ${ms}ms ease-out both` }}><Spelled spell={what} avatar={code} size={size} /></div>
      </> : <Person avatar={code} size={size} live />}
      <div style={{ ...place(flower ? s : icon), ...fly, animation: `${what === 'meteor' ? 'gift-drop' : 'gift-fly'} ${ms}ms cubic-bezier(.3,.1,.6,1) both${flower ? '' : `, gift-hide 1ms ${ms}ms forwards`}` } as CSSProperties}><GiftIcon what={what} size={flower ? s : icon} /></div>
      {flower ? null : <div style={{ ...place(s), opacity: 0, animation: gone || spell ? `gift-puff ${spell ? 900 : 700}ms ${ms - 40}ms ease-out both` : `gift-stick .22s ${ms - 40}ms ease-out both` }}><GiftSplat what={what} size={s} /></div>}
      {/* 弹力球弹走，回旋镖飞回去 */}
      {gone ? <div style={{ ...place(icon), ...back, opacity: 0, animation: `gift-hop 560ms ${ms}ms linear reverse` } as CSSProperties}><div style={{ animation: 'gift-spin 560ms linear infinite' }}><GiftIcon what={what} size={icon} /></div></div> : null}
    </div>
  )
}
