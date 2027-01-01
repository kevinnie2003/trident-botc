// 线上局的内置语音，网页这边（玩家页和说书人页共用，一页只有一路）。声音走转发服务，能听到谁由中转定（relay/src/voice.ts），
// 这里按同样的规则（remote.ts 的 hears）去要，走开了就放掉。送、收各一条连接；断线后连回来自动重新加入，不用再点。
// 各说各的麦克风，要开消回声和降噪（和录一屋子人的录音不一样）；iPhone 只拿一次麦克风，静音是不送声音，不是关掉它
import { create } from 'zustand'
import type { RtcAsk, RtcReply, RoomInfo } from './protocol'
import { canTalk, hears } from './remote'
import { rtcBus } from './rtcBus'
import { useTalking } from '../remote/talking'

/** 这一页是谁：玩家页、说书人页各给一份 */
export interface VoiceLine {
  send: (m: { type: 'rtc'; n: number } & RtcAsk) => unknown
  /** 现在的房间；说书人正在和我单独通话时 remote.call 写着我 */
  room: () => RoomInfo | null
  seat: () => number | null
  now: () => number
}
export const useVoice = create<{ state: 'off' | 'joining' | 'on'; /** 拿到麦克风了 */ mic: boolean; muted: boolean; /** 现在说话有没有人听得到 */ open: boolean; error: '' | 'full' | 'fail' }>(() => ({ state: 'off', mic: false, muted: false, open: false, error: '' }))

