// 线上局的内置语音：声音走 Cloudflare Realtime（转发服务），这里替网页开会话、按谁在哪个地点决定谁能听到谁（规则在 web/src/net/remote.ts 的 hears）。
// 听不到的人中转不给他声音，走开了就把声音收回来，不是只在网页上静音。应用口令只在中转里，不发给网页。
// 每月 1000 GB 免费，超了要付费：自己按“多少条声音 × 多久”估，到 VOICE_LIMIT 就不让再加入
import { hears } from '../../web/src/net/remote'
import type { RtcAsk, RtcReply } from '../../web/src/net/protocol'
import type { Env } from './index'
import { asRoom, type RemoteRoom } from './remote'

/** 一台加入了语音的设备。pub、sub 是它在转发服务那边的两个会话（送、收），pulls 是它正在收谁的（设备编号 → 轨道编号）。
 * sub 到第一次要声音时才开：开了十几秒没连上，转发服务就把它关了，第一个加入的人会一直听不到后来的人 */
export interface VoicePeer { id: string; seat: number; pub: string; sub?: string; mic?: true; off?: true; pulls: Record<string, string> }
export interface VoiceState {
  peers: VoicePeer[]
  /** 还没记进全站用量的秒数，算到哪一刻 */
  used: number
  at: number
  /** 游戏结束后再留一会，到这个时刻关掉 */
  until?: number
}
type VoiceRoom = RemoteRoom & { voice?: VoiceState }

/** 一条声音按 40 kbps 算一小时 18 MB，900 GB 大约 5 万小时 */
export const VOICE_LIMIT = 50_000 * 3600
/** 攒到这么多秒记一次全站用量 */
const FLUSH_S = 2 * 3600
/** 开着语音时隔多久醒来记一次 */
const TICK_MS = 30 * 60_000
/** 结束后还能聊多久 */
const AFTER_MS = 30 * 60_000
const MAX_PEERS = 24
const MAX_SDP = 60_000

interface Track { mid?: string; trackName?: string; errorCode?: string }
interface Answer { sessionId?: string; sessionDescription?: { type: string; sdp: string }; tracks?: Track[]; errorCode?: string; /** 会话已经被转发服务关掉，要重新加入 */ gone?: true }

export interface VoiceHost {
  data: () => VoiceRoom | null
  /** 连着的设备编号 → 现在是哪个座位（说书人是 -1） */
  live: () => Map<string, number>
  save: () => Promise<void>
  tell: () => void
  /** 全站这个月用了几秒，加上 seconds 以后的 */
  use: (seconds: number) => Promise<number>
  later: (p: Promise<unknown>) => void
}

export class Voice {
  constructor(private env: Env, private host: VoiceHost) {}

  /** 中转设好了转发服务没有：没设就不能开内置语音 */
  get ready() { return !!this.env.CALLS_APP_ID && !!this.env.CALLS_APP_SECRET }

