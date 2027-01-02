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

/** 一条玻璃底栏：n 格，第 at 格选中；拖到别的格松手时叫 onPick */
export function GlassBar({ n, at, dim, onPick, style, children }: { n: number; at: number; /** 深色玻璃 */ dim: boolean; onPick: (i: number) => void; style?: React.CSSProperties; children: (shown: number, held: boolean) => React.ReactNode }) {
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

  // 按住左右拖：水滴跟着手指（单位是格），松手停在最近的一格
  const [drag, setDrag] = useState<number | null>(null)
  const from = useRef<number | null>(null), moved = useRef(false)
  const place = (x: number) => { const b = ref.current!.getBoundingClientRect(); return Math.min(n - 1, Math.max(0, (x - b.left - 5) / ((b.width - 10) / n) - .5)) }
  const shown = drag === null ? at : Math.round(drag)
  const [go, setGo] = useState(false), last = useRef(at)
  useEffect(() => {
    if (last.current === at) return
    last.current = at; setGo(true)
    const timer = setTimeout(() => setGo(false), 480)
    return () => clearTimeout(timer)
  }, [at])
  const end = (pick: boolean) => {
    if (pick && moved.current && drag !== null) onPick(Math.round(drag))
    from.current = null; setDrag(null)
  }
  const bend = map ? `url(#${id}) blur(5px) saturate(1.7) brightness(1.05)` : undefined
  return (
    <nav
      ref={ref} className={dim ? 'glass dim' : 'glass'}
      style={{ touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none', borderRadius: 999, padding: 5, display: 'flex', ...style, ...(bend ? { backdropFilter: bend } : null) }}
      onPointerDown={(e) => { if (e.button) return; from.current = e.clientX; moved.current = false }}
      onPointerMove={(e) => {
        if (from.current === null || (!moved.current && Math.abs(e.clientX - from.current) < 8)) return
        if (!moved.current) { moved.current = true; e.currentTarget.setPointerCapture(e.pointerId) }
        setDrag(place(e.clientX))
      }}
      onPointerUp={() => end(true)} onPointerCancel={() => end(false)}
      // 拖完松手时浏览器还会补一次点击，拦下来，别又跳到按下时那一格
      onClickCapture={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false } }}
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
      <span aria-hidden className={`glass-drop${drag !== null ? ' held' : go ? ' go' : ''}`} style={{ width: `calc((100% - 10px) / ${n})`, transform: `translateX(${(drag ?? at) * 100}%)` }}><span /></span>
      {children(shown, drag !== null)}
    </nav>
  )
}
