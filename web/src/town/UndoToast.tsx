// 刚做的事能撤销时，屏幕底部浮一条黑底的提示：写着做了什么，右边“撤销”
import { performUndo, useUndo } from '../game/undo'
import { rounded } from '../ui/kit'
import { t } from '../i18n'

/** bar：手机上放在流程面板的标题栏上，收窄一点，不挡座位 */
export function UndoToast({ bar = false }: { bar?: boolean }) {
  const { message, token } = useUndo()
  if (!message) return null
  return (
    <div key={token} style={{
      display: 'flex', alignItems: 'center', gap: 14, padding: bar ? '5px 5px 5px 16px' : '6px 6px 6px 20px', borderRadius: 999, maxWidth: '100%', boxSizing: 'border-box',
      background: 'var(--ink)', color: 'var(--paper)', boxShadow: '0 8px 24px rgba(0,0,0,.22)', animation: 'st-toast-in .2s ease-out',
    }}>
      <span style={{ ...rounded(bar ? 15 : 17, 700), lineHeight: 1.2, minWidth: 0, ...(bar ? { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } : null) }}>{message}</span>
      <button onClick={performUndo} style={{
        ...rounded(bar ? 15 : 17, 900), lineHeight: 1.2, padding: bar ? '8px 14px' : '8px 16px', borderRadius: 999, flexShrink: 0,
        color: 'var(--ink)', background: 'var(--paper)',
      }}>{t('撤销')}</button>
    </div>
  )
}
