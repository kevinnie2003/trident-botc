import { describe, expect, it } from 'vitest'
import { fitToken, nightDot, nightDotAt, overlaps, placePlus, placeReminders, ringSeats, ringShape, roomyHeight, SEAT_BOX, TOKEN_BOX, tokensOverlap, wideRingHeight } from './ringLayout'

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

describe('ringSeats', () => {
  it('转几格：每个座位顺时针挪到后面几个座位的位置，转一整圈回到原处', () => {
    const at = (turn: number) => ringSeats(12, 180, 280, 140, 230, turn).map((p) => [Math.round(p.x), Math.round(p.y)])
    const still = at(0)
    expect(at(3)).toEqual(still.map((_, i) => still[(i + 3) % 12]))
    expect(at(12)).toEqual(still)
    expect(at(-2)).toEqual(still.map((_, i) => still[(i + 10) % 12]))
  })

  it('没有座位时是空的', () => {
    expect(ringSeats(0, 100, 100, 80, 50)).toEqual([])
  })

  it('1 号在正上方，往右（顺时针）排', () => {
    const s = ringSeats(8, 200, 300, 150, 250)
    expect(s[0].x).toBeCloseTo(200)
    expect(s[0].y).toBeCloseTo(50)
    expect(s[1].x).toBeGreaterThan(200)
    expect(s[4].y).toBeGreaterThan(300)
  })

  it('每个座位都在椭圆上', () => {
    for (const p of ringSeats(13, 0, 0, 120, 300)) {
      expect((p.x / 120) ** 2 + (p.y / 300) ** 2).toBeCloseTo(1, 3)
    }
  })

  it('手机上那种竖长的椭圆，相邻座位的间距也差不多', () => {
    for (const n of [8, 12, 15, 20]) {
      const s = ringSeats(n, 0, 0, 150, 300)
      const gaps = s.map((p, i) => dist(p, s[(i + 1) % n]))
      expect(Math.max(...gaps) / Math.min(...gaps)).toBeLessThan(1.15)
    }
  })
})

describe('wideRingHeight（大屏圆桌的高度）', () => {
  it('不超过屏幕上能用的高度，所有座位都看得到', () => {
    // 1280×800、1440×900 的电脑，8 人局
    expect(wideRingHeight(8, 820, 640, 70)).toBe(640)
    expect(wideRingHeight(8, 960, 740, 70)).toBe(740)
  })

  it('能用的高度够时照旧按宽度算', () => {
    expect(wideRingHeight(8, 700, 900, 70)).toBe(595)
    expect(wideRingHeight(8, 700, 0, 70)).toBe(595)
  })

  it('人多、屏幕矮时高到座位不叠为止', () => {
    const h = wideRingHeight(20, 700, 420, 48)
    expect(h).toBeGreaterThan(420)
    const { seats } = ringShape(20, 700, h, 48)
    if (h < 595) for (let i = 0; i < 20; i++) {
      const a = seats[i], b = seats[(i + 1) % 20]
      expect(Math.abs(a.x - b.x) >= 68 || Math.abs(a.y - b.y) >= 94).toBe(true)
    }
  })
})

