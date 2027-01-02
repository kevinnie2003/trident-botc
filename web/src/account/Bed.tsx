// 夜里睡在床上：只露出头，盖着自己衣服颜色的被子，宠物趴在脚边。床是装扮里选的（look.ts 的 sleep）。
// 先画床的后半截，再是头，最后是被子和床的前半截。头在 x 50 到 150、y 30 到 136。颜色都别太亮，夜里手机一亮会被旁边的人看出来；怎么动在 bed.css
import { useId, useMemo, type CSSProperties, type ReactNode } from 'react'
import { COLORS, type Look } from './look'
import { dollSvg, type Layer } from './lookArt'
import { many, Star4 } from './lookEffectKit'
import { pixelSvg } from './lookPixel'
import './bed.css'

const HEAD: Layer[] = ['hairBack', 'head', 'hair', 'hat'], LINE = 'rgba(0,0,0,.38)'
const n = (i: number) => ({ '--i': i }) as CSSProperties
/** 被子：上面翻出来一道白边 */
const quilt = (f: string, d = 'M18 142Q58 128 100 134T182 142V200Q182 208 174 208H26Q18 208 18 200Z', fold = 'M18 142Q58 128 100 134T182 142V158Q140 148 100 150T18 158Z') => <><path d={d} fill={f} stroke={LINE} strokeWidth="4" strokeLinejoin="round" /><path d={fold} fill="#fff" opacity=".88" /></>
const soft = (f: string) => quilt(f, 'M34 146Q66 132 100 136T166 146L172 200Q100 214 28 200Z', 'M34 146Q66 132 100 136T166 146L168 161Q134 150 100 152T32 161Z')
const pillow = <rect x="36" y="82" width="128" height="58" rx="24" fill="#fff" stroke="#d8d0c6" strokeWidth="3" />
const puffs = (list: number[][], f: string) => list.map(([x, y, r]) => <circle key={`${x} ${y}`} cx={x} cy={y} r={r} fill={f} />)
const coin = (x: number, y: number, r = 9) => <g key={`${x} ${y}`} transform={`translate(${x} ${y})`}><ellipse rx={r} ry={r * 0.72} fill="#f0c04a" stroke="#a8741a" strokeWidth="2.500" /><ellipse rx={r * 0.5} ry={r * 0.34} fill="#ffe28a" /></g>
const twig = (d: string, f = '#8a6238') => <path key={d} d={d} stroke={f} strokeWidth="6" strokeLinecap="round" fill="none" />
const bat = (x: number, y: number, k: number, f: string) => <path transform={`translate(${x} ${y}) scale(${k})`} d="M0 2C-5-7-15-12-25-9-21-5-21 0-22 5-17 1-13 2-11 6-8 3-4 4 0 9 4 4 8 3 11 6 13 2 17 1 22 5 21 0 21-5 25-9 15-12 5-7 0 2Z" fill={f} />

