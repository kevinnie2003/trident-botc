import { describe, expect, it } from 'vitest'
import { levelSpeech, pauseFinder, RATE, speechCutter, wavOf } from './speech'

/** 一句一句的“人声”：响 0.6 秒停 0.4 秒，loud 是音量；底下一直有底噪 */
function talk(seconds: number, loud: number, noise = 0.0005): Float32Array {
  const out = new Float32Array(seconds * RATE)
  for (let i = 0; i < out.length; i++) {
    const on = (i / RATE) % 1 < 0.6
    out[i] = Math.sin(i * 0.12) * (on ? loud : 0) + Math.sin(i * 1.7) * noise
  }
  return out
}
const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length)

describe('录音交出去之前', () => {
  it('小声的放大，响的不动，不爆音', () => {
    const quiet = talk(10, 0.008)
    expect(rms(levelSpeech(quiet)) / rms(quiet)).toBeGreaterThan(6)
    const loud = talk(10, 0.5)
    expect(rms(levelSpeech(loud)) / rms(loud)).toBeCloseTo(1, 1)
    expect(Math.max(...levelSpeech(talk(4, 0.99)).map(Math.abs))).toBeLessThanOrEqual(1)
  })

  it('同一段里说书人响、玩家小声：玩家那半放大，说书人那半不动', () => {
    const mix = new Float32Array(RATE * 20)
    mix.set(talk(10, 0.3), 0)
    mix.set(talk(10, 0.01), RATE * 10)
    const out = levelSpeech(mix)
    const half = (x: Float32Array, k: number) => rms(x.slice(k ? RATE * 12 : 0, k ? RATE * 20 : RATE * 9))
    expect(half(out, 0) / half(mix, 0)).toBeCloseTo(1, 1)
    expect(half(out, 1) / half(mix, 1)).toBeGreaterThan(5)
  })

  it('完全没有声音的也照样处理，不出错', () => {
    expect(rms(levelSpeech(new Float32Array(RATE * 2)))).toBe(0)
    expect(levelSpeech(new Float32Array(0))).toHaveLength(0)
  })

  it('写成 WAV：16k 单声道，长度对得上', async () => {
    const b = wavOf(talk(2, 0.1))
    expect(b.type).toBe('audio/wav')
    const v = new DataView(await b.arrayBuffer())
    expect([v.getUint32(24, true), v.getUint16(22, true), v.getUint32(40, true)]).toEqual([16_000, 1, 2 * RATE * 2])
  })
})

describe('在停顿的地方断开', () => {
  /** 一小块一小块喂，返回第几秒断 */
  const cutAt = (x: Float32Array, from = 24, to = 38) => {
    const f = pauseFinder(from, to), n = 1365
    for (let i = 0; i + n <= x.length; i += n) if (f(x.subarray(i, i + n), RATE)) return (i + n) / RATE
    return -1
  }
  /** 说 on 秒停 off 秒 */
  const speech = (on: number, off: number, loud: number, noise: number) => {
    const out = new Float32Array(60 * RATE)
    for (let i = 0; i < out.length; i++) out[i] = Math.sin(i * 0.12) * ((i / RATE) % (on + off) < on ? loud * (0.7 + 0.3 * Math.sin(i / 4000)) : 0) + Math.sin(i * 1.7) * noise
    return out
  }

  it('录够了、碰到停顿才断：说话的人离得远、屋里吵也一样', () => {
    for (const [loud, noise] of [[0.3, 0.001], [0.01, 0.002], [0.1, 0.03]]) {
      const at = cutAt(speech(5.2, 0.8, loud, noise))
      expect(at).toBeGreaterThanOrEqual(24)
      expect(at % 6).toBeGreaterThanOrEqual(5.2 + 0.3)
    }
  })

  it('一直没有停顿也不超过最长的；完全没有声音的到最短就断', () => {
    const loud = speech(100, 0, 0.3, 0)
    for (let i = 0; i < loud.length; i++) loud[i] *= 1 + i / loud.length
    expect(cutAt(loud)).toBeLessThanOrEqual(38.1)
    expect(cutAt(new Float32Array(60 * RATE))).toBeCloseTo(24, 0)
  })
})

describe('自己的麦克风说完一句切一段', () => {
  /** 一小块一小块喂进去，返回切下来的每段多少秒 */
  const run = (...bits: Float32Array[]) => {
    const c = speechCutter(RATE), out: number[] = []
    for (const b of bits) for (let i = 0; i < b.length; i += 2048) { const d = c.push(b.slice(i, i + 2048)); if (d) out.push(d.pcm.length / RATE) }
    const last = c.end()
    return { out, last: last ? last.pcm.length / RATE : 0 }
  }
  const hush = (sec: number) => talk(sec, 0)

  it('没说话的什么都不交，碰一下、咳一声也不交', () => {
    expect(run(hush(120))).toEqual({ out: [], last: 0 })
    expect(run(hush(5), talk(0.3, 0.1), hush(20))).toEqual({ out: [], last: 0 })
  })

  it('说完一句就切，只多留半秒空白', () => {
    const { out, last } = run(hush(30), talk(4, 0.1), hush(40), talk(15, 0.1), hush(30))
    expect(out).toHaveLength(2)
    expect(out[0]).toBeGreaterThan(3.5); expect(out[0]).toBeLessThan(5.5)
    expect(out[1]).toBeGreaterThan(14); expect(out[1]).toBeLessThan(16.6)
    expect(last).toBe(0)
  })

  it('一直说不停的，不超过中转收的 40 秒；停录时手上那段照样交', () => {
    const { out, last } = run(talk(50, 0.1))
    expect(out.every((x) => x <= 37)).toBe(true)
    expect(out.reduce((a, x) => a + x, 0) + last).toBeGreaterThan(48)
  })

  it('ago 是从多久以前开始的', () => {
    const c = speechCutter(RATE)
    c.push(talk(3, 0.1)); c.push(hush(2))
    expect(c.end()!.ago).toBeCloseTo(5000, -1)
  })
})
