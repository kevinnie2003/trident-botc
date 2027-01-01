// 设置：存在浏览器 localStorage，键名不要改（用户的设置存在里面）
import { create } from 'zustand'
import { isEnglish } from '../i18n'

/** 记事本和私信词块里的一排数字：共情者、厨师、调查员这类信息常常就是一个数字 */
export const NUMBER_WORDS = ['0', '1', '2', '3', '4', '5']

/** 记事本常用词的默认值。英文界面给一套英文的；用户存过的（settings.notepadTags）照旧，不改 */
export const defaultNotepadTags: string[] = isEnglish
  ? [
    'You are', 'They are', 'Is', 'Is not', 'Yes', 'No', 'Alive', 'Dead', 'Evil', 'Good',
    'Townsfolk', 'Outsider', 'Minion', 'Traveller', 'Demon', 'Poisoned', 'Drunk', 'You were', 'Mad',
    'Use your ability?', 'Neighbours', 'Not neighbours', 'Left', 'Right', "Can't say", 'Not allowed', 'Not advised', 'Please choose', 'Choose', '?',
  ]
  : [
    '你是', '他是', '是', '不是', '有', '没有', '活着', '死亡', '邪恶', '善良', // i18n-ignore 中文界面的默认常用词
    '镇民', '外来者', '爪牙', '旅行者', '恶魔', '中毒', '醉酒', '你被', '洗脑', // i18n-ignore
    '使用能力吗', '共边', '不共边', '左边', '右边', '不能说', '不可以', '不建议', '请选择', '选择', '?', // i18n-ignore
  ]

/** 后来加进默认值的词 */
const addedWords = ['不是', '有', '没有', 'Is not', 'Yes', 'No'] // i18n-ignore

/** 存的正好是加词以前的默认值（点过“恢复默认”，没自己改过）：换成现在的默认值 */
export const upToDateTags = (saved: string[]): string[] =>
  JSON.stringify(saved) === JSON.stringify(defaultNotepadTags.filter((w) => !addedWords.includes(w))) ? defaultNotepadTags : saved

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* 隐私模式等写不进去就算了 */ }
}

export type SeatLayout = 'cards' | 'ring' | 'ledger'

export interface Settings {
  /** light 浅色、dark 深色、game 跟随游戏昼夜 */
  appearance: 'light' | 'dark' | 'game'
  /** 小镇里现在是不是夜晚，跟随昼夜用，不存 */
  gameIsNight: boolean
  cardsPerRow: number
  /** 座位上的字放大几倍，设置页按 5% 一格调（2026-12-25，以前是 0.85、1、1.15 三档） */
  cardFontScale: number
  confirmDeath: boolean
  /** 点票时念出累计几票（panels/VotingView） */
  sayVotes: boolean
  /** AI 说书的房主：用语音播报公开的事 */
  aistVoice: boolean
  /** 朗读用的音色（voiceURI），空的是自动挑 */
  voice: string
  undoEnabled: boolean
  /** 座位怎么排：卡片、圆桌、名册（2026-12-19 加的；以前只有网格、圆桌两种，存在 settings.circleLayout，没选过的照它） */
  seatLayout: SeatLayout
  /** 圆桌画成官方魔典的样子。界面上是第四种摆法，用 seatMode、setSeatMode 读写 */
  ringToken: boolean
  defaultPlayerCount: number
  notepadTags: string[]
  houseRules: string
  /** 房间规则：开着房间时玩家都能看，下次开房间自动带上 */
  roomRules: string
  /** 几种摆法各自的座位大小（1 是默认），setSeatScale 改 */
  scaleCards: number
  scaleRing: number
  scaleLedger: number
  scaleToken: number
  /** 聊天用小窗，不盖住魔典 */
  chatFloat: boolean
  /** 聊天里回车直接发送；关掉后回车换行，Ctrl、⌘ 或 Shift 加回车发送 */
  enterSends: boolean
  /** 配板页上开不开 AI：在那一页右上角改，下次打开照旧（2026-12-22） */
  setupAI: boolean
  /** 入夜后自动让 AI 写好要发的信息：会花说书人的额度，第一次先问（ask） */
  nightAI: 'ask' | 'on' | 'off'
  hideTeamColors: boolean
  /** 群聊静音：不弹通知条、不推送 */
  muteGroups: boolean
  /** 屏蔽道具：这台设备上不显示别人扔的道具，自己也不能扔（net/gifts.ts 的 muteGifts 改） */
  muteGifts: boolean
  /** 私信里的词块展开着（默认收起，记住上次的） */
  chatWords: boolean
  tutorialSeen: boolean
  countdownSeconds: number
  set: <K extends keyof Omit<Settings, 'set'>>(key: K, value: Settings[K]) => void
}

