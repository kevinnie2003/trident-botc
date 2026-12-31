// 圆桌摆法的座位位置：座位排在椭圆上，相邻两个座位沿着椭圆走的距离一样，所以椭圆两头不会挤在一起。
// 1 号在正上方，顺时针往下数

export interface Point { x: number; y: number }

/** 椭圆上从正上方顺时针转 a 弧度的点 */
const at = (cx: number, cy: number, rx: number, ry: number, a: number): Point => ({ x: cx + rx * Math.sin(a), y: cy - ry * Math.cos(a) })

/** count 个座位在椭圆（圆心 cx、cy，横半径 rx，竖半径 ry）上的位置。turn 是顺时针转过几个座位（玩家笔记里能转） */
export function ringSeats(count: number, cx: number, cy: number, rx: number, ry: number, turn = 0): Point[] {
  if (count <= 0) return []
  // 把椭圆切成很多小段量出周长，再按周长等分
  const steps = 1024
  const along: number[] = [0]
  let prev = at(cx, cy, rx, ry, 0)
  for (let i = 1; i <= steps; i++) {
    const p = at(cx, cy, rx, ry, (2 * Math.PI * i) / steps)
    along.push(along[i - 1] + Math.hypot(p.x - prev.x, p.y - prev.y))
    prev = p
  }
  const perimeter = along[steps]
  const seats: Point[] = []
  let i = 0
  for (let k = 0; k < count; k++) {
    const want = (perimeter * ((((k + turn) % count) + count) % count)) / count
    if (along[i] > want) i = 0
    while (along[i + 1] < want) i++
    // 落在第 i 段里，按比例插值出角度
    const part = along[i + 1] === along[i] ? 0 : (want - along[i]) / (along[i + 1] - along[i])
    seats.push(at(cx, cy, rx, ry, (2 * Math.PI * (i + part)) / steps))
  }
  return seats
}

/** 官方魔典样式：token 两边的夜晚顺序号多大；圆心离 token 中心多远 */
export const nightDot = (size: number) => Math.max(18, Math.round(size * 0.25))
export const nightDotAt = (size: number) => size / 2 - nightDot(size) * 0.12

/** 名牌（座位号、昵称）那一条占多高、多宽：写在 token 下面 */
export const NAME_H = 28
export const plateWidth = (size: number) => size + 18

/** 座位图标四周要留多少：左右加起来 side，上面 top（号码），下面 bottom（名字、昵称）；挨着的两个座位横着差 gapX、竖着差 gapY 以内算叠在一起 */
export interface SeatBox { side: number; top: number; bottom: number; gapX: number; gapY: number }
/** 平时的圆桌：角色名和昵称都写在图标下面 */
export const SEAT_BOX: SeatBox = { side: 34, top: 12, bottom: 40, gapX: 20, gapY: 46 }
/** 官方魔典样式：角色名写在 token 里，下面是名牌 */
export const TOKEN_BOX: SeatBox = { side: 22, top: 9, bottom: NAME_H + 6, gapX: 22, gapY: NAME_H + 10 }

/** 一圈座位的圆心在哪、椭圆多大，图标直径 size */
export function ringShape(count: number, w: number, h: number, size: number, box: SeatBox = SEAT_BOX, turn = 0) {
  const seatW = size + box.side
  const top = size / 2 + box.top
  const bottom = size / 2 + box.bottom
  const cx = w / 2
  const cy = (top + h - bottom) / 2
  const rx = Math.max(w / 2 - seatW / 2 - 2, 80)
  const ry = Math.max((h - bottom - top) / 2, 120)
  return { cx, cy, rx, ry, seats: ringSeats(count, cx, cy, rx, ry, turn) }
}

export const overlaps = (seats: Point[], size: number, box: SeatBox) => seats.length > 2 && seats.some((p, i) => {
  const q = seats[(i + 1) % seats.length]
  return Math.abs(p.x - q.x) < size + box.gapX && Math.abs(p.y - q.y) < size + box.gapY
})

/** 官方魔典样式的座位有没有叠在一起：token 是圆的（两边挂着顺序号），下面一条名牌 */
export function tokensOverlap(seats: readonly Point[], size: number): boolean {
  const R = size / 2, half = plateWidth(size) / 2
  return seats.some((p, i) => seats.some((q, k) => {
    if (i === k) return false
    if (Math.hypot(p.x - q.x, p.y - q.y) < size + 12) return true
    // p 的名牌碰到 q 的 token、q 的名牌
    const dx = Math.max(0, Math.abs(p.x - q.x) - half), dy = Math.max(p.y + R - q.y, q.y - (p.y + R + NAME_H), 0)
    return Math.hypot(dx, dy) < R + 5 || (Math.abs(p.x - q.x) < half * 2 + 5 && Math.abs(p.y - q.y) < NAME_H)
  }))
}

/** 官方魔典样式在大屏上的圆桌多高：屏幕上给多高就用多高，窄的地方（iPad 竖着）不拉得太长 */
export const tokenRingHeight = (w: number, room: number) => Math.max(420, Math.min(Math.floor(room), Math.round(w * 1.5)))

/** 官方魔典样式在大屏上 token 多大：w 宽、h 高的地方放得下的最大的，中间留出放标记的地方；最大 128，都放不下时返回 least */
export function fitToken(count: number, w: number, h: number, least: number): number {
  for (let size = 128; size > least; size -= 4) {
    const { rx, ry, seats } = ringShape(count, w, h, size, TOKEN_BOX)
    if (Math.min(rx, ry) >= size * 1.75 && !tokensOverlap(seats, size)) return size
  }
  return least
}

