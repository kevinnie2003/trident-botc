// 选朗读的音色：点一个就念一句，选中的存着。中文是录好的两种，英文有哪些由手机系统决定
import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { settings } from '../settings/store'
import { showAlert } from './Alert'
import { rounded } from './kit'
import { clipVoice, hasClips, speak, voiceNow, voicesNow } from './speak'

function Voices() {
  const [, again] = useState(0)
  // 有的浏览器声音是后来才读到的
  useEffect(() => {
    const s = window.speechSynthesis, run = () => again((n) => n + 1)
    s?.addEventListener?.('voiceschanged', run)
    return () => s?.removeEventListener?.('voiceschanged', run)
  }, [])
  const clips = hasClips(), now = clips ? clipVoice() : voiceNow()?.voiceURI
  const all = clips ? [{ voiceURI: 'f', name: t('女声') }, { voiceURI: 'm', name: t('男声') }] : voicesNow()
  if (!all.length) return <div style={{ ...rounded(15, 600), color: 'var(--muted)', textAlign: 'center' }}>{t('没有可用的音色')}</div>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: '42vh', overflowY: 'auto' }}>
      {all.map((v) => {
        const on = v.voiceURI === now
        return <button key={v.voiceURI} aria-pressed={on} onClick={() => { settings().set('voice', v.voiceURI); again((n) => n + 1); speak(t('语音播报已开启')) }} style={{ ...rounded(15, 800), flexShrink: 0, minHeight: 42, padding: '8px 14px', borderRadius: 12, textAlign: 'left', background: on ? 'var(--ink)' : 'var(--panel2)', color: on ? 'var(--paper)' : 'var(--ink)' }}>{v.name}</button>
      })}
    </div>
  )
}
export const pickVoice = () => showAlert({ title: t('播报音色'), content: <Voices />, buttons: [{ label: t('完成') }] })
