// 社区里的一个帖子：正文、回复、底下写回复和点赞。手机上盖住列表，电脑上在列表右边
import { useEffect, useRef, useState } from 'react'
import { RoundButton } from '../ui/ActionSheet'
import { useAccount } from '../net/account'
import { deleteComment, deletePost, fetchPost, joinMeet, reportPost, sendComment } from '../net/community'
import { likersNow, MAX_COMMENT, REPORT_KINDS, type Liked, type PostAuthor, type PostComment, type PostDetail, type Vote, type Votes } from '../game/community'
import { isLook } from '../account/look'
import { listTimeText } from '../online/gameTime'
import { useCompact } from '../ui/compact'
import { showAlert } from '../ui/Alert'
import { AccentButton } from '../ui/HomeKit'
import { rounded } from '../ui/kit'
import { PlainTextArea } from '../ui/PlainTextArea'
import { LoadState } from '../ui/LoadState'
import { SFIcon } from '../ui/SFIcon'
import { showToast } from '../ui/Toasts'
import { t } from '../i18n'
import { castVote, friendSheet, modSheet, sharePost } from './communityActions'
import { Blocks, Face } from './FeedBlocks'
import { LookPeek, TryOn } from './LookPost'
import { GreyTag, KINDS, oneLine, RoleBadge } from './PostParts'
import { Likers, VoteButtons } from './Votes'

const column: React.CSSProperties = { width: '100%', maxWidth: 680, margin: '0 auto', boxSizing: 'border-box' }
const muted: React.CSSProperties = { ...rounded(14, 600), color: 'var(--muted)', lineHeight: 1.5 }
const fail = (title: string) => (e: Error) => showAlert({ title, message: e.message, buttons: [{ label: t('好') }] })
const REPORT: Record<(typeof REPORT_KINDS)[number], string> = { spam: t('广告、刷屏'), abuse: t('辱骂、骚扰'), privacy: t('泄露他人隐私'), other: t('其他问题') }

