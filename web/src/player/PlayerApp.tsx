// 三叉戟联机（玩家端）：选座位，夜里看手机收说书人的信息、选人回传
import { Suspense, useEffect, useMemo, useState } from 'react'
import { CODE_LENGTH, normalizeCode } from '../net/protocol'
import { DEMO_PAGE, isPlayerDemo, PLAYER_DEMO_CODE, type DemoPage } from '../net/playerDemo'
import { changeSeat, claimSeat, joinRoom, joinTable, leaveRoom, moveToRoom, savedPlayerRoom, savedWatching, syncAccountPush, usePlayer, watchRoom, whenBack } from '../net/player'
import { useAccount } from '../net/account'
import { YearReviewHost } from '../account/yearReviewOpen'
import { preloadIcon } from '../ui/iconThumb'
import { autoClearNotes, autoLock, useNotesEpoch } from './roleLock'
import { SFIcon } from '../ui/SFIcon'
import { rounded, STChoice, STSection } from '../ui/kit'
import { PlainTextArea } from '../ui/PlainTextArea'
import { AlertHost, showAlert } from '../ui/Alert'
import { ToastHost } from '../ui/Toasts'
import { UpdateBanner } from '../ui/UpdateBanner'
import { useBackLayer } from '../ui/backLayer'
import { phaseText } from '../game/phase'
import { PhaseBanner } from './PhaseBanner'
import { NoticeBanner } from './NoticeBanner'
import { GiftLayer } from '../ui/GiftLayer'
import { dressed } from '../account/crowd'
import { TownBackdrop } from './TownBackdrop'
import { TownSquare } from './TownSquare'
import { DayView, NightView } from './DayView'
import { playerAvatar, playerLabel, RulesButton, RulesPageButton } from './RoomRules'
import { isEnglish, t } from '../i18n'
import { HOME } from '../site'
import { bigButton, field, page, SETUP_PHASE, shownKind, tabButton } from './styles'
import { AccountView, loadTable, OnlineTable, PlayerTour, prefetchEnd, RulesPage } from './lazyParts'
import { CountDot, GroupButton, GroupPage } from './groups'
import { WatchScreen } from './watch'
import { PendingMessage, RoleHold } from './messages'
import { FirstHint, IntroSheet, NotesPage, OPEN_PLAYER_RULES, PlayersPage, ScriptPage, WhisperPage } from './pages'
import { AccountLine, BigCountdown, NextRoomBar, PushPrompt, RecordingNotice, StatusDot, TalkBar, TimerBar, useCountdown } from './bars'
import { ExitRoomButton, EndView } from './EndView'

/** 屏幕保持常亮：入座以后一直开着，切回来时再要一次 */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let alive = true
    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try { lock = await navigator.wakeLock.request('screen') } catch { /* 不支持或者没允许 */ }
      if (!alive) lock?.release().catch(() => {})
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', request)
      lock?.release().catch(() => {})
    }
  }, [on])
}

/** 夜里变深色，和魔典一样 */
function useNightTheme(night: boolean) {
  useEffect(() => {
    document.documentElement.dataset.theme = night ? 'dark' : 'light'
  }, [night])
}

/** 好友列表里点“进房间”：坐在别的房间里的先问一下 */
export function joinFriendRoom(code: string) {
  const s = usePlayer.getState()
  if (s.code === code) return
  if (s.code && (s.seat >= 0 || s.watching)) {
    showAlert({
      title: t('进房间 {code}？', { code }),
      message: t('将离开当前房间。'),
      buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('进房间'), action: () => moveToRoom(code) }],
    })
    return
  }
  joinRoom(code)
}

/** 打开链接时正在看上次的房间还在不在：不在就直接进链接里的房间，不弹“房间不存在”、不回首页 */
let linkWaiting = false

