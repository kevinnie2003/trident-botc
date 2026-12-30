// 圆桌摆法的座位位置：座位排在椭圆上，相邻两个座位沿着椭圆走的距离一样，所以椭圆两头不会挤在一起。
// 1 号在正上方，顺时针往下数

export interface Point { x: number; y: number }

/** 椭圆上从正上方顺时针转 a 弧度的点 */
const at = (cx: number, cy: number, rx: number, ry: number, a: number): Point => ({ x: cx + rx * Math.sin(a), y: cy - ry * Math.cos(a) })

/** count 个座位在椭圆（圆心 cx、cy，横半径 rx，竖半径 ry）上的位置 */
export function ringSeats(count: number, cx: number, cy: number, rx: number, ry: number): Point[] {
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
    const want = (perimeter * k) / count
    while (along[i + 1] < want) i++
    // 落在第 i 段里，按比例插值出角度
    const part = along[i + 1] === along[i] ? 0 : (want - along[i]) / (along[i + 1] - along[i])
    seats.push(at(cx, cy, rx, ry, (2 * Math.PI * (i + part)) / steps))
  }
  return seats
}

/** 角上的号码、加号多大；圆心离 token 左上角、右上角多远 */
export const badgeSize = (size: number) => Math.max(22, Math.round(size * 0.34))
export const BADGE_OUT = 4

/** 昵称那一行多高：写在 token 下面 */
export const NAME_H = 18

/** 座位图标四周要留多少：左右加起来 side，上面 top（号码），下面 bottom（名字、昵称）；挨着的两个座位横着差 gapX、竖着差 gapY 以内算叠在一起 */
export interface SeatBox { side: number; top: number; bottom: number; gapX: number; gapY: number }
/** 平时的圆桌：角色名和昵称都写在图标下面 */
export const SEAT_BOX: SeatBox = { side: 34, top: 12, bottom: 40, gapX: 20, gapY: 46 }
/** 官方魔典样式：角色名写在 token 里，下面只有昵称 */
export const TOKEN_BOX: SeatBox = { side: 14, top: 8, bottom: NAME_H + 6, gapX: 14, gapY: NAME_H + 6 }

/** 一圈座位的圆心在哪、椭圆多大，图标直径 size */
export function ringShape(count: number, w: number, h: number, size: number, box: SeatBox = SEAT_BOX) {
  const seatW = size + box.side
  const top = size / 2 + box.top
  const bottom = size / 2 + box.bottom
  const cx = w / 2
  const cy = (top + h - bottom) / 2
  const rx = Math.max(w / 2 - seatW / 2 - 2, 80)
  const ry = Math.max((h - bottom - top) / 2, 120)
  return { cx, cy, rx, ry, seats: ringSeats(count, cx, cy, rx, ry) }
}

/**
 * 大屏圆桌多高：按宽度算的高度，不超过屏幕上能用的高度（不然底下的座位要往下滑才看得到，中间却空着，2026-12-21）；
 * 人多、压扁了挨着的座位会叠在一起时，高到不叠为止
 */
export function wideRingHeight(count: number, w: number, room: number, size: number, box: SeatBox = SEAT_BOX): number {
  const full = Math.round(Math.max(w * 0.85, 560))
  if (room <= 0 || room >= full) return full
  const overlap = (h: number) => {
    const { seats } = ringShape(count, w, h, size, box)
    return seats.length > 2 && seats.some((p, i) => {
      const q = seats[(i + 1) % seats.length]
      return Math.abs(p.x - q.x) < size + box.gapX && Math.abs(p.y - q.y) < size + box.gapY
    })
  }
  let h = Math.max(Math.floor(room), 420)
  while (h < full && overlap(h)) h += 20
  return Math.min(h, full)
}

/**
 * 标记放在哪（官方魔典样式：小圆片从座位往圈里排）。先给每个座位放第一个，再放第二个，一个挨着一个。
 * 朝圈中心放，会压到别的座位、昵称、别人的标记时往两边偏一偏；怎么偏都压着的就不放了，座位上写“+n”
 */
export function placeReminders(seats: readonly Point[], counts: readonly number[], center: Point, size: number, tag: number, most = 3): Point[][] {
  const r = tag / 2, R = size / 2, b = badgeSize(size) / 2
  const placed: Point[][] = seats.map(() => [])
  // 压到多深：座位（自己的只算角上的号码、加号）、昵称、已经放下的标记
  const hit = (p: Point, own: number) => {
    let deep = 0
    const circle = (q: Point, other: number, gap: number) => { deep = Math.max(deep, r + other + gap - Math.hypot(p.x - q.x, p.y - q.y)) }
    seats.forEach((q, i) => {
      if (i !== own) circle(q, R, 1)
      for (const side of [-1, 1]) circle({ x: q.x + side * (R + BADGE_OUT - b), y: q.y - R - BADGE_OUT + b }, b, 0)
      // 昵称：token 底下的一条，宽不过 token
      const dx = Math.max(0, Math.abs(p.x - q.x) - R * 0.8), dy = Math.max(q.y + R - p.y, p.y - (q.y + R + NAME_H - 3), 0)
      deep = Math.max(deep, r - Math.hypot(dx, dy))
      // 别人的标记离远一点，不然分不清是谁的
      placed[i].forEach((x) => circle(x, r, i === own ? 0 : 4))
    })
    return deep
  }
  for (let k = 0; k < most; k++) {
    seats.forEach((seat, i) => {
      if (counts[i] <= k || placed[i].length < k) return
      const from = k ? placed[i][k - 1] : seat, near = k ? tag + 1 : R + r + 1
      const toward = Math.atan2(center.y - seat.y, center.x - seat.x)
      let best: Point | null = null, cost = Infinity
      for (let turn = 0; turn <= 105; turn += 7) {
        for (const side of turn ? [1, -1] : [1]) {
          // 第一个可以离座位远一点（要让开自己的昵称），后面的一个挨一个
          for (const far of k ? [0] : [0, 6, 12, 18, 24]) {
            const a = toward + (side * turn * Math.PI) / 180, p = { x: from.x + Math.cos(a) * (near + far), y: from.y + Math.sin(a) * (near + far) }
            const deep = hit(p, i), c = (deep > 1 ? 1000 + deep * 100 : 0) + turn + far * 2.5
            if (c < cost) { cost = c; best = p }
          }
        }
      }
      // 第一个再挤也要放，后面的放不下就算了
      if (best && (cost < 1000 || !k)) placed[i].push(best)
    })
  }
  return placed
}
