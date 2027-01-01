// 念一句（点票时念累计几票、提名时请大家安静）。念的时候来了下一句就换成下一句，连着点人只念最新的票数；
// speakNext 是排在后面接着念（AI 说书播报，aist/ui/voice.ts）。
// 中文放录好的音（voiceLines.ts，男声女声各一份），不花额度；没录的、没下载下来的和英文用浏览器自带的语音
import { lang } from '../i18n'
import { settings } from '../settings/store'
import { clipName, LINES } from './voiceLines'

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)
/** 放录音的，中文用 */
const recorded = () => lang !== 'en' && typeof Audio !== 'undefined'
export const canSpeak = () => recorded() || !!synth()

// iOS 自带的一批老式机器音（Eloquence）和搞怪音，排在同一种语言里，照顺序拿第一个常常就是它们
const ROBOT = /eloquence|speech\.synthesis\.voice|^(?:eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|fred|good news|jester|junior|kathy|organ|ralph|superstar|trinoids|whisper|wobble|zarvox)\b/i
const CLEAR = /natural|neural|premium|enhanced|优化音质|高音质|siri/i // i18n-ignore
const KNOWN = /ting-?ting|婷婷|xiaoxiao|晓晓|xiaoyi|晓伊|yu-?shu|语舒|google|samantha|ava|aria|jenny/i // i18n-ignore
type Voice = Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'voiceURI'>
/** 这种语言能用的声音，好听的在前；机器音只有没别的时才留 */
export function rankVoices<V extends Voice>(all: readonly V[], want: 'zh' | 'en'): V[] {
  const code = (v: V) => v.lang.toLowerCase().replace('_', '-'), exact = want === 'en' ? 'en-us' : 'zh-cn'
  const mine = all.filter((v) => code(v).startsWith(want) || (want === 'zh' && code(v).startsWith('cmn')))
  const good = mine.filter((v) => !ROBOT.test(v.name) && !ROBOT.test(v.voiceURI))
  // 粤语、台湾口音排在后面
  const score = (v: V) => (code(v).startsWith(exact) || code(v).startsWith('cmn') ? 100 : 0) + (CLEAR.test(`${v.name} ${v.voiceURI}`) ? 10 : 0) + (KNOWN.test(v.name) ? 5 : 0)
  return (good.length ? good : mine).slice().sort((a, b) => score(b) - score(a))
}
const want = () => (lang === 'en' ? 'en' as const : 'zh' as const)
/** 能选的音色 */
export const voicesNow = () => rankVoices(synth()?.getVoices() ?? [], want())
/** 现在用哪个：选过的还在就用它 */
export const voiceNow = () => { const all = voicesNow(), picked = settings().voice; return all.find((v) => v.voiceURI === picked) ?? all[0] }

/** 录了音的两种声音 */
export type Clip = 'f' | 'm'
/** 现在放哪种，没选过是女声 */
export const clipVoice = (): Clip => (settings().voice === 'm' ? 'm' : 'f')
export const hasClips = recorded
const lines = new Set(LINES)
const urlOf = (line: string) => `${import.meta.env.BASE_URL}voice/${clipVoice()}/${clipName(line)}.mp3`

/** 一段没有声音的录音 */
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='
/** 一直用同一个播放器：iOS 上点按时出过声的那个，之后才能自己放 */
let player: HTMLAudioElement | null = null
/** 排着要念的；round 变了就是被打断了，前面的都不算 */
let queue: string[] = [], busy = false, round = 0
/** 正在用自带语音念的。iOS 上没人引用的会被回收，声音就断了 */
let held: SpeechSynthesisUtterance | null = null

function play(line: string, done: () => void) {
  const mine = round
  let over = false, timer = 0
  const end = () => { if (over) return; over = true; window.clearTimeout(timer); if (mine === round) done() }
  const wait = (ms: number, then: () => void) => { window.clearTimeout(timer); timer = window.setTimeout(then, ms) }
  const plain = () => { if (!over && mine === round) { wait(1_500 + line.length * 400, end); utter(line, end) } }
  if (!recorded() || !lines.has(line)) { plain(); return }
  const a = (player ??= new Audio())
  let failed = false
  const fail = () => { if (failed || over || mine !== round) return; failed = true; a.onended = a.onerror = a.onplaying = null; a.pause(); plain() }
  // 换了声音以后才到的上一段的事件不算
  a.onended = () => { if (a.ended) end() }
  a.onerror = fail
  // 都只有一两秒，放出来以后很久没停的是卡住了
  a.onplaying = () => wait(6_000, end)
  a.src = urlOf(line)
  wait(4_000, fail)
  a.play().catch(fail)
}

/** 自带语音念一句 */
function utter(text: string, done: () => void) {
  const s = synth()
  if (!s) { done(); return }
  const u = new SpeechSynthesisUtterance(text)
  u.lang = want() === 'en' ? 'en-US' : 'zh-CN'
  // 不指定声音时有的 Android 用系统语言的声音念，中文念不出来
  const voice = voiceNow()
  if (voice) u.voice = voice
  held = u
  u.onend = u.onerror = () => { if (held === u) held = null; done() }
  s.speak(u)
}

function next() {
  const line = queue.shift()
  busy = line !== undefined
  // 两句之间停一下
  if (line !== undefined) play(line, () => { const mine = round; window.setTimeout(() => { if (mine === round) next() }, 160) })
}

export function speak(text: string) {
  hush()
  speakNext(text)
}

/** 前面的念完再念这句 */
export function speakNext(text: string) {
  if (!text || !canSpeak()) return
  // 先下载着，轮到时不用等
  if (busy && recorded() && lines.has(text)) void fetch(urlOf(text)).catch(() => { /* 轮到时再试 */ })
  queue.push(text)
  if (!busy) next()
}

/** iOS 要在点按的时候先出一次声，之后才能自己念 */
export function wakeSpeech() {
  if (busy) return
  if (recorded()) { const a = (player ??= new Audio()); a.src = SILENCE; a.play().catch(() => { /* 下次点按再试 */ }) }
  const s = synth()
  if (!s || s.speaking || s.pending) return
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0
  s.speak(u)
}

/** 停下，排着的也不念了 */
export function hush() {
  round++
  queue = []
  busy = false
  held = null
  if (player) { player.onended = player.onerror = player.onplaying = null; player.pause() }
  const s = synth()
  if (s?.speaking || s?.pending) s.cancel()
}