  private async api(method: string, path: string, body?: unknown): Promise<Answer | null> {
    try {
      const res = await fetch(`${this.env.CALLS_URL ?? 'https://rtc.live.cloudflare.com/v1/apps'}/${this.env.CALLS_APP_ID}/${path}`, {
        method, headers: { Authorization: `Bearer ${this.env.CALLS_APP_SECRET}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}),
      })
      const out = await res.json().catch(() => null) as Answer | null
      if (!res.ok || !out || out.errorCode) { console.log('voice', method, path.replace(/^sessions\/[^/]+/, 'sessions/…'), res.status, out?.errorCode ?? ''); return res.status === 410 ? { gone: true } : null }
      return out
    } catch (e) { console.log('voice fetch failed', String(e)); return null }
  }

  private async ice(): Promise<unknown[]> {
    const { TURN_KEY_ID: id, TURN_KEY_TOKEN: token } = this.env
    if (id && token) {
      try {
        const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{"ttl":21600}' })
        const out = await res.json() as { iceServers?: unknown[] }
        if (res.ok && out.iceServers) return out.iceServers
      } catch { /* 用下面的 */ }
    }
    return [{ urls: 'stun:stun.cloudflare.com:3478' }]
  }

  /** 算到现在，一共几条声音在送 */
  private count(v: VoiceState, now = Date.now()) {
    v.used += v.peers.reduce((n, p) => n + Object.keys(p.pulls).length, 0) * Math.max(0, now - v.at) / 1000
    v.at = now
  }

  private async flush(d: VoiceRoom, min = FLUSH_S) {
    const v = d.voice
    if (!v || v.used < min || v.used < 1) return
    const s = Math.round(v.used)
    v.used = 0
    try { if (await this.host.use(s) >= VOICE_LIMIT) this.drop(d) } catch (e) { v.used += s; console.log('voice use failed', String(e)) }
  }

  /** 全部关掉 */
  private drop(d: VoiceRoom) {
    const v = d.voice
    if (!v) return
    this.count(v)
    for (const p of v.peers) this.close(p, Object.keys(p.pulls))
    v.peers = []
  }

  private close(p: VoicePeer, ids: string[]) {
    const tracks = ids.flatMap((i) => (p.pulls[i] !== undefined ? [{ mid: p.pulls[i] }] : []))
    for (const i of ids) delete p.pulls[i]
    if (tracks.length && p.sub) this.host.later(this.api('PUT', `sessions/${p.sub}/tracks/close`, { tracks, force: true }))
  }

  /** 走开了、断线了、静音了、入夜了：不该再听到的马上收回来。每次发房间信息前调用 */
  sweep(d: VoiceRoom, now = Date.now()) {
    const v = d.voice
    if (!v) return
    if (!d.remote?.voice) this.drop(d)
    else if (d.ended) { v.until ??= now + AFTER_MS; if (now >= v.until) this.drop(d) } else delete v.until
    const live = this.host.live(), room = asRoom(d)
    const stay = v.peers.filter((p) => live.get(p.id) === p.seat)
    const lost = (p: VoicePeer) => Object.keys(p.pulls).filter((i) => { const from = stay.find((x) => x.id === i); return !from || !hears(room, from.seat, p.seat, now) })
    if (stay.length !== v.peers.length || stay.some((p) => lost(p).length)) {
      this.count(v, now)
      v.peers = stay
      for (const p of stay) this.close(p, lost(p))
    }
    if (!v.peers.length) {
      const s = Math.round(v.used)
      delete d.voice
      if (s) this.host.later(this.host.use(s).catch((e) => console.log('voice use failed', String(e))))
    }
  }

  /** 到点醒来：记用量、关掉结束很久的 */
  async wake() {
    const d = this.host.data()
    if (!d?.voice) return
    const until = d.voice.until
    if (until && Date.now() >= until) { this.sweep(d); this.host.tell(); return }
    if (Date.now() - d.voice.at >= TICK_MS) { this.count(d.voice); await this.flush(d, 1) }
  }
  wakeAt(d: VoiceRoom) { return d.voice ? Math.min(d.voice.at + TICK_MS, d.voice.until ?? Infinity) : Infinity }

  /** 给大家看的：谁开着麦克风 */
  mics(d: VoiceRoom) { return d.voice?.peers.filter((p) => p.mic).map((p) => ({ id: p.id, seat: p.seat, ...(p.off ? { off: true as const } : {}) })) }

  /** 网页的一次请求。id 是这条连接现在的设备编号；返回的 vid 有变化时外面记到连接上 */
  async ask(seat: number, id: string | undefined, msg: RtcAsk): Promise<Omit<RtcReply, 'type' | 'n'>> {
    const d = this.host.data()
    if (!d?.remote?.voice || !this.ready) return { error: 'off' }
    if (msg.op === 'join') {
      if ((d.voice?.peers.length ?? 0) >= MAX_PEERS) return { error: 'full' }
      if (await this.host.use(0) >= VOICE_LIMIT) return { error: 'full' }
      const [pub, ice] = await Promise.all([this.api('POST', 'sessions/new'), this.ice()])
      if (!pub?.sessionId) return { error: 'fail' }
      const now = this.host.data()
      if (!now?.remote?.voice) return { error: 'off' }
      const vid = crypto.randomUUID().slice(0, 12)
      now.voice ??= { peers: [], used: 0, at: Date.now() }
      now.voice.peers = [...now.voice.peers.filter((p) => p.id !== id), { id: vid, seat, pub: pub.sessionId, pulls: {} }]
      return { vid, ice }
    }
    const me = d.voice?.peers.find((p) => p.id === id && p.seat === seat)
    if (!me) return { error: 'gone' }
    const sdp = 'sdp' in msg && typeof msg.sdp === 'string' && msg.sdp.length < MAX_SDP ? msg.sdp : ''
    switch (msg.op) {
      case 'push': {
        if (!sdp || typeof msg.mid !== 'string') return { error: 'fail' }
        const out = await this.api('POST', `sessions/${me.pub}/tracks/new`, { sessionDescription: { type: 'offer', sdp }, tracks: [{ location: 'local', mid: msg.mid.slice(0, 16), trackName: 'mic' }] })
        if (out?.gone) return { error: 'gone' }
        if (!out?.sessionDescription || out.tracks?.some((t) => t.errorCode)) return { error: 'fail' }
        me.mic = true
        if (msg.off) me.off = true
        await this.host.save()
        this.host.tell()
        return { sdp: out.sessionDescription.sdp }
      }
      case 'pull': {
        const now = Date.now(), room = asRoom(d), want = [...new Set(Array.isArray(msg.ids) ? msg.ids : [])].slice(0, MAX_PEERS)
        const from = d.voice!.peers.filter((p) => p.mic && want.includes(p.id) && hears(room, p.seat, me.seat, now))
        // 上次给过、网页那边已经放掉的：先收回来再给
        this.close(me, from.map((p) => p.id))
        if (!from.length) return { tracks: [] }
        me.sub ??= (await this.api('POST', 'sessions/new'))?.sessionId
        if (!me.sub) return { error: 'fail' }
        const out = await this.api('POST', `sessions/${me.sub}/tracks/new`, { tracks: from.map((p) => ({ location: 'remote', sessionId: p.pub, trackName: 'mic' })) })
        if (out?.gone) return { error: 'gone' }
        if (!out?.sessionDescription) return { error: 'fail' }
        const v = this.host.data()?.voice
        if (!v) return { error: 'gone' }
        this.count(v)
        const tracks = (out.tracks ?? []).flatMap((t, i) => (t.mid && !t.errorCode && from[i] ? [{ id: from[i].id, mid: t.mid }] : []))
        for (const t of tracks) me.pulls[t.id] = t.mid
        // 等回音的时候有人走开了
        this.sweep(this.host.data()!)
        await this.flush(d)
        await this.host.save()
        return { sdp: out.sessionDescription.sdp, tracks }
      }
      case 'answer': {
        const out = sdp && me.sub ? await this.api('PUT', `sessions/${me.sub}/renegotiate`, { sessionDescription: { type: 'answer', sdp } }) : null
        return out?.gone ? { error: 'gone' } : out ? {} : { error: 'fail' }
      }
      case 'mute': {
        if (!!me.off === !!msg.off) return {}
        if (msg.off) me.off = true
        else delete me.off
        await this.host.save()
        this.host.tell()
        return {}
      }
      case 'leave': {
        d.voice!.peers = d.voice!.peers.filter((p) => p !== me)
        this.sweep(d)
        await this.host.save()
        this.host.tell()
        return {}
      }
    }
  }
}