describe('placeReminders（圈里的标记放哪）', () => {
  // 手机上的大小，每个座位都有两个标记
  const place = (count: number, size: number, each: number) => {
    const { cx, cy, seats } = ringShape(count, 355, 568, size, TOKEN_BOX)
    return { seats, tags: placeReminders(seats, seats.map(() => each), { x: cx, y: cy }, size, 38) }
  }

  it('每个座位至少放得下一个，紧挨着自己的座位', () => {
    for (const [count, size] of [[8, 78], [10, 70], [12, 62], [15, 54]] as const) {
      const { seats, tags } = place(count, size, 1)
      tags.forEach((t, i) => {
        expect(t).toHaveLength(1)
        expect(dist(t[0], seats[i])).toBeLessThan(size / 2 + 19 + 33)
      })
    }
  })

  it('标记之间不叠，也不压着别的座位和夜晚顺序号', () => {
    for (const [count, size] of [[8, 78], [12, 62]] as const) {
      const { seats, tags } = place(count, size, 2)
      const all = tags.flatMap((t, i) => t.map((p) => ({ p, i })))
      all.forEach((a, k) => {
        all.slice(k + 1).forEach((b) => expect(dist(a.p, b.p)).toBeGreaterThan(36))
        seats.forEach((q, i) => {
          if (i !== a.i) expect(dist(a.p, q)).toBeGreaterThan(size / 2 + 18)
          for (const side of [-1, 1]) expect(dist(a.p, { x: q.x + side * nightDotAt(size), y: q.y })).toBeGreaterThan(19 + nightDot(size) / 2 - 2)
        })
      })
    }
  })

  it('没有标记的座位不放，最多放三个', () => {
    const { cx, cy, seats } = ringShape(8, 355, 568, 78, TOKEN_BOX)
    const tags = placeReminders(seats, [0, 5, 0, 0, 0, 0, 0, 0], { x: cx, y: cy }, 78, 48)
    expect(tags.map((t) => t.length)).toEqual([0, 3, 0, 0, 0, 0, 0, 0])
  })

  it('加标记的 ⊕ 接在标记后面，不压着座位、标记和别的 ⊕', () => {
    const { cx, cy, seats } = ringShape(8, 900, 700, 116, TOKEN_BOX), center = { x: cx, y: cy }
    const tags = placeReminders(seats, [2, 0, 1, 0, 0, 3, 0, 1], center, 116, 63)
    const plus = placePlus(seats, tags, center, 116, 63, 33)
    plus.forEach((p, i) => {
      expect(p).not.toBeNull()
      seats.forEach((q) => expect(dist(p!, q)).toBeGreaterThan(58 + 15))
      tags.flat().forEach((q) => expect(dist(p!, q)).toBeGreaterThan(31.5 + 15))
      plus.slice(i + 1).forEach((q) => expect(dist(p!, q!)).toBeGreaterThan(33))
    })
  })
})

describe('fitToken（官方魔典样式在大屏上多大）', () => {
  it('人少的大，人多的小，座位和名牌不叠', () => {
    for (const [w, room] of [[960, 740], [820, 640], [700, 560]] as const) {
      let last = 999
      for (const n of [5, 8, 12, 15, 20]) {
        const size = fitToken(n, w, room, 48)
        expect(size).toBeLessThanOrEqual(last)
        last = size
        if (size === 48) continue
        expect(tokensOverlap(ringShape(n, w, room, size, TOKEN_BOX).seats, size)).toBe(false)
      }
    }
    expect(fitToken(8, 960, 740, 48)).toBeGreaterThanOrEqual(100)
    expect(fitToken(15, 820, 640, 59)).toBeGreaterThanOrEqual(76)
    // 上下、斜着挨着的：名牌压到下面的 token 也算叠
    expect(tokensOverlap([{ x: 0, y: 0 }, { x: 0, y: 125 }], 100)).toBe(true)
    expect(tokensOverlap([{ x: 0, y: 0 }, { x: 0, y: 140 }], 100)).toBe(false)
  })
})

describe('调大座位以后的圆桌高度', () => {
  it('5 到 20 人、放大到 150%：座位不叠在一起；放不下时最多加到两倍', () => {
    for (const box of [SEAT_BOX, TOKEN_BOX]) for (let n = 5; n <= 20; n++) {
      const w = 1000, size = 100, h = roomyHeight(n, w, 600, size, box)
      expect(h).toBeGreaterThanOrEqual(600)
      expect(h).toBeLessThanOrEqual(1220)
      if (h < 1200) { const { seats } = ringShape(n, w, h, size, box); expect(box === TOKEN_BOX ? tokensOverlap(seats, size) : overlaps(seats, size, box)).toBe(false) }
    }
  })
  it('本来就放得下的不加高', () => expect(roomyHeight(5, 1000, 900, 60, SEAT_BOX)).toBe(900))
})
