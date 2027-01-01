import { afterEach, describe, expect, it, vi } from 'vitest'
import { iconFor, iconFull, iconThumb } from './iconThumb'

describe('图标小图', () => {
  afterEach(() => { vi.unstubAllEnvs() })
  it('别的图床由中转缩，能换回原图；中转自己的图、嵌着的图不动', () => {
    vi.stubEnv('VITE_RELAY_URL', 'https://relay.test')
    const u = 'https://i.postimg.cc/fWtV5d4k/洗衣妇 1.png?a=1&b=2', small = iconThumb(u)
    expect(new URL(small).searchParams.get('u')).toBe(u)
    expect(small.startsWith('https://relay.test/library/thumb?u=')).toBe(true)
    expect([iconFull(small), iconThumb(small), iconFor(u, 300)]).toEqual([u, small, u])
    // bloodstar 不让中转取图，直接用原图
    for (const same of ['https://www.bloodstar.xyz/p/a/b/c.png', 'https://relay.test/library/abc/icon/0?v=1', 'data:image/png;base64,AAAA', '']) expect(iconThumb(same)).toBe(same)
  })
  it('集石的两个网站换成小图，能换回原图；别的不动', () => {
    const wiki = 'https://clocktower-wiki.gstonegames.com/images/7/78/Vortox.png', oss = 'https://oss.gstonegames.com/data_file/clocktower/role_icon/vortox.png'
    expect(iconThumb(wiki)).toBe('https://clocktower-wiki.gstonegames.com/images/thumb/7/78/Vortox.png/180px-Vortox.png')
    expect(iconThumb(oss)).toBe(`${oss}?x-oss-process=image/resize,w_160/format,webp`)
    for (const u of [wiki, oss]) { expect(iconFull(iconThumb(u))).toBe(u); expect(iconThumb(iconThumb(u))).toBe(iconThumb(u)) }
    // 画得大的用原图
    expect([iconFor(oss, 60), iconFor(oss, 300)]).toEqual([iconThumb(oss), oss])
    for (const u of ['https://i.postimg.cc/fWtV5d4k/diy.png', 'data:image/png;base64,AAAA', '', `${oss}?a=1`]) { expect(iconThumb(u)).toBe(u); expect(iconFull(u)).toBe(u) }
  })
})
