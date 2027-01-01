// 账号页：用 Google 账号或邮箱登录；登录后看个人信息、同步状态和战绩（StatsView），改用户名、退出；删除账号在最下面，要输入用户名确认。
// 魔典的设置和剧本工坊用；主网站、玩家页的“我的”（home/MeTab.tsx）也用这里的几块
import { useEffect, useState } from 'react'
import { Sheet } from '../ui/Sheet'
import { alertInputValue, showAlert } from '../ui/Alert'
import { useCompact } from '../ui/compact'
import { useBackLayer } from '../ui/backLayer'
import { PlainTextArea } from '../ui/PlainTextArea'
import { rounded, STChoice, STPageHeader, STRow, STSection } from '../ui/kit'
import { accountAvailable, changeUsername, deleteAccount, logout, logoutAll, useAccount } from '../net/account'
import { Avatar } from './avatars'
import { decodeLook, DEFAULT_LOOK, encodeLook, isLook, type Look } from './look'
import { loadDraw, useDrawState } from './drawStore'
import { useFreshLooks } from './freshLooks'
import { Bag } from './DrawStage'
import { LookFigure } from './LookFigure'
import { Wardrobe } from './Wardrobe'
import { syncNow, uploadOthers, useSync } from '../game/cloudSync'
import { type OpenAchievements, type OpenPlay } from './StatsSummary'
import { AchievementsPage, StatsView } from './StatsView'
import { YearReviewEntry } from './YearReviewEntry'
import { EmailForm, LoginOptions, useEmailOn } from './EmailLogin'
import { GoogleButton } from './GoogleButton'
import { PlayDetail } from './PlayDetail'
import { FriendPage, FriendsSection } from './Friends'
import type { FriendInfo } from '../net/protocol'
import { isEnglish, locale, t } from '../i18n'
import { HOME, ONLINE } from '../site'
import { isStandalone } from '../net/push'
import { SFIcon } from '../ui/SFIcon'

const field: React.CSSProperties = {
  ...rounded(17, 700), width: '100%', padding: '11px 14px', borderRadius: 14, border: '1px solid var(--line)',
  background: 'var(--paper)', color: 'var(--ink)', outline: 'none',
}
const dim = (pct: number) => `color-mix(in srgb, var(--ink) ${pct}%, transparent)`
/** 主屏幕 app 里新开标签页会弹出浏览器那一层，所以就在这里打开（那一页上有回首页的链接） */
export function PrivacyLink() {
  return <a href={`${HOME}privacy.html${isEnglish ? '#en' : ''}`} {...(isStandalone() ? {} : { target: '_blank', rel: 'noreferrer' })} style={{ color: 'inherit' }}>{t('隐私政策')}</a>
}

/** 我们存什么（账号页、主网站“我的”底下） */
export function StoredNote() {
  return <>{t('仅保存账号标识、邮箱、用户名、存档与战绩，不保存 AI Key。')}{isEnglish ? ' ' : ''}<PrivacyLink /></>
}

/** 说书人页进好友的房间：新开一个玩家页（说书人页留着，正在带的局不受影响）。主屏幕 app 里没有标签页，就在这里打开 */
function openPlayerRoom(code: string) {
  const url = `${ONLINE}?room=${encodeURIComponent(code)}`
  if (isStandalone()) location.href = url
  else window.open(url, '_blank')
}

/** 魔典的设置、剧本工坊里打开的账号页。主网站和玩家页是“我的”（home/MeTab.tsx） */
export function AccountView({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} width="min(calc(100vw - 48px), 640px)">
      {open ? <AccountContent onClose={onClose} /> : null}
    </Sheet>
  )
}

