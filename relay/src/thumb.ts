// 剧本库里角色图标的小图（GET /library/thumb?u=原图网址）。很多图床的原图一张几百 KB，首页一屏就要下一两 MB（2027-01-01）。
// 缩好的存进 R2 的 thumb/，同一张只缩一次；缩不了的（不在库里、原图打不开、这个月的次数用完）回 404，网页自己换回原图（ui/iconThumb.ts）
import { libraryOf, type Library } from './library'

type ThumbEnv = { LIBRARY: DurableObjectNamespace<Library>; BACKUP?: R2Bucket; IMAGES?: ImagesBinding }

/** 缩到多大。网页上画得再大就用原图 */
const SIZE = 200
/** 本来就这么小的直接存，不占每月的次数 */
const SMALL = 15_000
const MAX_ORIGINAL = 15_000_000
const HOUR = 3600, DAY = 24 * HOUR

const respond = (body: BodyInit | null, type: string, seconds: number) => new Response(body, {
  status: body ? 200 : 404,
  headers: { 'Content-Type': type, 'Cache-Control': `public, max-age=${seconds}`, 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' },
})

/** 看开头几个字节认是什么图：有的图床写的类型不对；svg 里能写脚本，不收 */
function typeOf(b: Uint8Array): string {
  const s = String.fromCharCode(...b.subarray(0, 12))
  if (s.startsWith('\x89PNG')) return 'image/png'
  if (s.startsWith('\xff\xd8\xff')) return 'image/jpeg'
  if (s.startsWith('GIF8')) return 'image/gif'
  return s.startsWith('RIFF') && s.slice(8) === 'WEBP' ? 'image/webp' : ''
}

async function shrink(env: ThumbEnv, url: string): Promise<{ data: ArrayBuffer; type: string } | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  if (!res.ok || Number(res.headers.get('Content-Length') ?? 0) > MAX_ORIGINAL) { await res.body?.cancel(); return null }
  const data = await res.arrayBuffer(), type = typeOf(new Uint8Array(data))
  if (!type || data.byteLength > MAX_ORIGINAL) return null
  if (data.byteLength <= SMALL) return { data, type }
  if (!env.IMAGES || !(await libraryOf(env).useThumb(new Date().toISOString().slice(0, 7)))) return null
  const out = await env.IMAGES.input(new Blob([data]).stream()).transform({ width: SIZE, height: SIZE, fit: 'scale-down' }).output({ format: 'image/webp' })
  return { data: await out.response().arrayBuffer(), type: 'image/webp' }
}

export async function iconThumb(request: Request, env: ThumbEnv): Promise<Response> {
  const at = new URL(request.url), url = at.searchParams.get('u') ?? ''
  if (!/^https?:\/\//i.test(url) || url.length > 2000) return respond(null, 'text/plain', HOUR)
  const key = new Request(`${at.origin}/library/thumb?u=${encodeURIComponent(url)}`)
  const hit = await caches.default.match(key)
  if (hit) return hit
  const make = async () => {
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url)))].map((b) => b.toString(16).padStart(2, '0')).join('')
    const name = `thumb/${hash}`, kept = await env.BACKUP?.get(name)
    if (kept) return respond(await kept.arrayBuffer(), kept.httpMetadata?.contentType ?? 'image/webp', 365 * DAY)
    // 不在库里的过一小时再问：剧本可能刚传上来
    if (!(await libraryOf(env).hasIcon(url))) return respond(null, 'text/plain', HOUR)
    try {
      const made = await shrink(env, url)
      if (!made) return respond(null, 'text/plain', DAY)
      await env.BACKUP?.put(name, made.data, { httpMetadata: { contentType: made.type } })
      return respond(made.data, made.type, 365 * DAY)
    } catch (e) {
      console.log('thumb failed', url.slice(0, 200), String(e))
      return respond(null, 'text/plain', DAY)
    }
  }
  const res = await make()
  await caches.default.put(key, res.clone())
  return res
}