const AUDIO: MediaTrackConstraints = { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
interface Heard { mid: string; seat: number; el?: HTMLAudioElement; rx?: RTCRtpReceiver; last: number }

let line: VoiceLine | null = null
let want = false
let vid = ''
let stream: MediaStream | null = null
let out: RTCPeerConnection | null = null, inn: RTCPeerConnection | null = null
let ice: RTCIceServer[] = []
const heard = new Map<string, Heard>()
/** 中转说听不到的：房间有变化再问 */
let refused = new Set<string>()
let round = 0, tries = 0, timer = 0, meter = 0, nextId = 0
const waiting = new Map<number, (r: RtcReply) => void>()
const streams = new Set<(s: MediaStream | null) => void>()

function ask(a: RtcAsk): Promise<RtcReply> {
  const n = ++nextId
  return new Promise((done) => {
    const late = window.setTimeout(() => { waiting.delete(n); done({ type: 'rtc', n, error: 'fail' }) }, 12_000)
    waiting.set(n, (r) => { window.clearTimeout(late); waiting.delete(n); done(r) })
    line?.send({ type: 'rtc', n, ...a })
  })
}
rtcBus.reply = (r) => waiting.get(r.n)?.(r)

/** 说话才送（省流量），一路最多 32k */
const thin = (sdp: string) => sdp.replace(/(a=rtpmap:(\d+) opus\/48000\/2\r\n(?:[\s\S]*?))(a=fmtp:\2 [^\r\n]*)/, (_, head: string, _pt: string, fmtp: string) => `${head}${fmtp.includes('usedtx') ? fmtp : `${fmtp};usedtx=1`}${fmtp.includes('maxaveragebitrate') ? '' : ';maxaveragebitrate=32000'}`)

function silence() {
  for (const h of heard.values()) if (h.el) { h.el.pause(); h.el.srcObject = null }
  heard.clear()
}
function teardown() {
  round++
  silence()
  out?.close(); inn?.close()
  out = inn = null
  vid = ''
  refused = new Set()
}

/** 有的浏览器不点一下不让出声：点到屏幕时再放 */
const blocked = new Set<HTMLAudioElement>()
const unblock = () => { for (const el of blocked) void el.play().then(() => blocked.delete(el)).catch(() => {}) }

async function connect() {
  if (!want || !line) return
  teardown()
  const mine = round, still = () => mine === round && want
  useVoice.setState({ state: 'joining', error: '' })
  const join = await ask({ op: 'join' })
  if (!still()) return
  if (join.error || !join.vid) { again(join.error); return }
  vid = join.vid
  ice = (join.ice ?? []) as RTCIceServer[]
  if (stream) {
    const pc = out = new RTCPeerConnection({ iceServers: ice, bundlePolicy: 'max-bundle' })
    watch(pc, mine)
    const tr = pc.addTransceiver(stream.getAudioTracks()[0], { direction: 'sendonly' })
    await pc.setLocalDescription(await pc.createOffer())
    const res = await ask({ op: 'push', sdp: pc.localDescription!.sdp, mid: tr.mid ?? '0', ...(useVoice.getState().muted ? { off: true } : {}) })
    if (!still()) return
    if (!res.sdp) { again(res.error); return }
    try { await pc.setRemoteDescription({ type: 'answer', sdp: thin(res.sdp) }) } catch { again('fail'); return }
  }
  if (!still()) return
  tries = 0
  useVoice.setState({ state: 'on' })
  gate()
  void pull()
}
/** 出错了过一会再来；人满了、没开就不再试 */
function again(why?: RtcReply['error']) {
  teardown()
  if (!want) return
  if (why === 'full' || why === 'off' || ++tries > 5) { leaveVoice(why === 'full' ? 'full' : why === 'off' ? '' : 'fail'); return }
  window.clearTimeout(timer)
  timer = window.setTimeout(() => void connect(), Math.min(15_000, 1000 * 2 ** tries))
}
function watch(pc: RTCPeerConnection, mine: number) {
  pc.onconnectionstatechange = () => { if (mine === round && pc.connectionState === 'failed') again('fail') }
}

let pulling = false, more = false
/** 该听到谁就去要谁的声音。一次只谈一轮，谈的时候又变了就再来一轮 */
async function pull() {
  if (pulling) { more = true; return }
  pulling = true
  try {
    do { more = false; await pullOnce() } while (more)
  } finally { pulling = false }
}
async function pullOnce() {
  const room = line?.room(), me = line?.seat(), mine = round
  if (!vid || !room || me === null || me === undefined || useVoice.getState().state !== 'on') return
  const mics = room.mics ?? [], now = line!.now()
  const should = mics.filter((m) => m.id !== vid && hears(room, m.seat, me, now))
  for (const [id, h] of heard) {
    if (should.some((m) => m.id === id)) continue
    if (h.el) { h.el.pause(); h.el.srcObject = null; blocked.delete(h.el) }
    heard.delete(id)
  }
  const ids = should.filter((m) => !heard.has(m.id) && !refused.has(m.id)).map((m) => m.id)
  if (!ids.length) return
  if (!inn) {
    inn = new RTCPeerConnection({ iceServers: ice, bundlePolicy: 'max-bundle' })
    watch(inn, mine)
  }
  const pc = inn
  const res = await ask({ op: 'pull', ids })
  if (mine !== round) return
  if (res.error === 'gone') { again('gone'); return }
  for (const id of ids) if (!res.tracks?.some((t) => t.id === id)) refused.add(id)
  if (!res.sdp || !res.tracks?.length) return
  for (const t of res.tracks) heard.set(t.id, { mid: t.mid, seat: mics.find((m) => m.id === t.id)!.seat, last: 0 })
  try {
    await pc.setRemoteDescription({ type: 'offer', sdp: res.sdp })
    await pc.setLocalDescription(await pc.createAnswer())
  } catch { if (mine === round) again('fail'); return }
  const ok = await ask({ op: 'answer', sdp: pc.localDescription!.sdp })
  if (mine !== round) return
  if (ok.error) { again(ok.error); return }
  for (const h of heard.values()) {
    if (h.el) continue
    const tr = pc.getTransceivers().find((x) => x.mid === h.mid)
    if (!tr) continue
    h.rx = tr.receiver
    const el = h.el = new Audio()
    el.autoplay = true
    el.srcObject = new MediaStream([tr.receiver.track])
    el.play().catch(() => { blocked.add(el) })
  }
}

/** 没人能听到时不送声音 */
function gate() {
  const room = line?.room(), me = line?.seat(), open = !!room && me !== null && me !== undefined && canTalk(room, me, line!.now())
  const { muted, open: was } = useVoice.getState()
  for (const tr of stream?.getAudioTracks() ?? []) tr.enabled = open && !muted
  if (open !== was) useVoice.setState({ open })
}

let recallTimer = 0
/** 房间、座位、单独通话有变化时叫 */
export function voiceRoom() {
  if (!want) return
  const room = line?.room()
  if (!room?.remote?.voice || line?.seat() === null) { if (room) leaveVoice(); return }
  refused = new Set()
  gate()
  void pull()
  window.clearTimeout(recallTimer)
  const left = room.remote.recall ? room.remote.recall - line!.now() : 0
  if (left > 0) recallTimer = window.setTimeout(voiceRoom, left + 50)
  marks()
}
/** 连接断了：中转已经把这台算成离开，等连回来重新加入 */
export function voiceDown() { if (want && vid) teardown() }
export function voiceUp() { if (want && !vid) { tries = 0; void connect() } }

/** 谁在说话、谁静音了，写给小镇画 */
let meCtx: AudioContext | null = null, meNode: AnalyserNode | null = null, meLast = 0
function marks() {
  const now = performance.now(), say = new Set<number>(), room = line?.room(), { muted, open } = useVoice.getState(), me = line?.seat()
  for (const h of heard.values()) {
    const level = h.rx?.getSynchronizationSources?.()[0]?.audioLevel ?? 0
    if (level > 0.015) h.last = now
    if (h.last && now - h.last < 500) say.add(h.seat)
  }
  if (meNode && open && !muted && typeof me === 'number') {
    const buf = new Float32Array(512)
    meNode.getFloatTimeDomainData(buf)
    if (Math.sqrt(buf.reduce((a, x) => a + x * x, 0) / buf.length) > 0.012) meLast = now
    if (meLast && now - meLast < 500) say.add(me)
  }
  const off = new Set((room?.mics ?? []).filter((m) => m.off).map((m) => m.seat)), old = useTalking.getState()
  const same = (a: ReadonlySet<number>, b: ReadonlySet<number>) => a.size === b.size && [...a].every((x) => b.has(x))
  if (!same(say, old.say) || !same(off, old.muted)) useTalking.setState({ say: same(say, old.say) ? old.say : say, muted: same(off, old.muted) ? old.muted : off })
}

async function getMic(): Promise<boolean> {
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: AUDIO }) } catch { return false }
  // 耳机拔掉、来电话麦克风会断：重新拿
  stream.getAudioTracks()[0].addEventListener('ended', () => { stream = null; for (const f of streams) f(null); if (want) void getMic().then(() => { if (want) void connect() }) })
  try {
    meCtx?.close().catch(() => {})
    meCtx = new AudioContext()
    void meCtx.resume().catch(() => {})
    meNode = meCtx.createAnalyser()
    meNode.fftSize = 512
    meCtx.createMediaStreamSource(stream).connect(meNode)
  } catch { meNode = null }
  useVoice.setState({ mic: true })
  for (const f of streams) f(stream)
  return true
}

