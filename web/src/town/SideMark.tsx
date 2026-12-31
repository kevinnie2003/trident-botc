// 玩家笔记里座位上写的“像善良”“像邪恶”“看不出”和备注。说书人的魔典里什么都不画（notesMode.ts）
import { rounded } from '../ui/kit'
import { t } from '../i18n'
import { useNotesMode, type Side } from './notesMode'

// 像邪恶用恶魔的酒红（写字用的那个，深色下会变亮）：橙色是爪牙，不能拿来当邪恶
export const sideColor: Record<Side, string> = { good: 'var(--townsfolk)', evil: 'var(--inkDemon)', unsure: 'var(--ink)' }
export const sideName: Record<Side, string> = { good: t('像善良'), evil: t('像邪恶'), unsure: t('看不出') }
/** 卡片上地方窄，英文写短一点 */
const shortName: Record<Side, string> = { good: t('像善良##卡片'), evil: t('像邪恶##卡片'), unsure: t('看不出##卡片') }
const letter: Record<Side, string> = { good: t('善##阵营'), evil: t('恶##阵营'), unsure: '?' }

/** 圆桌、官方魔典：图标角上的小圆章 */
export function SideStamp({ index, size, style }: { index: number; size: number; style: React.CSSProperties }) {
  const side = useNotesMode((s) => s.sides[index])
  if (!side) return null
  return (
    <span aria-label={sideName[side]} style={{
      ...rounded(size * 0.62, 900), lineHeight: 1, position: 'absolute', width: size, height: size, borderRadius: '50%', zIndex: 2, pointerEvents: 'none',
      display: 'flex', alignItems: 'center', justifyContent: 'center', background: side === 'unsure' ? 'var(--mainbg)' : sideColor[side], color: side === 'unsure' ? 'var(--ink)' : 'var(--paper)',
      boxShadow: side === 'unsure' ? 'inset 0 0 0 1.5px var(--ink)' : '0 0 0 1.5px var(--mainbg)', ...style,
    }}>{letter[side]}</span>
  )
}

/** 卡片、名册：名字下面一行，阵营和备注 */
export function SideLine({ index, size }: { index: number; size: number }) {
  const side = useNotesMode((s) => s.sides[index]), line = useNotesMode((s) => s.lines[index])
  if (!side && !line) return null
  return (
    <div style={{ ...rounded(size, 700), lineHeight: 1.3, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 4px', marginTop: 2, minWidth: 0 }}>
      {side ? <span style={{ flexShrink: 0, padding: '0 5px', borderRadius: 5, color: sideColor[side], background: `color-mix(in srgb, ${sideColor[side]} 14%, transparent)`, fontWeight: 800 }}>{shortName[side]}</span> : null}
      {line ? <span style={{ flex: '1 1 56px', minWidth: 0, color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{line}</span> : null}
    </div>
  )
}