function AccountContent({ onClose }: { onClose: () => void }) {
  const compact = useCompact()
  const user = useAccount((s) => s.user)
  // 战绩里点开的一局：盖在账号页上，账号页藏起来但不卸载，返回时还停在原来的位置
  const [openPlay, setOpenPlay] = useState<OpenPlay | null>(null)
  // 全部成就：也盖在账号页上；从成就里点开一局时藏起来，返回还停在原来的位置
  const [achList, setAchList] = useState<OpenAchievements | null>(null)
  // 点开的好友：也盖在账号页上；好友的全部成就再盖在它上面
  const [friend, setFriend] = useState<FriendInfo | null>(null)
  // 先开的好友在下面，再是他的成就、一局的详情：滑动返回一层层退
  useBackLayer(!!friend, () => setFriend(null))
  useBackLayer(!!achList, () => setAchList(null))
  useBackLayer(!!openPlay, () => setOpenPlay(null))
  const covered = !!openPlay || !!achList || !!friend
  return (
    <div style={{ flex: 1, minHeight: 0, padding: compact ? '12px 16px 0' : '28px 28px 0', display: 'flex', flexDirection: 'column', gap: compact ? 12 : 18 }}>
      {openPlay ? <PlayDetail open={openPlay} onBack={() => setOpenPlay(null)} /> : null}
      {achList ? (
        <div style={{ display: openPlay ? 'none' : 'contents' }}>
          <AchievementsPage open={achList} onBack={() => setAchList(null)} onOpen={setOpenPlay} />
        </div>
      ) : null}
      {friend ? (
        <div style={{ display: achList ? 'none' : 'contents' }}>
          <FriendPage friend={friend} onBack={() => setFriend(null)} onJoin={openPlayerRoom} onAchievements={setAchList} />
        </div>
      ) : null}
      <div style={{ display: covered ? 'none' : 'contents' }}>
      <STPageHeader title={t('账号')} onClose={onClose} />
      <div className="scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: compact ? 20 : 26, paddingBottom: 30 }}>
        {!accountAvailable() ? (
          <div style={{ ...rounded(15, 700), color: 'var(--warningRed)' }}>{t('账号服务暂不可用')}</div>
        ) : user ? (
          <SignedIn onOpen={setOpenPlay} onAchievements={setAchList} onFriend={setFriend} />
        ) : (
          <STSection title={t('登录')}>
            <LoginOptions />
          </STSection>
        )}
        <div style={{ ...rounded(13), color: dim(55), lineHeight: 1.5 }}>
          {t('登录后自动同步说书存档与 AI 复盘，并记录玩家战绩。不登录亦可正常使用。')}
          <StoredNote />
        </div>
        <DeleteAccount />
      </div>
      </div>
    </div>
  )
}

function SignedIn({ onOpen, onAchievements, onFriend }: {
  onOpen: (o: OpenPlay) => void
  onAchievements: (a: OpenAchievements) => void
  onFriend: (f: FriendInfo) => void
}) {
  return (
    <>
      <Profile storyteller />
      <YearReviewEntry />
      <FriendsSection onOpen={onFriend} onJoin={openPlayerRoom} />
      <StatsView onOpen={onOpen} onAchievements={onAchievements} />
    </>
  )
}

/** 退出所有设备。没送到服务器时别的设备还登录着，要说清楚，让他再试 */
async function leaveEverywhere() {
  try { await logoutAll() } catch (e) {
    // 登录本来就失效了（这台已经退出），不用再试
    if (!useAccount.getState().user) return
    showAlert({
      title: t('退出其他设备失败'),
      message: t('{reason}。当前设备及其他设备仍保持登录状态。', { reason: (e as Error).message.replace(/[。.]$/, '') }),
      buttons: [
        { label: t('取消'), role: 'cancel' },
        { label: t('仅退出当前设备'), action: () => { void logout() } },
        { label: t('重试'), action: () => { void leaveEverywhere() } },
      ],
    })
  }
}

/** 没穿过装扮的，入口上画这三个；穿了的画他自己的两种画风 */
const SAMPLES: Look[] = [
  { ...DEFAULT_LOOK, hat: 'witch', wear: 'cloak', wearColor: 3, bg: 'violet' },
  { ...DEFAULT_LOOK, style: 'p', skin: 3, hat: 'crown', wear: 'coat', wearColor: 1, bg: 'dusk' },
  { ...DEFAULT_LOOK, skin: 1, hair: 'tails', hairColor: 7, hat: 'horns', bg: 'fog' },
]