/** 点了“加入语音”。没给麦克风也能加入，只听 */
export async function joinVoice(l: VoiceLine) {
  if (want) return
  line = l
  want = true
  tries = 0
  useVoice.setState({ state: 'joining', muted: false, error: '' })
  useTalking.setState({ leave: () => leaveVoice() })
  await getMic()
  if (!want) { leaveVoice(); return }
  document.addEventListener('pointerdown', unblock)
  window.clearInterval(meter)
  meter = window.setInterval(marks, 200)
  void connect()
}
export function leaveVoice(error: '' | 'full' | 'fail' = '') {
  if (want && vid) line?.send({ type: 'rtc', n: ++nextId, op: 'leave' })
  want = false
  teardown()
  window.clearTimeout(timer); window.clearTimeout(recallTimer); window.clearInterval(meter)
  document.removeEventListener('pointerdown', unblock)
  blocked.clear()
  stream?.getTracks().forEach((x) => x.stop())
  stream = null
  for (const f of streams) f(null)
  void meCtx?.close().catch(() => {})
  meCtx = meNode = null
  useVoice.setState({ state: 'off', mic: false, muted: false, open: false, error })
  useTalking.setState({ say: new Set(), muted: new Set(), leave: null })
}
/** 静音。没有麦克风的点一下再要一次 */
export async function muteVoice(off: boolean) {
  if (!stream) { if (await getMic()) void connect(); return }
  useVoice.setState({ muted: off })
  gate()
  void ask({ op: 'mute', off })
}
/** 转文字用同一个麦克风，不再要一次权限；换了、没了会再叫 */
export function onVoiceStream(f: (s: MediaStream | null) => void): () => void { streams.add(f); f(stream); return () => { streams.delete(f) } }
