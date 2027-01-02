// 社区（网址 /community/）：组局、分享对局和剧本、讨论。谁都能看，登录了能发帖、回复、报名。
// 手机、平板上点开帖子盖住列表；电脑上左边列表、右边帖子，没点的时候右边是第一条。
// ?post=<编号> 直接看这个帖子；?new=script|game|hosted|year&id=<编号> 打开就写帖子（net/community.ts 的 composePath）
import { useEffect, useRef, useState } from 'react'
import { useAccount } from '../net/account'
import { communityPath, fetchPosts, joinMeet, type PostFilter } from '../net/community'
import type { PostAuthor, PostDetail, PostSummary, Vote } from '../game/community'
import { useCompact } from '../ui/compact'
import { showAlert } from '../ui/Alert'
import { rounded } from '../ui/kit'
import { LoadState } from '../ui/LoadState'
import { SFIcon } from '../ui/SFIcon'
import { useBackLayer } from '../ui/backLayer'
import { useDesktop } from '../ui/desktop'
import { t } from '../i18n'
import { CommunityAbout } from './CommunityPreview'
import { Compose, type ComposeStart } from './Compose'
import { KINDS, openKinds } from './PostParts'
import { castVote, sharePost } from './communityActions'
import { ModPage } from './ModPage'
import { PostPage } from './PostPage'
import { PostRow } from './PostRow'
import { LookGrid, LookPeek } from './LookPost'
import { TAB_PAD, useCoverTabs } from './tabBar'

const filters = (): [PostFilter, string][] => [['', t('全部')], ...openKinds().map((k): [PostFilter, string] => [k, KINDS[k].name])]
const column: React.CSSProperties = { width: '100%', maxWidth: 680, margin: '0 auto', boxSizing: 'border-box' }
const muted: React.CSSProperties = { ...rounded(14, 600), color: 'var(--muted)', lineHeight: 1.5 }
const fail = (title: string) => (e: Error) => showAlert({ title, message: e.message, buttons: [{ label: t('好') }] })

const postInURL = () => new URLSearchParams(location.search).get('post') ?? ''
function composeInURL(): ComposeStart | null {
  const q = new URLSearchParams(location.search)
  const kind = q.get('new'), id = q.get('id') ?? ''
  return kind === 'script' || kind === 'game' || kind === 'hosted' || kind === 'look' || (kind === 'year' && openKinds().includes('year')) ? { kind, id } : null
}

