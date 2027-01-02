// 液态玻璃的底栏：透明玻璃条，选中那格的水滴可以按住左右拖着换页。样式在 glass.css
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import './glass.css'

/** 只有 Chrome 系的 backdrop-filter 认 SVG 滤镜；iPhone 上的浏览器都是 Safari 的内核，认不出来会整块不模糊，所以不给它 */
const BENDS = typeof navigator !== 'undefined' && 'userAgentData' in navigator

/** 折射用的位移图：离边 edge 像素以内的地方，越靠边往里偏得越多（红是左右、绿是上下，128 是不动） */
function bendMap(w: number, h: number, edge: number): string {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d')
  if (!g) return ''
  const img = g.createImageData(w, h), r = h / 2
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // 胶囊形：离中间那条线最近的一点
    const dx = x + .5 - Math.min(Math.max(x + .5, r), w - r), dy = y + .5 - r
    const from = Math.hypot(dx, dy) || 1, k = Math.min(1, Math.max(0, 1 - (r - from) / edge)) ** 2.2
    img.data.set([128 - 127 * k * dx / from, 128 - 127 * k * dy / from, 128, 255], (y * w + x) * 4)
  }
  g.putImageData(img, 0, 0)
  return c.toDataURL()
}

/** 换格时水滴拉长一下 */
function stretch(el: HTMLElement | null) {
  if (!el?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.animate([{ transform: 'none' }, { transform: 'scale(1.22, .88)', offset: .35 }, { transform: 'scale(.95, 1.05)', offset: .7 }, { transform: 'none' }], { duration: 460, easing: 'ease-out' })
}

/** 一条玻璃底栏：n 格，第 at 格选中；点了、拖到别的格松手时叫 onPick */
export function GlassBar({ n, at, dim, onPick, style, children }: { n: number; at: number; /** 深色玻璃 */ dim: boolean; onPick: (i: number) => void; style?: React.CSSProperties; children: (shown: number, held: boolean, /** 点了第几格 */ pick: (i: number) => void) => React.ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  const id = `bend${useId().replace(/\W/g, '')}`
  const [map, setMap] = useState<{ url: string; w: number; h: number } | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!BENDS || !el) return
    const draw = () => { const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight); if (w && h) setMap({ url: bendMap(w, h, 20), w, h }) }
    draw()
    const o = new ResizeObserver(draw); o.observe(el)
    return () => o.disconnect()
  }, [])

  // 水滴的位置（单位是格）直接写到元素上，不经过 React：拖着走时每帧写一次，没有过渡，紧贴手指；松手、点按时才用 CSS 过渡滑过去
  const drop = useRef<HTMLSpanElement>(null), body = useRef<HTMLSpanElement>(null)
  const put = (pos: number) => { if (drop.current) drop.current.style.transform = `translate3d(${pos * 100}%,0,0)` }
  const [held, setHeld] = useState(false)
  /** 换页前先亮起来的那一格，at 跟上以后就不用了 */
  const [over, setOver] = useState<number | null>(null)
  const was = useRef(-1)
  useLayoutEffect(() => {
    put(at); setOver(null)
    if (was.current !== -1 && was.current !== at) stretch(body.current)
    was.current = at
  }, [at])

  const hand = useRef({ id: -1, from: 0, x: 0, left: 0, cell: 1, off: 0, start: 0, frame: 0, moved: false })
  const cellAt = (x: number) => Math.min(n - 1, Math.max(0, (x - hand.current.left) / hand.current.cell - .5))
  const follow = (now: number) => {
    const h = hand.current
    h.frame = 0
    // 按在别的格上开始拖：水滴先追上手指（几帧），之后一直贴着
    const late = h.off * Math.exp(-Math.max(0, now - h.start) / 45), pos = cellAt(h.x) + (Math.abs(late) > .01 ? late : 0)
    put(pos); setOver(Math.round(cellAt(h.x)))
    if (Math.abs(late) > .01) h.frame = requestAnimationFrame(follow)
  }
  const later = useRef(0)
  useEffect(() => () => { cancelAnimationFrame(hand.current.frame); cancelAnimationFrame(later.current) }, [])
  /** 先滑过去，等动画开始了再换页：换页要画一整页，放在一起水滴会停住等它 */
  const pick = (i: number) => {
    setHeld(false); put(i); setOver(i)
    if (i !== was.current) { stretch(body.current); was.current = i }
    cancelAnimationFrame(later.current)
    later.current = requestAnimationFrame(() => { later.current = requestAnimationFrame(() => { onPick(i); if (i === at) setOver(null) }) })
  }
  const end = (ok: boolean) => {
    const h = hand.current
    if (h.id === -1) return
    h.id = -1; cancelAnimationFrame(h.frame); h.frame = 0
    if (!h.moved) return
    const to = ok ? Math.round(cellAt(h.x)) : at
    if (to !== at) { pick(to); return }
    setHeld(false); put(at); setOver(null)
  }
  const shown = over ?? at
  const bend = map ? `url(#${id}) blur(5px) saturate(1.7) brightness(1.05)` : undefined
  return (
    <nav
      ref={ref} className={dim ? 'glass dim' : 'glass'}
      style={{ touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none', borderRadius: 999, padding: 5, display: 'flex', ...style, ...(bend ? { backdropFilter: bend } : null) }}
      onPointerDown={(e) => {
        if (e.button || hand.current.id !== -1) return
        const r = e.currentTarget.getBoundingClientRect()
        hand.current = { id: e.pointerId, from: e.clientX, x: e.clientX, left: r.left + 5, cell: (r.width - 10) / n, off: 0, start: 0, frame: 0, moved: false }
      }}
      onPointerMove={(e) => {
        const h = hand.current
        if (e.pointerId !== h.id || (!h.moved && Math.abs(e.clientX - h.from) < 8)) return
        h.x = e.clientX
        if (!h.moved) {
          h.moved = true; h.off = at - cellAt(h.x); h.start = performance.now(); e.currentTarget.setPointerCapture(e.pointerId)
          cancelAnimationFrame(later.current); setHeld(true)
        }
        h.frame ||= requestAnimationFrame(follow)
      }}
      onPointerUp={(e) => { if (e.pointerId === hand.current.id) end(true) }} onPointerCancel={(e) => { if (e.pointerId === hand.current.id) end(false) }}
      // 拖完松手时浏览器还会补一次点击，拦下来，别又跳到按下时那一格
      onClickCapture={(e) => { if (hand.current.moved) { e.preventDefault(); e.stopPropagation(); hand.current.moved = false } }}
      onDragStart={(e) => e.preventDefault()}
    >
      {map ? (
        <svg aria-hidden width="0" height="0" style={{ position: 'absolute' }}>
          <filter id={id} x="0" y="0" width={map.w} height={map.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feImage href={map.url} x="0" y="0" width={map.w} height={map.h} result="map" />
            <feDisplacementMap in="SourceGraphic" in2="map" scale="46" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      ) : null}
      <span ref={drop} aria-hidden className={held ? 'glass-drop held' : 'glass-drop'} style={{ width: `calc((100% - 10px) / ${n})` }}><span ref={body}><i /><i /></span></span>
      {children(shown, held, pick)}
    </nav>
  )
}