/** 抽卡的入口：装扮下面一条，右边写还有几张券 */
function DrawEntry({ onOpen }: { onOpen: () => void }) {
  const state = useDrawState()
  useEffect(() => { loadDraw().catch(() => { /* 打开抽卡页时会再读，那里有重试 */ }) }, [])
  return (
    <button onClick={onOpen} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 76, boxSizing: 'border-box', padding: '10px 14px', borderRadius: 24, background: 'var(--paper)', color: 'var(--ink)', textAlign: 'left' }}>
      <span style={{ width: 40, height: 44, flexShrink: 0 }}><Bag glow="#ffd46a" id="entry" /></span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}><span style={rounded(18, 900)}>{t('抽卡')}</span>
      {state ? <span style={{ ...rounded(13, 600), color: 'var(--muted)', whiteSpace: 'nowrap' }}>{t('抽卡券')} {state.tickets}</span> : null}</span>
    </button>
  )
}

/** 装扮的入口：资料卡里整条的按钮。原来是和“修改用户名”并排的小按钮，用户说太小、注意不到（2026-12-30） */
function LookEntry({ avatar, fresh, onOpen }: { avatar?: string; /** 有解锁了还没看过的 */ fresh: boolean; onOpen: () => void }) {
  const mine = decodeLook(avatar), list = mine ? [{ ...mine, style: 'q' as const }, { ...mine, style: 'p' as const }] : SAMPLES
  return (
    <button onClick={onOpen} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 76, boxSizing: 'border-box', padding: '10px 14px', borderRadius: 24, background: 'var(--paper)', color: 'var(--ink)', textAlign: 'left' }}>
      <span style={{ display: 'flex', flexShrink: 0 }}>
        {list.slice(0, 1).map((l, i) => <span key={i} style={{ borderRadius: '50%' }}><LookFigure code={encodeLook(l)} size={44} crop="round" /></span>)}
      </span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1, lineHeight: 1.3 }}>
        <span style={{ ...rounded(18, 900), display: 'flex', alignItems: 'center', gap: 7 }}>{t('装扮')}{fresh ? <span role="img" aria-label={t('有新解锁的装扮')} style={{ width: 9, height: 9, borderRadius: '50%', background: '#ff3b30' }} /> : null}</span>
        <span style={{ ...rounded(13, 600), color: 'var(--muted)' }}>{t('换装')}</span>
      </span>
    </button>
  )
}

