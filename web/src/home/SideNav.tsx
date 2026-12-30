// 电脑大屏左边的导航：名字、搜索、各个页面，最下面是账号。主网站和剧本工坊（单独的页面）共用；窄一点的屏幕是 SiteTopBar
import { useEffect } from 'react'
import { LazyAvatar } from '../account/LazyAvatar'
import { useStatsLine } from '../account/AccountCard'
import { accountAvailable, useAccount } from '../net/account'
import { APP_ICON, MAKER, RULES } from '../site'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { t } from '../i18n'
import { SiteName } from './nightParts'
import { PATHS, RECORDS, type Tab } from './SiteTopBar'
import './desktop.css'

const isMac = /Mac|iPhone|iPad/.test(navigator.platform)

/** 导航里的一行：是真的链接，能在新标签页打开；有 onClick 的（主网站里）直接点就在这一页切换 */
function Row({ href, icon, title, on = false, onClick }: { href: string; icon: string; title: string; on?: boolean; onClick?: () => void }) {
  return (
    <a
      href={href} draggable={false} aria-current={on ? 'page' : undefined} className="desk-link"
      onClick={(e) => { if (!onClick || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onClick() }}
      style={{
        ...rounded(15, on ? 900 : 700), display: 'flex', alignItems: 'center', gap: 11, height: 42, padding: '0 12px', borderRadius: 11, textDecoration: 'none',
        color: 'var(--ink)', background: on ? 'var(--paper)' : 'transparent',
      }}
    ><SFIcon name={icon} size={19} weight={on ? 'bold' : 'regular'} />{title}</a>
  )
}

/** current：现在在哪一页。onGo、onRecords、onRules 没有的（剧本工坊那一页）就按网址打开 */
export function SideNav({ current, onGo, onRecords, onRules, onSearch }: {
  current: Tab | 'maker' | 'rules' | null
  onGo?: (t: Tab) => void
  onRecords?: () => void
  onRules?: () => void
  onSearch: () => void
}) {
  // 按 / 或 ⌘K、Ctrl K 打开搜索；正在打字时 / 就是 /
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null
      const typing = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
      if (!((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') && !(e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey)) return
      e.preventDefault()
      onSearch()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onSearch])
  const go = (tab: Tab) => (onGo ? () => onGo(tab) : undefined)
  return (
    <aside className="desk" style={{ width: 236, flexShrink: 0, boxSizing: 'border-box', height: '100%', display: 'flex', flexDirection: 'column', padding: '20px 14px 14px', borderRight: '1px solid var(--line)' }}>
      <a href={PATHS.home} draggable={false} onClick={(e) => { if (!onGo || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onGo('home') }} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '0 0 0 8px', textDecoration: 'none', color: 'var(--ink)' }}>
        <img src={APP_ICON} alt="" width={38} height={38} draggable={false} style={{ display: 'block', borderRadius: 10 }} />
        <SiteName size={21} />
      </a>
      <button onClick={onSearch} style={{ ...rounded(14, 600), display: 'flex', alignItems: 'center', gap: 9, height: 40, padding: '0 10px 0 12px', margin: '20px 0 14px', borderRadius: 11, background: 'var(--panel2)', color: 'var(--muted)', flexShrink: 0 }}>
        <SFIcon name="magnifyingglass" size={16} weight="bold" />
        <span style={{ flex: 1, textAlign: 'left' }}>{t('搜索##导航')}</span>
        <kbd style={{ ...rounded(12, 700), color: 'inherit' }}>{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Row href={PATHS.home} icon="house" title={t('首页')} on={current === 'home'} onClick={go('home')} />
        <Row href={PATHS.library} icon="books.vertical" title={t('剧本库')} on={current === 'library'} onClick={go('library')} />
        <Row href={PATHS.roles} icon="person.2.crop.square.stack" title={t('角色大全')} on={current === 'roles'} onClick={go('roles')} />
        <Row href={PATHS.community} icon="bubble.left.and.bubble.right" title={t('社区')} on={current === 'community'} onClick={go('community')} />
        <Row href={MAKER} icon="pencil" title={t('剧本工坊')} on={current === 'maker'} />
        <span aria-hidden style={{ height: 1, background: 'var(--line)', margin: '10px 12px' }} />
        <Row href={RECORDS} icon="list.bullet.clipboard" title={t('说书记录')} onClick={onRecords} />
        <Row href={RULES} icon="questionmark.circle" title={t('新手规则')} on={current === 'rules'} onClick={onRules} />
      </nav>
      <Me on={current === 'me'} onClick={go('me')} />
    </aside>
  )
}

/** 最下面的账号：头像、用户名和战绩概况；没登录是“我的”和“登录” */
function Me({ on, onClick }: { on: boolean; onClick?: () => void }) {
  const user = useAccount((s) => s.user)
  const sub = useStatsLine(false)
  const oneLine: React.CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
  return (
    <a
      href={PATHS.me} draggable={false} aria-current={on ? 'page' : undefined} className="desk-link"
      onClick={(e) => { if (!onClick || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onClick() }}
      style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 11, minHeight: 54, boxSizing: 'border-box', padding: '8px 12px', borderRadius: 13, textDecoration: 'none', color: 'var(--ink)', background: on ? 'var(--paper)' : 'transparent' }}
    >
      {user?.avatar ? <LazyAvatar avatar={user.avatar} name={user.username} size={36} /> : <SFIcon name="person.crop.circle" size={user ? 32 : 21} weight={on && !user ? 'bold' : 'regular'} />}
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ ...rounded(15, on ? 900 : user ? 800 : 700), ...oneLine }}>{user ? user.username : t('我的')}</span>
        {user && sub ? <span style={{ ...rounded(12.5, 600), color: 'var(--muted)', ...oneLine }}>{sub}</span> : null}
      </span>
      {!user && accountAvailable() ? <span style={{ ...rounded(13, 800), padding: '6px 12px', borderRadius: 9, background: 'var(--accent)', color: 'var(--accentInk)' }}>{t('登录')}</span> : null}
    </a>
  )
}