/**
 * 大屏圆桌多高：按宽度算的高度，不超过屏幕上能用的高度（不然底下的座位要往下滑才看得到，中间却空着，2026-12-21）；
 * 人多、压扁了挨着的座位会叠在一起时，高到不叠为止
 */
export function wideRingHeight(count: number, w: number, room: number, size: number, box: SeatBox = SEAT_BOX): number {
  const full = Math.round(Math.max(w * 0.85, 560))
  if (room <= 0 || room >= full) return full
  const overlap = (h: number) => overlaps(ringShape(count, w, h, size, box).seats, size, box)
  let h = Math.max(Math.floor(room), 420)
  while (h < full && overlap(h)) h += 20
  return Math.min(h, full)
}

/** 座位调大以后圆桌多高：从原来的高度往上加，到相邻的座位不叠、中间还留得下东西；最多加到两倍 */
export function roomyHeight(count: number, w: number, h: number, size: number, box: SeatBox): number {
  if (w <= 0) return h
  const crowded = (x: number) => {
    const { ry, seats } = ringShape(count, w, x, size, box)
    return ry < size * 1.5 || (box === TOKEN_BOX ? tokensOverlap(seats, size) : overlaps(seats, size, box))
  }
  let to = h
  while (to < h * 2 && crowded(to)) to += 20
  return to
}

/** 圆心在 p、半径 r 的圆片压到东西多深：座位（自己的只算两边的顺序号）、名牌、已经放下的标记。others 里的圆片按半径 tagR 算 */
function depth(p: Point, r: number, own: number, seats: readonly Point[], size: number, others: readonly (readonly Point[])[], tagR: number): number {
  const R = size / 2, b = nightDot(size) / 2
  let deep = 0
  const circle = (q: Point, other: number, gap: number) => { deep = Math.max(deep, r + other + gap - Math.hypot(p.x - q.x, p.y - q.y)) }
  seats.forEach((q, i) => {
    circle(q, R, i === own ? 0 : 1)
    for (const side of [-1, 1]) circle({ x: q.x + side * nightDotAt(size), y: q.y }, b, 0)
    const dx = Math.max(0, Math.abs(p.x - q.x) - plateWidth(size) / 2), dy = Math.max(q.y + R - p.y, p.y - (q.y + R + NAME_H), 0)
    deep = Math.max(deep, r - Math.hypot(dx, dy))
    // 别人的标记离远一点，不然分不清是谁的
    others[i]?.forEach((x) => circle(x, tagR, i === own ? 0 : 4))
  })
  return deep
}

/** 从 from 朝圈中心走 near 那么远找一个不压着东西的地方，压着就往两边偏、再离远一点；怎么都压着的返回 null（must 时返回压得最少的） */
function seek(from: Point, seat: Point, center: Point, near: number, fars: readonly number[], deepAt: (p: Point) => number, must = false, farCost = 2.5): Point | null {
  const toward = Math.atan2(center.y - seat.y, center.x - seat.x)
  let best: Point | null = null, cost = Infinity
  for (let turn = 0; turn <= 105; turn += 7) {
    for (const side of turn ? [1, -1] : [1]) {
      for (const far of fars) {
        const a = toward + (side * turn * Math.PI) / 180, p = { x: from.x + Math.cos(a) * (near + far), y: from.y + Math.sin(a) * (near + far) }
        const deep = deepAt(p), c = (deep > 1 ? 1000 + deep * 100 : 0) + turn + far * farCost
        if (c < cost) { cost = c; best = p }
      }
    }
  }
  return cost < 1000 || must ? best : null
}

/** 第一个可以离座位远一点（要让开自己的名牌、顺序号），后面的一个挨一个 */
const FARS = [0, 6, 12, 18, 24, 30]

/**
 * 标记放在哪（官方魔典样式：小圆片从座位往圈里排）。先给每个座位放第一个，再放第二个，一个挨着一个。
 * 第一个再挤也要放，后面的放不下就算了，座位上写“+n”
 */
export function placeReminders(seats: readonly Point[], counts: readonly number[], center: Point, size: number, tag: number, most = 3): Point[][] {
  const r = tag / 2
  const placed: Point[][] = seats.map(() => [])
  for (let k = 0; k < most; k++) {
    seats.forEach((seat, i) => {
      if (counts[i] <= k || placed[i].length < k) return
      const p = seek(k ? placed[i][k - 1] : seat, seat, center, k ? tag + 1 : size / 2 + r + 1, k ? [0] : FARS, (q) => depth(q, r, i, seats, size, placed, r), !k)
      if (p) placed[i].push(p)
    })
  }
  return placed
}

/** 加标记的 ⊕ 放在哪：接在这个座位的标记后面；标记都放好了才放它，放不下的是 null（写在 token 角上） */
export function placePlus(seats: readonly Point[], tags: readonly (readonly Point[])[], center: Point, size: number, tag: number, plus: number): (Point | null)[] {
  const done: (Point | null)[] = []
  seats.forEach((seat, i) => {
    const last = tags[i].at(-1), r = plus / 2
    const p = seek(last ?? seat, seat, center, (last ? tag / 2 : size / 2) + r + 2, last ? [0, 4] : FARS, (q) => Math.max(
      depth(q, r, i, seats, size, tags, tag / 2), ...done.map((x) => (x ? plus + 2 - Math.hypot(q.x - x.x, q.y - x.y) : 0)),
    ), false, 0.6)
    done.push(p)
  })
  return done
}
