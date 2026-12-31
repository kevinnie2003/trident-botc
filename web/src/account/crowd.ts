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

/** 说书人的座位号：提名、扔道具里都是它 */
export const HOST_SEAT = 21
/** 说书人没穿装扮时的样子：默认的小人戴礼帽 */
export const TELLER_LOOK = 'look-q000101010000010100010000'
/** 名字牌：几号、昵称；说书人只写名字 */
export const tagOf = (p: CrowdPerson) => (p.seat === HOST_SEAT ? p.name : `${p.seat + 1} ${p.name}`.trim())
/** 玩家页的小镇：地平线在屏幕多高的地方（矮屏上也要在顶栏和那两行字下面），钟楼的钟在地平线上面多少 */
export const HORIZON = 'var(--horizon, max(37%, 288px))'
/** 大屏上房子、说书人放大几倍 */
export const TOWN_K = 'var(--town-k, 1)'
export const CLOCK_UP = 83
/** 吊在钟楼上的说书人多大 */
export const HUNG = 60

/** 穿了装扮的（存在头像里的那串字）。不用为这一句下载装扮的清单 */
export const dressed = (avatar?: string | null): avatar is string => !!avatar?.startsWith('look-')