export function CommunityTab({ openId, onScript, onLogin }: { openId?: string; onScript: (id: string) => void; onLogin: () => void }) {
  const compact = useCompact()
  const desktop = useDesktop()
  const user = useAccount((s) => s.user)
  const [filter, setFilter] = useState<PostFilter>('')
  const [page, setPage] = useState<{ filter: PostFilter; list: PostSummary[]; more: boolean } | null>(null)
  /** 我是社区管理员：列表顶上多一个“管理” */
  const [admin, setAdmin] = useState(false)
  const [mod, setMod] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(() => openId || postInURL())
  const [compose, setCompose] = useState<ComposeStart | null>(null)
  /** 在列表里点了赞、报了名：右边开着的帖子重新读 */
  const [stamp, setStamp] = useState(0)
  /** 点了谁的头像看全身 */
  const [peek, setPeek] = useState<PostAuthor | null>(null)
  // 换了类别以后，先回来的旧结果不要
  const asked = useRef(0)

  const load = (f: PostFilter, from?: PostSummary[]) => {
    const n = ++asked.current
    setBusy(true); setError('')
    const last = from?.at(-1)
    fetchPosts(f, last ? (f === 'meet' ? last.meet?.when : last.at) : 0)
      .then((r) => {
        if (n !== asked.current) return
        setPage({ filter: f, more: r.more, list: from ? [...from, ...r.list.filter((p) => !from.some((x) => x.id === p.id))] : r.list })
        if (f !== 'mine') setAdmin(!!r.admin)
      })
      .catch((e: Error) => { if (n === asked.current) setError(e.message) })
      .finally(() => { if (n === asked.current) setBusy(false) })
  }
  useEffect(() => { load(filter) }, [filter]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!user) setFilter((f) => (f === 'mine' ? '' : f)) }, [user])
  // 登录、换账号以后重新读，才知道是不是管理员
  const firstUser = useRef(true)
  useEffect(() => { if (firstUser.current) { firstUser.current = false; return } load(filter) }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const askLogin = () => showAlert({ title: t('登录后可发言'), message: t('浏览帖子无需登录。'), buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('去登录'), action: onLogin }] })
  const need = (work: () => void) => () => { if (user) work(); else askLogin() }
  // 从剧本库、战绩过来的：打开就写帖子，网址里去掉，刷新不再打开
  useEffect(() => {
    const start = composeInURL()
    if (!start) return
    history.replaceState(history.state, '', communityPath())
    if (user) setCompose(start); else askLogin()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // 帖子、管理页、发帖各算一层：滑动返回只退一层。看帖子时网址带着 ?post=，盖上之前下面那条历史换回列表的网址
  const show = (id: string) => { history.replaceState(history.state, '', communityPath(id)); setOpen(id) }
  const close = () => { setOpen(''); load(filter) }
  const closeMod = () => { setMod(false); load(filter) }
  useBackLayer(mod, closeMod)
  useBackLayer(!!open, close, () => history.replaceState(history.state, '', communityPath()))
  useBackLayer(!!compose, () => setCompose(null))
  useCoverTabs('community', mod || !!open || !!compose)
  const list = page?.filter === filter ? page.list : null
  const pad = compact ? 16 : 20
  /** 列表和帖子并排 */
  const split = desktop && !mod
  const shown = open || (split ? list?.[0]?.id ?? '' : '')

  const change = (id: string, next: Partial<PostSummary>) => setPage((p) => p && { ...p, list: p.list.map((x) => (x.id === id ? { ...x, ...next } : x)) })
  const fresh = (id: string) => { if (id === shown) setStamp((n) => n + 1) }
  const seen = (d: PostDetail) => change(d.id, { likes: d.likes, dislikes: d.dislikes, vote: d.vote, comments: d.comments, joined: d.joined, ...(d.meet ? { in: d.in } : {}), pinned: d.pinned, hidden: d.hidden })
  const gone = () => { setPage((p) => p && { ...p, list: p.list.filter((x) => x.id !== shown) }); close() }
  const vote = (p: PostSummary) => (v: Vote) => need(() => { void castVote(p.id, p, v, ({ likes, dislikes, vote }) => change(p.id, { likes, dislikes, vote })).then(() => fresh(p.id)) })()
  /** 报上名就打开帖子：联系方式、还有谁去都在里面 */
  const join = (p: PostSummary) => need(() => { joinMeet(p.id, true).then(() => { change(p.id, { in: true, joined: p.joined + 1 }); fresh(p.id); show(p.id) }, fail(t('报名失败'))) })

  const tab = (f: PostFilter, name: string) => (
    <button key={f} aria-pressed={filter === f} onClick={(e) => { setFilter(f); e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' }) }} style={{
      ...rounded(15.5, filter === f ? 900 : 700), flexShrink: 0, padding: '10px 0 9px', borderRadius: 0, borderBottom: `3px solid ${filter === f ? 'var(--ink)' : 'transparent'}`, color: filter === f ? 'var(--ink)' : 'var(--muted)',
    }}>{name}</button>
  )
  const round: React.CSSProperties = { width: 42, height: 42, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', background: 'var(--paper)' }}>
      <div className="scroll-hidden scroll-y" style={{ ...(split ? { width: 'clamp(390px, 36vw, 500px)', flexShrink: 0, borderRight: '1px solid var(--line)' } : { flex: 1, minWidth: 0 }), overflowY: 'auto', overflowX: 'hidden', display: !split && (open || mod) ? 'none' : 'block', paddingBottom: TAB_PAD }}>
        <div style={column}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: `${compact ? 14 : 24}px ${pad}px 2px` }}>
            <span style={{ ...rounded(compact ? 30 : 28, 900), flex: 1 }}>{t('社区')}</span>
            {admin && user ? <button aria-label={t('管理')} onClick={() => setMod(true)} style={{ ...round, background: 'var(--panel2)', color: 'var(--ink)' }}><SFIcon name="checkmark.shield" size={19} /></button> : null}
            <button aria-label={t('发帖')} onClick={need(() => setCompose({ kind: filter === 'mine' || !filter ? 'talk' : filter, id: '' }))} style={{ ...round, background: 'var(--accent)', color: 'var(--accentInk)' }}><SFIcon name="pencil" size={18} weight="bold" /></button>
          </div>
          <div className="scroll-hidden" style={{ position: 'sticky', top: 0, zIndex: 2, display: 'flex', gap: 22, overflowX: 'auto', padding: `0 ${pad}px`, background: 'var(--paper)', borderBottom: '1px solid var(--line)' }}>
            {filters().map(([f, name]) => tab(f, name))}{user ? tab('mine', t('我的##社区')) : null}
          </div>
          {list && filter === 'look' ? <div style={{ padding: `16px ${pad}px` }}><LookGrid posts={list} onOpen={show} /></div> : list?.map((p, i) => (
            <PostRow
              key={p.id} post={p} admin={admin} kind={!filter || filter === 'mine'} on={split && p.id === shown} first={!i}
              onOpen={() => show(p.id)} onPeek={() => setPeek(p.author)} onVote={vote(p)} onJoin={join(p)} onShare={() => sharePost(p.id)}
            />
          ))}
          {list && !list.length ? (
            <div style={{ padding: `6px ${pad}px` }}>
              {filter ? <div style={{ ...muted, padding: '40px 0', textAlign: 'center' }}>{filter === 'meet' ? t('暂无组局') : t('暂无帖子')}</div> : <CommunityAbout plain />}
            </div>
          ) : null}
          {error ? (
            <LoadState error={error} onRetry={() => load(filter)} />
          ) : !list ? <LoadState /> : page?.more ? (
            <button disabled={busy} onClick={() => load(filter, list)} style={{ ...rounded(15, 800), display: 'block', width: '100%', color: 'var(--ink)', padding: 16, borderTop: '1px solid var(--line)' }}>{busy ? t('正在读取…') : t('加载更多')}</button>
          ) : null}
        </div>
      </div>
      {shown ? <PostPage key={shown} id={shown} aside={split} stamp={stamp} onBack={close} onGone={gone} onSeen={seen} onScript={onScript} askLogin={askLogin} />
        : mod ? <div style={{ flex: 1, minWidth: 0, display: 'flex', background: 'var(--mainbg)' }}><ModPage onBack={closeMod} onOpen={show} /></div> : null}
      {peek ? <LookPeek author={peek} onClose={() => setPeek(null)} askLogin={user ? undefined : askLogin} /> : null}
      {compose ? <Compose start={compose} onClose={() => setCompose(null)} onSent={(id) => { setCompose(null); load(filter); show(id) }} /> : null}
    </div>
  )
}
