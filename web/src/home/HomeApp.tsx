// 主网站：首页、剧本（剧本库）、角色（角色大全）、对局、社区、我的。手机上是底部浮着的标签栏（角色大全和剧本库是同一栏，标题上切换）；横着的 iPad 是顶栏，多了去剧本工坊的链接，“我的”在最右边的账号（没登录是“登录”）里；
// 电脑大屏是左边的导航（SideNav）加全站搜索（SearchPalette）。
// 每块一个网址（打包时各放一份 index.html，vite.config.ts 的 HOME_PAGES），切换不刷新页面；首页以外的用到时才下载。
// 全站只有这一个首页：说书人从这里选剧本开局，玩家从这里输房间号；魔典、联机不在局里、房间里就回到这里（launch.ts）
import { lazy, memo, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AccountChip } from '../account/AccountCard'
import { takeFriendLink } from '../account/friendLink'
import { takeReviewLink, YearReviewHost } from '../account/yearReviewOpen'
import { OPEN_PICK } from '../ai/openPick'
import { playInGrimoire } from '../game/handoff'
import { accountAvailable, useAccount } from '../net/account'
import { linkedScript } from '../net/library'
import { isDarkNow, useSettings } from '../settings/store'
import { RULES } from '../site'
import { AlertHost, alertShowing } from '../ui/Alert'
import { rounded } from '../ui/kit'
import { GlassBar } from '../ui/glass'
import { SFIcon } from '../ui/SFIcon'
import { ToastHost } from '../ui/Toasts'
import { closeTopLayer, startBackLayers, syncBackLayers, useBackLayer } from '../ui/backLayer'
import { useDesktop } from '../ui/desktop'
import { UpdateBanner } from '../ui/UpdateBanner'
import { t } from '../i18n'
import { NavLink, PATHS, SiteTopBar, type Tab } from './SiteTopBar'
import { SideNav } from './SideNav'
import { communityPath } from '../net/community'
import { HomeTab } from './HomeTab'
import { InstallTip } from './InstallTip'
import { ImageScript, OwnScripts } from './OwnScripts'
import { useCovered } from './tabBar'
import { NIGHT_TOP } from './TownNight'
import { OPEN_IMPORT } from '../ai/openPick'
import { OPEN_RULES } from '../tutorial/ask'
import { TutorialPicker } from '../tutorial/TutorialPicker'

const SearchPalette = lazy(() => import('./SearchPalette').then((m) => ({ default: m.SearchPalette })))
const LibraryContent = lazy(() => import('../screens/LibraryView').then((m) => ({ default: m.LibraryContent })))
const CommunityTab = lazy(() => import('./CommunityTab').then((m) => ({ default: m.CommunityTab })))
const MeTab = lazy(() => import('./MeTab').then((m) => ({ default: m.MeTab })))
const RolesView = lazy(() => import('../roles/RolesView').then((m) => ({ default: m.RolesView })))
const CreateAist = lazy(() => import('../aist/ui/Create').then((m) => ({ default: m.CreateAist })))
const GamesTab = lazy(() => import('./GamesTab').then((m) => ({ default: m.GamesTab })))
const RulesPage = lazy(() => import('../learn/RulesPage').then((m) => ({ default: m.RulesPage })))

export type { Tab }
/** 手机底栏 */
const TABS: { id: Tab; icon: string; title: string }[] = [
  { id: 'home', icon: 'house', title: t('首页') },
  { id: 'library', icon: 'books.vertical', title: t('剧本##导航') },
  { id: 'games', icon: 'flag', title: t('对局') },
  { id: 'community', icon: 'bubble.left.and.bubble.right', title: t('社区') },
  { id: 'me', icon: 'person.crop.circle', title: t('我的') },
]
/** 竖着的 iPad 也用手机的排法：顶栏和两栏的夜空放不下 */
const mq = window.matchMedia('(max-width: 939px), (max-height: 499px)')
const useNarrow = () => useSyncExternalStore((cb) => { mq.addEventListener('change', cb); return () => mq.removeEventListener('change', cb) }, () => mq.matches)

/** 新手规则（/rules/）不是一栏，盖在上面；关掉回到打开它的那一栏 */
const rulesNow = () => location.pathname.replace(/\/$/, '') === RULES.replace(/\/$/, '')
const tabNow = (): Tab => (Object.keys(PATHS) as Tab[]).find((x) => PATHS[x].replace(/\/$/, '') === location.pathname.replace(/\/$/, '')) ?? 'home'