export function PlayerApp() {
  const code = usePlayer((s) => s.code)
  const seat = usePlayer((s) => s.seat)
  const watching = usePlayer((s) => s.watching)
  const night = usePlayer((s) => !!s.room?.night && (s.seat >= 0 || s.watching))
  useNightTheme(night)
  const ai = usePlayer((s) => !!s.room?.aist)
  useEffect(() => { if (ai) void loadTable().catch(() => {}) }, [ai])
  usePrefetchIcons()
  useWakeLock(seat >= 0 || watching)
  useEffect(() => { if (seat >= 0 || watching) prefetchEnd() }, [seat, watching])

  // 打开时：网址里带了房间号（带房间号的链接、好友邀请的通知）就进那个房间，否则回到上次的房间。
  // 还坐在别的房间里的先回那个房间、问一下，免得误点通知就丢了座位
  useEffect(() => {
    // 新手教程：进本机模拟的演示房间（main.tsx 已经把 localStorage 换成了内存里的一份）
    if (isPlayerDemo()) { joinRoom(PLAYER_DEMO_CODE); return }
    const url = new URL(location.href)
    const fromURL = normalizeCode(url.searchParams.get('room') ?? '')
    // 用过就从网址里去掉，免得离开那个房间后一刷新又进去了
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room')
      history.replaceState(history.state, '', url.href)
    }
    const saved = savedPlayerRoom()
    if (fromURL.length === CODE_LENGTH && saved && saved !== fromURL) {
      const wasWatching = savedWatching()
      linkWaiting = true
      joinRoom(saved)
      // 先回到上次的房间再问：确认时要把那边的座位空出来。那个房间已经没了就不用问，直接进
      whenBack((how) => {
        linkWaiting = false
        if (how === 'gone') { joinRoom(fromURL); return }
        showAlert({
          title: t('进房间 {code}？', { code: fromURL }),
          message: wasWatching ? t('将离开当前房间。') : t('你仍在房间 {code} 入座，加入新房间将离开原座位。', { code: saved }),
          buttons: [{ label: t('留在 {code}', { code: saved }), role: 'cancel' }, { label: t('进房间'), action: () => moveToRoom(fromURL) }],
        })
      })
    } else {
      const target = fromURL.length === CODE_LENGTH ? fromURL : saved
      if (target) joinRoom(target)
    }
    // 开着通知、登录着：把这台手机存到账号上，好友邀请时能推过来
    void syncAccountPush()
  }, [])

  return (
    <>
      {!code ? <BackHome /> : seat >= 0 && ai ? <Suspense fallback={<div style={page} />}><OnlineTable /></Suspense> : seat >= 0 ? <SeatedScreen /> : watching ? <WatchScreen /> : <SeatScreen />}
      {code && (watching || (!ai && seat >= 0)) ? <><PhaseBanner /><NoticeBanner /></> : null}
      {code === PLAYER_DEMO_CODE ? <Suspense fallback={null}><PlayerTour /></Suspense> : null}
      {seat >= 0 || watching ? <GiftLayer me={seat} nameOf={playerLabel} avatarOf={playerAvatar} /> : null}
      <YearReviewHost />
      <AlertHost />
      <ToastHost />
      <UpdateBanner />
    </>
  )
}

// ——— 不在房间里 ———
/** 玩家页没有自己的首页，输入房间号在主网站。进不去、被关掉的先说为什么 */
function BackHome() {
  const error = usePlayer((s) => s.error)
  useEffect(() => {
    if (linkWaiting) return
    const go = () => location.replace(HOME)
    if (error) { showAlert({ title: error, buttons: [{ label: t('回首页'), action: go }] }); return }
    // 退出时那条“离开”还在路上；换到说书人开的新房间时也会空一下（moveToRoom）
    const timer = window.setTimeout(go, 400)
    return () => window.clearTimeout(timer)
  }, [error])
  return <div style={page} />
}

