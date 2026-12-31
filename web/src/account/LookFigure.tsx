// 装扮的小人：全身和头像两种，Q 版、像素两种画风（用户 2026-12-30 选的）。画在 lookArt.ts、lookPixel.ts，都是自己手写的 SVG
import { memo, useId } from 'react'
import { decodeLook, DEFAULT_LOOK, type Crop, type Look, type LookSlot } from './look'
import './lookFx.css'
import { dollSvg, fxLayer, hasFx, LAYERS, type Layer } from './lookArt'
import { FRAMES } from './lookPoolArt'
import type { FxSet } from './lookFxArt'
import { pixelSvg } from './lookPixel'

const HEAD_LAYERS = LAYERS.filter((x) => x !== 'hand' && x !== 'pet')
/** 头像取哪一块：戴了帽子的往外让一点，帽子露全 */
export const headCrop = (l: Look): Crop => l.crop ?? (l.hat === 'none' ? { x: 34, y: 14, s: 132 } : { x: 22, y: -18, s: 156 })
const headBox = (l: Look) => { const c = headCrop(l); return `${c.x} ${c.y} ${c.s} ${c.s}` }
/** 范围比全身图还宽：背景放大铺满，人照常画 */
const wideBg = (bg: string, c: Crop) => { const k = c.s / 200; return `<g transform="translate(${c.x} ${c.y + c.s / 2 - 117 * k}) scale(${k})">${bg}</g>` }

const BOX: Record<LookSlot, string> = {
  hair: '16 -8 168 168', face: '42 28 116 116', wear: '20 98 160 160', hat: '14 -26 172 172', back: '0 -4 200 200', hand: '56 70 144 144', pet: '0 96 160 160', bg: '0 -26 200 200',
}

/** 会动的像素版：背景、身后的方块、两帧来回换的人、身前的方块 */
const livePixel = (l: Look, layers: Layer[]) => {
  const body = layers.filter((x) => x !== 'bg'), frame = (two: boolean) => (layers.includes('bg') ? pixelSvg(l, ['bg'], two) : ''), man = (two: boolean) => pixelSvg(l, body, two)
  const swap = (a: string, b: string) => (a === b ? a : `<g class="fx fx-a" style="--t:.8s">${a}</g><g class="fx fx-b" style="--t:.8s">${b}</g>`)
  return swap(frame(false), frame(true)) + `<g shape-rendering="crispEdges">${fxLayer(l, 'pxBehind')}</g>` + swap(man(false), man(true)) + `<g shape-rendering="crispEdges">${fxLayer(l, 'pxFront')}</g>`
}

/** 滑到看得见的地方才动：抽卡页、社区一页有很多个 */
const playInView = (el: SVGSVGElement | null) => {
  if (!el) return
  const io = new IntersectionObserver((l) => el.classList.toggle('fx-on', l[l.length - 1].isIntersecting))
  io.observe(el)
  return () => { io.disconnect(); el.classList.remove('fx-on') }
}

/** code 是存在头像里的那串字。crop：full 全身，head 头像（方的），round 圆头像；slot：挑东西的小图，方的，只照那个部位。live：带特效的装扮会动，只给大图用，列表里不要动 */
export const LookFigure = memo(function LookFigure({ code, size, crop = 'full', slot, radius, live, bare }: { code: string; size: number; crop?: 'full' | 'head' | 'round'; slot?: LookSlot; radius?: number; live?: boolean; /** 不画背景 */ bare?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const look = decodeLook(code)
  if (!look) return null
  const full = crop === 'full' && !slot, own = !full && !slot ? look.crop : undefined, all = full ? LAYERS : slot === 'hand' ? LAYERS.filter((x) => x !== 'pet') : slot === 'pet' ? LAYERS.filter((x) => x !== 'hand') : own ? LAYERS : HEAD_LAYERS, layers = bare ? all.filter((x) => x !== 'bg') : all
  // 只有自己表里的编号能画出来，没有别人写的字
  const moves = !!live && hasFx(look)
  const paint = (part: Layer[]) => (look.style === 'p' ? (moves ? livePixel(look, part) : pixelSvg(look, part)) : dollSvg(look, uid, part, moves))
  const wide = own && own.s > 200 && !bare
  const html = wide ? wideBg(paint(['bg']), own) + paint(layers.filter((x) => x !== 'bg')) : paint(layers)
  const frame = crop === 'round' ? FRAMES[look.frame as FxSet] : undefined
  const figure = (
    <svg
      ref={moves ? playInView : undefined}
      width={size} height={full ? size * 1.43 : size} viewBox={full ? '0 -26 200 286' : slot ? BOX[slot] : headBox(look)} aria-hidden
      style={{ flexShrink: 0, display: 'block', borderRadius: crop === 'round' ? '50%' : radius ?? size * 0.1, overflow: 'hidden' }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
  if (!frame) return figure
  // 头像框，画在圆头像外面，不占位置
  return (
    <span style={{ position: 'relative', display: 'block', flexShrink: 0, width: size, height: size }}>
      {figure}
      <svg ref={live ? playInView : undefined} viewBox="-60 -60 120 120" aria-hidden style={{ position: 'absolute', left: -size * 0.215, top: -size * 0.215, width: size * 1.43, height: size * 1.43, pointerEvents: 'none' }} dangerouslySetInnerHTML={{ __html: frame.replaceAll('$', `${uid}f`) }} />
    </span>
  )
})

/** 抽卡页的大画面：背景和人分开画，各自铺满外面的框。背景铺满时多出来的裁掉，人完整 */
export const LookScene = memo(function LookScene({ code, part, stretch }: { code: string; part: 'bg' | 'man'; /** 拉满，给糊成一片的底色用 */ stretch?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, ''), l = decodeLook(code)
  if (!l) return null
  // 特效是按身上的东西找的：画背景时把人的拿掉，画人时把背景的拿掉
  const look: Look = part === 'bg' ? { ...DEFAULT_LOOK, style: l.style, bg: l.bg, hand: 'none', pet: 'none' } : { ...l, bg: DEFAULT_LOOK.bg }
  const layers = part === 'bg' ? (['bg'] as Layer[]) : LAYERS.filter((x) => x !== 'bg')
  return (
    <svg ref={playInView} viewBox="0 -26 200 286" preserveAspectRatio={stretch ? 'none' : part === 'bg' ? 'xMidYMax slice' : 'xMidYMax meet'} aria-hidden
      style={{ display: 'block', width: '100%', height: '100%', overflow: part === 'bg' ? 'hidden' : 'visible' }}
      dangerouslySetInnerHTML={{ __html: look.style === 'p' ? livePixel(look, layers) : (part === 'man' ? fxLayer(look, 'behind').replaceAll('$', uid) : '') + dollSvg(look, uid, layers, true) }} />
  )
})
