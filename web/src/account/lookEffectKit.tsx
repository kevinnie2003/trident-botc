// 死亡、登场特效共用的小零件（lookEffects.tsx、lookEffectsMore.tsx）
import type { CSSProperties, ReactNode } from 'react'

export const many = (n: number, f: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => f(i))
export const v = (o: Record<string, string | number>) => o as CSSProperties
/** 一圈里的第 i 个，方向和远近错开 */
export const spread = (i: number, n: number, r: number) => { const a = (i / n) * Math.PI * 2 + (i % 3) * 0.3, k = r * (0.72 + (i % 4) * 0.12); return { '--x': `${Math.round(Math.cos(a) * k)}px`, '--y': `${Math.round(Math.sin(a) * k)}px`, '--i': i } }

export const Bat = ({ f = '#2a1d3a' }: { f?: string }) => <g className="ef-flap"><path d="M0 2C-5-7-15-12-25-9-21-5-21 0-22 5-17 1-13 2-11 6-8 3-4 4 0 9 4 4 8 3 11 6 13 2 17 1 22 5 21 0 21-5 25-9 15-12 5-7 0 2Z" fill={f} /><path d="M-5-3-4-10 0-6 4-10 5-3Z" fill={f} /><circle cx="-2" cy="-2" r="1.2" fill="#ffd45e" /><circle cx="2" cy="-2" r="1.2" fill="#ffd45e" /></g>
export const Star4 = ({ r = 8, f = '#fff' }: { r?: number; f?: string }) => <path d={`M0 ${-r}Q${r * 0.18} ${-r * 0.18} ${r} 0Q${r * 0.18} ${r * 0.18} 0 ${r}Q${-r * 0.18} ${r * 0.18} ${-r} 0Q${-r * 0.18} ${-r * 0.18} 0 ${-r}Z`} fill={f} />
export const Petal = ({ f }: { f: string }) => <path d="M0-9C7-6 7 5 0 9-7 5-7-6 0-9Z" fill={f} />
export const Puff = ({ r, f = '#ece7f2' }: { r: number; f?: string }) => <g fill={f}><circle r={r} /><circle cx={r * 0.8} cy={r * 0.3} r={r * 0.7} /><circle cx={-r * 0.8} cy={r * 0.25} r={r * 0.72} /><circle cy={-r * 0.6} r={r * 0.7} /></g>