/** 一栏的内容。看不见的时候不跟着重画：打开过的页面都留着，换一次栏全部重画一遍，手机上会停住半秒 */
const Kept = memo(function Kept({ children }: { on: boolean; children: React.ReactNode }) { return children }, (_, next) => !next.on)

startBackLayers()

/** 从 AI 说书的房间过来换剧本：/library/?aist=房间号，读过就从网址里去掉 */
function aistLink(): string {
  const url = new URL(location.href), code = url.searchParams.get('aist') ?? ''
  if (code) { url.searchParams.delete('aist'); history.replaceState(history.state, '', url.href) }
  return code
}

export function HomeApp() {
  const narrow = useNarrow()
  const desktop = useDesktop()
  const dark = useSettings(isDarkNow)
  const user = useAccount((s) => s.user)
  const [tab, setTab] = useState(tabNow)
  // 打开过的留着（剧本库停在原来的位置）；再点一下当前这一栏回到它的第一页（换 key 重新来）
  const [seen, setSeen] = useState<Tab[]>(() => [tabNow()])
  const [round, setRound] = useState(0)
  // 角色大全切走再回来停在原来的位置，再点一下“角色”才回到开头
  const [rolesRound, setRolesRound] = useState(0)
  // AI 说书：给哪个房间换剧本，新开的是空的；选好的剧本
  const [aistRoom, setAistRoom] = useState(aistLink)
  const [aistScript, setAistScript] = useState<Record<string, unknown>[] | null>(null)
  const [library, setLibrary] = useState(() => ({ openId: linkedScript(), picking: false, search: false, starting: false, query: '', team: '', key: 0, ai: aistRoom !== '' }))
  const [image, setImage] = useState(false)
  const [searching, setSearching] = useState(false)
  useBackLayer(image, () => setImage(false))

  const [community, setCommunity] = useState({ openId: '', key: 0 })
  const [rules, setRules] = useState(rulesNow)
  // 在这一页里点开的才能按返回键回去；直接打开 /rules/ 的关掉时换成首页
  const rulesPushed = useRef(false)
  const openRules = () => { if (rulesNow()) return; history.pushState(null, '', RULES); rulesPushed.current = true; setRules(true) }
  const closeRules = () => {
    if (rulesPushed.current) { rulesPushed.current = false; history.back(); return }
    history.replaceState(null, '', PATHS[tab]); setRules(false)
  }

  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])
  // 手机首页整页是夜景，最上面的状态栏也跟着是夜空的颜色
  const night = narrow && tab === 'home' && !rules
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]'), day = meta?.content
    if (!night || !meta || day === undefined) return
    meta.content = NIGHT_TOP
    return () => { meta.content = day }
  }, [night])
  // 换到另一栏时 round 也加一：首页、对局、我的每次进来都重新读一遍
  const shownTab = useRef(tab)
  const show = (next: Tab) => { if (next !== shownTab.current) { shownTab.current = next; setRound((n) => n + 1) } setTab(next); setSeen((l) => (l.includes(next) ? l : [...l, next])) }
  /** 开着新手规则时点了别的栏：规则页跟着关上 */
  const leaveRules = () => { rulesPushed.current = false; setRules(false) }
  const go = (next: Tab) => {
    if (rules) { history.pushState(null, '', PATHS[next]); leaveRules() }
    else if (next === tab) { setRound((n) => n + 1); if (next === 'roles') setRolesRound((n) => n + 1); if (next === 'community') setCommunity((c) => ({ openId: '', key: c.key + 1 })); if (next === 'library') setLibrary((l) => ({ openId: '', picking: false, search: false, starting: false, query: '', team: '', key: l.key + 1, ai: false })); if (location.search) history.replaceState(history.state, '', PATHS[next]) }
    else history.pushState(null, '', PATHS[next])
    show(next)
    syncBackLayers()
  }
  /** 打开剧本库，直接看某一份、停在搜索框里，或者到“AI 选剧本”。team：query 是角色名，只要用到这个类型的他的 */
  const openLibrary = (openId = '', search = false, picking = false, starting = false, query = '', team = '', ai = false) => {
    if (openId || search || picking || starting || query || ai) setLibrary((l) => ({ openId, picking, search, starting, query, team, key: l.key + 1, ai }))
    setAistRoom('')
    if (tab !== 'library' || rules) history.pushState(null, '', PATHS.library)
    if (rules) leaveRules()
    show('library')
    syncBackLayers()
  }
  useEffect(() => {
    const back = () => { setRules(rulesNow()); if (!rulesNow()) { rulesPushed.current = false; show(tabNow()) } }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])
  /** 社区，直接看一个帖子 */
  const openPost = (openId = '') => {
    if (openId) setCommunity((c) => ({ openId, key: c.key + 1 }))
    history.pushState(null, '', openId ? communityPath(openId) : PATHS.community)
    if (rules) leaveRules()
    show('community')
    syncBackLayers()
  }
  /** 角色大全，直接看这一个。query 是 ?role=… */
  const openRole = (query: string) => {
    history.pushState(null, '', `${PATHS.roles}${query}`)
    if (rules) leaveRules()
    setRolesRound((n) => n + 1)
    show('roles')
    syncBackLayers()
  }
  // Esc 和滑动返回一样，一次关一层。抢在各个弹框自己的 Esc 前面，不然一下关掉两层；弹着提示时交给提示
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || alertShowing()) return
      if (closeTopLayer()) { e.preventDefault(); e.stopImmediatePropagation() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  useEffect(() => {
    window.addEventListener(OPEN_RULES, openRules)
    return () => window.removeEventListener(OPEN_RULES, openRules)
  })
  // 打开的是别人的好友链接、年度总结的推送通知（都在“我的”）
  useEffect(() => { takeFriendLink(); takeReviewLink() }, [])
  // 图片生成好了剧本，点通知上的“查看”
  useEffect(() => {
    const on = () => setImage(true)
    window.addEventListener(OPEN_IMPORT, on)
    return () => window.removeEventListener(OPEN_IMPORT, on)
  }, [])
  // AI 选好了剧本，点通知上的“查看”。剧本库开着的话它自己会打开
  useEffect(() => {
    const on = () => { if (seen.includes('library')) { if (tab !== 'library') openLibrary() } else openLibrary('', false, true) }
    window.addEventListener(OPEN_PICK, on)
    return () => window.removeEventListener(OPEN_PICK, on)
  })

  const login = accountAvailable() && !user ? (
    <button onClick={() => go('me')} style={{ ...rounded(14.5, 800), height: 38, padding: '0 17px', borderRadius: 999, background: 'color-mix(in srgb, var(--ink) 14%, transparent)', color: 'var(--ink)', flexShrink: 0 }}>{t('登录')}</button>
  ) : <AccountChip onOpen={() => go('me')} />

  // 点开一份剧本、一个帖子时底栏收起来
  const covered = useCovered((s) => !!s[tab])
  const bar = narrow && !covered

  const page = (id: Tab, body: React.ReactNode) => (seen.includes(id) ? (
    <div key={id} style={{ flex: 1, minHeight: 0, display: tab === id && !(rules && !narrow) ? 'flex' : 'none', flexDirection: 'column' }}>
      <Suspense fallback={<div style={{ ...rounded(15, 700), color: 'var(--muted)', margin: 'auto' }}>{t('正在读取…')}</div>}><Kept on={tab === id}>{body}</Kept></Suspense>
    </div>
  ) : null)

  return (
    <div style={{
      ...({ '--tabpad': bar ? 'calc(96px + env(safe-area-inset-bottom) * .5)' : undefined } as React.CSSProperties),
      position: 'fixed', inset: 0, display: 'flex', flexDirection: desktop ? 'row' : 'column', background: night ? NIGHT_TOP : 'var(--mainbg)', color: 'var(--ink)',
      paddingTop: 'env(safe-area-inset-top)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)',
    }}>
      {desktop ? <SideNav current={rules ? 'rules' : tab} onGo={go} onRules={openRules} onSearch={() => setSearching(true)} />
        : narrow ? null : <SiteTopBar current={rules ? null : tab} onGo={go} right={login} />}
      <div className={desktop ? 'desk' : undefined} style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      {page('home', <HomeTab key={round} narrow={narrow} right={login} onStart={() => openLibrary('', false, false, true)} onAist={() => openLibrary('', false, false, true, '', '', true)} onImage={() => setImage(true)} onGames={() => go('games')} onLibrary={openLibrary} onPost={openPost} onMe={() => go('me')} />)}
      {page('library', (
        <div style={{ flex: 1, minHeight: 0, width: '100%', maxWidth: desktop ? undefined : 1256, margin: '0 auto', display: 'flex', flexDirection: 'column', position: 'relative' }}>
          <LibraryContent
            key={library.key} embedded openId={library.openId} startPicking={library.picking} startQuery={library.query} startTeam={library.team} focusSearch={library.search}
            ai={library.ai}
            title={library.ai ? t('选剧本，AI 说书') : library.starting ? t('选剧本开局') : undefined} head={(upload) => <OwnScripts bar={desktop} onImage={() => setImage(true)} onUpload={upload} onUse={library.ai ? setAistScript : undefined} />}
            onRoles={narrow ? () => go('roles') : undefined}
            onClose={() => go('home')} onUse={library.ai ? setAistScript : (items) => { void playInGrimoire(items) }} onLogin={() => go('me')}
          />
        </div>
      ))}
      {page('roles', (
        <div style={{ flex: 1, minHeight: 0, width: '100%', maxWidth: desktop ? undefined : 1256, margin: '0 auto', display: 'flex', flexDirection: 'column', position: 'relative' }}>
          <RolesView key={rolesRound} onLibrary={narrow ? () => go('library') : undefined} onScript={(id) => openLibrary(id)} onScripts={(r) => openLibrary('', false, false, false, r.name, r.team)} />
        </div>
      ))}
      {page('games', <GamesTab key={round} wide={!narrow} onHome={() => go('home')} onStart={() => openLibrary('', false, false, true)} onLogin={() => go('me')} />)}
      {page('community', <CommunityTab key={community.key} openId={community.openId} onScript={openLibrary} onLogin={() => go('me')} />)}
      {page('me', <MeTab key={round} />)}
      {rules ? (
        <div style={narrow ? { position: 'fixed', inset: 0, zIndex: 50 } : { flex: 1, minHeight: 0, position: 'relative' }}>
          <Suspense fallback={null}><RulesPage onClose={closeRules} overlay={narrow} /></Suspense>
        </div>
      ) : null}
      </div>
      {bar ? <TabBar tab={tab === 'roles' ? 'library' : tab} dark={dark || night} onGo={go} /> : null}
      {searching ? (
        <Suspense fallback={null}>
          <SearchPalette onClose={() => setSearching(false)} onScript={(id) => openLibrary(id)} onRole={openRole} onAllScripts={(q) => openLibrary('', false, false, false, q)} />
        </Suspense>
      ) : null}
      {aistScript ? <Suspense fallback={null}><CreateAist items={aistScript} room={aistRoom} onClose={() => setAistScript(null)} /></Suspense> : null}
      <ImageScript open={image} onOpen={() => setImage(true)} onClose={() => setImage(false)} onLogin={() => go('me')} />
      <InstallTip auto={tab === 'home'} />
      <TutorialPicker />
      <YearReviewHost />
      <AlertHost />
      <ToastHost />
      <UpdateBanner />
    </div>
  )
}

