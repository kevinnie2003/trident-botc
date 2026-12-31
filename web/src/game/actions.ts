// 小镇里需要组合几个状态的操作
import { notesMode } from '../town/notesMode'
import { noDeathVoteOnDeath } from './traveler'
import type { Character, GameLogEntry, OrderInfo, Reminder } from './types'
import { noDraft } from './voting'
import { nightRowKey, tonight } from './nightOrder'
import { FOLLOW, followedTonight, followKey } from './nightFollow'
import { isNight } from './rules'
import { game, setGame, type GameState } from './store'
import { makeLog } from './log'
import { aliveLog, deathVotesAfterToggle, tagLog, type ReminderTarget } from './seatLogs'
import { addSeat, canDropLastSeat, dropLastSeat, openingLogs, restoreLastSeat } from './seats'
import { clearUndo, registerUndo } from './undo'
import { team2Int } from './loadScript'
import { settings } from '../settings/store'
import { hasSeem, seemOf, seemWhenDying, seenAlive } from './life'
import { showAlert } from '../ui/Alert'
import { t } from '../i18n'
import { offerSourceTags } from '../overlays/SourceTags'

const dropLog = (id: string) => setGame((s) => ({ allLogs: s.allLogs.filter((l) => l.id !== id) }))

/**
 * 改一个座位的死活，写记录，并登记撤销。real 是真的死活，seen 是大家以为的（玩家手机、票数按它算），两样不一样就是假死、活尸（game/life.ts）
 */
export function setLife(index: number, real: boolean, seen = real) {
  const s = game()
  const character = s.playersAssignedCharacters[index]
  if (!character || index >= s.playersIsAlive.length) return
  const was = { real: s.playersIsAlive[index], seen: seenAlive(s.playersIsAlive, s.seemSeats)[index] }
  if (was.real === real && was.seen === seen) return
  const hadDeathVote = s.playersHasDeathVote[index] ?? true
  const entries: GameLogEntry[] = was.real !== real && was.seen !== seen
    ? (real === seen ? [aliveLog(index, character, real)] : [aliveLog(index, character, real, 'real'), aliveLog(index, character, seen, 'seen')])
    : was.real !== real ? [aliveLog(index, character, real, 'real')] : [aliveLog(index, character, seen, 'seen')]
  const put = (to: typeof was) => (st: GameState) => {
    if (index >= st.playersIsAlive.length) return {}
    const before = seenAlive(st.playersIsAlive, st.seemSeats)[index]
    const others = st.seemSeats.filter((i) => i !== index)
    return {
      playersIsAlive: st.playersIsAlive.map((a, i) => (i === index ? to.real : a)),
      seemSeats: to.real === to.seen ? others : [...others, index].sort((a, b) => a - b),
      aliveCount: st.aliveCount + (to.seen === before ? 0 : to.seen ? 1 : -1),
    }
  }
  setGame((st) => ({
    ...put({ real, seen })(st),
    // 旅行者今天被流放（处决）死了，没有死人票
    ...(was.seen === seen ? {} : { playersHasDeathVote: deathVotesAfterToggle(st.playersHasDeathVote, index, seen, !seen && noDeathVoteOnDeath(st, index)) }),
    allLogs: [...st.allLogs, ...entries],
  }))
  // 死了的人放在别人身上的标签（“受保护”“中毒”这类）问一下要不要移除、倒置
  if (was.real && !real) offerSourceTags(index)
  const n = index + 1
  registerUndo(real !== seen ? (real ? t('{n}号已假死', { n }) : t('{n}号已成为活尸', { n })) : real ? t('{n}号已复活', { n }) : t('{n}号已死亡', { n }), () => {
    setGame((st) => {
      if (index >= st.playersIsAlive.length) return {}
      return {
        ...put(was)(st),
        playersHasDeathVote: st.playersHasDeathVote.map((v, i) => (i === index ? hadDeathVote : v)),
        allLogs: st.allLogs.filter((l) => !entries.some((e) => e.id === l.id)),
      }
    })
  })
}

/** 切换某名玩家的死亡/复活（假死、活尸的按真的死活翻，翻完就和大家以为的一样了） */
export function toggleAlive(index: number) {
  setLife(index, !game().playersIsAlive[index])
}

