// 夜晚顺序表：首夜、其他夜晚两栏，在场的写着几号，不在场的淡一些。白天、配板时也能看（夜里照着叫人用右栏的 panels/OrderView）。
// 点一个角色显示他的夜晚行动指引。从“更多”打开，电脑上按 N
import { useState } from 'react'
import { create } from 'zustand'
import { useGame } from '../game/store'
import { isAbsentRow, nightOrder, nightRowKey } from '../game/nightOrder'
import type { OrderInfo } from '../game/types'
import { useSettings } from '../settings/store'
import { isPlayerTeam, teamInk } from '../game/teams'
import { useSeatNickname } from '../net/host'
import { CachedImage } from '../ui/CachedImage'
import { useCover } from '../ui/cover'
import { Page } from '../ui/Page'
import { rounded } from '../ui/kit'
import { PanelCover } from './GrimoireCover'
import { t } from '../i18n'

export const useNightSheet = create(() => ({ open: false }))
export const closeNightSheet = () => useNightSheet.setState({ open: false })

function Row({ row, open, onToggle }: { row: OrderInfo; /** 点开了：显示夜晚行动指引（官方魔典也是点了才显示） */ open: boolean; onToggle: () => void }) {
  const nickname = useSeatNickname(row.playerID)
  const hide = useSettings((s) => s.hideTeamColors)
  return (
    <button aria-expanded={open} onClick={onToggle} style={{ display: 'block', width: '100%', textAlign: 'left', color: 'var(--ink)', padding: '3px 8px', margin: '0 -8px', boxSizing: 'content-box', borderRadius: 12, background: open ? 'var(--panel2)' : undefined }}>
    <span style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 46, opacity: isAbsentRow(row.playerID) && !open ? 0.4 : 1 }}>
      <span className="icon-disc" style={{ width: 38, height: 38, borderRadius: '50%', flexShrink: 0, display: 'flex' }}><CachedImage url={row.imageURL} size={38} grayscale={hide} /></span>
      <span style={{ minWidth: 0 }}>
        <span style={{ ...rounded(17, 800), display: 'block', lineHeight: 1.2, color: hide && isPlayerTeam(row.team) ? 'var(--ink)' : teamInk(row.team) }}>{row.characterName}</span>
        {row.playerID >= 0 ? <span style={{ ...rounded(13, 700), display: 'block', lineHeight: 1.3, color: 'var(--muted)' }}>{t('{n}号', { n: row.playerID + 1 })}{nickname ? ` ${nickname}` : ''}</span> : null}
      </span>
    </span>
    {open ? <span style={{ ...rounded(15, 600), display: 'block', lineHeight: 1.45, padding: '2px 0 8px', whiteSpace: 'pre-wrap' }}>{row.reminder || t('剧本没有写夜晚行动指引')}</span> : null}
    </button>
  )
}

function Column({ title, first }: { title: string; first: boolean }) {
  const seats = useGame((s) => s.playersAssignedCharacters)
  const playable = useGame((s) => s.playableCharacters)
  const characters = useGame((s) => s.characters)
  const fabled = useGame((s) => s.fabled)
  const selectedFabledCharacters = useGame((s) => s.selectedFabledCharacters)
  const rows = nightOrder(seats, playable, first, { characters, fabled, selectedFabledCharacters }).night
  const [shown, setShown] = useState('')
  return (
    <div style={{ flex: '1 1 0', minWidth: 0 }}>
      <div style={{ ...rounded(18, 900), padding: '4px 0 8px', borderBottom: '1px solid var(--line)', marginBottom: 6 }}>{title}</div>
      {rows.map((r) => { const key = nightRowKey(r); return <Row key={key} row={r} open={shown === key} onToggle={() => setShown(shown === key ? '' : key)} /> })}
    </div>
  )
}

export function NightSheet() {
  const open = useNightSheet((s) => s.open)
  const covered = useCover((s) => s.on)
  if (!open) return null
  return (
    <Page title={t('夜晚顺序')} zIndex={1000} width={620} onClose={closeNightSheet} bodyStyle={{ padding: '6px 20px 16px' }}>
      {covered ? <PanelCover text={t('夜晚顺序已遮挡')} /> : (
        <div style={{ display: 'flex', gap: 22 }}>
          <Column title={t('首夜')} first />
          <Column title={t('其他夜晚')} first={false} />
        </div>
      )}
    </Page>
  )
}
