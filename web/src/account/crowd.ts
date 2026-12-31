// 一群人站在一起怎么排：分几排、每排几个、多大。只算数，画在 LookCrowd.tsx
export interface CrowdPerson {
  /** 座位，从 0 开始 */
  seat: number
  name: string
  avatar?: string
}

/** 小人全身的高是宽的几倍；名字牌占多高 */
export const TALL = 1.43
export const TAG = 22

/** 在 w×h 里排 n 个人，人尽量大，不超过 max。rows 从后排到前排，前排站满，多出来的在后排；h 不给就按人的大小要多高给多高 */
export function crowdLayout(n: number, w: number, h: number | undefined, max: number): { size: number; rows: number[]; height: number } {
  let best = { size: 0, rows: [] as number[], height: 0 }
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
  }
  return best
}

/** 穿了装扮的（存在头像里的那串字）。不用为这一句下载装扮的清单 */
export const dressed = (avatar?: string | null): avatar is string => !!avatar?.startsWith('look-')
