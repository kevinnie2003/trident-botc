// 写帖子：选类别，再填那一类要的。组局写时间地点人数，对局从战绩里选，年度总结按战绩现算，剧本从剧本库里选（自己上传的、收藏的、最近用过的在前）。
// 写了一半关掉，草稿留在本机（CommunityDraft），下次接着写
import { useEffect, useMemo, useState } from 'react'
import { MAX_CONTACT, MAX_PLACE, MAX_TEXT, MAX_TITLE, type GameCard, type PostDraft, type PostKind, type YearCard } from '../game/community'
import { favorites, recentScripts } from '../game/libraryShelf'
import { searchLibrary, type LibraryEntry } from '../game/scriptLibrary'
import { lookCounts } from '../account/achievementRates'
import { toYearCard } from '../account/yearCard'
import { yearReview } from '../account/yearReview'
import { REVIEW_YEAR } from '../account/yearReviewTime'
import { fetchHosted, fetchPlays, useAccount } from '../net/account'
import { fetchMyLibrary } from '../net/library'
import { sendPost } from '../net/community'
import { listTimeText } from '../online/gameTime'
import { showAlert } from '../ui/Alert'
import { AccentButton } from '../ui/HomeKit'
import { rounded } from '../ui/kit'
import { Page } from '../ui/Page'
import { PlainTextArea } from '../ui/PlainTextArea'
import { SFIcon } from '../ui/SFIcon'
import { useBackLayer } from '../ui/backLayer'
import { t } from '../i18n'
import { loadGameCard, myGames, type MyGame } from './gameCard'
import { GameBlock, KINDS, libraryOnce, oneLine, openKinds, ScriptBlock } from './PostParts'
import { YearBlock } from './YearBlock'
import { LazyLook } from '../account/LazyAvatar'
import { isLook } from '../account/look'
import { LazyWardrobe } from './LookPost'

/** 打开时选哪一类；id 是已经选好的剧本、战绩里的局（game）、带过的局（hosted） */
export interface ComposeStart { kind: PostKind | 'hosted'; id: string }

