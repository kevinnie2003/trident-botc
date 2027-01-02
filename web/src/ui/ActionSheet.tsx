// 几个选项的弹层：手机上从底部出来，大屏居中。“导入”“更多”“筛选”、带过的一局能做什么都用它
import { createPortal } from 'react-dom'
import { useBackLayer } from './backLayer'
import { useScreenCompact } from './compact'
import { rounded } from './kit'
import { SFIcon } from './SFIcon'
import { t } from '../i18n'

export interface SheetAction { icon: string; title: string; sub?: string; danger?: boolean; disabled?: boolean; onClick: () => void }

/** actions：点了就关掉再做；children：放在选项上面的别的内容（筛选） */
export function ActionSheet({ title, sub, actions = [], children, onClose }: { title: string; sub?: string; actions?: SheetAction[]; children?: React.ReactNode; onClose: () => void }) {
  const compact = useScreenCompact()
  useBackLayer(true, onClose)
  return createPortal(
    <div
      onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'var(--sheetdim)', display: 'flex', alignItems: compact ? 'flex-end' : 'center', justifyContent: 'center', animation: 'st-fade .18s ease-out' }}
    >
      <div role="dialog" aria-label={title} className="st-raised scroll-hidden" style={{
        width: compact ? '100%' : 420, maxHeight: '86%', overflowY: 'auto', boxSizing: 'border-box', background: 'var(--mainbg)', color: 'var(--ink)',
        borderRadius: compact ? '28px 28px 0 0' : 28, padding: `18px 16px ${compact ? 'max(20px, calc(env(safe-area-inset-bottom) + 8px))' : '18px'}`,
        display: 'flex', flexDirection: 'column', gap: 14, animation: 'st-rise .24s cubic-bezier(.2,.8,.2,1)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingLeft: 6 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ ...rounded(20, 900), overflowWrap: 'anywhere' }}>{title}</div>
            {sub ? <div style={{ ...rounded(13.5, 600), color: 'var(--muted)', marginTop: 2 }}>{sub}</div> : null}
          </div>
          <CloseButton onClick={onClose} />
        </div>
        {children}
        {actions.length ? (
          <div style={{ background: 'var(--paper)', borderRadius: 22, overflow: 'hidden', flexShrink: 0 }}>
            {actions.map((a) => (
              <button key={a.title} disabled={a.disabled} onClick={() => { onClose(); a.onClick() }} style={{
                display: 'flex', alignItems: 'center', gap: 14, width: '100%', minHeight: 58, padding: '10px 18px', textAlign: 'left',
                color: a.danger ? 'var(--warningRed)' : 'var(--ink)', opacity: a.disabled ? 0.4 : 1,
              }}>
                <SFIcon name={a.icon} size={20} />
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={rounded(16, 700)}>{a.title}</span>
                  {a.sub ? <span style={{ ...rounded(13, 600), color: 'var(--muted)' }}>{a.sub}</span> : null}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}

/** 圆形的图标按钮：关闭、返回、更多、分享，全站一个样 */
export function RoundButton({ icon, label, onClick, size = 40, style, ...rest }: { icon: string; label: string; onClick: (e: React.MouseEvent<HTMLElement>) => void; size?: number; style?: React.CSSProperties } & Pick<React.HTMLAttributes<HTMLButtonElement>, 'aria-pressed'>) {
  return (
    <button {...rest} aria-label={label} onClick={onClick} style={{ width: size, height: size, borderRadius: '50%', background: 'var(--panel2)', color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, ...style }}>
      <SFIcon name={icon} size={Math.round(size * 0.45)} weight="bold" />
    </button>
  )
}
export const CloseButton = ({ onClick }: { onClick: () => void }) => (
  <button data-close aria-label={t('关闭')} onClick={onClick} style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--panel2)', color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
    <SFIcon name="xmark" size={16} weight="bold" />
  </button>
)
/** 一页的页头：圆形返回键、标题，右边放别的 */
export function BackBar({ title, onBack, right }: { title?: React.ReactNode; onBack: () => void; right?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0, minWidth: 0 }}>
      <RoundButton icon="chevron.left" label={t('返回')} onClick={onBack} />
      <div style={{ ...rounded(21, 900), flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
      {right}
    </div>
  )
}
