// 用浏览器自带的语音念一句（点票时念累计几票、提名时请大家安静）。念的时候来了下一句就换成下一句，连着点人只念最新的票数；
// speakNext 是排在后面接着念（AI 说书播报，aist/ui/voice.ts）。
// 不联网、不花额度；没有语音的浏览器什么都不做
import { lang } from '../i18n'
import { settings } from '../settings/store'

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)
export const canSpeak = () => !!synth()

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

/** iOS 上说到一半没人引用的 utterance 会被回收，声音就断了 */
const held = new Set<SpeechSynthesisUtterance>()

export function speak(text: string) {
  const s = synth()
  if (!s || !text) return
  if (s.speaking || s.pending) hush()
  speakNext(text)
}

/** 前面的念完再念这句 */
export function speakNext(text: string) {
  const s = synth()
  if (!s || !text) return
  const u = new SpeechSynthesisUtterance(text)
  u.lang = want() === 'en' ? 'en-US' : 'zh-CN'
  // 不指定声音时有的 Android 用系统语言的声音念，中文念不出来
  const voice = voiceNow()
  if (voice) u.voice = voice
  held.add(u)
  u.onend = u.onerror = () => { held.delete(u) }
  s.speak(u)
}

/** iOS 要在点按的时候先出一次声，之后才能自己念 */
export function wakeSpeech() {
  const s = synth()
  if (!s || s.speaking || s.pending) return
  const u = new SpeechSynthesisUtterance(' ')
  u.volume = 0
  s.speak(u)
}

/** 离开投票时停下 */
export function hush() {
  held.clear()
  synth()?.cancel()
}