/** 头像（默认头像里挑的，没挑是用户名第一个字）、用户名、加入时间；换装扮、改用户名、退出登录。删除账号不放这里，在页面最下面（DeleteAccount） */
export function Profile({ storyteller }: { storyteller: boolean }) {
  const user = useAccount((s) => s.user)!, fresh = useFreshLooks((s) => s.any && s.uid === user.id)
  const [renaming, setRenaming] = useState(false), [more, setMore] = useState(false)
  // “装扮系统已上线”的推送点开的（relay/src/news.ts）：直接打开装扮
  const [picking, setPicking] = useState<false | 'look' | 'draw'>(() => (new URLSearchParams(location.search).has('looks') ? 'look' : false))
  useEffect(() => { if (new URLSearchParams(location.search).has('looks')) history.replaceState(history.state, '', location.pathname) }, [])
  const [binding, setBinding] = useState<'email' | 'google' | null>(null)
  const emailOn = useEmailOn()
  // 旧版中转不说绑没绑 Google：没有邮箱的就是用 Google 登录的
  const google = user.google || !user.email
  const joined = user.createdAt ? new Date(user.createdAt).toLocaleDateString(locale, { year: 'numeric', month: isEnglish ? 'short' : 'long' }) : ''
  const pill: React.CSSProperties = { ...rounded(14, 800), padding: '6px 12px', borderRadius: 999, background: 'var(--panel2)', color: 'var(--ink)' }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '4px 2px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0, marginBottom: 6 }}>
        {/* 穿了装扮的画全身，其他的是圆头像 */}
        <button aria-label={t('装扮')} onClick={() => setPicking('look')} style={{ position: 'relative', borderRadius: isLook(user.avatar) ? 22 : '50%', flexShrink: 0, padding: 0 }}>
          {isLook(user.avatar) ? <LookFigure code={user.avatar!} size={92} radius={22} /> : <Avatar avatar={user.avatar} name={user.username} size={58} filled />}
          <span style={{ position: 'absolute', right: -6, bottom: -6, width: 26, height: 26, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'var(--accent)', color: 'var(--accentInk)', boxShadow: '0 0 0 3px var(--mainbg)' }}><SFIcon name="pencil" size={13} weight="bold" /></span>
        </button>
        <div style={{ flex: 1, minWidth: 0, lineHeight: 1.25 }}>
          <div style={{ ...rounded(28, 900), marginBottom: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.username}</div>
          <div style={{ ...rounded(13, 700), color: dim(60) }}>{[joined ? t('{date} 加入', { date: joined }) : '', google ? t('Google 账号') : ''].filter(Boolean).join(' · ')}</div>
          {user.email ? <div style={{ ...rounded(13, 700), color: dim(60), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.email}</div> : null}
        </div>
        <button aria-label={t('账号')} onClick={() => setMore(!more)} style={{ width: 42, height: 42, borderRadius: '50%', background: 'var(--panel2)', display: 'grid', placeItems: 'center', flexShrink: 0, alignSelf: 'flex-start' }}><SFIcon name="gearshape" size={21} /></button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
      <LookEntry avatar={user.avatar} fresh={fresh} onOpen={() => setPicking('look')} />
      <DrawEntry onOpen={() => setPicking('draw')} /></div>
      <div style={{ display: more ? 'flex' : 'none', gap: 8, flexWrap: 'wrap' }}>
        <button style={pill} onClick={() => setRenaming(!renaming)}>{t('修改用户名')}</button>
        {emailOn ? <button style={pill} onClick={() => setBinding(binding === 'email' ? null : 'email')}>{user.email ? t('换邮箱') : t('绑定邮箱')}</button> : null}
        {google ? null : <button style={pill} onClick={() => setBinding(binding === 'google' ? null : 'google')}>{t('绑定 Google')}</button>}
        <button style={pill} onClick={() => showAlert({
          title: t('退出登录？'),
          message: storyteller ? t('本机存档将保留，但停止同步。') : t('退出后入座将不再记录战绩。'),
          buttons: [
            { label: t('取消'), role: 'cancel' },
            { label: t('退出登录'), role: 'destructive', action: () => { void logout() } },
            // 丢了手机、在别人设备上登录过时用；登录 90 天没用过也会自动失效
            { label: t('退出所有设备'), role: 'destructive', action: () => { void leaveEverywhere() } },
          ],
        })}>{t('退出登录')}</button>
      </div>
      {picking ? <Wardrobe draw={picking === 'draw'} onClose={() => setPicking(false)} /> : null}
      {renaming ? <ChangeUsername current={user.username} onDone={() => setRenaming(false)} /> : null}
      {binding === 'email' && emailOn ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 400 }}>
          <div style={{ ...rounded(13.5, 600), color: dim(60), lineHeight: 1.5 }}>{user.email ? t('更换后，原邮箱将无法再用于登录。') : t('绑定后可使用邮箱验证码登录。邮箱仅本人可见。')}</div>
          <EmailForm bind onDone={() => setBinding(null)} />
        </div>
      ) : null}
      {binding === 'google' ? <GoogleButton bind onDone={() => setBinding(null)} /> : null}
      {storyteller && more ? <SyncRow /> : null}
    </div>
  )
}