interface Art { back: ReactNode; front: (quilt: string) => ReactNode; /** 整张床慢慢晃 */ rock?: boolean }
const BEDS: Record<string, Art> = {
  none: {
    back: <><path d="M14 200V84Q14 66 32 66H168Q186 66 186 84V200Z" fill="#7a5236" stroke="#4d321f" strokeWidth="4" /><rect x="24" y="78" width="152" height="122" rx="10" fill="#f1ece4" />{pillow}</>,
    front: (f) => <>{quilt(f)}<path d="M60 158V206M100 153V208M140 158V206M20 182H180" stroke="#fff" strokeWidth="3" opacity=".2" /></>,
  },
  cloud: {
    back: <><g className="bed-drift" style={n(0)}>{puffs([[30, 118, 30], [62, 84, 36], [104, 66, 42], [146, 84, 36], [174, 120, 30]], '#a9bbdc')}</g>{puffs([[34, 140, 30], [66, 112, 34], [100, 102, 38], [136, 112, 34], [168, 142, 30]], '#cfdbf0')}</>,
    front: (f) => <>{soft(f)}<g className="bed-drift" style={n(1)}>{puffs([[8, 184, 22], [36, 190, 26], [72, 196, 24], [106, 194, 26], [142, 196, 24], [172, 188, 26], [196, 182, 18]], '#b9c8e4')}{puffs([[20, 178, 15], [54, 184, 17], [90, 186, 16], [126, 185, 17], [160, 180, 17], [188, 176, 11]], '#e3ebf8')}</g></>,
  },
  tent: {
    back: <><path d="M100-10 206 206H-6Z" fill="#2f5b4c" stroke="#1b382f" strokeWidth="4" strokeLinejoin="round" /><path d="M100 2 176 206H24Z" fill="#1c2b33" /><path d="M100-10V-2" stroke="#8a6238" strokeWidth="7" strokeLinecap="round" /><path d="M100 2C78 70 52 140 22 206H-6L100-10Z" fill="#4c8a72" stroke="#1b382f" strokeWidth="3" strokeLinejoin="round" /><path d="M100 2C122 70 148 140 178 206H206L100-10Z" fill="#3f7662" stroke="#1b382f" strokeWidth="3" strokeLinejoin="round" /><path d="M44 104Q44 66 100 62 156 66 156 104V150H44Z" fill="#d7cdb8" stroke={LINE} strokeWidth="3.500" /></>,
    front: (f) => <><path d="M42 140Q70 128 100 132T158 140L164 190Q162 208 146 208H54Q38 208 36 190Z" fill={f} stroke={LINE} strokeWidth="4" strokeLinejoin="round" /><path d="M42 140Q70 128 100 132T158 140L159 153Q130 142 100 145T41 153Z" fill="#fff" opacity=".8" /><path d="M39 170Q100 182 161 170M37 190Q100 202 163 190" stroke="#000" strokeWidth="3" fill="none" opacity=".2" /><path d="M128 146V206" stroke="#f0d78a" strokeWidth="4" strokeDasharray="5 4" /><path d="M128 146 134 160H122Z" fill="#f0d78a" /></>,
  },
  nest: {
    back: <><path d="M-4 196Q60 176 100 180T206 158" stroke="#5c3f24" strokeWidth="14" strokeLinecap="round" fill="none" /><ellipse cx="100" cy="146" rx="98" ry="50" fill="#5c3f24" /><ellipse cx="100" cy="138" rx="82" ry="34" fill="#cbb07c" />{[[-18, 0], [-6, 20], [188, 22], [200, 4]].map(([x, y]) => <path key={x} transform={`translate(${x < 100 ? x + 18 : x - 18} ${y + 108}) rotate(${x < 100 ? -35 : 35})`} d="M0 0C-12-10-10-26 0-34 10-26 12-10 0 0Z" fill="#5f8f4a" stroke="#37592b" strokeWidth="2.500" />)}</>,
    front: (f) => <>{quilt(f, 'M30 146Q66 132 100 136T170 146L164 186H36Z', 'M30 146Q66 132 100 136T170 146L168 160Q134 150 100 152T32 160Z')}<path d="M0 150Q22 176 100 176T200 150Q198 208 100 208 2 208 0 150Z" fill="#6d4b2b" />{['M4 158Q52 190 118 182', 'M14 176Q80 206 168 186', 'M196 158Q150 190 84 184', 'M186 178Q122 206 40 190', 'M44 202Q100 192 158 202'].map((d, i) => twig(d, i % 2 ? '#a67c49' : '#8a6238'))}{twig('M2 152-5 138', '#a67c49')}{twig('M198 152 206 140', '#a67c49')}<path d="M150 168C150 154 158 146 164 146 171 146 178 154 178 168 178 178 150 178 150 168Z" fill="#cfe0e6" stroke={LINE} strokeWidth="2.500" /></>,
  },
  moon: {
    rock: true,
    back: <><path d="M26 118V-14M174 118V-14" stroke="#9aa6c8" strokeWidth="2.500" strokeDasharray="2 5" strokeLinecap="round" /><g transform="translate(26 8)"><Star4 r={11} f="#e8cf78" /></g><g transform="translate(174 24)"><Star4 r={9} f="#e8cf78" /></g><g transform="translate(28 74)"><Star4 r={7} f="#c8d2ee" /></g><path d="M28 112Q30 76 100 76T172 112V150H28Z" fill="#e6e0f2" stroke="#a89fc4" strokeWidth="3" /></>,
    front: (f) => <>{quilt(f, 'M34 146Q66 132 100 136T166 146L160 184Q100 196 40 184Z', 'M34 146Q66 132 100 136T166 146L168 161Q134 150 100 152T32 161Z')}<path d="M-2 92C-12 168 42 210 100 210S212 168 202 92C196 142 152 168 100 168S4 142-2 92Z" fill="#e0bc55" stroke="#9c7a26" strokeWidth="4" strokeLinejoin="round" /><path d="M2 110C6 150 52 176 100 176S194 150 198 110C198 156 150 190 100 190S2 156 2 110Z" fill="#f3da8c" /><circle cx="54" cy="190" r="6" fill="#c49a38" /><circle cx="128" cy="196" r="8" fill="#c49a38" /><circle cx="160" cy="174" r="4.500" fill="#c49a38" /></>,
  },
  coffin: {
    back: <><path d="M52-6H148L190 58 168 208H32L10 58Z" fill="#3a2338" stroke="#1a0e1a" strokeWidth="5" strokeLinejoin="round" /><path d="M58 6H142L176 60 158 200H42L24 60Z" fill="#8c2336" /><path d="M58 6 76 60 42 200M142 6 124 60 158 200M100 6V60" stroke="#5f1424" strokeWidth="3" fill="none" /><rect x="42" y="82" width="116" height="52" rx="22" fill="#d9a7ae" stroke="#8c4a55" strokeWidth="3" />{[[-2, 120], [202, 120]].map(([x, y]) => <g key={x} transform={`translate(${x} ${y})`}><path d="M-7 88V34H7V88Z" fill="#d9d0bd" /><path d="M0 32C-9 26-5 14 0 6 5 14 9 26 0 32Z" fill="#e8933a" /><path d="M0 30C-4 27-3 20 0 16 3 20 4 27 0 30Z" fill="#ffe08a" /></g>)}</>,
    front: (f) => <><path d="M26 140Q62 128 100 133T174 140L170 168H30Z" fill={f} stroke={LINE} strokeWidth="4" strokeLinejoin="round" /><path d="M26 140Q62 128 100 133T174 140L172 153Q136 144 100 147T28 153Z" fill="#fff" opacity=".85" /><path d="M22 164H178L172 208H28Z" fill="#4c2f49" stroke="#1a0e1a" strokeWidth="5" strokeLinejoin="round" /><path d="M32 173H168L164 200H36Z" fill="none" stroke="#b08a3e" strokeWidth="3" />{bat(100, 186, 1.15, '#d9b45a')}</>,
  },
  dragon: {
    back: <><path d="M-4 208C-8 150 20 128 52 138L150 138C186 128 212 152 206 208Z" fill="#c8912c" /><path d="M150 96C160 52 184 24 208 18 200 40 204 54 210 66 194 66 186 74 186 88 176 84 166 88 160 104Z" fill="#8f2230" stroke="#4f0f1a" strokeWidth="4" strokeLinejoin="round" /><path d="M50 96C40 52 16 24-8 18 0 40-4 54-10 66 6 66 14 74 14 88 24 84 34 88 40 104Z" fill="#8f2230" stroke="#4f0f1a" strokeWidth="4" strokeLinejoin="round" /><path d="M10 190C-6 120 30 50 100 48S208 120 190 190Z" fill="#b8323c" stroke="#5c1420" strokeWidth="5" /><path d="M30 190C18 130 46 74 100 72S182 130 170 190Z" fill="#d9a25a" />{[-64, -42, -20, 0, 20, 42, 64].map((a) => <path key={a} transform={`rotate(${a} 100 148) translate(100 50)`} d="M-9 2 0-17 9 2Z" fill="#e8b04a" stroke="#5c1420" strokeWidth="2.500" strokeLinejoin="round" />)}</>,
    front: (f) => <>{soft(f)}{[[4, 196], [22, 184], [34, 200], [58, 192], [80, 202], [14, 206], [54, 206], [104, 204], [124, 206]].map(([x, y]) => coin(x, y))}<path d="M24 176 34 164 44 176 34 190Z" fill="#58b6d6" stroke="#23607a" strokeWidth="2.500" strokeLinejoin="round" />
      <g className="ts-breath"><path d="M206 150C204 190 186 206 158 206H112C98 206 94 192 106 186 118 178 128 180 136 172 146 160 166 154 180 158 190 160 200 154 206 150Z" fill="#c93c44" stroke="#5c1420" strokeWidth="4" strokeLinejoin="round" /><path d="M164 158 172 138 180 158M182 158 194 142 196 160" fill="#e8b04a" stroke="#5c1420" strokeWidth="2.500" strokeLinejoin="round" /><path d="M106 192C120 198 138 196 150 190" stroke="#5c1420" strokeWidth="3" fill="none" strokeLinecap="round" /><path d="M146 176Q154 183 163 177" stroke="#5c1420" strokeWidth="4" fill="none" strokeLinecap="round" /><circle cx="114" cy="186" r="2.500" fill="#5c1420" /></g></>,
  },
  tub: {
    back: <><path d="M4 132Q4 104 30 104H170Q196 104 196 132V150H4Z" fill="#c3ccd6" stroke="#7f8b99" strokeWidth="4" /><path d="M14 134Q16 114 34 114H166Q184 114 186 134V150H14Z" fill="#7fb6cc" /><path d="M176 108V66Q176 50 162 50T148 64" stroke="#b9923c" strokeWidth="9" fill="none" strokeLinecap="round" />{[[18, 84, 9], [186, 40, 8], [34, 46, 7], [166, 20, 10], [8, 30, 6]].map(([x, y, r], i) => <g key={i} className="bed-bubble" style={n(i)}><circle cx={x} cy={y} r={r} fill="#bfe3ef" opacity=".55" stroke="#e6f6fb" strokeWidth="2" /><circle cx={x - r * 0.35} cy={y - r * 0.35} r={r * 0.25} fill="#fff" /></g>)}</>,
    front: (f) => <>{puffs([[14, 142, 15], [36, 138, 18], [62, 144, 17], [88, 140, 18], [114, 142, 18], [140, 139, 18], [166, 141, 18], [188, 144, 13]], '#c9dbe8')}{puffs([[24, 138, 9], [52, 138, 11], [78, 139, 10], [102, 137, 10], [128, 137, 11], [154, 136, 10], [178, 139, 9]], '#eaf3f9')}<path d="M30 206 18 212M170 206 182 212" stroke="#b9923c" strokeWidth="10" strokeLinecap="round" /><path d="M2 150H198Q198 206 150 206H50Q2 206 2 150Z" fill="#dfe5ec" stroke="#7f8b99" strokeWidth="4" strokeLinejoin="round" /><path d="M8 172H192Q188 190 172 197H28Q12 190 8 172Z" fill={f} opacity=".85" /><path d="M-2 146H202V157H-2Z" fill="#f1f4f8" stroke="#7f8b99" strokeWidth="3.500" strokeLinejoin="round" />
      <g className="bed-drift" style={n(2)} transform="translate(160 124)"><path d="M-20 4C-22 20-6 22 4 22 18 22 24 12 22 0 14 6 6 4 2 0Z" fill="#e9bd3c" stroke="#9c7a1c" strokeWidth="2.500" /><circle cx="-8" cy="-6" r="12" fill="#e9bd3c" stroke="#9c7a1c" strokeWidth="2.500" /><path d="M-18-4-30-1-18 4Z" fill="#dd7a2e" /><circle cx="-11" cy="-8" r="2.200" fill="#2a1d14" /></g></>,
  },
}