const keys: Record<string, string> = {
  appearance: 'settings.appearance',
  cardsPerRow: 'settings.cardsPerRow',
  cardFontScale: 'settings.cardFontScale',
  confirmDeath: 'settings.confirmDeath',
  sayVotes: 'settings.sayVotes',
  aistVoice: 'settings.aistVoice',
  voice: 'settings.voice',
  undoEnabled: 'settings.undoEnabled',
  seatLayout: 'settings.seatLayout',
  ringToken: 'settings.ringToken',
  defaultPlayerCount: 'settings.defaultPlayerCount',
  notepadTags: 'settings.notepadTags',
  houseRules: 'settings.houseRules',
  roomRules: 'settings.roomRules',
  scaleCards: 'settings.scaleCards',
  scaleRing: 'settings.scaleRing',
  scaleLedger: 'settings.scaleLedger',
  scaleToken: 'settings.scaleToken',
  chatFloat: 'settings.chatFloat',
  enterSends: 'settings.enterSends',
  setupAI: 'settings.setupAI',
  nightAI: 'settings.nightAI',
  hideTeamColors: 'hideTeamColors',
  muteGroups: 'settings.muteGroups',
  muteGifts: 'settings.muteGifts',
  chatWords: 'settings.chatWords',
  tutorialSeen: 'tutorial.seen',
  countdownSeconds: 'timer.countdownSeconds',
}

export const useSettings = create<Settings>((set) => ({
  appearance: read('settings.appearance', 'game'),
  gameIsNight: false,
  cardsPerRow: read('settings.cardsPerRow', 3),
  cardFontScale: read('settings.cardFontScale', 1.0),
  confirmDeath: read('settings.confirmDeath', true),
  sayVotes: read('settings.sayVotes', false),
  aistVoice: read('settings.aistVoice', true),
  voice: read('settings.voice', ''),
  undoEnabled: read('settings.undoEnabled', true),
  seatLayout: read<SeatLayout>('settings.seatLayout', read('settings.circleLayout', false) ? 'ring' : 'cards'),
  ringToken: read('settings.ringToken', false),
  defaultPlayerCount: read('settings.defaultPlayerCount', 0),
  notepadTags: upToDateTags(read('settings.notepadTags', defaultNotepadTags)),
  houseRules: read('settings.houseRules', ''),
  roomRules: read('settings.roomRules', ''),
  scaleCards: read('settings.scaleCards', 1),
  scaleRing: read('settings.scaleRing', 1),
  scaleLedger: read('settings.scaleLedger', 1),
  scaleToken: read('settings.scaleToken', 1),
  chatFloat: read('settings.chatFloat', false),
  enterSends: read('settings.enterSends', true),
  setupAI: read('settings.setupAI', false),
  nightAI: read<Settings['nightAI']>('settings.nightAI', 'ask'),
  hideTeamColors: read('hideTeamColors', false),
  muteGroups: read('settings.muteGroups', false),
  muteGifts: read('settings.muteGifts', false),
  chatWords: read('settings.chatWords', false),
  tutorialSeen: read('tutorial.seen', false),
  countdownSeconds: read('timer.countdownSeconds', 0),
  set: (key, value) => {
    if (keys[key as string]) write(keys[key as string], value)
    set({ [key]: value } as never)
  },
}))

export const settings = () => useSettings.getState()

/** 设置里选的摆法：前三种存在 seatLayout，官方魔典存成圆桌加 ringToken（2026-12-30 前是圆桌的一个选项，这样以前选过的照样认） */
export type SeatMode = SeatLayout | 'token'
export const seatMode = (s: Pick<Settings, 'seatLayout' | 'ringToken'>): SeatMode => (s.seatLayout === 'ring' && s.ringToken ? 'token' : s.seatLayout)
export function setSeatMode(mode: SeatMode) {
  const { set } = settings()
  if (mode === 'ring' || mode === 'token') set('ringToken', mode === 'token')
  set('seatLayout', mode === 'token' ? 'ring' : mode)
}

/** 座位大小能调的范围（百分数） */
export const seatScaleRange = { min: 70, max: 150, step: 5 }
const scaleKey = { cards: 'scaleCards', ring: 'scaleRing', ledger: 'scaleLedger', token: 'scaleToken' } as const
/** 现在这种摆法的座位放大几倍。每种各记各的（2026-12-30 用户定的） */
export const seatScale = (s: Settings) => s[scaleKey[seatMode(s)]]
export function stepSeatScale(by: 1 | -1) {
  const s = settings(), { min, max, step } = seatScaleRange
  s.set(scaleKey[seatMode(s)], Math.min(max, Math.max(min, Math.round(seatScale(s) * 100) + by * step)) / 100)
}

/** 现在该用深色吗 */
export function isDarkNow(s: Pick<Settings, 'appearance' | 'gameIsNight'>): boolean {
  return s.appearance === 'dark' || (s.appearance === 'game' && s.gameIsNight)
}

/** 设置里“卡片上的字”能调的范围（百分数） */
export const cardFontRange = { min: 80, max: 150, step: 5 }
