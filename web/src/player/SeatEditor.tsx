// 笔记里点了一个座位弹出的面板：像善良还是邪恶、一句备注、他是什么角色
import { useMemo } from 'react'
import type { ScriptCharacter } from '../net/protocol'
import { sideColor, sideName } from '../town/SideMark'
import { CachedImage } from '../ui/CachedImage'
import { useKeyboardInset } from '../ui/keyboard'
import { rounded } from '../ui/kit'
import { PlainTextArea } from '../ui/PlainTextArea'
import { t } from '../i18n'
import type { SeatNote } from './notesData'

const TEAMS = ['townsfolk', 'outsider', 'minion', 'demon', 'traveler'] as const
const teamName: Record<string, string> = { townsfolk: t('镇民'), outsider: t('外来者'), minion: t('爪牙'), demon: t('恶魔'), traveler: t('旅行者') }

/** 给一个座位做笔记：像善良还是邪恶、一句备注、他是什么角色（从剧本里挑，再点一下取消） */
export function SeatEditor({ seat, name, note, script, onChange, onClose }: {
  seat: number; name: string; note: SeatNote; script: ScriptCharacter[]
  onChange: (v: SeatNote | null) => void; onClose: () => void
}) {
  // 键盘弹出来时整个面板往上让，备注框不被挡住
  const keyboard = useKeyboardInset(true)
  const groups = useMemo(() => TEAMS.map((team) => [team, script.filter((c) => c.team === team && c.name)] as const).filter(([, list]) => list.length), [script])
  const pick = (c: ScriptCharacter) => onChange(note.role === c.name
    ? { ...note, role: undefined, icon: undefined, team: undefined }
    : { ...note, role: c.name, icon: c.imageURL, team: c.team })
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 45, background: 'var(--sheetdim)', display: 'flex', alignItems: 'flex-end', animation: 'st-fade .15s ease-out', paddingTop: keyboard.top, paddingBottom: keyboard.bottom }}>
      <div
        role="dialog"
        onClick={(e) => e.stopPropagation()}
        className="scroll-hidden st-raised"
        style={{
          width: '100%', maxHeight: '82%', overflowY: 'auto', background: 'var(--mainbg)', color: 'var(--ink)', borderRadius: '22px 22px 0 0',
          padding: '16px 16px max(16px, env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ ...rounded(20, 900), flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {t('{n}号', { n: seat + 1 })}{name ? ` · ${name}` : ''}
          </div>
          <button onClick={onClose} style={{ ...rounded(15, 900), padding: '7px 16px', borderRadius: 999, background: 'var(--ink)', color: 'var(--paper)' }}>{t('完成')}</button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {(['good', 'evil', 'unsure'] as const).map((side) => {
            const on = note.side === side
            return (
              <button key={side} onClick={() => onChange({ ...note, side: on ? undefined : side })} style={{
                flex: 1, padding: '9px 0', borderRadius: 12, ...rounded(15, 800),
                border: `2.5px ${side === 'unsure' ? 'dashed' : 'solid'} ${sideColor[side]}`,
                background: on ? sideColor[side] : 'transparent', color: on ? 'var(--mainbg)' : side === 'unsure' ? 'var(--ink)' : sideColor[side],
              }}>{sideName[side]}</button>
            )
          })}
        </div>
        {/* 不用 <input>：iPhone 会在键盘上方放“自动填充联系人”，把中文输入法的候选词挤掉 */}
        <PlainTextArea
          singleLine
          value={note.note ?? ''}
          onChange={(v) => onChange({ ...note, note: v })}
          onEnter={() => (document.activeElement as HTMLElement | null)?.blur?.()}
          maxLength={200}
          enterKeyHint="done"
          placeholder={t('备注，比如“报了洗衣妇，说 3 号是镇民”')}
          // 单行框是 overflow: hidden，在能滑动的竖排里会被压扁（角色多的时候），所以不让它缩
          style={{ ...rounded(16, 700), lineHeight: 1.4, minHeight: 46, flexShrink: 0, width: '100%', padding: '10px 12px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--paper)', color: 'var(--ink)', outline: 'none' }}
        />
        {groups.length ? groups.map(([team, list]) => (
          <div key={team} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ ...rounded(13, 800), opacity: 0.6 }}>{teamName[team]}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: 6 }}>
              {list.map((c) => {
                const on = note.role === c.name
                return (
                  <button key={c.id || c.name} onClick={() => pick(c)} style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: '6px 2px', borderRadius: 12, minWidth: 0,
                    border: on ? '3px solid var(--ink)' : '2px solid color-mix(in srgb, var(--ink) 15%, transparent)', background: on ? 'var(--paper)' : 'transparent',
                  }}>
                    <CachedImage url={c.imageURL} size={40} />
                    <span style={{ ...rounded(12, 800), width: '100%', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )) : <div style={{ ...rounded(14, 600), opacity: 0.6 }}>{t('说书人尚未发送剧本，角色列表暂不可用。')}</div>}
        <button
          onClick={() => { onChange(null); onClose() }}
          style={{ ...rounded(15, 800), alignSelf: 'center', padding: '6px 16px', borderRadius: 999, background: 'var(--panel2)', color: 'var(--warningRed)' }}
        >{t('清除这个座位的标记')}</button>
      </div>
    </div>
  )
}
