// 颜色画死的衣服、帽子也能换色：写下每件的主色，换的时候把和主色同一色系的一起换掉，明暗照旧；金边、花纹这些别的颜色不动。
// 没换过的是原色（look.ts 的 TINT）。加了新的衣服、帽子，画里没用 @c 的要在这里写上主色（测试会查）
type HSL = { h: number; s: number; l: number; /** 鲜艳程度 */ c: number }
export const TINT_MAIN: Record<string, string> = Object.fromEntries(`
wear.gold d9a53a wear.star 2a2f6e wear.story 3b1f4a wear.chef fdfaf3 wear.monk 7a5230 wear.ninja 23222d wear.pirate 7d1f2b wear.royal 7d1f2b wear.prison f4efe6 wear.sheet f2f0ea wear.mummy e6dcc4 wear.bones 1c1a22
wear.detective b08a58 wear.redcape c02b35 wear.farmer 44648e wear.bard 2f7a68 wear.priest fbf6ea wear.maid 26242e wear.patchwork 8a5a34 wear.champion fbf6ea wear.fiendarmor 19090f wear.seerrobe 35308c wear.clockcoat 2a2440
wear.gildtux 221f30 wear.kimono f29ab6 wear.moongown a9bdf2 wear.dragonrobe b3202c wear.aurora 2fa8a0 wear.phoenixrobe c42a2c wear.abyssarmor 125070 wear.frostgown 9fd0f6 wear.petalgown ff8ab8 wear.lavaarmor 2c2028
wear.sailor 2c3a78 wear.qipao f2f7ff wear.general 8e1420 wear.fairy 7ad07a wear.rocker 221f2c wear.starpajama 4f5cb8 wear.witchgown 3a1c5c wear.spacesuit f0f3fa wear.seraphrobe eef4ff wear.reaperrobe 0c1614 wear.neonjacket 1d1838
wear.immortalrobe f4fbfa wear.thunderarmor 3a3578 wear.swimsuit 1f9fd0 wear.quiltcoat 232a45 wear.roninrobe 3c4a5e wear.voltcoat 1c2030
hat.wreath f2a0b4 hat.deer a9814e hat.sprout 6cb35e hat.clip ffd98a hat.nightcap 5c74b8 hat.laurel c9982c hat.halo ffd98a hat.horns c8352e hat.witch 3b2a5c hat.demoncrown 1d1720 hat.firecrown e2552b hat.cloud 7d8696 hat.sun ffc24a
hat.arrow c8352e hat.catears f0a0a8 hat.bunny fbf6ee hat.viking 6d7683 hat.pumpkin d9702a hat.propeller c8352e hat.candles fbf0d4 hat.tower 4a4456 hat.apple c8352e hat.grad 36323f hat.starcrown f0c95a hat.antlers 8a6440 hat.target c8352e
hat.crown e0b04a hat.jester c8352e hat.chefhat fdfaf3 hat.cowboy 8a5a34 hat.mitre fbf6ea hat.veil f4eef4 hat.tricorn 3f4d78 hat.mayor 3b2a22 hat.nurse fbf7ee hat.moon f6ecd2 hat.hatter 2f6a5a hat.fiendcrown a81f2a hat.seercrown 5a48b8
hat.clockcrown e2ab3c hat.icecrown 8fdcff hat.goldrose ffe08a hat.peacock 123a4a hat.stormcrown 3a3f5c hat.butterflies f0a04a hat.phoenixcrown f0c558 hat.brokenhalo ffe08a hat.abysscrown c84a68 hat.frostcrown 8fc8f4 hat.antlerwreath 7a5230
hat.planets c8b0ff hat.songbirds 7a5230 hat.tiara e8ecf6 hat.spacehelmet f0f3fa hat.partyhat ff8ac0 hat.foxears f08a3a hat.kabuto a5242a hat.thorns b06a78 hat.headphones 2a2838 hat.seraphcrown ffe08a hat.skullcrown e8ecdc hat.neonvisor 1d1838
hat.jadecrown 2a8a74 hat.thunderhelm 8a84e0 hat.sunhat 1f9fd0 hat.bamboohat c9a25c`.trim().split(/\s+/).reduce<[string, string][]>((o, x, i, l) => (i % 2 ? [...o, [l[i - 1], `#${x}`]] : o), []))

const hsl = (hex: string): HSL => {
  const x = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex, [r, g, b] = [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255)
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), c = hi - lo, l = (hi + lo) / 2
  const h = !c ? 0 : hi === r ? ((g - b) / c + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4
  return { h: h * 60, s: c ? c / (1 - Math.abs(2 * l - 1)) : 0, l, c }
}
const hexOf = (h: number, s: number, l: number) => '#' + [0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0') }).join('')
/** 和主色是不是一个色系：主色是黑白灰的看明暗，有颜色的看色相 */
const alike = (x: HSL, m: HSL) => (m.c < 0.12 ? x.c < 0.16 && Math.abs(x.l - m.l) < 0.24
  : x.c > 0.05 && Math.min(Math.abs(x.h - m.h), 360 - Math.abs(x.h - m.h)) < 28 && Math.abs(x.l - m.l) < 0.32 && Math.abs(x.c - m.c) < 0.24)

/** 把一种颜色换成新的：不是一个色系的原样返回 */
export function tinter(main: string, to: string): (hex: string) => string {
  const m = hsl(main), t = hsl(to), done = new Map<string, string>()
  return (hex) => {
    let out = done.get(hex)
    if (!out) {
      const x = hsl(hex)
      out = alike(x, m) ? hexOf(t.h, t.s, Math.max(0.05, Math.min(0.96, t.l + (x.l - m.l) * 0.9))) : hex
      done.set(hex, out)
    }
    return out
  }
}
