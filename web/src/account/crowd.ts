// 一群人站在一起怎么排：分几排、每排几个、多大。只算数，画在 LookCrowd.tsx
export interface CrowdPerson {
  /** 座位，从 0 开始 */
  seat: number
  name: string
  avatar?: string
  /** 还没有人坐的位子，画一个虚线圈 */
  empty?: boolean
}

/** 小人全身的高是宽的几倍；名字牌占多高 */
export const TALL = 1.43
export const TAG = 22
/** 名字牌多宽才写得下常见的昵称 */
const NAME_W = 76

/** 在 w×h 里排 n 个人，人尽量大，不超过 max。rows 从后排到前排，前排站满，多出来的在后排；h 不给就按人的大小要多高给多高。
 *  named：名字要写得下，人小不到两成就多排一排，让每个人占得宽一点 */
export function crowdLayout(n: number, w: number, h: number | undefined, max: number, named?: boolean): { size: number; rows: number[]; height: number } {
  let best = { size: 0, rows: [] as number[], height: 0 }, roomy = best
  if (n <= 0 || w <= 0) return best
  for (let count = 1; count <= n; count++) {
    // 前排不比后排少
    const rows = Array.from({ length: count }, (_, k) => Math.floor(n / count) + (count - 1 - k < n % count ? 1 : 0))
    const wide = (w - 12) / rows[rows.length - 1], tall = h === undefined ? Infinity : ((h - 14) / count - TAG) / TALL
    const size = Math.floor(Math.min(max, wide, tall))
    const height = Math.ceil(count * (size * TALL + TAG) + 14)
    // 不限高时别排得比宽还高
    if (h === undefined && height > w * 1.15 && best.size) break
    if (size > best.size) best = { size, rows, height }
    if (wide >= NAME_W && size > roomy.size) roomy = { size, rows, height }
  }
  return named && roomy.size >= best.size * 0.8 ? roomy : best
}

/** 字大约多宽，按字号的几倍算 */
const wideOf = (text: string) => [...text].reduce((n, c) => n + (c.codePointAt(0)! > 0x2e7f ? 1 : /[MWmw@]/.test(c) ? 0.95 : /[A-Z0-9]/.test(c) ? 0.7 : 0.62), 0)
/** 名字牌一行写不写得下：几号加昵称，12 号字 */
const tagFits = (p: CrowdPerson, width: number) => wideOf(tagOf(p)) * 12 + 12 <= width
/** 有一个人一行写不下，全都分两行，看着整齐 */
export const stacks = (people: readonly CrowdPerson[], width: number | readonly number[]) => people.some((p, i) => !tagFits(p, typeof width === 'number' ? width : width[i]))
/** 分两行写时昵称用多大的字，最小 8；再小也写不下的就折成两行 */
export const nameSize = (name: string, width: number) => Math.max(8, Math.min(12, Math.floor((width - 5) / Math.max(1, wideOf(name)) * 2) / 2))

/** 圆桌：第 i 个人站在哪（中心点）、多大。from 站在最下面，下一个在他左手边，和投票的圆桌一个方向。远处的小一点。
 *  人比 least 还小就排不下，给 null；force 是一定要圆桌，挤一点也排 */
export interface TownRing { size: number; /** 每人占多宽 */ cell: number; /** 每个人的名字牌最多多宽：两边空着的可以写宽一点 */ tags: number[]; /** 从远到近的先后，近的后画 */ order: number[]; at: { x: number; y: number; size: number }[] }
export const RING_MIN = 36
export const RING_TAG = 28
/** 名字牌可以伸到页边的空白里 */
const EDGE = 24
const STEPS = 360
export function townRing(n: number, w: number, h: number, max: number, from = 0, least = RING_MIN, force?: boolean): TownRing | null {
  if (n < 3 || w <= 0 || h <= 0) return null
  // e 越大越像圆角方块，四角能多站人
  const place = (size: number, e: number, tight?: boolean): TownRing | null => {
    const cell = Math.max(size * 0.94, 46), tall = size * TALL + RING_TAG, rx = Math.min((w - cell) / 2, h * 1.4), ry = (h - tall) / 2
    if (rx <= 0 || ry <= 0) return null
    const bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / e)
    const pt = Array.from({ length: STEPS + 1 }, (_, i) => { const a = (i / STEPS) * 2 * Math.PI; return { x: rx * bend(Math.sin(a)), y: -ry * bend(Math.cos(a)) } })
    const acc = [0]
    for (let i = 1; i <= STEPS; i++) acc.push(acc[i - 1] + Math.max(Math.abs(pt[i].x - pt[i - 1].x) / cell, Math.abs(pt[i].y - pt[i - 1].y) / tall))
    const at = Array.from({ length: n }, (_, i) => {
      const d = (((0.5 + (i - from) / n) % 1) + 1) % 1 * acc[STEPS]
      let k = 1
      while (k < STEPS && acc[k] < d) k++
      const r = (d - acc[k - 1]) / (acc[k] - acc[k - 1] || 1), x = pt[k - 1].x + (pt[k].x - pt[k - 1].x) * r, y = pt[k - 1].y + (pt[k].y - pt[k - 1].y) * r
      return { x: w / 2 + x, y: h / 2 + y, size: size * (0.95 + 0.05 * y / ry) }
    })
    // 前面的人的头可以稍微伸进后面的人的脚下，名字牌画在最上面，不会被挡
    return tight || at.every((a, i) => at.every((b, j) => i >= j || Math.abs(a.x - b.x) >= cell - 0.5 || Math.abs(a.y - b.y) >= tall * 0.82)) ? { size, cell, at, tags: at.map((a, i) => Math.floor(Math.min(96, 2 * Math.min(a.x, w - a.x) + EDGE, ...at.map((b, j) => (i !== j && Math.abs(a.y - b.y) < RING_TAG + 4 ? Math.abs(a.x - b.x) - 1 : 96))))), order: at.map((_, i) => i).sort((a, b) => at[a].y - at[b].y) } : null
  }
  for (let size = Math.floor(Math.min(max, h / 2.4)); size >= least; size--) for (const e of [2, 2.4, 3, 4]) { const ring = place(size, e); if (ring) return ring }
  return force ? place(least, 3, true) : null
}

/** 说书人的座位号：提名、扔道具里都是它 */
export const HOST_SEAT = 21
/** 说书人没穿装扮时的样子：默认的小人戴礼帽 */
export const TELLER_LOOK = 'look-q000101010000010100010000'
/** 名字牌：几号、昵称；说书人只写名字 */
export const tagOf = (p: CrowdPerson) => (p.seat === HOST_SEAT ? p.name : `${p.seat + 1} ${p.name}`.trim())
/** 玩家页的小镇：地平线在屏幕多高的地方（矮屏上也要在顶栏和那两行字下面），钟楼的钟在地平线上面多少 */
export const HORIZON = 'var(--horizon, max(34.5%, 266px))'
/** 大屏上房子、说书人放大几倍 */
export const TOWN_K = 'var(--town-k, 1)'
export const CLOCK_UP = 83
/** 吊在钟楼上的说书人多大 */
export const HUNG = 60

/** 穿了装扮的（存在头像里的那串字）。不用为这一句下载装扮的清单 */
export const dressed = (avatar?: string | null): avatar is string => !!avatar?.startsWith('look-')
