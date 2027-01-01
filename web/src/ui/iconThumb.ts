// 角色图标的小图：原图一张一两百 KB，一页几十个很慢。集石的让它自己的服务器给缩好的（几 KB 到十几 KB），
// 别的图床的由中转缩（relay/src/thumb.ts，只缩剧本库里有的），取不到再用原图
import { relayURL } from '../net/relayURL'

const WIKI = /^(https:\/\/clocktower-wiki\.gstonegames\.com\/images)\/(\w\/\w\w\/)([^/?]+\.(?:png|jpe?g))$/i
/** 它只认几种边长：120、180 都有，150、200、300 有的图没有，会回一个网页 */
const WIKI_THUMB = /^(https:\/\/clocktower-wiki\.gstonegames\.com\/images)\/thumb\/(\w\/\w\w\/)([^/?]+)\/180px-[^/]+$/i
const OSS = /^https:\/\/oss\.gstonegames\.com\/[^?]+$/
const OSS_QUERY = '?x-oss-process=image/resize,w_160/format,webp'

/** 拒绝中转来取图的图床（回 403、456），问了也白问，直接用原图 */
const CLOSED = /^https?:\/\/(?:www\.bloodstar\.xyz|img\.cdn1\.vip|cdn\.nlark\.com)\//i

const ours = () => { const r = relayURL(); return r && `${r}/library/thumb?u=` }

/** 边长 160 到 200 的小图的网址；嵌在剧本里的、中转自己的图照原样 */
export function iconThumb(url: string): string {
  if (OSS.test(url)) return url + OSS_QUERY
  if (url.endsWith(OSS_QUERY) || WIKI_THUMB.test(url)) return url
  if (WIKI.test(url)) return url.replace(WIKI, '$1/thumb/$2$3/180px-$3')
  if (CLOSED.test(url)) return url
  const prefix = ours()
  return prefix && /^https?:\/\//i.test(url) && !url.startsWith(relayURL()!) ? prefix + encodeURIComponent(url) : url
}

/** 画这么大（CSS 像素）时用哪张：小图不到 200 像素，画大图标（发到手机上的角色牌这类）用原图 */
export const iconFor = (url: string, size: number): string => (size * (globalThis.devicePixelRatio || 1) > 240 ? iconFull(url) : iconThumb(url))

/** 小图取不到时用的原图；不是小图就照原样 */
export const iconFull = (url: string): string => {
  const prefix = ours()
  if (prefix && url.startsWith(prefix)) return decodeURIComponent(url.slice(prefix.length))
  return url.endsWith(OSS_QUERY) ? url.slice(0, -OSS_QUERY.length) : url.replace(WIKI_THUMB, '$1/$2$3')
}

/** 先把图标下载好（和 CachedImage 画 size 这么大时取的是同一张），显示时不用等 */
export function preloadIcon(url: string, size = 50) {
  if (!url) return
  const img = new Image(), full = iconFull(url), first = iconFor(url, size)
  img.referrerPolicy = 'no-referrer'
  if (first !== full) img.onerror = () => { img.onerror = null; img.src = full }
  img.src = first
}