const KEY = 'CommunityDraft'
interface Draft { title: string; text: string; when: string; place: string; need: number; contact: string; script?: { id: string; name: string } }
/** 默认这个周六（已经是周六就下个周六）下午两点，填进 datetime-local */
function nextSaturday(): string {
  const d = new Date()
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7))
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T14:00`
}
function savedDraft(): Draft {
  const empty: Draft = { title: '', text: '', when: '', place: '', need: 5, contact: '' }
  try { return { ...empty, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Draft> } } catch { return empty }
}

const box: React.CSSProperties = { ...rounded(16, 600), width: '100%', boxSizing: 'border-box', padding: '12px 14px', borderRadius: 14, background: 'var(--paper)', color: 'var(--ink)', border: 'none', outline: 'none', lineHeight: 1.5 }
/** 选好的对局、剧本垫一块白底，不然和页面混在一起 */
const chosen: React.CSSProperties = { display: 'flex', flexDirection: 'column', padding: 8, borderRadius: 18, background: 'var(--paper)' }
const hint: React.CSSProperties = { ...rounded(13, 600), color: 'var(--muted)', lineHeight: 1.5 }
const blur = () => (document.activeElement as HTMLElement | null)?.blur()

function Field({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
      <div style={rounded(15, 800)}>{label}</div>
      {children}
      {note ? <div style={hint}>{note}</div> : null}
    </div>
  )
}

export function Compose({ start, onClose, onSent }: { start: ComposeStart; onClose: () => void; onSent: (id: string) => void }) {
  const [kind, setKind] = useState<PostKind>(start.kind === 'hosted' ? 'game' : start.kind)
  const [d, setDraft] = useState(savedDraft)
  const [when, setWhen] = useState(() => (d.when && new Date(d.when).getTime() > Date.now() ? d.when : nextSaturday()))
  const [game, setGame] = useState<GameCard | null>(null)
  const [year, setYear] = useState<YearCard | null>(null)
  const [yearError, setYearError] = useState('')
  const user = useAccount((s) => s.user)
  const kinds = openKinds()
  const [picking, setPicking] = useState<'script' | 'game' | null>(null)
  const [busy, setBusy] = useState(false)
  const [dressing, setDressing] = useState(false)
  useBackLayer(!!picking, () => setPicking(null))
  const set = (x: Partial<Draft>) => setDraft((old) => ({ ...old, ...x }))
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ ...d, when })) } catch { /* 存不了就不留草稿 */ } }, [d, when])

  const fail = (e: Error) => showAlert({ title: t('读取失败'), message: e.message, buttons: [{ label: t('好') }] })
  const pickGame = (id: string, hosted: boolean) => {
    setPicking(null); setBusy(true)
    loadGameCard(id, hosted).then(setGame).catch(fail).finally(() => setBusy(false))
  }
  useEffect(() => {
    if (!start.id || start.kind === 'year') return
    if (start.kind === 'script') libraryOnce().then((l) => { const e = l.find((x) => x.id === start.id); if (e) set({ script: { id: e.id, name: e.name } }) }).catch(fail)
    else pickGame(start.id, start.kind === 'hosted')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (kind !== 'year' || year) return
    let alive = true
    setYearError('')
    Promise.all([fetchPlays(), fetchHosted(), lookCounts()]).then(([plays, hosted, counts]) => {
      if (!alive) return
      const r = yearReview(plays, hosted, counts)
      if (r.games || r.host) setYear(toYearCard(r, useAccount.getState().user?.avatar))
      else setYearError(t('今年还没有记下对局'))
    }).catch((e: Error) => { if (alive) setYearError(e.message) })
    return () => { alive = false }
  }, [kind, year])

  // 对局、剧本、年度总结没写标题就用默认的
  const auto = kind === 'script' && d.script ? t('分享剧本《{name}》', { name: d.script.name })
    : kind === 'game' && game ? `${game.playName || t('无名剧本')}，${game.winner === 'good' ? t('善良阵营胜利') : t('邪恶阵营胜利')}` : kind === 'year' ? t('我的 {year} 年度总结', { year: REVIEW_YEAR }) : kind === 'look' ? t('我的装扮') : ''
  const title = d.title.trim() || auto
  const ready = !!title && (kind !== 'meet' || (!!d.place.trim() && !!when)) && (kind !== 'game' || !!game) && (kind !== 'script' || !!d.script) && (kind !== 'year' || !!year) && (kind !== 'look' || isLook(user?.avatar))

  const send = async () => {
    if (busy || !ready) return
    setBusy(true)
    const at = new Date(when)
    const post: PostDraft = {
      kind, title: title.slice(0, MAX_TITLE), text: d.text.trim(),
      ...(kind !== 'game' && kind !== 'year' && kind !== 'look' && d.script ? { script: d.script } : {}),
      ...(kind === 'game' && game ? { game } : {}),
      ...(kind === 'year' && year ? { year } : {}),
      ...(kind === 'meet' ? { meet: { when: at.getTime(), tz: -at.getTimezoneOffset(), place: d.place.trim(), need: d.need }, contact: d.contact.trim() } : {}),
    }
    try {
      const { id } = await sendPost(post)
      setDraft({ ...savedDraft(), title: '', text: '', script: undefined })
      try { localStorage.setItem(KEY, JSON.stringify({ place: d.place, need: d.need, contact: d.contact })) } catch { /* 没关系 */ }
      onSent(id)
    } catch (e) {
      showAlert({ title: t('发送失败'), message: (e as Error).message, buttons: [{ label: t('好') }] })
      setBusy(false)
    }
  }

  const choose = (label: string, what: 'script' | 'game') => (
    <button onClick={() => setPicking(what)} style={{ ...box, ...rounded(16, 800), display: 'flex', alignItems: 'center', justifyContent: 'space-between', textAlign: 'left' }}>{label}<SFIcon name="chevron.right" size={14} weight="bold" color="var(--muted)" /></button>
  )
  const change: React.CSSProperties = { ...rounded(14, 700), color: 'var(--muted)', padding: '2px 0', alignSelf: 'flex-start' }

  if (picking) return (
    <Page title={picking === 'script' ? t('选剧本') : t('选一局')} onClose={() => setPicking(null)} zIndex={210} width={620}>
      {picking === 'script' ? <ScriptPicker onPick={(e) => { set({ script: { id: e.id, name: e.name } }); setPicking(null) }} /> : <GamePicker onPick={(g) => pickGame(g.id, g.hosted)} />}
    </Page>
  )
  return (
    <Page title={t('发帖')} onClose={onClose} zIndex={200} width={620} right={<AccentButton disabled={!ready || busy} onClick={() => { void send() }} style={{ height: 38 }}>{busy ? t('请稍等…') : t('发布')}</AccentButton>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18, padding: '16px 16px 24px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${kinds.length > 5 ? 3 : kinds.length}, minmax(0, 1fr))`, gap: kinds.length > 4 ? 6 : 8 }}>
          {kinds.map((k) => (
            <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)} style={{ ...rounded(kinds.length > 4 ? 13.5 : 14, 800), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, padding: '11px 0', borderRadius: 14, background: kind === k ? 'var(--accent)' : 'var(--panel2)', color: kind === k ? 'var(--accentInk)' : 'var(--ink)' }}>
              <SFIcon name={KINDS[k].icon} size={20} />{KINDS[k].name}
            </button>
          ))}
        </div>
        {kind === 'game' ? (
          <Field label={t('对局')} note={t('仅公开座位号、角色和胜负，不含昵称、私信和对局记录。')}>
            {game ? <><div style={chosen}><GameBlock game={game} full /></div><button onClick={() => setPicking('game')} style={change}>{t('换一局')}</button></> : choose(busy ? t('正在读取…') : t('从战绩中选择'), 'game')}
          </Field>
        ) : null}
        {kind === 'script' ? (
          <Field label={t('剧本')} note={d.script ? undefined : t('自制剧本需先上传到剧本库。')}>
            {d.script ? <><div style={chosen}><ScriptBlock script={d.script} /></div><button onClick={() => setPicking('script')} style={change}>{t('换一个剧本')}</button></> : choose(t('从剧本库中选择'), 'script')}
          </Field>
        ) : null}
        {kind === 'year' ? (
          <Field label={t('你的年度总结')} note={t('帖子中显示完整图片，不含“最佳同桌”。')}>
            {year && user ? <div style={chosen}><YearBlock card={year} author={{ name: user.username, avatar: user.avatar }} /></div> : <div style={{ ...box, color: 'var(--muted)' }}>{yearError || t('正在读取…')}</div>}
          </Field>
        ) : null}
        {kind === 'look' ? (
          <Field label={t('你的装扮')} note={t('发布时的装扮会保留在帖子中，之后更换不受影响。')}>
            {isLook(user?.avatar) ? <div style={{ ...chosen, alignItems: 'center', padding: 14 }}><LazyLook live code={user!.avatar!} size={150} radius={16} /></div> : null}
            <button onClick={() => setDressing(true)} style={{ ...box, ...rounded(16, 800), display: 'flex', alignItems: 'center', justifyContent: 'space-between', textAlign: 'left' }}>{isLook(user?.avatar) ? t('更换装扮') : t('设置装扮')}<SFIcon name="chevron.right" size={14} weight="bold" color="var(--muted)" /></button>
            {dressing ? <LazyWardrobe onClose={() => setDressing(false)} /> : null}
          </Field>
        ) : null}
        <Field label={t('标题')}>
          <PlainTextArea singleLine value={d.title} onChange={(v) => set({ title: v })} maxLength={MAX_TITLE} enterKeyHint="done" onEnter={blur} style={box} placeholder={auto || (kind === 'meet' ? t('例如“周六下午开局，欢迎新手”') : t('请输入标题'))} />
        </Field>
        {kind === 'meet' ? (<>
          <Field label={t('时间')}><input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} style={{ ...box, minHeight: 48, appearance: 'none', WebkitAppearance: 'none' }} /></Field>
          <Field label={t('地点')} note={t('所有人可见。建议只写城市和大致位置，详细地址写在联系方式中。')}><PlainTextArea singleLine value={d.place} onChange={(v) => set({ place: v })} maxLength={MAX_PLACE} enterKeyHint="done" onEnter={blur} style={box} placeholder={t('城市和地点')} /></Field>
          <Field label={t('所需人数')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, alignSelf: 'flex-start', background: 'var(--paper)', borderRadius: 14, padding: 4 }}>
              <button aria-label={t('减少')} disabled={d.need <= 1} onClick={() => set({ need: d.need - 1 })} style={{ width: 42, height: 40, color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><SFIcon name="minus" size={17} weight="bold" /></button>
              <span style={{ ...rounded(19, 900), minWidth: 34, textAlign: 'center' }}>{d.need}</span>
              <button aria-label={t('增加')} disabled={d.need >= 30} onClick={() => set({ need: d.need + 1 })} style={{ width: 42, height: 40, color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><SFIcon name="plus" size={17} weight="bold" /></button>
            </div>
          </Field>
          <Field label={t('联系方式（选填）')} note={t('仅报名者可见，开局一周后自动删除。')}><PlainTextArea singleLine value={d.contact} onChange={(v) => set({ contact: v })} maxLength={MAX_CONTACT} enterKeyHint="done" onEnter={blur} style={box} placeholder={t('微信、QQ 或邮箱')} /></Field>
        </>) : null}
        <Field label={kind === 'talk' ? t('正文') : t('正文（选填）')}>
          <PlainTextArea value={d.text} onChange={(v) => set({ text: v })} maxLength={MAX_TEXT} style={{ ...box, minHeight: 130 }} />
        </Field>
        {kind === 'meet' || kind === 'talk' ? (
          <Field label={t('剧本（选填）')}>
            {d.script ? <><div style={chosen}><ScriptBlock script={d.script} /></div><button onClick={() => set({ script: undefined })} style={change}>{t('移除')}</button></> : choose(t('从剧本库中选择'), 'script')}
          </Field>
        ) : null}
      </div>
    </Page>
  )
}