/** 按能力可能是假死、活尸的（僵怖首次死亡、赶尸人两边的镇民）先问是哪种，别的直接死。seats 逐个来，都定了再做 then */
export function killSeats(seats: readonly number[], then?: () => void) {
  const [seat, ...rest] = seats
  if (seat === undefined) { then?.(); return }
  const next = (real: boolean, seen: boolean) => { setLife(seat, real, seen); killSeats(rest, then) }
  const ask = seemWhenDying(game(), seat)
  if (!ask) { next(false, false); return }
  const who = `${t('{n}号', { n: seat + 1 })} ${game().playersAssignedCharacters[seat].name}`
  showAlert({
    title: ask.kind === 'fake' ? t('{who} 首次死亡后仍存活，但被当作死亡', { who }) : t('{who} 首次死亡时，因{role}被当作存活', { who, role: ask.role }),
    buttons: [
      { label: t('取消'), role: 'cancel' },
      ask.kind === 'fake' ? { label: t('假死'), action: () => next(true, false) } : { label: t('活尸'), action: () => next(false, true) },
      { label: t('真正死亡'), role: 'plain', action: () => next(false, false) },
    ],
  })
}

/** 座位面板、弹窗里改死活的按钮：平时只有“死亡 / 复活”，剧本里有假死、活尸的能力时多两个 */
export function lifeButtons(index: number): { label: string; act: () => void }[] {
  const s = game(), n = index + 1
  if (s.gameState === 0 || index >= s.playersIsAlive.length) return []
  const alive = s.playersIsAlive[index], seem = seemOf(s.playersIsAlive, s.seemSeats, index)
  const revive = { label: t('{n}号复活', { n }), act: () => setLife(index, true) }
  if (seem) return [{ label: seem === 'fake' ? t('真正死亡') : t('公开死亡'), act: () => setLife(index, false) }, revive]
  const more = hasSeem([...s.playableCharacters, ...s.travelers, ...s.fabled, ...s.playersAssignedCharacters])
  return [
    alive ? { label: t('{n}号死亡', { n }), act: () => killSeats([index]) } : revive,
    ...(more ? [{ label: t('假死'), act: () => setLife(index, true, false) }, { label: t('活尸'), act: () => setLife(index, false, true) }] : []),
  ]
}

export type { ReminderTarget }

const tagsAt = (target: ReminderTarget): Reminder[] =>
  (target === 'global' ? game().globalStates : game().playersStates[target]) ?? []

function setTags(target: ReminderTarget, list: Reminder[]) {
  if (target === 'global') setGame({ globalStates: list })
  else setGame((s) => ({ playersStates: s.playersStates.map((l, i) => (i === target ? list : l)) }))
}

/** 处决页的“处决 3号”：按设置先确认。小镇上点号码走 town/PlayerCard.tsx 的 showSeat */
export function requestExecute(index: number) {
  const s = game()
  if (s.gameState === 0 || !s.playersIsAlive[index]) return
  // 按能力要问是不是假死的，那个弹窗就是确认
  if (!settings().confirmDeath || seemWhenDying(s, index)) return killSeats([index])
  showAlert({
    title: t('将 {n}号标记为死亡？', { n: index + 1 }),
    buttons: [
      { label: t('取消'), role: 'cancel' },
      { label: t('确定'), role: 'destructive', action: () => killSeats([index]) },
    ],
  })
}

/** 移除或倒置一个标签（座位上的或全局的），写记录，能撤销 */
function changeTag(op: 'remove' | 'reverse', target: ReminderTarget, position: number) {
  const tag = tagsAt(target)[position]
  const character = target === 'global' ? undefined : game().playersAssignedCharacters[target]
  if (!tag || (target !== 'global' && !character)) return
  const entry = tagLog(op, target, tag, character)
  const flip = () => {
    const now = tagsAt(target)
    if (position >= now.length) return false
    setTags(target, now.map((r, i) => (i === position ? { ...r, isReversed: !r.isReversed } : r)))
    return true
  }
  if (op === 'remove') setTags(target, tagsAt(target).filter((_, i) => i !== position))
  else flip()
  setGame((s) => ({ allLogs: [...s.allLogs, entry] }))
  const message = target === 'global'
    ? (op === 'remove' ? t('已移除全局标记“{effect}”', { effect: tag.effect }) : t('已倒置全局标记“{effect}”', { effect: tag.effect }))
    : (op === 'remove' ? t('已移除 {n}号 的标记“{effect}”', { n: target + 1, effect: tag.effect }) : t('已倒置“{effect}”', { effect: tag.effect }))
  registerUndo(message, () => {
    if (op === 'remove') {
      const now = [...tagsAt(target)]
      now.splice(Math.min(position, now.length), 0, tag)
      setTags(target, now)
    } else if (!flip()) return
    dropLog(entry.id)
  })
}