/**
 * 删除账号：页面最下面一个小按钮，点了弹窗，要输入自己的用户名才删，免得误点。
 * 云端的存档、复盘、战绩全删，本机的存档留着
 */
export function DeleteAccount() {
  const user = useAccount((s) => s.user)
  if (!user) return null
  const ask = () => showAlert({
    title: t('删除账号和全部数据？'),
    message: `${t('云端存档、复盘、战绩及已上传剧本将被永久删除且无法恢复；本机存档不受影响。')}
${t('输入你的用户名“{name}”确认：', { name: user.username })}`,
    input: { placeholder: user.username, value: '' },
    buttons: [
      { label: t('取消'), role: 'cancel' },
      {
        label: t('永久删除'), role: 'destructive', action: () => {
          if (alertInputValue().trim() !== user.username) {
            showAlert({ title: t('用户名不匹配'), message: t('未执行删除操作。'), buttons: [{ label: t('好') }] })
            return
          }
          void deleteAccount().catch((e: Error) => showAlert({ title: t('删除失败'), message: e.message, buttons: [{ label: t('好') }] }))
        },
      },
    ],
  })
  return (
    <button onClick={ask} style={{ ...rounded(13, 800), alignSelf: 'center', padding: '5px 12px', borderRadius: 999, border: `2px solid ${dim(30)}`, color: dim(55) }}>
      {t('删除账号')}
    </button>
  )
}

function SyncRow() {
  const { syncing, lastSync, error, skipped, held } = useSync()
  const time = lastSync ? new Date(lastSync).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : ''
  const hint = syncing ? t('正在同步…') : error ? t('同步失败：{error}', { error: t(error) }) : skipped ? skipped : lastSync ? t('{time} 已同步', { time }) : t('未同步')
  return (
    <>
      <STRow title={t('存档同步')} hint={hint}>
        {/* 平时自动同步，没成功才给按钮（用户 2026-12-31 定的） */}
        {error || skipped ? (
          <div style={{ display: 'flex' }}>
            <STChoice selected={false} disabled={syncing} onClick={() => { void syncNow() }}><span style={rounded(16, 800)}>{t('重试')}</span></STChoice>
          </div>
        ) : null}
      </STRow>
      {held ? (
        <STRow title={t('另一个账号的对局')} hint={t('本机有 {n} 局对局未同步到此账号', { n: held })}>
          <div style={{ display: 'flex' }}>
            <STChoice selected={false} disabled={syncing} onClick={() => uploadOthers()}><span style={rounded(16, 800)}>{t('同步到此账号')}</span></STChoice>
          </div>
        </STRow>
      ) : null}
    </>
  )
}

function ChangeUsername({ current, onDone }: { current: string; onDone: () => void }) {
  const [name, setName] = useState(current)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { setName(current) }, [current])
  const submit = async () => {
    setBusy(true); setError('')
    try {
      await changeUsername(name)
      onDone()
    } catch (e) { setError(t((e as Error).message)) }
    setBusy(false)
  }
  const ready = name.trim() !== '' && name.trim() !== current
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ready && !busy) void submit() }} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* 不用 <input>：不让浏览器当成登录框弹出钥匙串，也不挡中文输入法的候选词 */}
      <PlainTextArea singleLine value={name} onChange={setName} maxLength={20} enterKeyHint="done" onEnter={() => { if (ready && !busy) void submit() }} placeholder={t('新用户名')} style={field} />
      <div style={{ ...rounded(13), color: dim(60) }}>{t('2 至 20 个字符，将对其他用户显示。')}</div>
      {error ? <div style={{ ...rounded(15, 700), color: 'var(--warningRed)' }}>{error}</div> : null}
      <div style={{ display: 'flex' }}>
        <STChoice selected disabled={busy || !ready} onClick={() => { void submit() }}><span style={rounded(16, 800)}>{busy ? t('请稍等…') : t('保存用户名')}</span></STChoice>
      </div>
    </form>
  )
}