const row: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '12px 14px', borderRadius: 14, background: 'var(--paper)', color: 'var(--ink)', textAlign: 'left' }

function ScriptPicker({ onPick }: { onPick: (e: LibraryEntry) => void }) {
  const [list, setList] = useState<LibraryEntry[] | null>(null)
  const [mine, setMine] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    libraryOnce().then(setList).catch((e: Error) => setError(e.message))
    fetchMyLibrary().then((m) => setMine(m.ids)).catch(() => { /* 取不到就不排在前面 */ })
  }, [])
  const found = useMemo(() => {
    if (!list) return []
    if (query.trim()) return searchLibrary(list, query).slice(0, 60)
    const first = new Set([...mine, ...recentScripts(), ...favorites()])
    return [...[...first].flatMap((id) => list.find((e) => e.id === id) ?? []), ...list.filter((e) => !first.has(e.id))].slice(0, 60)
  }, [list, mine, query])
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '14px 16px' }}>
      <PlainTextArea singleLine value={query} onChange={setQuery} maxLength={40} enterKeyHint="search" onEnter={blur} placeholder={t('搜剧本名、作者、角色')} style={box} />
      {found.map((e) => (
        <button key={e.id} onClick={() => onPick(e)} style={row}>
          <span style={{ flex: 1, minWidth: 0 }}><span style={{ ...rounded(16, 800), display: 'block', ...oneLine }}>{e.name}</span><span style={{ ...hint, display: 'block', ...oneLine }}>{e.author || t('无名作者')}</span></span>
          {mine.includes(e.id) ? <span style={{ ...rounded(12, 800), flexShrink: 0, padding: '3px 8px', borderRadius: 8, background: 'var(--panel2)', color: 'var(--muted)' }}>{t('我上传的')}</span> : null}
        </button>
      ))}
      {found.length ? null : <div style={{ ...hint, textAlign: 'center', padding: 30 }}>{error || (list ? t('没有找到') : t('正在读取…'))}</div>}
    </div>
  )
}

