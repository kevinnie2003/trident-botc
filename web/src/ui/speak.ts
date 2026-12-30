// 用浏览器自带的语音念一句（点票时念累计几票、提名时请大家安静）。念的时候来了下一句就换成下一句，连着点人只念最新的票数。
// 不联网、不花额度；没有语音的浏览器什么都不做
import { lang } from '../i18n'

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)
export const canSpeak = () => !!synth()

/** iOS 上说到一半没人引用的 utterance 会被回收，声音就断了 */
let current: SpeechSynthesisUtterance | null = null

export function speak(text: string) {
  const s = synth()
  if (!s || !text) return
  if (s.speaking || s.pending) s.cancel()
  const want = lang === 'en' ? 'en' : 'zh'
  const u = new SpeechSynthesisUtterance(text)
  u.lang = want === 'en' ? 'en-US' : 'zh-CN'
  // 不指定声音时有的 Android 用系统语言的声音念，中文念不出来。粤语、台湾口音排在后面
  const voices = s.getVoices().filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(want))
  const voice = voices.find((v) => v.lang.replace('_', '-') === u.lang) ?? voices[0]
  if (voice) u.voice = voice
  current = u
  u.onend = () => { if (current === u) current = null }
  s.speak(u)
}

/** 离开投票时停下 */
export function hush() {
  current = null
  synth()?.cancel()
}