export const removePlayerReminder = (index: number, at: number) => changeTag('remove', index, at)
export const reversePlayerReminder = (index: number, at: number) => changeTag('reverse', index, at)
export const removeGlobalReminder = (at: number) => changeTag('remove', 'global', at)
export const reverseGlobalReminder = (at: number) => changeTag('reverse', 'global', at)

/** 打开标签选择：座位号，-2 是全局标签 */
export function openTagPicker(playerIndex: number) {
  setGame({ currentSelectedPlayerIDForReminder: playerIndex, selectNewReminder: true, selectedReminderIndex: -1 })
}

/** 打开角色选择：给几号座位换（恶魔伪装在 overlays/BluffPage.tsx） */
export function openCharacterSelection(playerIndex: number) {
  const notes = notesMode()
  if (notes.on) { notes.open(playerIndex); return }
  setGame({ currentSelectedPlayerID: playerIndex, selectNewCharacter: true })
}

// MARK: 左边菜单：入夜、天亮

export function goNight() {
  const s = game()
  if (s.gameState !== 2) return
  setGame({
    gameState: 3,
    firstNightOrder: false,
    // 新的一晚从头叫起，不留着上一晚最后叫的那个人
    currentlyAwakePlayerIndex: -666,
    allLogs: [...s.allLogs, makeLog({ message: '夜晚', messager: 0, source: '说书人', type: 11, characterName: '' })], // i18n-ignore 记录的字段是数据
  })
}

export function goDay() {
  const s = game()
  if (s.gameState !== 1 && s.gameState !== 3) return
  setGame({
    gameState: 2,
    firstNightOrder: false,
    currentlyAwakePlayerIndex: -666,
    allLogs: [...s.allLogs, makeLog({ message: '白天', messager: 0, source: '说书人', type: 10, characterName: '' })], // i18n-ignore 记录的字段是数据
    votingPhase: 0,
    nominationPhase: 0,
    voteDraft: noDraft,
  })
}

// MARK: 更多面板：加减人、开始游戏（规则在 seats.ts）

/** 能不能减少玩家：配板阶段随时可以；游戏开始后只能去掉最后一个、还没分配角色的玩家（比如中途误加的人） */
export function canRemoveLastPlayer(s = game()): boolean {
  return canDropLastSeat(s)
}

export function removeLastPlayer() {
  const s = game()
  if (!canDropLastSeat(s)) return
  const { next, removed } = dropLastSeat(s)
  setGame(next)
  registerUndo(t('已删除 {n}号', { n: s.playersAssignedCharacters.length }), () => {
    setGame((st) => restoreLastSeat(st, removed))
  }, true)
}

export function addPlayer() {
  const s = game()
  if (s.playerCount >= 20) return
  const { joinLog, ...next } = addSeat(s)
  setGame(next)
  const added = s.playerCount + 1
  registerUndo(t('已加入 {n}号', { n: added }), () => {
    const st = game()
    // 只在最后一位还是刚加的空位时撤销
    if (st.playersAssignedCharacters.length !== added || st.playersAssignedCharacters.at(-1)?.name !== '') return
    const { next: back } = dropLastSeat(st)
    setGame({ ...back, allLogs: joinLog ? st.allLogs.filter((l) => l.id !== joinLog.id) : st.allLogs })
  }, true)
}

export function startGame() {
  const s = game()
  if (s.playersAssignedCharacters.length < 5) return
  // 配板时的“撤销”还亮着的话收掉：开始了再撤销，发好的角色会空掉
  clearUndo()
  const logs = [...s.allLogs, ...openingLogs(s.playersAssignedCharacters, s.playersStates, s.notPresentedGoodCharacters)]
  setGame({ allLogs: logs, gameState: s.gameState === 0 ? 1 : s.gameState, showMenu: false, startedAt: s.startedAt || Date.now() })
}

// MARK: AI 补完配板

export interface AIPostDrawTagLike { playerIndex: number; from: string; effect: string }