function GamePicker({ onPick }: { onPick: (g: MyGame) => void }) {
  const [list, setList] = useState<MyGame[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { myGames().then(setList).catch((e: Error) => setError(e.message)) }, [])
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '14px 16px' }}>
      {list?.slice(0, 100).map((g) => (
        <button key={`${g.id}${g.hosted}`} onClick={() => onPick(g)} style={row}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ ...rounded(16, 800), display: 'block', ...oneLine }}>{g.playName || t('无名剧本')}</span>
            <span style={{ ...hint, display: 'block', ...oneLine }}>{[listTimeText(g.at), t('{n} 人', { n: g.players }), g.play ? `${t('{n}号', { n: g.play.seat + 1 })} ${g.play.role}` : t('我说书')].join(' · ')}</span>
          </span>
          <span style={{ ...rounded(14, 800), flexShrink: 0, color: g.winner === 'good' ? 'var(--inkTownsfolk)' : 'var(--inkDemon)' }}>{g.winner === 'good' ? t('善良胜') : t('邪恶胜')}</span>
        </button>
      ))}
      {list?.length ? null : <div style={{ ...hint, textAlign: 'center', padding: 30 }}>{error || (list ? t('暂无战绩。登录后入座或带局，结束后将显示在此处。') : t('正在读取…'))}</div>}
    </div>
  )
}
