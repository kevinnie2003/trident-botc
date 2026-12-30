// 装扮的小人：全身和头像两种，Q 版、像素两种画风（用户 2026-12-30 选的）。画在 lookArt.ts、lookPixel.ts，都是自己手写的 SVG
import { memo, useId } from 'react'
import { decodeLook, type Look, type LookSlot } from './look'
import './lookFx.css'
import { dollSvg, fxLayer, fxSet, hasFx, LAYERS, type Layer } from './lookArt'
import { FRAMES } from './lookFxArt'
import { pixelSvg } from './lookPixel'

const HEAD_LAYERS = LAYERS.filter((x) => x !== 'hand' && x !== 'pet')
/** 头像取哪一块：戴了帽子的往外让一点，帽子露全 */
const headBox = (l: Look) => (l.hat === 'none' ? '34 14 132 132' : '22 -18 156 156')

const BOX: Record<LookSlot, string> = {
  hair: '16 -8 168 168', face: '42 28 116 116', wear: '20 98 160 160', hat: '14 -26 172 172', back: '0 -4 200 200', hand: '56 70 144 144', pet: '0 96 160 160', bg: '0 -26 200 200',
}

/** 会动的像素版：背景、身后的方块、两帧来回换的人、身前的方块 */
const livePixel = (l: Look, layers: Layer[]) => {
  const body = layers.filter((x) => x !== 'bg'), frame = (two: boolean) => (layers.includes('bg') ? pixelSvg(l, ['bg'], two) : ''), man = (two: boolean) => pixelSvg(l, body, two)
  const swap = (a: string, b: string) => (a === b ? a : `<g class="fx fx-a" style="--t:.8s">${a}</g><g class="fx fx-b" style="--t:.8s">${b}</g>`)
  return swap(frame(false), frame(true)) + `<g shape-rendering="crispEdges">${fxLayer(l, 'pxBehind')}</g>` + swap(man(false), man(true)) + `<g shape-rendering="crispEdges">${fxLayer(l, 'pxFront')}</g>`
}

/** code 是存在头像里的那串字。crop：full 全身，head 头像（方的），round 圆头像；slot：挑东西的小图，方的，只照那个部位。live：带特效的装扮会动，只给大图用，列表里不要动 */
export const LookFigure = memo(function LookFigure({ code, size, crop = 'full', slot, radius, live }: { code: string; size: number; crop?: 'full' | 'head' | 'round'; slot?: LookSlot; radius?: number; live?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const look = decodeLook(code)
  if (!look) return null
  const full = crop === 'full' && !slot, layers = full ? LAYERS : slot === 'hand' ? LAYERS.filter((x) => x !== 'pet') : slot === 'pet' ? LAYERS.filter((x) => x !== 'hand') : HEAD_LAYERS
  // 只有自己表里的编号能画出来，没有别人写的字
  const moves = !!live && hasFx(look), html = look.style === 'p' ? (moves ? livePixel(look, layers) : pixelSvg(look, layers)) : dollSvg(look, uid, layers, moves)
  const set = crop === 'round' ? fxSet(look) : undefined
  const figure = (
    <svg
      className={moves ? 'fx-on' : undefined}
      width={size} height={full ? size * 1.43 : size} viewBox={full ? '0 -26 200 286' : slot ? BOX[slot] : headBox(look)} aria-hidden
      style={{ flexShrink: 0, display: 'block', borderRadius: crop === 'round' ? '50%' : radius ?? size * 0.1, overflow: 'hidden' }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
  if (!set) return figure
  // 穿齐一套传说的头像框，画在圆头像外面，不占位置
  return (
    <span style={{ position: 'relative', display: 'block', flexShrink: 0, width: size, height: size }}>
      {figure}
      <svg className={live ? 'fx-on' : undefined} viewBox="-60 -60 120 120" aria-hidden style={{ position: 'absolute', left: -size * 0.215, top: -size * 0.215, width: size * 1.43, height: size * 1.43, pointerEvents: 'none' }} dangerouslySetInnerHTML={{ __html: FRAMES[set].replaceAll('$', `${uid}f`) }} />
    </span>
  )
})