export function PostPage({ id, aside = false, stamp = 0, onBack, onGone, onSeen, onScript, askLogin }: {
  id: string
  /** 电脑上放在列表右边：没有返回 */
  aside?: boolean
  /** 变了就重新读（在列表里点了赞、报了名） */
  stamp?: number
  onBack: () => void
  /** 帖子删了 */
  onGone: () => void
  /** 读到了、点了赞，列表里那一条跟着改 */
  onSeen: (p: PostDetail) => void
  onScript: (id: string) => void
  askLogin: () => void
}) {
  const compact = useCompact()
  const user = useAccount((s) => s.user)
  const [post, setPost] = useState<PostDetail | null>(null)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  /** 正在回哪一条；空的是回帖子 */
  const [re, setRe] = useState<PostComment | null>(null)
  /** 展开了全部回复的楼 */
  const [opened, setOpened] = useState<number[]>([])
  const input = useRef<HTMLDivElement>(null)
  const load = () => fetchPost(id).then((p) => { setPost(p); setError('') }, (e: Error) => setError(e.message))
  useEffect(() => { void load() }, [id, user?.id, stamp]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (post) onSeen(post) }, [post]) // eslint-disable-line react-hooks/exhaustive-deps

  const send = async () => {
    if (!user) { askLogin(); return }
    if (busy || !text.trim()) return
    setBusy(true)
    try {
      const { n } = await sendComment(id, text.trim(), re?.n)
      setText(''); setRe(null)
      if (re) setOpened((o) => [...o, re.root ?? re.n])
      await load()
      requestAnimationFrame(() => document.getElementById(`reply-${n}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
    } catch (e) { fail(t('发送失败'))(e as Error) }
    setBusy(false)
  }
  const join = (on: boolean) => {
    if (!user) { askLogin(); return }
    setBusy(true)
    joinMeet(id, on).catch(fail(on ? t('报名失败') : t('取消报名失败'))).finally(() => { void load().then(() => setBusy(false)) })
  }
  const report = (n?: number) => {
    if (!user) { askLogin(); return }
    showAlert({
      title: n === undefined ? t('举报这个帖子') : t('举报这条回复'), message: t('由管理员处理，发布者不会得知举报人。'), sheet: true,
      buttons: [...REPORT_KINDS.map((k) => ({ label: REPORT[k], action: () => { reportPost(id, k, n).then(() => showToast({ id: 'reported', group: 'reported', title: t('举报已提交') })).catch(fail(t('发送失败'))) } })), { label: t('取消'), role: 'cancel' as const }],
    })
  }
  // 在点的那一下里就选中输入框，不然 iPhone 不弹键盘
  const answer = (c: PostComment) => { if (!user) { askLogin(); return } setRe(c); input.current?.focus() }
  const remove = (what: string, work: () => Promise<unknown>, done: () => void) => showAlert({
    title: what, message: t('删除后无法恢复。'),
    buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('删除'), role: 'destructive', action: () => { work().then(done).catch(fail(t('删除失败'))) } }],
  })
  /** 点名字：穿了装扮的先看全身（里面能加好友），别的直接加好友；自己的不弹 */
  const ask = (a: PostAuthor, n: number | undefined, anchor?: HTMLElement | null) => { if (!user) { askLogin(); return } friendSheet(a.name, id, n, anchor, { owner: post?.owner, role: a.role, changed: () => void load() }) }
  const [peek, setPeek] = useState<{ a: PostAuthor; n?: number; mine?: boolean } | null>(null)
  const befriend = (a: PostAuthor, n?: number) => (e: React.MouseEvent<HTMLElement>) => { if (isLook(a.avatar)) setPeek({ a, n }); else ask(a, n, e.currentTarget) }
  const vote = (now: Votes, n?: number) => (v: Vote) => {
    if (!user) { askLogin(); return }
    const me: PostAuthor = { name: user.username, ...(user.avatar ? { avatar: user.avatar } : {}) }
    const put = ({ likes, dislikes, vote }: Votes) => {
      const on = <T extends Liked>(x: T) => ({ ...x, likes, dislikes, vote, likers: likersNow(x.likers, me, vote === 1) })
      setPost((p) => p && (n === undefined ? on(p) : { ...p, thread: p.thread.map((c) => (c.n === n ? on(c) : c)) }))
    }
    void castVote(id, now, v, put, n)
  }
  const manage = (target: string, o: { post: boolean; hidden?: boolean; pinned?: boolean; mine?: boolean; role?: PostAuthor['role'] }, anchor: HTMLElement) => modSheet({
    ...o, owner: post?.owner, target, anchor,
    done: (action) => {
      showToast({ id: 'mod', group: 'mod', title: action === 'pin' ? t('已置顶') : action === 'unpin' ? t('已取消置顶') : action === 'ok' ? t('已审核通过') : action === 'ban' ? t('已删除并封禁') : t('已删除') })
      if (o.post && (action === 'remove' || action === 'ban')) onGone(); else void load()
    },
  })
  /** 右上角的“更多”：删除、举报、管理 */
  const more = (e: React.MouseEvent<HTMLElement>) => {
    if (!post) return
    const anchor = e.currentTarget
    showAlert({
      title: post.title, sheet: true, anchor,
      buttons: [
        ...(post.admin ? [{ label: t('管理'), action: () => manage(id, { post: true, hidden: post.hidden, pinned: post.pinned, mine: post.mine, role: post.author.role }, anchor) }] : []),
        post.mine ? { label: t('删除'), role: 'destructive' as const, action: () => remove(t('删除这个帖子？'), () => deletePost(id), onGone) } : { label: t('举报'), action: () => report() },
        { label: t('取消'), role: 'cancel' as const },
      ],
    })
  }

  const pad = compact ? 18 : 28
  const over = !!post?.meet && post.meet.when < Date.now() - 3 * 3600_000
  const full = !!post?.meet && post.joined >= post.meet.need
  const small: React.CSSProperties = { ...rounded(13, 700), color: 'var(--muted)', padding: '5px 0' }
  const tools = (c: PostComment) => (<>
    <button onClick={() => answer(c)} style={{ ...small, fontWeight: 800 }}>{t('回复')}</button>
    {c.mine || post?.mine ? <button onClick={() => remove(t('删除这条回复？'), () => deleteComment(id, c.n), () => { if (re?.n === c.n) setRe(null); void load() })} style={small}>{t('删除')}</button> : null}
    {c.mine ? null : <button onClick={() => report(c.n)} style={small}>{t('举报')}</button>}
    {post?.admin ? <button onClick={(e) => manage(`${id}#${c.n}`, { post: false, hidden: c.hidden, mine: c.mine, role: c.author.role }, e.currentTarget)} style={small}>{t('管理')}</button> : null}
  </>)
  const comment = (c: PostComment, inner = false) => <Comment key={c.n} comment={c} small={inner} onName={c.mine ? undefined : befriend(c.author, c.n)} onVote={vote(c, c.n)}>{tools(c)}</Comment>
  const lookAt = !post ? undefined : post.mine ? (isLook(post.author.avatar) ? () => setPeek({ a: post.author, mine: true }) : undefined) : befriend(post.author)
  return (
    <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', background: 'var(--paper)' }}>
      <div style={{ flexShrink: 0, padding: `${compact ? 8 : 20}px ${pad}px 8px` }}>
        <div style={{ ...column, display: 'flex', alignItems: 'center', gap: 10 }}>
          {aside ? null : <RoundButton icon="chevron.left" label={t('返回')} onClick={onBack} />}
          <span style={{ ...rounded(aside ? 16 : 19, 900), flex: 1, color: aside ? 'var(--muted)' : undefined }}>{post ? KINDS[post.kind].name : t('社区')}</span>
          {post ? <><RoundButton icon="square.and.arrow.up" label={t('分享')} onClick={() => sharePost(id)} /><RoundButton icon="ellipsis" label={t('更多')} onClick={more} /></> : null}
        </div>
      </div>
      <div className="scroll-hidden scroll-y" style={{ flex: 1, minHeight: 0, overflowY: 'auto', overflowX: 'hidden', padding: `6px ${pad}px 24px` }}>
        <div style={column}>
          {!post ? <LoadState error={error} onRetry={() => { void load() }} /> : (<>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 13, paddingBottom: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Who onClick={lookAt} label={post.author.name}><Face author={post.author} size={44} /></Who>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}><span style={{ ...rounded(16, 800), ...oneLine }}>{post.author.name}</span><RoleBadge role={post.author.role} /></div>
                  <div style={{ ...rounded(13, 600), color: 'var(--muted)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 8 }}>
                    {listTimeText(post.at)}{post.pinned ? <span>{t('置顶##标签')}</span> : null}{post.hidden ? <GreyTag red text={post.mine ? t('已隐藏，仅自己可见') : t('已隐藏')} /> : null}
                  </div>
                </div>
                {post.mine ? null : <button onClick={(e) => ask(post.author, undefined, e.currentTarget)} style={{ ...rounded(14, 800), height: 36, padding: '0 15px', borderRadius: 999, background: 'var(--panel2)', color: 'var(--ink)', flexShrink: 0 }}>{t('加好友')}</button>}
              </div>
              <div className="selectable-text" style={{ ...rounded(22, 900), lineHeight: 1.35, overflowWrap: 'anywhere' }}>{post.title}</div>
              {post.text ? <div className="selectable-text" style={{ ...rounded(16, 500), lineHeight: 1.7, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{post.text}</div> : null}
              <Blocks post={post} full onScript={onScript} />
              {post.contact ? <div className="selectable-text" style={{ ...rounded(15, 800), overflowWrap: 'anywhere' }}>{t('联系方式：{contact}', { contact: post.contact })}</div> : null}
              {post.people?.length ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px', alignItems: 'center' }}>
                  <span style={muted}>{t('已报名')}</span>
                  {post.people.map((p, i) => <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, ...rounded(14, 800) }}><Face author={p} size={24} />{p.name}</span>)}
                </div>
              ) : null}
              {post.meet && !post.mine && !over ? (
                post.in ? <button disabled={busy} onClick={() => join(false)} style={{ ...rounded(16, 800), height: 46, borderRadius: 999, background: 'var(--panel2)', color: 'var(--ink)' }}>{t('取消报名')}</button>
                  : <AccentButton disabled={busy || full} onClick={() => join(true)} style={{ height: 46 }}>{full ? t('名额已满') : t('报名')}</AccentButton>
              ) : null}
              {post.look && !post.mine ? <div style={{ display: 'flex', width: 250 }}><TryOn code={post.look} askLogin={user ? undefined : askLogin} /></div> : null}
              <Likers list={post.likers} total={post.likes} />
            </div>
            <div style={{ margin: `0 -${pad}px`, borderTop: '1px solid var(--line)' }} />
            <div style={{ ...rounded(16, 900), padding: '16px 0 2px' }}>{post.thread.length ? t('{n} 条回复', { n: post.thread.length }) : t('暂无回复')}</div>
            {floors(post.thread).map(({ n, top, inner }) => {
              const all = opened.includes(n) || inner.length <= INNER_SHOWN + 1
              return (
                <div key={n} style={{ paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {top ? comment(top) : <div style={muted}>{t('该回复已删除')}</div>}
                  {inner.length ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginLeft: 47 }}>
                      {(all ? inner : inner.slice(0, INNER_SHOWN)).map((c) => comment(c, true))}
                      {all ? null : <button onClick={() => setOpened((o) => [...o, n])} style={{ ...small, color: 'var(--ink)', alignSelf: 'flex-start' }}>{t('展开其余 {n} 条回复', { n: inner.length - INNER_SHOWN })}</button>}
                    </div>
                  ) : null}
                </div>
              )
            })}
          </>)}
        </div>
      </div>
      {peek ? <LookPeek author={peek.a} mine={peek.mine} onClose={() => setPeek(null)} askLogin={user ? undefined : askLogin} onFriend={peek.mine ? undefined : () => { const { a, n } = peek; setPeek(null); ask(a, n) }} /> : null}
      {post ? (
        <div style={{ flexShrink: 0, borderTop: '1px solid var(--line)', padding: `8px ${pad}px` }}>
          {re ? (
            <div style={{ ...column, display: 'flex', alignItems: 'center', gap: 6, padding: '0 0 6px 14px' }}>
              <span style={{ ...rounded(13, 700), ...oneLine, color: 'var(--muted)', flex: 1, minWidth: 0 }}>{t('回复 {name}：{text}', { name: re.author.name, text: re.text })}</span>
              <button aria-label={t('取消')} onClick={() => setRe(null)} style={{ width: 34, height: 28, color: 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><SFIcon name="xmark" size={14} weight="bold" /></button>
            </div>
          ) : null}
          <div style={{ ...column, display: 'flex', alignItems: 'flex-end', gap: 14 }}>
            <PlainTextArea ref={input} value={text} onChange={setText} maxLength={MAX_COMMENT} placeholder={user ? t('写回复') : t('登录后可回复')} style={{ ...rounded(16, 600), flex: 1, minWidth: 0, minHeight: 22, maxHeight: 120, overflowY: 'auto', lineHeight: '22px', padding: '10px 16px', borderRadius: 21, background: 'var(--panel2)' }} />
            {text.trim() ? <AccentButton disabled={busy} onClick={() => { void send() }} style={{ height: 42 }}>{user ? t('发送') : t('登录')}</AccentButton>
              : <div style={{ height: 42, display: 'flex', alignItems: 'center' }}><VoteButtons size="l" of={post} onVote={vote(post)} /></div>}
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** 点头像、名字；不能点的（自己的、没穿装扮）就只是画出来 */
function Who({ onClick, label, children }: { onClick?: (e: React.MouseEvent<HTMLElement>) => void; label?: string; children: React.ReactNode }) {
  return onClick ? <button aria-label={label} onClick={onClick} style={{ padding: 0, display: 'flex', minWidth: 0, color: 'var(--ink)', borderRadius: 999 }}>{children}</button> : <>{children}</>
}

/** 楼里的回复多了先只列几条 */
const INNER_SHOWN = 3
/** 按楼分：最外面一条和收在它下面的。外面那条删了的，里面的还在，top 就空着 */
function floors(thread: PostComment[]) {
  const map = new Map<number, { n: number; top?: PostComment; inner: PostComment[] }>()
  const floor = (n: number) => { let f = map.get(n); if (!f) map.set(n, f = { n, inner: [] }); return f }
  for (const c of thread) { if (c.root) floor(c.root).inner.push(c); else floor(c.n).top = c }
  return [...map.values()].sort((a, b) => a.n - b.n)
}

function Comment({ comment: c, small = false, onName, onVote, children }: { comment: PostComment; small?: boolean; onName?: (e: React.MouseEvent<HTMLElement>) => void; onVote: (v: Vote) => void; children: React.ReactNode }) {
  return (
    <div id={`reply-${c.n}`} style={{ display: 'flex', gap: small ? 9 : 11 }}>
      <div style={{ flexShrink: 0 }}><Who onClick={onName} label={c.author.name}><Face author={c.author} size={small ? 28 : 36} /></Who></div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
          <Who onClick={onName}><span style={{ ...rounded(14, 800), ...oneLine }}>{c.author.name}</span></Who>
          <RoleBadge role={c.author.role} />
          {c.op ? <span style={{ ...rounded(12, 800), color: 'var(--muted)', flexShrink: 0 }}>{t('楼主')}</span> : null}
          {c.hidden ? <GreyTag red text={c.mine ? t('已隐藏，仅自己可见') : t('已隐藏')} /> : null}
          <span style={{ flex: 1 }} /><VoteButtons size="s" of={c} onVote={onVote} />
        </div>
        <div className="selectable-text" style={{ ...rounded(15, 500), lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {c.to ? <span style={{ color: 'var(--muted)' }}>{t('回复 {name}：', { name: c.to })}</span> : null}{c.text}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 14px', marginTop: 2 }}>
          <span style={{ ...rounded(13, 600), color: 'var(--muted)' }}>{listTimeText(c.at)}</span>{children}
          <Likers small list={c.likers} total={c.likes} />
        </div>
      </div>
    </div>
  )
}