// ——— 选座位 ———
/** 昵称最多几个字 */
const NAME_MAX = 12
/** 没改过名字的账号都叫这个（relay/src/accounts.ts 建账号时起的），拿来当昵称会重名 */
const UNNAMED = '玩家' // i18n-ignore 和中转存的账号名比
function SeatScreen() {
  const code = usePlayer((s) => s.code)
  const room = usePlayer((s) => s.room)
  const error = usePlayer((s) => s.error)
  const lastSeat = usePlayer((s) => s.lastSeat)
  // 以前没填过昵称就用账号名（在这一页登录了也会填上）；自己改过、清空过的不再动（只点进框里又出来不算改，框失焦也会报一次字）
  const username = useAccount((s) => s.user?.username ?? '')
  const [typed, setName] = useState(() => { try { return localStorage.getItem('RoomPlayerName') || null } catch { return null } })
  const name = typed ?? (username === UNNAMED ? '' : username.slice(0, NAME_MAX))
  const named = name.trim() !== ''
  // 自己填的才存；用的是账号名就不存，以后改了用户名跟着变
  const remember = () => { try { if (typed !== null && named) localStorage.setItem('RoomPlayerName', typed) } catch { /* 存不了就算了 */ } }
  const pick = (i: number, share = false) => {
    if (!named) return
    remember()
    claimSeat(i, name.trim(), share)
  }
  // 说书人允许两个人坐同一个座位：坐着一个人的座位也能点，先问一句
  const askShare = (i: number, who: string) => showAlert({
    title: t('和 {who} 一起坐 {n}号？', { who, n: i + 1 }),
    message: t('你们两个人玩同一个角色，两个人的手机都收到这个座位的信息，谁回都算。'),
    buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('一起坐'), action: () => pick(i, true) }],
  })
  return (
    <div className="dot-bg" style={{ ...page, gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={rounded(22, 900)}>{t('房间 {code}', { code })}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {room?.aist ? <span style={{ ...rounded(14, 700), color: 'color-mix(in srgb, currentColor 60%, transparent)' }}>{t('AI 说书')}</span> : room?.host ? <span style={{ ...rounded(14, 700), color: 'color-mix(in srgb, currentColor 60%, transparent)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t('说书人 {name}', { name: room.host.name })}</span> : null}
            <StatusDot />
          </div>
        </div>
        <button onClick={() => leaveRoom()} style={{ ...rounded(15, 800), padding: '8px 14px', borderRadius: 999, border: '1px solid var(--line)' }}>{t('退出房间')}</button>
      </div>
      {!room ? (
        <div style={{ ...rounded(16, 600), opacity: 0.7, textAlign: 'center', marginTop: 40 }}>{t('正在进入房间…')}</div>
      ) : (
        <div className="scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div data-tour="seat-name" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={rounded(17, 800)}>{t('你的昵称（必填）')}</div>
            <PlainTextArea singleLine value={name} onChange={(v) => { if (v !== name) setName(v) }} maxLength={NAME_MAX} enterKeyHint="done" onEnter={() => (document.activeElement as HTMLElement | null)?.blur?.()} placeholder={t('大家都认得的名字')} style={field} />
          </div>
          {/* 新的一局重新选座位：上一局的座位还空着，一键坐回去 */}
          {lastSeat >= 0 && lastSeat < room.seats.length && !room.seats[lastSeat].taken ? (
            <button style={bigButton(true, !named)} disabled={!named} onClick={() => pick(lastSeat)}>{t('坐回 {n}号', { n: lastSeat + 1 })}</button>
          ) : null}
          <AccountLine when="seat" />
          <RulesPageButton />
          <div style={rounded(17, 800)}>{named ? t('点你坐的座位号') : t('先填昵称，再点座位号')}</div>
          {room.shareSeats ? <div style={{ ...rounded(14, 600), opacity: 0.6, marginTop: -8 }}>{t('虚线框的座位已经坐了一个人，点它可以和他一起坐。')}</div> : null}
          {room.seats.length === 0 ? (
            <div style={{ ...rounded(15, 600), opacity: 0.7 }}>{t('说书人尚未设定人数，请稍候。')}</div>
          ) : (
            <div data-tour="seat-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: 10 }}>
              {room.seats.map((s, i) => {
                // 昵称和你一样、那台手机又不在线：是你自己的座位，可以坐回去（比如从 Safari 换到主屏幕）。
                // 两个人坐一起时看不出谁在线，昵称对上就让点，中转再认
                const mine = s.taken && named && (s.names ? s.names.some((n) => n.trim() === name.trim()) : !s.online && s.name.trim() === name.trim())
                // 还能一起坐：说书人允许了，这里只坐着一个人
                const canShare = !!room.shareSeats && s.taken && !mine && !s.names
                const open = !s.taken || mine || canShare
                return (
                  <button
                    key={i}
                    disabled={!open || !named}
                    onClick={() => (canShare ? askShare(i, s.name || t('有人')) : pick(i))}
                    style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
                      height: 72, borderRadius: 16, border: canShare ? '1.5px dashed var(--muted)' : '1px solid var(--line)', color: 'var(--ink)',
                      background: !open || canShare ? 'transparent' : 'var(--paper)', opacity: !open ? 0.4 : named ? 1 : 0.6,
                    }}
                  >
                    <span style={rounded(24, 900)}>{i + 1}</span>
                    <span style={{ ...rounded(12, 700), maxWidth: '90%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {mine ? t('是我，坐回去') : s.taken ? (s.name || t('有人')) : t('空')}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
          {error ? <div style={{ ...rounded(15, 700), color: 'var(--warningRed)' }}>{error}</div> : null}
          {/* AI 说书的局开始以后来的人：多一个座位，当旅行者 */}
          {room.aist?.join ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button style={bigButton(true, !named)} disabled={!named} onClick={() => { remember(); joinTable(name.trim()) }}>{t('以旅行者身份加入')}</button>
              <div style={{ ...rounded(13, 600), opacity: 0.6, textAlign: 'center' }}>{t('对局已开始，说书人会在白天给你旅行者角色和阵营。')}</div>
            </div>
          ) : null}
          {/* 不玩、只看：不占座位，不能发言、投票；说书人允许了能看魔典，AI 说书的房间没有说书人可问，直接能看 */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            {/* 旁观能看到魔典，先让他确认自己不在这局里（2026-12-16 用户要的） */}
            <button style={bigButton(false)} onClick={() => showAlert({
              title: t('确认你不在这局游戏里？'),
              message: room.aist ? t('旁观能看到魔典，看过后不能加入这局。所有玩家都能看到你的昵称。') : t('说书人允许后，旁观能看到魔典。这局里的玩家不能用旁观偷看魔典，一经发现，严肃处理。'),
              buttons: [{ label: t('取消'), role: 'cancel' }, {
                label: t('我不在游戏中'),
                action: () => {
                  remember()
                  watchRoom(name.trim())
                },
              }],
            })}>{t('旁观')}</button>
            <div style={{ ...rounded(13, 600), opacity: 0.6, textAlign: 'center' }}>{room.aist ? t('不入座、不参与投票，可查看魔典。') : t('不入座、不参与投票，可与说书人沟通；经允许后可查看魔典。')}</div>
          </div>
        </div>
      )}
    </div>
  )
}

// ——— 入座以后 ———
/**
 * 说书人发来剧本后，空闲时把角色图标先下载好（service worker 存起来），
 * 打开“全部角色”、笔记圆盘时不用一张张等
 */
function usePrefetchIcons() {
  const script = usePlayer((s) => s.script)
  useEffect(() => {
    if (!script) return
    const urls = [...script.characters, ...(script.travelers ?? []), ...(script.fabled ?? [])].map((c) => c.imageURL).filter((u) => /^https?:/.test(u))
    const timer = window.setTimeout(() => {
      for (const url of new Set(urls)) preloadIcon(url)
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [script])
}

function SeatedScreen() {
  const code = usePlayer((s) => s.code)
  const seat = usePlayer((s) => s.seat)
  const name = usePlayer((s) => s.name)
  const room = usePlayer((s) => s.room)
  const inbox = usePlayer((s) => s.inbox)
  const [showWhisper, setShowWhisper] = useState(false)
  const [showPlayers, setShowPlayers] = useState(false)
  const [showScript, setShowScript] = useState(false)
  const [showNotes, setShowNotes] = useState(false)
  const [showAccount, setShowAccount] = useState(false)
  const [showIntro, setShowIntro] = useState(false)
  const [showRules, setShowRules] = useState(false)
  // 第一次入座弹出的使用说明里点了“新手规则”
  useEffect(() => {
    const open = () => setShowRules(true)
    window.addEventListener(OPEN_PLAYER_RULES, open)
    return () => window.removeEventListener(OPEN_PLAYER_RULES, open)
  }, [])
  const accountName = usePlayer((s) => s.accountName)
  const unreadSent = usePlayer((s) => s.sent.filter((w) => !w.readAt).length)
  const [showGroup, setShowGroup] = useState(false)
  const ended = !!room?.ended
  // 演示房间的教程替玩家开关页面（“帮我做”、跳过几步时，上一步开着的页面不能盖着下一步）
  useEffect(() => {
    if (code !== PLAYER_DEMO_CODE) return
    const show = (e: Event) => {
      const which = (e as CustomEvent<DemoPage>).detail
      setShowWhisper(which === 'whisper')
      setShowPlayers(which === 'players')
      setShowGroup(which === 'group')
    }
    window.addEventListener(DEMO_PAGE, show)
    return () => window.removeEventListener(DEMO_PAGE, show)
  }, [code])
  useBackLayer(showAccount, () => setShowAccount(false))
  useBackLayer(showRules, () => setShowRules(false))
  // 每局开始游戏时自动锁一次身份，清空上一局的笔记
  useEffect(() => { if (room) { autoLock(room, SETUP_PHASE); autoClearNotes(room, SETUP_PHASE) } }, [room])
  const notesEpoch = useNotesEpoch((s) => s.epoch)

  // 还没回复的，最早的那条先处理。选人、回答时没有“退出”（2026-12-29 去掉的）：要翻的都放在上面，盖在选人页上看，关掉接着选
  const waiting = useMemo(() => inbox.filter((m) => !m.readAt && !m.cancelled && shownKind(m)), [inbox])
  const pending = waiting.at(0)
  const asking = !ended && (pending?.kind === 'choose' || pending?.kind === 'ask')
  const role = useMemo(() => [...inbox].reverse().find((m) => m.kind === 'role' && !m.cancelled)?.role, [inbox])
  // 说书人发来新东西、游戏结束：关掉私信页、玩家列表这些，免得挡住
  // 结束时手上还有没点的信息，也按结束算：不然这些页面不会关，盖着结算
  const pendingId = ended ? 'ended' : pending?.id ?? ''
  const pendingIsText = !ended && pending?.kind === 'text'
  useEffect(() => {
    if (!pendingId) return
    // 开着私信页时说书人发来文字：直接显示在聊天里，不用关掉
    if (!pendingIsText) setShowWhisper(false)
    setShowPlayers(false)
    setShowScript(false)
    setShowNotes(false)
    setShowAccount(false)
    setShowGroup(false)
  }, [pendingId, pendingIsText])

  const town = !pending && !ended
  return (
    <div style={{ ...page, gap: 12 }}>
      {town ? <TownBackdrop night={!!room?.night} /> : null}
      <div className={town ? 'on-town' : undefined} style={{ display: 'contents' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        <div style={{
          width: 44, height: 44, borderRadius: '50%', background: 'var(--ink)', color: 'var(--paper)', flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center', ...rounded(24, 900),
        }}>{seat + 1}</div>
        <div style={{ flex: 1, minWidth: 0, lineHeight: 1.2 }}>
          <div style={{ ...rounded(18, 900), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {/* 座位号已经在左边圆圈里，这里只写昵称；没填昵称才写几号 */}
            {name || t('{n}号', { n: seat + 1 })}
          </div>
          {/* 阶段、房间号、连接状态放第二行；放不下就换行，不截成“…” */}
          <div style={{ display: 'flex', gap: '0 8px', alignItems: 'center', flexWrap: 'wrap' }}>
            {room?.phase ? <span style={{ ...rounded(13, 800), color: 'color-mix(in srgb, currentColor 80%, transparent)', whiteSpace: 'nowrap' }}>{phaseText(room.phase)}</span> : null}
            <span style={{ ...rounded(13, 700), color: 'color-mix(in srgb, currentColor 60%, transparent)', whiteSpace: 'nowrap' }}>{t('房间 {code}', { code })}</span>
            <StatusDot />
          </div>
        </div>
        {ended ? <ExitRoomButton /> : null}
      </div>
      {/* 玩家、角色、账号：图标加字，一眼看得出是什么。收到过的信息在“私信说书人”里看 */}
      <div data-tour="player-tabs" style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
        <button aria-label={t('玩家列表')} onClick={() => setShowPlayers(true)} className="player-tab" style={tabButton}>
          <SFIcon name="person.2" size={18} /><span>{t('玩家')}</span>
        </button>
        <button aria-label={t('全部角色')} onClick={() => setShowScript(true)} className="player-tab" style={tabButton}>
          <SFIcon name="doc.on.doc" size={18} /><span>{t('角色')}</span>
        </button>
        <RulesButton closeOn={pendingId} />
        {/* 账号：游戏中途也能登录，这局结束时就会记进战绩；换座位、离开座位也在这里 */}
        <button data-tour="account-tab" aria-label={accountName ? t('账号：{name}', { name: accountName }) : t('账号')} onClick={() => setShowAccount(true)} className="player-tab" style={tabButton}>
          <SFIcon name="person.crop.circle" size={18} /><span>{t('账号')}</span>
        </button>
      </div>

      {/* 正在选人、看信息时底下没有这三个，放到这里。后面还排着别的信息时，私信上有个点，可以先去看 */}
      {pending && !ended ? (
        <div style={{ display: 'flex', gap: 6, flexShrink: 0, marginTop: -6 }}>
          <button aria-label={waiting.length > 1 ? t('私信说书人，有新消息') : t('私信说书人')} onClick={() => setShowWhisper(true)} className="player-tab" style={{ ...tabButton, position: 'relative' }}>
            <SFIcon name="bubble.left.and.bubble.right" size={18} /><span>{t('私信')}</span>
            {waiting.length > 1 ? <span style={{ position: 'absolute', top: 8, right: 9, width: 7, height: 7, borderRadius: '50%', background: 'var(--ink)', opacity: 0.75 }} /> : null}
          </button>
          <GroupButton tab onClick={() => setShowGroup(true)} />
          <button onClick={() => setShowNotes(true)} className="player-tab" style={tabButton}>
            <SFIcon name="pencil" size={18} /><span>{t('笔记')}</span>
          </button>
        </div>
      ) : null}
      {!ended ? <TimerBar /> : null}
      {/* 演示房间里有教程的说明卡片，不再弹使用说明、开通知的提醒 */}
      {!pending && !ended && code !== PLAYER_DEMO_CODE ? <FirstHint /> : null}
      {!pending && !ended && code !== PLAYER_DEMO_CODE ? <PushPrompt /> : null}
      {!ended ? <RecordingNotice /> : null}
      {(!pending || asking) && !ended ? <TalkBar /> : null}
      {asking && role ? <RoleHold role={role} lockable={!!room?.phase && room.phase !== SETUP_PHASE} /> : null}
      {!pending || ended ? <NextRoomBar /> : null}
      <div data-tour="player-main" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {ended ? <EndView /> : pending ? <PendingMessage key={pending.id} message={pending} /> : <Waiting night={!!room?.night} setup={!room?.phase || room.phase === SETUP_PHASE} dealt={!!role} />}
      </div>

      {!pending && !ended && role ? <RoleHold role={role} lockable={!!room?.phase && room.phase !== SETUP_PHASE} /> : null}
      {/* 群聊按钮人人都有，没被拉群的点进去是空的：免得有群聊按钮的人（比如邪恶阵营）被人看出来 */}
      {!pending && !ended ? (
        <div data-tour="player-actions" style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
          <button data-tour="whisper-button" style={{ ...bigButton(false), flex: 1.5, position: 'relative', padding: '15px 4px' }} onClick={() => setShowWhisper(true)}>
            {t('私信说书人')}<CountDot n={unreadSent} />
          </button>
          <GroupButton onClick={() => setShowGroup(true)} />
          <button data-tour="notes-button" style={{ ...bigButton(false), flex: 1, padding: '15px 4px' }} onClick={() => setShowNotes(true)}>{t('笔记')}</button>
        </div>
      ) : null}
      </div>
      {showNotes ? <NotesPage key={notesEpoch} onClose={() => setShowNotes(false)} /> : null}
      {showIntro ? <IntroSheet onClose={() => setShowIntro(false)} onRules={() => { setShowIntro(false); setShowRules(true) }} /> : null}
      {showRules ? <Suspense fallback={null}><RulesPage overlay onClose={() => setShowRules(false)} /></Suspense> : null}
      {showGroup ? <GroupPage onClose={() => setShowGroup(false)} /> : null}
      {showWhisper ? <WhisperPage onClose={() => setShowWhisper(false)} /> : null}
      {showPlayers ? <PlayersPage onClose={() => setShowPlayers(false)} /> : null}
      {showScript ? <ScriptPage onClose={() => setShowScript(false)} /> : null}
      <AccountView open={showAccount} onClose={() => setShowAccount(false)} top={(
        <STSection title={t('你的座位')}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <STChoice selected={false} onClick={() => showAlert({
              title: t('换座位？'), message: t('现在的座位会空出来，再按你在桌上的位置选一个。说书人发给这个座位的信息不会跟过去。'),
              buttons: [{ label: t('取消'), role: 'cancel' }, {
                label: t('换座位'), action: () => {
                  if (changeSeat()) setShowAccount(false)
                  else showAlert({ title: t('连接失败'), message: t('连上房间后再换座位。'), buttons: [{ label: t('好') }] })
                },
              }],
            })}>
              <span style={rounded(16, 800)}>{t('换座位')}</span>
            </STChoice>
            <STChoice selected={false} onClick={() => { setShowAccount(false); setShowIntro(true) }}>
              <span style={rounded(16, 800)}>{t('使用说明')}</span>
            </STChoice>
            <STChoice selected={false} onClick={() => { setShowAccount(false); setShowRules(true) }}>
              <span style={rounded(16, 800)}>{t('新手规则')}</span>
            </STChoice>
            <STChoice selected={false} onClick={() => showAlert({
              title: t('离开座位？'), message: [
                t('离开后座位会空出来，回来要重新选座位。'),
                // 中转记着中途退出的人（noteLeaver），没有别人来坐就照样记战绩
                accountName && !ended && room?.phase && room.phase !== SETUP_PHASE ? t('只要没有别人来坐，这局结束时照样记进你的战绩。') : '',
              ].filter(Boolean).join(isEnglish ? ' ' : ''),
              buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('离开'), role: 'destructive', action: () => { setShowAccount(false); leaveRoom(true) } }],
            })} style={{ borderColor: 'var(--warningRed)', color: 'var(--warningRed)' }}>
              <span style={rounded(16, 800)}>{t('离开座位')}</span>
            </STChoice>
          </div>
        </STSection>
      )} />
    </div>
  )
}

function Waiting({ night, setup, dealt }: { night: boolean; setup: boolean; dealt: boolean }) {
  const countdown = useCountdown()
  const seats = usePlayer((s) => s.room?.seats)
  const taken = seats?.filter((s) => s.taken) ?? []
  if (!setup && !night && taken.length) return <DayView countdown={countdown} />
  if (countdown) return <BigCountdown {...countdown} />
  if (!setup && taken.length) return <NightView />
  if (setup && !night && !dealt && taken.some((s) => dressed(s.avatar))) {
    return (
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexShrink: 0 }}>
          <span style={{ ...rounded(24, 900), flex: 1 }}>{t('等待开局')}</span>
          <span style={{ ...rounded(15, 800), color: 'color-mix(in srgb, currentColor 65%, transparent)' }}>{t('已入座 {a}/{b}', { a: taken.length, b: seats?.length ?? 0 })}</span>
        </div>
        <TownSquare fill bare />
        <div style={{ ...rounded(14, 600), color: 'color-mix(in srgb, currentColor 60%, transparent)', lineHeight: 1.4, textAlign: 'center', flexShrink: 0 }}>{t('对局开始后将在此显示角色与信息，请保持页面开启。')}</div>
      </div>
    )
  }
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center' }}>
      <SFIcon name={night ? 'moon' : setup ? 'checkmark.circle.fill' : 'sun.min'} size={56} />
      <div style={rounded(24, 900)}>{night ? t('请看着手机') : setup ? t('已入座') : t('白天')}</div>
      <div style={{ ...rounded(16, 600), opacity: 0.6, lineHeight: 1.4 }}>
        {night ? t('等待说书人发信息')
          : setup ? t('对局开始后将在此显示角色与信息，请保持页面开启。')
          : t('天亮了，可以放下手机')}
      </div>
    </div>
  )
}

