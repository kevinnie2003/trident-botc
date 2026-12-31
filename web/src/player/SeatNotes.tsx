// 笔记里的魔典（用户 2026-12-31 要的，以前是只能标角色和阵营的圆盘）：和说书人的魔典是同一套部件，四种摆法自己选，
// 能标角色、像善良还是邪恶、备注，放标记，记恶魔伪装。死活是说书人同步来的，不能改。
// 那些部件都读 game/store.ts，玩家页平时不用它：这里把笔记填进去、把改动写回笔记（notesData.ts），不存档、不连说书人的房间。
// 摆法记在自己的键里，不动这台设备上说书人的设置
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { RotateCw } from 'lucide-react'
import { initialGameState, setGame, useGame } from '../game/store'
import { team2Int } from '../game/loadScript'
import { clearUndo } from '../game/undo'
import { defaultCharacter, makeCharacter, makeReminder, type Character } from '../game/types'
import { Bluffs } from '../mobile/InfoPage'
import { usePlayer } from '../net/player'
import type { ScriptCharacter } from '../net/protocol'
import { BluffPage } from '../overlays/BluffPage'
import { TagPicker } from '../overlays/TagPicker'
import { useSettings, type SeatMode } from '../settings/store'
import { notesOff, useNotesMode } from '../town/notesMode'
import { PlayersView } from '../town/PlayersView'
import { UndoToast } from '../town/UndoToast'
import { showAlert } from '../ui/Alert'
import { useBackLayer } from '../ui/backLayer'
import { useCompact } from '../ui/compact'
import { rounded } from '../ui/kit'
import { t } from '../i18n'
import { isEmpty, readNotes, withSeat, writeNotes, type Notes } from './notesData'
import { noteEdited } from './roleLock'
import { SeatEditor } from './SeatEditor'

/**
 * 转圆桌的小动画：座位沿着圆弧滑过去（不是走直线），走近的那个方向，0.35 秒。系统设了“减少动态效果”就直接跳过去
 */
function useSpin(spin: number, n: number): number {
  const [shown, setShown] = useState(spin)
  const cur = useRef(spin)
  useEffect(() => {
    let d = n ? (((spin - cur.current) % n) + n) % n : 0
    if (d > n / 2) d -= n
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!d || reduce) { cur.current = spin; setShown(spin); return }
    const from = cur.current, t0 = performance.now(), ms = 350
    let raf = 0
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms)
      const e = 1 - (1 - k) ** 3
      cur.current = k < 1 ? from + d * e : spin
      setShown(cur.current)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [spin, n])
  return shown
}