/** 把 AI 建议的开局标记和恶魔伪装写进魔典 */
export function applyAIPostDraw(tags: AIPostDrawTagLike[], bluffs: Character[]) {
  const s = game()
  const states = s.playersStates.map((l) => [...l])
  for (const tag of tags) {
    if (tag.playerIndex < 0 || tag.playerIndex >= states.length) continue
    const template = s.allReminders.find((r) => r.from === tag.from && r.effect === tag.effect)
    const sourceTeam = s.characters.find((c) => c.name === tag.from)?.team ?? ''
    const sourcePlayer = s.playersAssignedCharacters.findIndex((c) => c.name === tag.from)
    const reminder: Reminder = {
      from: tag.from, effect: tag.effect, team: template?.team ?? team2Int(sourceTeam),
      isGlobal: template?.isGlobal ?? false, playerId: sourcePlayer, isReversed: false,
    }
    if (!states[tag.playerIndex].some((r) => r.from === reminder.from && r.effect === reminder.effect)) {
      states[tag.playerIndex].push(reminder)
    }
  }
  setGame({ playersStates: states, ...(bluffs.length === 3 ? { notPresentedGoodCharacters: bluffs } : {}) })
}

/** 按名字找角色图标 */
export function getImageURL(name: string, characters: Character[]): string {
  return characters.find((c) => c.name === name)?.imageURL ?? ''
}

/**
 * 夜晚顺序里唤醒一行：标成正在唤醒的人，记进记录。今晚已经唤醒过他的（回头再点）只是移过去，不再记一条。
 * 第二夜以后翻到“首夜”那一栏看（或者反过来）时点了不算唤醒，不然今晚真正要叫的那一行会被当成叫过了。
 * undoable：直接点某一行的，点错了能撤销；点“下一个”按顺序叫的不弹
 */
export function wake(info: OrderInfo, undoable = false) {
  const s = game()
  if (isNight(s.gameState) && s.firstNightOrder !== (s.gameState === 1)) return
  if (tonight(s.allLogs).woken.has(nightRowKey(info))) {
    setGame({ currentlyAwakePlayerIndex: info.playerID })
    return
  }
  const log = makeLog({
    message: info.reminder, messager: info.playerID + 1, source: '', type: 2,
    characterName: info.characterName, playerTeams: [team2Int(info.team)],
  })
  setGame({ allLogs: [...s.allLogs, log], currentlyAwakePlayerIndex: info.playerID })
  if (!undoable) return
  const who = `${info.playerID >= 0 ? `${t('{n}号', { n: info.playerID + 1 })} ` : ''}${info.characterName}`
  registerUndo(t('已唤醒 {who}', { who }), () => {
    setGame((st) => ({
      allLogs: st.allLogs.filter((l) => l.id !== log.id),
      // 之后又叫了别人就不动
      ...(st.currentlyAwakePlayerIndex === info.playerID ? { currentlyAwakePlayerIndex: s.currentlyAwakePlayerIndex } : {}),
    }))
  })
}

/**
 * 从夜晚顺序的某一行“让他选”、发信息、发魔典：夜里、看的是今晚的顺序，就顺便算唤醒了这一行（以前常常先发了才回头点唤醒，
 * “下一个”跟不上，2026-12-13 用户要的）。白天、看的不是今晚那张时不动
 */
export function wakeIfTonight(info: OrderInfo) {
  const s = game()
  if (!isNight(s.gameState) || s.firstNightOrder !== (s.gameState === 1)) return
  if (s.currentlyAwakePlayerIndex === info.playerID && tonight(s.allLogs).woken.has(nightRowKey(info))) return
  wake(info)
}

/** 接着唤醒的另一个人（nightFollow.ts）：记进整局记录，正在叫的还是原来那一行 */
export function wakeFollow(role: string, seats: number[], text: string) {
  const s = game(), done = followedTonight(s.allLogs)
  if (!isNight(s.gameState)) return
  const logs = seats.filter((i) => !done.has(followKey(role, i))).map((i) => makeLog({
    message: text, messager: i + 1, source: FOLLOW + role, type: 2,
    characterName: s.playersAssignedCharacters[i]?.name ?? '', playerTeams: [team2Int(s.playersAssignedCharacters[i]?.team ?? '')],
  }))
  if (!logs.length) return
  setGame({ allLogs: [...s.allLogs, ...logs] })
  const ids = new Set(logs.map((l) => l.id))
  registerUndo(t('已唤醒 {who}', { who: seats.map((i) => t('{n}号', { n: i + 1 })).join(t('、')) }), () => setGame((st) => ({ allLogs: st.allLogs.filter((l) => !ids.has(l.id)) })))
}
