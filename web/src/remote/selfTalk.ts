// 线上局的全员录音：说书人（AI 说书的房主）开始后，每台手机只录自己的麦克风，谁说的一定准。和内置语音用同一个麦克风（net/voice.ts），
// 说完一句切一段（online/speech.ts 的 speechCutter），没说话的不上传：十几台手机一直传的话，费用和请求数要乘十几倍。
// 在广场说的是公聊，在别的地点、单独通话时是私聊，同在那里的都算在一起聊的人里。静音、没人能听到时（入夜、别人在发言）不录
import { game } from '../game/store'
import { hostRoomAuth, useHost } from '../net/host'
import { uploadTalk } from '../net/player'
import { relayURL } from '../net/relay'
import { inside, placeOf, TELLER } from '../net/remote'
import { onVoiceStream, useVoice, type VoiceLine } from '../net/voice'
import { blobToBase64, resample } from '../online/micChunks'
import { levelSpeech, speechCutter, wavOf } from '../online/speech'
import { talkRetryLater, type RoomErrorCode } from '../net/protocol'
import { uuid } from '../game/uuid'

/** 一段在哪里说的：公聊没有 with */
interface Spot { phase: string; with?: number[] }

/** 现在说的话算公聊还是和谁的私聊。me 是座位，说书人是 -1 */
function spotOf(line: VoiceLine, me: number): Spot {
  const room = line.room()!, now = line.now(), phase = room.phase ?? ''
  const call = room.remote?.call
  if (call !== undefined && (me === TELLER || call === me)) return { phase, with: [me === TELLER ? call : TELLER] }
  const place = placeOf(room, me, now)
  return place ? { phase, with: inside(room, place, now).filter((i) => i !== me) } : { phase }
}

let ctx: AudioContext | null = null
let cutter: ReturnType<typeof speechCutter> | null = null
let spot: Spot | null = null
let from: VoiceLine | null = null
let mic: MediaStream | null = null

function close() {
  const last = cutter?.end()
  if (last && spot) void send(last.pcm, ctx!.sampleRate, last.ago, spot)
  cutter = null
  spot = null
  void ctx?.close().catch(() => {})
  ctx = null
}

/** 房间、麦克风有变化时看一眼：该不该录、算谁的 */
function look() {
  const room = from?.room(), me = from?.seat(), { state, muted, open } = useVoice.getState()
  if (!from || !mic || state !== 'on' || !room?.remote?.rec || room.ended || typeof me !== 'number' || muted || !open) { close(); return }
  const next = spotOf(from, me)
  // 换了地点、来了人、走了人：前面那段按原来的算
  if (spot && JSON.stringify(spot) !== JSON.stringify(next)) {
    const last = cutter?.end()
    if (last) void send(last.pcm, ctx!.sampleRate, last.ago, spot)
  }
  spot = next
  if (ctx) return
  try {
    const c = ctx = new AudioContext(), cut = cutter = speechCutter(c.sampleRate)
    if (c.state !== 'running') void c.resume().catch(() => {})
    const node = c.createScriptProcessor(4096, 1, 1)
    node.onaudioprocess = (e) => {
      if (cutter !== cut || !spot) return
      const done = cut.push(new Float32Array(e.inputBuffer.getChannelData(0)))
      if (done) void send(done.pcm, c.sampleRate, done.ago, spot)
    }
    c.createMediaStreamSource(mic).connect(node)
    // 要接到输出才会跑；没有往输出里写东西，不会放出声音
    node.connect(c.destination)
  } catch { close() }
}

async function send(pcm: Float32Array<ArrayBuffer>, rate: number, ago: number, at: Spot) {
  const id = uuid(), started = Date.now() - ago, seconds = Math.max(1, Math.round(pcm.length / rate)), host = from?.seat() === TELLER
  const audio = await blobToBase64(wavOf(levelSpeech(await resample(pcm, rate)))).catch(() => '')
  if (!audio) return
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = host ? await hostUpload(audio, seconds, at, started, id) : await uploadTalk(audio, 'audio/wav', seconds, at.phase, started, at.with ?? [], id, at.with ? 'here' : 'square')
    if (!r.error) return
    // 断网、传得太快过一会儿再传；别的（停录了、额度用完了）不用管
    if (r.status && !talkRetryLater(r.code)) return
    await new Promise((res) => setTimeout(res, [3000, 8000, 20_000, 30_000][attempt]))
  }
}

async function hostUpload(audio: string, seconds: number, at: Spot, started: number, id: string): Promise<{ error: string; status: number; code?: RoomErrorCode }> {
  const auth = hostRoomAuth()
  if (!auth) return { error: 'off', status: 403 }
  try {
    const res = await fetch(`${relayURL()}/rooms/${auth.room}/talk`, {
      method: 'POST', headers: { Authorization: `Bearer ${auth.token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({ id, audio, type: 'audio/wav', seconds, phase: at.phase, ago: Date.now() - started, own: at.with ? 'here' : 'square', ...(at.with ? { with: at.with } : {}) }),
    })
    if (res.ok) return { error: '', status: 200 }
    const b = await res.json().catch(() => null) as { code?: RoomErrorCode } | null
    return { error: 'no', status: res.status, code: b?.code }
  } catch { return { error: 'off', status: 0 } }
}

/** 加入语音时接上；line 是这一页是谁 */
export function recordSelf(line: VoiceLine) {
  from = line
  if (line.seat() === TELLER && game().gameID === 'demo') from = null
  look()
}
/** 房间有变化 */
export const selfTalkRoom = () => look()
onVoiceStream((s) => { if (s !== mic) { close(); mic = s } look() })
useVoice.subscribe((s, was) => { if (s.state !== was.state || s.muted !== was.muted || s.open !== was.open) look() })
useHost.subscribe((s, was) => { if (s.room !== was.room) look() })
