// 名字底板，装扮里选的（look.ts 的 plate）。字要看得清，花样都在边上；自己的白底、投票时的黑底、死人的灰底照旧盖在上面，只留边框和两头的花样
import type { CSSProperties, ReactNode } from 'react'

interface Plate { bg: string; ink: string; edge: string; /** 两头的花样，画在 24×24 里：左边的，右边自动翻过来 */ end?: ReactNode; /** 顶上正中的 */ top?: ReactNode; /** 垫在牌子后面 */ under?: boolean }
const PLATES: Record<string, Plate> = {
  wood: { bg: 'linear-gradient(#8a5d37, #6b4426)', ink: '#fff4de', edge: '#3c2412', end: <><path d="M12 12V1" stroke="#c9a878" strokeWidth="2.500" /><circle cx="12" cy="12" r="4" fill="#d9c08a" stroke="#3c2412" strokeWidth="2" /></> },
  ribbon: { bg: 'linear-gradient(#c8404e, #a82a39)', ink: '#fff', edge: '#6d1420', under: true, end: <path d="M22 5H2L7 13 2 21H22Z" fill="#8c1f2d" stroke="#5a0f1a" strokeWidth="1.800" strokeLinejoin="round" /> },
  leaf: { bg: '#2f5a3d', ink: '#f2fbe8', edge: '#8fbf6a', end: <><path d="M13 12C4 14 1 8 1 2 9 1 14 5 13 12Z" fill="#79b255" stroke="#234b22" strokeWidth="1.600" /><path d="M13 12C8 20 2 20-1 17 2 11 8 9 13 12Z" fill="#a1cf72" stroke="#234b22" strokeWidth="1.600" /></> },
  gold: { bg: 'linear-gradient(#ffe9a6, #d9a93c 55%, #f3d275)', ink: '#3a2503', edge: '#84600f', end: <path d="M12 2 20 12 12 22 4 12Z" fill="#fff3c4" stroke="#84600f" strokeWidth="2.200" strokeLinejoin="round" /> },
  bat: { bg: '#33223f', ink: '#f3e6ff', edge: '#120a18', under: true, end: <path d="M24 5C16 5 8 2 0 2 3 6 3 9 1 13 6 12 8 14 9 18 12 15 15 16 17 20 19 17 22 18 24 18Z" fill="#5a3b72" stroke="#120a18" strokeWidth="1.800" strokeLinejoin="round" /> },
  crown: { bg: 'linear-gradient(#6b3fa0, #43236e)', ink: '#fff2c4', edge: '#f0c552', end: <><path d="M12 3 19 12 12 21 5 12Z" fill="#e2485a" stroke="#f0c552" strokeWidth="2.400" strokeLinejoin="round" /><path d="M10 8 8 12" stroke="#fff" strokeWidth="1.800" strokeLinecap="round" /></>, top: <><path d="M2 16 0 3 7 9 12 0 17 9 24 3 22 16Z" fill="#ffd95e" stroke="#7a5310" strokeWidth="1.800" strokeLinejoin="round" /><circle cx="12" cy="11.500" r="2.200" fill="#e2485a" /></> },
  paw: { bg: '#f6b9c6', ink: '#5a1f30', edge: '#a8506a', end: <><ellipse cx="12" cy="15" rx="6" ry="5" fill="#fff" stroke="#a8506a" strokeWidth="1.800" /><circle cx="4.500" cy="9.500" r="2.800" fill="#fff" stroke="#a8506a" strokeWidth="1.500" /><circle cx="12" cy="6" r="2.800" fill="#fff" stroke="#a8506a" strokeWidth="1.500" /><circle cx="19.500" cy="9.500" r="2.800" fill="#fff" stroke="#a8506a" strokeWidth="1.500" /></>, top: <><path d="M-8 21-7 6 3 14Z" fill="#f6b9c6" stroke="#a8506a" strokeWidth="1.800" strokeLinejoin="round" /><path d="M32 21 31 6 21 14Z" fill="#f6b9c6" stroke="#a8506a" strokeWidth="1.800" strokeLinejoin="round" /></> },
}
const art = (x: ReactNode, size: number, style: CSSProperties) => <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" style={{ position: 'absolute', overflow: 'visible', pointerEvents: 'none', ...style }}>{x}</svg>

/** 牌子的底色、字色 */
export const plateStyle = (id: string): CSSProperties | null => { const p = PLATES[id]; return p ? { background: p.bg, color: p.ink } : null }

/** 套在名字外面。k 是大小（装扮页的大图里画大一点） */
export function PlateFrame({ id, k = 1, narrow, style, children }: { id: string; k?: number; /** 号码、名字叠成两行的窄牌子：花样往外挪，别盖住字 */ narrow?: boolean; style?: CSSProperties; children: ReactNode }) {
  const p = PLATES[id]
  if (!p) return children
  const s = (narrow ? 12 : 15) * k, out = -s * (narrow ? 0.82 : 0.62), side: CSSProperties = { top: '50%', marginTop: -s / 2, zIndex: p.under ? 0 : 2 }
  return (
    <span style={{ position: 'relative', display: 'inline-flex', justifyContent: 'center', maxWidth: '100%', flexShrink: 0, ...style }}>
      {p.end ? <>{art(p.end, s, { ...side, left: out })}{art(p.end, s, { ...side, right: out, transform: 'scaleX(-1)' })}</> : null}
      {children}
      {/* 合影会存成图，边框不用 box-shadow */}
      <span aria-hidden style={{ position: 'absolute', inset: 0, zIndex: 1, borderRadius: narrow ? 9 : 99, border: `1.5px solid ${p.edge}`, pointerEvents: 'none' }} />
      {p.top ? art(p.top, s * 0.95, { left: '50%', marginLeft: -s * 0.475, top: -s * 0.62, zIndex: 2 }) : null}
    </span>
  )
}
