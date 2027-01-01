// 角色图标的小图（thumb.ts）：只缩库里的、缩一次存起来、缩不了回 404、每月有上限
import { env, exports } from 'cloudflare:workers'
import { runInDurableObject } from 'cloudflare:test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { backupDays } from '../src/daily'

const BASE = 'https://relay.test'
const lib = () => env.LIBRARY.get(env.LIBRARY.idFromName('global'))
const thumb = (u: string) => exports.default.fetch(`${BASE}/library/thumb?u=${encodeURIComponent(u)}`)

/** 往库里传一份用这些图标的剧本 */
async function upload(images: string[]) {
  const me = await env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global')).googleLogin(`thumb-${crypto.randomUUID()}`, '说书人')
  const mark = crypto.randomUUID().slice(0, 6)
  const items = images.map((image, i) => ({ id: `${mark}${i}`, name: `${mark}角色${i}`, team: ['townsfolk', 'townsfolk', 'townsfolk', 'outsider', 'minion', 'demon'][i % 6], ability: `${mark}能力${i}`, image }))
  const res = await exports.default.fetch(`${BASE}/me/library`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${me.token}` }, body: JSON.stringify({ name: mark, items }) })
  expect(res.status).toBe(200)
}

/** 一张边长 size 的花 PNG（不压缩，够大） */
async function png(size: number): Promise<Uint8Array> {
  const crcOf = (b: Uint8Array) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length), view = new DataView(out.buffer)
    view.setUint32(0, data.length)
    out.set(new TextEncoder().encode(type), 4)
    out.set(data, 8)
    view.setUint32(8 + data.length, crcOf(out.subarray(4, 8 + data.length)))
    return out
  }
  const head = new Uint8Array(13)
  new DataView(head.buffer).setUint32(0, size)
  new DataView(head.buffer).setUint32(4, size)
  head.set([8, 2], 8)
  const raw = new Uint8Array(size * (1 + size * 3)).map((_, i) => (i % (1 + size * 3) ? (i * 2654435761) >>> 24 : 0))
  const zipped = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer())
  return new Uint8Array(await new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zipped), chunk('IEND', new Uint8Array())]).arrayBuffer())
}

/** 假的图床，记下被取了几次 */
function host(files: Record<string, Uint8Array | string>) {
  const asked: string[] = [], real = globalThis.fetch
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    if (!url.includes('pics.test')) return real(input as RequestInfo, init)
    asked.push(url)
    return files[url] === undefined ? new Response('no', { status: 403 }) : new Response(files[url])
  })
  return asked
}

describe('图标小图', () => {
  afterEach(() => { vi.restoreAllMocks() })
  const at = (name: string) => `https://pics.test/${crypto.randomUUID().slice(0, 8)}/${name}.png`

  it('大图缩成 200 以内的 webp，跨站能读，只取一次原图；本来就小的照原样', async () => {
    const big = at('大图 1'), small = at('small'), tiny = (await png(20))
    await upload([big, small, big, big, big, big])
    const asked = host({ [new URL(big).href]: await png(400), [big]: await png(400), [small]: tiny })
    const res = await thumb(big)
    expect([res.status, res.headers.get('Content-Type'), res.headers.get('Access-Control-Allow-Origin')]).toEqual([200, 'image/webp', '*'])
    const info = await env.IMAGES.info(new Blob([await res.arrayBuffer()]).stream()) as { width: number }
    expect(info.width).toBe(200)
    await caches.default.delete(new Request(`${BASE}/library/thumb?u=${encodeURIComponent(big)}`))
    expect((await thumb(big)).status).toBe(200)
    expect(asked).toHaveLength(1)
    const s = await thumb(small)
    expect([s.headers.get('Content-Type'), (await s.arrayBuffer()).byteLength]).toEqual(['image/png', tiny.byteLength])
  })

  it('不在库里的不去取；打不开、不是图片的回 404', async () => {
    const closed = at('closed'), svg = at('svg'), other = at('other')
    await upload([closed, svg, closed, closed, closed, closed])
    const asked = host({ [svg]: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', [other]: await png(20) })
    for (const u of [closed, svg, other, 'javascript:alert(1)', '']) expect((await thumb(u)).status).toBe(404)
    expect(asked).toEqual([closed, svg])
  })

  it('这个月的次数用完就不缩；小图不算备份的日期', async () => {
    const big = at('late')
    await upload([big, big, big, big, big, big])
    host({ [big]: await png(400) })
    const month = new Date().toISOString().slice(0, 7)
    await runInDurableObject(lib(), (_o, state) => { state.storage.sql.exec('INSERT OR REPLACE INTO thumbs (month, n) VALUES (?, 4500)', month) })
    expect((await thumb(big)).status).toBe(404)
    await runInDurableObject(lib(), (_o, state) => { state.storage.sql.exec('DELETE FROM thumbs') })
    await env.BACKUP.put('thumb/abc', 'x')
    await env.BACKUP.put('2027-01-01/accounts.json.gz', 'x')
    expect(await backupDays(env.BACKUP)).toEqual(['2027-01-01'])
  })
})