/** look 没有就是灰色的人；id 不给就是他自己选的床；k 让各人的 z 错开 */
export function Bed({ look, id, size, k = 0 }: { look: Look | null; id?: string; size: number; k?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const art = useMemo(() => {
    if (!look) return null
    const l: Look = { ...look, face: 'asleep' }, draw = (layers: Layer[]) => (l.style === 'p' ? pixelSvg(l, layers) : dollSvg(l, uid, layers).replace(/^<ellipse[^>]*\/>/, ''))
    return { head: draw(HEAD), pet: look.pet === 'none' ? '' : draw(['pet']) }
  }, [look, uid])
  const bed = BEDS[id ?? look?.sleep ?? 'none'] ?? BEDS.none
  return (
    <svg width={size} height={size * 1.06} viewBox="-6 -14 212 225" aria-hidden style={{ display: 'block', overflow: 'visible' }}>
      <g className={bed.rock ? 'bed-rock' : undefined}>
        {bed.back}
        <g className="ts-breath">
          {art ? <g dangerouslySetInnerHTML={{ __html: art.head }} /> : <path d="M56 90C54 56 76 46 100 46s46 10 44 44c0 28-18 44-44 44S56 118 56 90Z" fill="#a9a5a6" stroke="#8d898a" strokeWidth="2.5" />}
        </g>
        {bed.front(look ? COLORS[look.wearColor] ?? '#5b6785' : '#8d898a')}
        {art?.pet ? <g className="ts-breath" transform="translate(-14 -28) scale(.94)" dangerouslySetInnerHTML={{ __html: art.pet }} /> : null}
      </g>
      {many(3, (i) => <path key={i} className="ts-z" style={{ '--i': i, '--k': k } as CSSProperties} transform={`translate(${148 + i * 7} ${52 - i * 5})`} d="M0 0H17V4L6 15H17V20H-1V16L10 5H0Z" fill="#cfe0ff" />)}
    </svg>
  )
}
