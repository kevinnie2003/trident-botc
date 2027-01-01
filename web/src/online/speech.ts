// 录音交出去之前的处理（纯函数，测试在 speech.test.ts）：把离得远的人声放大、写成 WAV。
// 手机放在桌上时，说书人离得近、玩家离得远，声音能差十几倍
/** 交给转文字的采样率 */
export const RATE = 16_000
/** 按多长一小格看音量 */
const FRAME = RATE / 20
/** 比这还小的当没有声音（麦克风自己的底噪） */
const SILENT = 0.0012
/** 放大到大约这么响，最多放大几倍 */
const TARGET = 0.09
const MAX_GAIN = 16

function levels(pcm: Float32Array): Float32Array {
  const out = new Float32Array(Math.max(1, Math.ceil(pcm.length / FRAME)))
  for (let f = 0; f < out.length; f++) {
    const from = f * FRAME, to = Math.min(pcm.length, from + FRAME)
    let sum = 0
    for (let i = from; i < to; i++) sum += pcm[i] * pcm[i]
    out[f] = Math.sqrt(sum / Math.max(1, to - from))
  }
  return out
}

const at = (sorted: Float32Array, p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]

/** 静下来多久算停顿（秒） */
const PAUSE = 0.3

/**
 * 什么时候断开、另开一段：录够 from 秒以后，碰到停顿就断，一直没有停顿录到 to 秒也断。一小块一小块喂声音，返回 true 就断。
 * 停不停顿和这一段自己比，不看绝对的响度，吵的屋子、离得远的人一样用；越接近 to 要求越松
 */
export function pauseFinder(from: number, to: number): (pcm: Float32Array, rate: number) => boolean {
  const past: number[] = []
  const recent: { level: number; sec: number }[] = []
  let t = 0
  return (pcm, rate) => {
    let sum = 0
    for (const v of pcm) sum += v * v
    const sec = pcm.length / rate
    t += sec
    recent.push({ level: Math.sqrt(sum / Math.max(1, pcm.length)), sec })
    while (recent.slice(1).reduce((a, r) => a + r.sec, 0) >= PAUSE) recent.shift()
    const loud = Math.max(...recent.map((r) => r.level))
    past.push(loud)
    if (t < from) return false
    if (t >= to) return true
    // 和这一段里最静的时候比：和平常说话的响度比的话，离得远的人说话也会被当成停顿
    const quiet = Math.max(SILENT, at(Float32Array.from(past).sort(), 0.02))
    return loud <= quiet * (1.3 + 1.2 * (t - from) / (to - from))
  }
}

/** 小声的地方放大、响的地方不动：跟着这一秒左右的音量慢慢变，不把停顿时的底噪也放得一样响 */
export function levelSpeech(pcm: Float32Array): Float32Array {
  const lv = levels(pcm)
  const floor = Math.max(SILENT, at(lv.slice().sort(), 0.1))
  const n = lv.length
  // 前后各半秒里最响的那一格定放大几倍；比底噪响不了多少的地方少放大一些
  const gain = new Float32Array(n)
  for (let f = 0; f < n; f++) {
    let peak = 0
    for (let k = Math.max(0, f - 10); k <= Math.min(n - 1, f + 10); k++) peak = Math.max(peak, lv[k])
    gain[f] = Math.max(1, Math.min(MAX_GAIN, TARGET / Math.max(peak, floor * 1.5)))
  }
  const out = new Float32Array(pcm.length)
  let g = gain[0]
  for (let i = 0; i < pcm.length; i++) {
    const want = gain[Math.floor(i / FRAME)]
    // 突然变响时马上降下来，不爆音；变小声时慢慢升上去
    g += (want - g) * (want < g ? 0.01 : 0.0004)
    const v = pcm[i] * g
    out[i] = Math.abs(v) <= 0.8 ? v : Math.sign(v) * (0.8 + 0.2 * Math.tanh((Math.abs(v) - 0.8) / 0.2))
  }
  return out
}

/** 写成 16k 单声道 16 位 WAV：OpenAI 和 Cloudflare 都一定认得 */
export function wavOf(pcm: Float32Array): Blob {
  const n = pcm.length
  const out = new DataView(new ArrayBuffer(44 + n * 2))
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); out.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ')
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true)
  out.setUint32(24, RATE, true); out.setUint32(28, RATE * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true)
  str(36, 'data'); out.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true)
  return new Blob([out.buffer], { type: 'audio/wav' })
}

/** 一段最短几秒、最长几秒（中转一段最多收 40 秒）；没录够最短的，静这么久也切 */
const CUT_MIN = 12, CUT_MAX = 36, CUT_IDLE = 6
/**
 * 一个人自己的麦克风（已经开了降噪）：听到说话才开始记，说完一句、够长了就切一段，静了很久不够长也切。
 * 一直没说话什么都不给。push 喂声音，切下来一段就返回；ago 是这段从多少毫秒以前开始的；end 把手上的交出来
 */
export function speechCutter(rate: number) {
  let parts: Float32Array[] = [], len = 0, said = 0, still = 0, floor = 0.004
  const cut = (): { pcm: Float32Array<ArrayBuffer>; ago: number } | null => {
    const all = new Float32Array(len), spoke = said, quietFor = still
    let k = 0
    for (const p of parts) { all.set(p, k); k += p.length }
    parts = []; len = said = still = 0
    // 不到半秒的多半是咳嗽、碰到手机
    if (spoke < 0.5) return null
    // 后面空着的只留半秒
    const keep = Math.min(all.length, all.length - Math.round(Math.max(0, quietFor - 0.5) * rate))
    return { pcm: all.slice(0, keep), ago: all.length / rate * 1000 }
  }
  return {
    push(pcm: Float32Array) {
      let sum = 0
      for (const v of pcm) sum += v * v
      const level = Math.sqrt(sum / Math.max(1, pcm.length)), sec = pcm.length / rate
      // 底噪：降得快、升得慢
      floor = Math.max(0.0008, level < floor ? floor * 0.7 + level * 0.3 : floor * (1 + 0.02 * sec))
      const loud = level > Math.max(0.008, floor * 2.5)
      parts.push(pcm); len += pcm.length
      if (loud) { said += sec; still = 0 } else still += sec
      // 还没开口：只留开口前的半秒
      if (!said) { while (parts.length > 1 && len - parts[0].length >= rate * 0.5) len -= parts.shift()!.length; return null }
      const long = len / rate
      return long >= CUT_MAX || still >= CUT_IDLE || (long >= CUT_MIN && still >= 0.8) ? cut() : null
    },
    end: () => (said ? cut() : null),
  }
}