function TabBar({ tab, dark, onGo }: { tab: Tab; dark: boolean; onGo: (t: Tab) => void }) {
  const at = TABS.findIndex((x) => x.id === tab)
  return (
    <GlassBar n={TABS.length} at={at} dim={dark} onPick={(i) => onGo(TABS[i].id)} style={{ position: 'absolute', zIndex: 20, left: 16, right: 16, maxWidth: 560, margin: '0 auto', bottom: 'calc(14px + env(safe-area-inset-bottom) * .5)', ...(dark ? { ['--ink' as string]: '#fff' } : null) }}>
      {(shown, held, pick) => TABS.map((x, i) => (
        <NavLink key={x.id} id={x.id} on={i === shown} onGo={() => pick(i)} style={{ position: 'relative', zIndex: 1, flex: '1 1 0', minWidth: 0, height: 52, color: i === shown ? 'var(--ink)' : 'color-mix(in srgb, var(--ink) 74%, transparent)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, transform: held && i === shown ? 'scale(1.12)' : undefined, transition: 'transform .2s, color .2s' }}>
          <SFIcon name={x.icon} size={23} weight={i === shown ? 'bold' : 'regular'} />
          <span style={rounded(10.5, i === shown ? 900 : 700)}>{x.title}</span>
        </NavLink>
      ))}
    </GlassBar>
  )
}
