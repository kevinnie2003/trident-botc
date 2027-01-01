// 手机上“剧本”这一栏的标题：剧本、角色两页来回切（角色大全没有自己的底栏）
import { rounded } from '../ui/kit'
import { isEnglish, t } from '../i18n'

export function ScriptRoleTitle({ at, onSwitch }: { at: 'library' | 'roles'; onSwitch: () => void }) {
  return (
    <div role="tablist" style={{ display: 'flex', alignItems: 'baseline', gap: isEnglish ? 12 : 16, minWidth: 0 }}>
      {([['library', t('剧本##导航')], ['roles', t('角色')]] as const).map(([id, name]) => (
        <button key={id} role="tab" aria-selected={at === id} onClick={() => { if (at !== id) onSwitch() }} style={{ ...rounded(isEnglish ? 23 : 30, 900), color: at === id ? 'var(--ink)' : 'color-mix(in srgb, var(--ink) 36%, transparent)' }}>{name}</button>
      ))}
    </div>
  )
}
