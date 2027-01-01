// 用浏览器自带的语音念一句（点票时念累计几票、提名时请大家安静）。念的时候来了下一句就换成下一句，连着点人只念最新的票数；
// speakNext 是排在后面接着念（AI 说书播报，aist/ui/voice.ts）。
// 不联网、不花额度；没有语音的浏览器什么都不做
import { lang } from '../i18n'

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)
export const canSpeak = () => !!synth()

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
  const want = lang === 'en' ? 'en' : 'zh'
  const u = new SpeechSynthesisUtterance(text)
  u.lang = want === 'en' ? 'en-US' : 'zh-CN'
  // 不指定声音时有的 Android 用系统语言的声音念，中文念不出来。粤语、台湾口音排在后面
  const voices = s.getVoices().filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(want))
  const voice = voices.find((v) => v.lang.replace('_', '-') === u.lang) ?? voices[0]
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