/** 圆桌转了多少（按座位数算，可以是小数）：0 是 1号在正上方。也按房间号存 */
const TURN_KEY = 'RoomSeatNotesTurn'
function readTurn(code: string): number {
  try {
    const v = JSON.parse(localStorage.getItem(TURN_KEY) ?? 'null') as { code: string; turn: number } | null
    return v && v.code === code && Number.isFinite(v.turn) ? v.turn : 0
  } catch { return 0 }
}
function writeTurn(code: string, turn: number) {
  try { localStorage.setItem(TURN_KEY, JSON.stringify({ code, turn })) } catch { /* 存不了就算了 */ }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const pill: React.CSSProperties = { ...rounded(15, 800), display: 'flex', alignItems: 'center', gap: 5, padding: '6px 14px', borderRadius: 999, border: '1px solid var(--line)' }

export function SeatNotes({ layout }: { layout: SeatMode }) {
  const code = usePlayer((s) => s.code)
  const room = usePlayer((s) => s.room)
  const mySeat = usePlayer((s) => s.seat)
  const script = usePlayer((s) => s.script)
  const compact = useCompact()
  const [notes, setNotes] = useState(() => readNotes(code))
  const [editing, setEditing] = useState(-1)
  const [ready, setReady] = useState(false)
  useBackLayer(editing >= 0, () => setEditing(-1))
  useBackLayer(useGame((s) => s.selectNewReminder), () => setGame({ selectNewReminder: false }))
  useBackLayer(useGame((s) => s.showBluffs), () => setGame({ showBluffs: false }))
  useEffect(() => { setNotes(readNotes(code)) }, [code])
  // 旋转：有人想让自己在最下面（和坐在桌边看的方向一样）
  const [turn, setTurnState] = useState(() => readTurn(code))
  useEffect(() => { setTurnState(readTurn(code)) }, [code])
  const setTurn = (v: number) => { setTurnState(v); writeTurn(code, v) }

  const seats = room?.seats
  const n = seats?.length ?? 0
  const names = useMemo(() => (seats ?? []).map((s) => s.name), [seats])
  const alive = room?.alive, deadVote = room?.deadVote
  // characters 里已经有剧本的旅行者，合起来去掉重名的
  const roles = useMemo(() => [...(script?.characters ?? []), ...(script?.travelers ?? [])].filter((c, i, all) => c.name && all.findIndex((x) => x.name === c.name) === i), [script])
  const characters = useMemo(() => roles.map((c) => makeCharacter({ ...c, team: c.team as Character['team'] })), [roles])

  const filling = useRef(false)
  const latest = useRef(notes)
  useEffect(() => { latest.current = notes }, [notes])
  const commit = (next: Notes) => {
    latest.current = next
    setNotes(next)
    writeNotes(code, next)
    noteEdited(usePlayer.getState().clockOffset, code)
  }

  // 打开时换成笔记，关上时还原
  useLayoutEffect(() => {
    const { seatLayout, ringToken, hideTeamColors } = useSettings.getState()
    useNotesMode.setState({ ...notesOff, on: true, open: setEditing })
    return () => {
      // 还原魔典不算改笔记
      filling.current = true
      clearUndo()
      useNotesMode.setState(notesOff)
      useSettings.setState({ seatLayout, ringToken, hideTeamColors })
      setGame(initialGameState)
    }
  }, [])
  // 只改页面里的，不写进设置
  useLayoutEffect(() => { useSettings.setState({ seatLayout: layout === 'token' ? 'ring' : layout, ringToken: layout === 'token', hideTeamColors: false }) }, [layout])

  // 笔记 → 魔典。只写变了的，免得放一个标记整桌重画
  useLayoutEffect(() => {
    const at = (i: number) => notes.seats[i] ?? {}
    const list = Array.from({ length: n }, (_, i) => i)
    const roleAt = (i: number): Character => {
      const { role, icon, team } = at(i)
      return role ? characters.find((c) => c.name === role) ?? makeCharacter({ id: role, name: role, imageURL: icon ?? '', team: (team ?? '') as Character['team'] }) : defaultCharacter
    }
    const s = useGame.getState()
    const next = {
      characters, playableCharacters: characters, playerCount: n,
      // 旅行者的标记只有标了这个角色才列，不然官方旅行者的会占满一页
      allReminders: roles.flatMap((c) => (c.team === 'traveler' && !list.some((i) => at(i).role === c.name) ? [] : (c.reminders ?? []).map((e) => makeReminder(c.name, e, team2Int(c.team))))),
      playersAssignedCharacters: list.map(roleAt),
      playersIsAlive: list.map((i) => alive?.[i] !== false),
      playersHasDeathVote: list.map((i) => deadVote?.[i] !== false),
      playersStates: list.map((i) => at(i).tags ?? []),
      notPresentedGoodCharacters: [0, 1, 2].map((i) => characters.find((c) => c.name === notes.bluffs[i]) ?? defaultCharacter),
    }
    filling.current = true
    setGame(Object.fromEntries(Object.entries(next).filter(([k, v]) => !same(v, s[k as keyof typeof next]))))
    filling.current = false
    useNotesMode.setState({ names, sides: list.map((i) => at(i).side), lines: list.map((i) => at(i).note ?? '') })
    setReady(true)
  }, [notes, n, names, alive, deadVote, characters, roles])

  // 魔典 → 笔记：放标记、移除、倒置、换恶魔伪装、撤销，都是那些部件自己改的
  const commitRef = useRef(commit)
  useEffect(() => { commitRef.current = commit })
  useEffect(() => useGame.subscribe((s, prev) => {
    if (filling.current || (s.playersStates === prev.playersStates && s.notPresentedGoodCharacters === prev.notPresentedGoodCharacters)) return
    let next = latest.current
    if (s.notPresentedGoodCharacters !== prev.notPresentedGoodCharacters) next = { ...next, bluffs: s.notPresentedGoodCharacters.map((c) => c.name).filter(Boolean) }
    if (s.playersStates !== prev.playersStates) s.playersStates.forEach((tags, i) => { next = withSeat(next, i, { ...next.seats[i], tags: tags.length ? tags : undefined }) })
    commitRef.current(next)
  }), [])

  const spin = n ? ((turn % n) + n) % n : 0
  // 我在最下面：我的座位转到正下方（半圈的位置）
  const meBottom = n > 0 && mySeat >= 0 ? ((n / 2 - mySeat) % n + n) % n : null
  const atBottom = meBottom !== null && Math.abs(spin - meBottom) < 1e-6
  const shown = useSpin(spin, n)
  useLayoutEffect(() => { useNotesMode.setState({ turn: shown }) }, [shown])
  const round = layout === 'ring' || layout === 'token', empty = isEmpty(notes)

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10, position: 'relative' }}>
      <div className="scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', margin: '0 -10px', padding: '0 10px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 6, width: '100%', maxWidth: 1100, margin: '0 auto' }}>
          {ready && n > 0 ? <PlayersView numCols={3} /> : null}
          <section style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '2px 4px 2px 12px', borderRadius: 14, background: 'var(--panel2)' }}>
            <div style={{ ...rounded(14, 800), color: 'var(--muted)', flexShrink: 0, maxWidth: 64, lineHeight: 1.25 }}>{t('恶魔伪装')}</div>
            <div style={{ flex: 1, minWidth: 0 }}><Bluffs plain size={compact ? 38 : 48} /></div>
          </section>
        </div>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 48, display: 'flex', justifyContent: 'center', zIndex: 5, pointerEvents: 'none' }}><div style={{ pointerEvents: 'auto' }}><UndoToast /></div></div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap', flexShrink: 0 }}>
        {/* 转一格：顺时针转一个座位；我在最下面：一下转到自己在正下方，再点回到 1号在上面 */}
        {round ? <button aria-label={t('转一格')} onClick={() => setTurn(spin + 1)} style={pill}><RotateCw size={16} strokeWidth={2.6} />{t('转一格')}</button> : null}
        {round && meBottom !== null ? (
          <button aria-pressed={atBottom} onClick={() => setTurn(atBottom ? 0 : meBottom)} style={{ ...pill, background: atBottom ? 'var(--ink)' : 'var(--panel2)', color: atBottom ? 'var(--paper)' : 'var(--ink)' }}>{t('我在最下面')}</button>
        ) : null}
        <button
          disabled={empty}
          onClick={() => showAlert({
            title: t('清空魔典上的笔记？'), message: t('清空后无法恢复。'),
            buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('清空'), role: 'destructive', action: () => commit({ seats: {}, bluffs: [] }) }],
          })}
          style={{ ...pill, opacity: empty ? 0.35 : 1 }}
        >{t('清空')}</button>
      </div>
      {editing >= 0 && editing < n ? (
        <SeatEditor
          seat={editing} name={names[editing]} note={notes.seats[editing] ?? {}} script={roles as ScriptCharacter[]}
          onChange={(v) => commit(withSeat(latest.current, editing, v))} onClose={() => setEditing(-1)}
        />
      ) : null}
      <TagPicker />
      <BluffPage />
    </div>
  )
}
