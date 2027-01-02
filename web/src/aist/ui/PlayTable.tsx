// AI 说书：玩家手机上的一局。只看 view（服务器算好、只有他能看的），操作走 send，联机和试玩局用同一份。
// 玩家、角色、私信、群聊、笔记就是联机玩家页的那几页，读 usePlayer 里的房间数据（room.ts 从 view 换过去）。
// 要他回答的、发给他的信息先占满中间；没有的时候按阶段显示讨论、提名、投票
import { PlayerMic } from '../../remote/lazyVoice'
import { useEffect, useState } from 'react'
import { Hand, Megaphone } from 'lucide-react'
import { isEnglish, t } from '../../i18n'
import { TimerBar } from '../../player/bars'
import { ChoosePanel } from '../../player/choose'
import { NightView, RoundTable, TownDay, TownNote, TrialView } from '../../player/DayView'
import { GroupPage } from '../../player/groups'
import { OffTableNote, RoleArrived, RoleHold } from '../../player/messages'
import { NotesPage, PlayersPage, ScriptPage, WhisperPage } from '../../player/pages'
import { PhaseBanner, PopCard } from '../../player/PhaseBanner'
import { autoClearNotes, autoLock, useNotesEpoch } from '../../player/roleLock'
import { SeatPage, SeatTab } from '../../player/SeatPage'
import { SeatDock, useSeatDock, type DockTab } from '../../player/SeatDock'
import { SETUP_PHASE, bigButton } from '../../player/styles'
import { usePlayer } from '../../net/player'
import { showAlert } from '../../ui/Alert'
import { rounded } from '../../ui/kit'
import { LAST_GAP, NOMS_GAP, VOTE_LEAD, VOTE_STEP, nightLeast, type Input, type Refused } from '../engine'
import { canNominateStoryteller, roleOf } from '../table'
import { noReply, sameRule, type RolePlan, type Script } from '../types'
import type { View } from '../view'
import { EndView, type AIEnd } from '../../player/EndView'
import { Rulings } from './Rulings'
import { Feed, today, type Line } from './Feed'
import { ActPage, ClaimRow, OfferRow, FiddleRow, LogPage, SayBox, fiddlerRule } from './pages'
import { atText, privateText, publicText, refusedText, seatText, type Names } from './words'

export interface TableProps {
  /** 哪一局：看过几条信息按局存在本机 */
  id: string
  view: View
  script: Script
  plans: readonly RolePlan[]
  names: Names
  me: number
  send: (i: Input) => Promise<Refused | null>
  /** 打字代替说话（试玩局）。typing 是有人正要说话，more 是让 AI 玩家接着说 */
  talk?: { lines: readonly Line[]; say: (text: string) => void; typing?: boolean; more?: () => void }
  /** 右上角的按钮：退出、重开 */
  corner?: React.ReactNode
  /** 名字下面多写的：房间号、连接状态 */
  line?: React.ReactNode
  /** 联机时有“我的” */
  onAccount?: () => void
  /** “我的”开着 */
  away?: boolean
  /** 有要他马上看的，外面盖着的页面（“我的”、规则）也收起来 */
  onMust?: () => void
  /** 计时下面的提示 */
  notice?: React.ReactNode
  /** 结算页另外要放的：自己的复盘按钮、最下面的按钮、是不是试玩 */
  end?: Omit<AIEnd, 'rulings'>
}
type Open = '' | 'players' | 'roles' | 'log' | 'whisper' | 'group' | 'notes' | 'act'

/** 看过几条，按局存在本机 */
function useSeen(key: string, id: string): [number, (n: number) => void] {
  const [n, set] = useState(() => { try { const [who, v] = (localStorage.getItem(key) ?? '').split(' '); return who === id ? Number(v) || 0 : 0 } catch { return 0 } })
  return [n, (v) => { set(v); try { localStorage.setItem(key, `${id} ${v}`) } catch { /* 存不了就算了 */ } }]
}
const center: React.CSSProperties = { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center' }
const bigNumber: React.CSSProperties = { ...rounded(44, 900), fontVariantNumeric: 'tabular-nums' }
const faint: React.CSSProperties = { ...rounded(15, 700), color: 'var(--muted)', lineHeight: 1.45, textWrap: 'balance' }

/** 倒计时、投票往下过：每 0.2 秒看一次表，按中转的时钟算 */
function useNow(every = 200) {
  const offset = usePlayer((s) => s.clockOffset)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), every)
    return () => window.clearInterval(timer)
  }, [every])
  return now + offset
}

export function PlayTable(p: TableProps) {
  const { id, view, script, plans, names, me } = p
  const [open, setOpenPage] = useState<Open>('')
  const [seen, setSeen] = useSeen('AistSeen', id)
  const [mailSeen, setMailSeen] = useSeen('AistMailSeen', id)
  const [toast, setToast] = useState('')
  // 写到一半被叫去选人，回来还在
  const [text, setText] = useState('')
  const over = view.phase === 'over'
  // 电脑版：这几页常驻在右边，点“记录”这些是换到那一页
  const dock = useSeatDock(over || me < 0 || (seen === 0 && !!view.card))
  const setOpen = (v: Open) => { if (dock.on && v && v !== 'act') dock.show(v); else setOpenPage(v) }
  const shown = (v: DockTab) => (dock.on ? dock.tab === v && !p.away : open === v)
  const role = view.card ? roleOf(script, view.card) : undefined
  // 没看过的：先是自己的角色，再是每一条信息
  const cards = view.mine.filter((e) => e.k !== 'mine')
  // 结束了直接到结算页，没看完的在记录里
  const card = view.phase === 'over' ? null : seen === 0 ? (role ? 'role' : null) : cards[seen - 1] ?? null
  const see = () => setSeen(seen + 1)
  // 今晚当场公布的（哈迪寂亚选了谁），看完卡片还留在夜晚页上
  const heard = view.phase === 'night' ? view.log.flatMap((e) => (e.k === 'say' && e.now ? [e.text] : [])) : []
  // 中途换了角色：和刚发角色一样长按才看
  const changed = card && card !== 'role' && card.k === 'became' && card.role ? roleOf(script, card.role) : undefined
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 2600); return () => window.clearTimeout(timer) }, [toast])
  const send = (i: Input) => { void p.send(i).then((r) => { if (r) setToast(refusedText(r)) }) }
  // 轮到自己了、来了信息、开始提名、有人被提名、要全体投票或表决：把打开的页面关掉，写到一半的都存着
  const must = view.phase === 'over' ? 'over' : card ? `card${seen}` : view.ask ? (view.ask.understood ? 'check' : 'ask') : view.last && !view.last.asked ? 'last' : view.noms && !view.noms.done.length ? 'noms' : view.speech ? `speech${view.speech.to}` : view.vote ? 'vote' : view.poll ? 'poll' : view.exile ? 'exile' : view.duel ? 'duel' : ''
  const { onMust } = p
  // 正在填发动能力的：提名、发言时也能用，跟自己无关的不关
  const spare = open === 'act' && !!(view.noms || (view.speech && view.speech.from !== me && view.speech.to !== me))
  useEffect(() => { if (must && !spare) { setOpen(''); onMust?.() } }, [must]) // eslint-disable-line react-hooks/exhaustive-deps
  const replies = view.mail.filter((m) => m.from === 'st').length
  // 说书人回私信时没开着私信页：弹一下，按钮上留一个点
  const [told, setTold] = useState(replies)
  if (told !== replies) { setTold(replies); if (!shown('whisper')) setToast(t('说书人回复了你的私信')) }
  useEffect(() => { if (shown('whisper') && mailSeen < replies) setMailSeen(replies) }) // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = replies > mailSeen
  // 每局自动锁一次身份、清掉上一局的笔记，和联机一样
  const room = usePlayer((s) => s.room)
  useEffect(() => { if (room) { autoLock(room, SETUP_PHASE); autoClearNotes(room, SETUP_PHASE) } }, [room])
  const notesEpoch = useNotesEpoch((s) => s.epoch)

  // 正在看信息、回答、投票时只留中间的，私信放到上面，和联机一样
  const busy = over || !!card || !!view.ask || !!view.vote
  const calm = !busy && !view.noms && !view.speech && !view.poll && !view.exile && !view.duel
  const close = () => setOpen('')
  // 打字聊天时地方留给聊天，没有小镇
  const town = !over && !card && !view.ask && !(p.talk && view.phase === 'day')
  const seatPage = (v: DockTab, onClose?: () => void) => (
    v === 'players' ? <PlayersPage onClose={onClose} />
      : v === 'roles' ? <ScriptPage notes={Object.fromEntries(plans.flatMap((x) => (x.note && x.note !== roleOf(script, x.role)?.ability ? [[x.role, x.note]] : [])))} tags={rulingTags(view.excluded, view.fabled)} onClose={onClose} />
      : v === 'log' ? <LogPage view={view} names={names} me={me} onClose={onClose} />
      : v === 'group' ? <GroupPage direct onClose={onClose} />
      : v === 'notes' ? <NotesPage key={notesEpoch} onClose={onClose} />
      : <WhisperPage onClose={onClose} top={<>
        <div style={{ ...rounded(13, 600), color: 'var(--muted)', lineHeight: 1.45, flexShrink: 0 }}>{t('可以询问规则、发动能力，或指出判定错误。核实有误时，说书人会公开更正。')}</div>
        {over ? null : <><ClaimRow view={view} script={script} me={me} send={send} /><FiddleRow view={view} me={me} send={send} /></>}
      </>} under={(mid) => <OfferRow view={view} id={mid} me={me} send={send} />} />
  )
  return (
    <SeatPage
      dock={dock.on ? <SeatDock tabs={['whisper', 'group', 'notes', 'players', 'roles', 'log']} tab={dock.tab} onTab={dock.show} fresh={fresh}>{p.away ? null : seatPage(dock.tab)}</SeatDock> : null}
      town={town} seat={me} name={me < 0 ? script.name : names[me]} corner={p.corner}
      line={p.line ?? atText(`${view.phase === 'night' ? 'N' : 'D'}${view.n}`)}
      tabs={<>
        {dock.on ? null : <>
          <SeatTab icon="person.2" label={t('玩家')} onClick={() => setOpen('players')} />
          <SeatTab icon="doc.on.doc" label={t('角色')} onClick={() => setOpen('roles')} />
          <SeatTab icon="list.bullet.clipboard" label={t('记录')} onClick={() => setOpen('log')} />
        </>}
        {p.onAccount ? <SeatTab icon="person.crop.circle" label={t('我的')} onClick={p.onAccount} /> : null}
      </>}
      // 选人、看信息、投票时也能翻，盖在上面，关掉接着选；还没看自己的角色时没有
      quick={me < 0 || over || card === 'role' ? null : busy ? 'top' : 'bottom'} fresh={fresh} onOpen={setOpen}
      role={calm && role ? <RoleHold role={role} lockable side={<PlayerMic />} /> : null}
      layers={<>
      {open && open !== 'act' && !dock.on ? seatPage(open, close) : null}
      {open === 'act' ? <ActPage view={view} script={script} names={names} me={me} onClose={close} plans={plans} send={send} /> : null}
      {/* 还没看自己的角色时不盖上来 */}
      {over ? null : <OpeningCard id={id} view={view} script={script} />}
      {over || seen === 0 ? null : <><PhaseBanner /><NomsBanner view={view} /></>}
      {toast ? <div style={{ position: 'fixed', left: 20, right: 20, bottom: 'max(90px, calc(env(safe-area-inset-bottom) + 80px))', zIndex: 60, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><span style={{ ...rounded(15, 800), padding: '10px 16px', borderRadius: 14, background: 'var(--ink)', color: 'var(--paper)', textAlign: 'center' }}>{toast}</span></div> : null}
      </>}
    >
      {over ? null : <TimerBar plain mic={!calm || !role} />}
      {p.notice}
      {over ? <EndView ai={{ ...p.end, rulings: { label: t('判定'), view: <Rulings list={view.reveal?.rulings ?? []} /> } }} />
        : card === 'role' && role ? <RoleArrived role={role} onDone={see} />
        : changed && card && card !== 'role' ? <RoleArrived key={seen} role={changed} renewed extra={privateText(card).text.split('\n').slice(1).join('\n')} onDone={see} />
        : card && card !== 'role' ? <Told e={card} onDone={see} />
        : view.ask ? <AskPanel key={`${view.phase}${view.n}${view.mine.length}`} view={view} script={script} names={names} me={me} send={send} />
        : view.last ? <LastCall view={view} me={me} send={send} />
        : view.phase === 'night' ? <NightView {...(view.joining ? { title: t('等待加入'), sub: t('你将以旅行者身份加入，说书人会在白天给你角色和阵营。') } : { title: heard.length ? heard.map((x, i) => <div key={i} style={{ fontSize: 20, textWrap: 'balance' }}>{x}</div>) : undefined, sub: t('今晚至少持续 {n} 分钟。', { n: nightLeast(view.seats.filter((s) => !s.traveler).length, view.n) / 60_000 }) })} />
        : view.joining ? <><TownNote title={t('等待加入')} sub={t('你将以旅行者身份加入，说书人会在白天给你角色和阵营。')} /><TownDay hung={false} roles={travelers(view)} /></>
        : <Daytime {...p} send={send} text={text} setText={setText} onAct={() => setOpen('act')} onLog={() => setOpen('log')} />}
    </SeatPage>
  )
}

/** 角色页里写在名字后面的：做不到的角色不在本局，传奇、奇遇角色在不在场 */
export const rulingTags = (excluded: readonly string[] = [], fabled: View['fabled'] = []): Record<string, string> => ({
  ...Object.fromEntries(excluded.map((x) => [x, t('不在本局')])), ...Object.fromEntries(fabled.map((f) => [f.name, f.on ? t('在场') : t('不在场')])),
})

/** 看自己的角色之前先公布：传奇、奇遇角色在不在场，哪些角色不会出现。每局看一次，点了才关 */
function OpeningCard({ id, view, script }: Pick<TableProps, 'id' | 'view' | 'script'>) {
  const [seen, setSeen] = useSeen('AistOpeningSeen', id)
  const fabled = view.fabled ?? [], off = fabled.filter((f) => !f.on)
  if (seen || (!fabled.length && !view.excluded?.length)) return null
  const head: React.CSSProperties = { ...rounded(13, 800), color: 'var(--muted)' }, box: React.CSSProperties = { alignSelf: 'stretch', display: 'flex', flexDirection: 'column', gap: 4 }
  return (
    <PopCard icon={Megaphone} title={t('开局公布')} at={script.name} onClose={() => setSeen(1)}>
      {fabled.some((f) => f.on) ? <div style={{ ...box, gap: 10 }}>
        <div style={head}>{t('传奇、奇遇角色：在场')}</div>
        {fabled.filter((f) => f.on).map((f) => (
          <div key={`${f.name}${f.no ?? 0}`} style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <span style={rounded(17, 900)}>{f.name}</span>
            <span style={{ ...rounded(14, 600), lineHeight: 1.45 }}>{(script.rules.find((_, i) => sameRule(script.rules, i, f)) ?? script.rules.find((r) => r.name === f.name))?.text}</span>
            {f.say ? <span style={{ ...rounded(14, 800), lineHeight: 1.45 }}>{f.say}</span> : null}
          </div>
        ))}
      </div> : null}
      {off.length ? <div style={box}><div style={head}>{t('传奇、奇遇角色：不在场')}</div><div style={{ ...rounded(16, 800), lineHeight: 1.4 }}>{[...new Set(off.map((f) => f.name))].join(t('、'))}</div></div> : null}
      {view.excluded?.length ? <div style={box}><div style={head}>{t('AI 说书暂不支持，本局不会出现')}</div><div style={{ ...rounded(16, 800), lineHeight: 1.4 }}>{view.excluded.join(t('、'))}</div></div> : null}
    </PopCard>
  )
}

/** 每天开始提名时弹一次，看几秒自己收起。刷新页面时已经在提名的不弹 */
function NomsBanner({ view }: Pick<TableProps, 'view'>) {
  const [day, setDay] = useState(view.noms ? view.n : 0)
  const [open, setOpen] = useState(false)
  if (view.noms && day !== view.n) { setDay(view.n); setOpen(true) }
  const on = open && !!view.noms
  useEffect(() => { if (!on) return; const timer = window.setTimeout(() => setOpen(false), 5000); return () => window.clearTimeout(timer) }, [on])
  return on ? (
    <PopCard icon={Hand} title={t('开始提名##阶段')} at={atText(`D${view.n}`)} onClose={() => setOpen(false)}>
      <div style={{ ...rounded(18, 800), textAlign: 'center', lineHeight: 1.35 }}>{t('{n} 秒内无人提名则结束', { n: NOMS_GAP / 1000 })}</div>
    </PopCard>
  ) : null
}

/** 说书人给的一条信息，占满中间 */
function Told({ e, onDone }: { e: View['mine'][number]; onDone: () => void }) {
  const { title, text } = privateText(e)
  return (
    <>
      <div style={{ ...rounded(16, 800), color: 'var(--muted)', textAlign: 'center' }}>{title}</div>
      <div className="scroll-hidden" style={{ ...center, overflowY: 'auto' }}>
        {/* 整本魔典、一长段话：字小一点、靠左，从头开始看 */}
        <div style={text.length > 90 || text.split('\n').length > 5
          ? { ...rounded(17, 700), lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', textAlign: 'left', alignSelf: 'stretch', margin: 'auto 0' }
          : { ...rounded(text.length > 40 ? 24 : text.length > 14 ? 32 : 46, 900), lineHeight: 1.35, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', ...(e.k === 'heard' ? { wordBreak: 'keep-all', textWrap: 'balance' } : {}) }}>{text}</div>
      </div>
      {e.k === 'heard' ? null : <OffTableNote />}
      <button style={bigButton()} onClick={onDone}>{t('知道了')}</button>
    </>
  )
}

/** 要他回答的：选人、选角色、写一段话、几个选项里挑一个；写的话 AI 复述一遍，由他确认 */
function AskPanel({ view, script, names, me, send }: Pick<TableProps, 'view' | 'script' | 'names' | 'me'> & { send: (i: Input) => void }) {
  const a = view.ask!, now = useNow()
  const role = roleOf(script, a.role)
  const reply = (r: Partial<typeof noReply>) => send({ t: 'reply', seat: me, reply: { ...noReply, ...r } })
  const line = a.ask.line || role?.ability || ''
  if (a.understood) {
    return (
      <>
        <div style={center}>
          <div style={faint}>{t('说书人的理解')}</div>
          <div style={{ ...rounded(24, 900), lineHeight: 1.4 }}>{a.understood}</div>
        </div>
        <button style={bigButton()} onClick={() => send({ t: 'confirm', seat: me, ok: true })}>{t('确认')}</button>
        <button style={bigButton(false)} onClick={() => send({ t: 'confirm', seat: me, ok: false })}>{t('重新填写')}</button>
      </>
    )
  }
  if (a.ask.options && !a.votes) {
    return (
      <>
        <div style={center}>
          <div style={rounded(26, 900)}>{a.role}</div>
          <div style={{ ...rounded(17, 700), lineHeight: 1.45 }}>{line}</div>
        </div>
        {a.ask.options.map((x) => <button key={x} style={bigButton(false)} onClick={() => reply({ option: x })}>{x}</button>)}
        {a.ask.canSkip ? <button style={bigButton(false)} onClick={() => reply({ skipped: true })}>{t('这次不发动')}</button> : null}
      </>
    )
  }
  const last = a.ask.notLast ? view.mine.findLast((e) => e.k === 'mine' && e.role === a.role) : undefined
  return (
    <ChoosePanel
      m={{ ...a.ask, id: `${view.phase}${view.n}${a.role}`, text: line === a.role ? line : `${a.role}${t('：')}${line}`, notSeats: last?.k === 'mine' ? last.reply.seats : undefined }}
      characters={script.characters.filter((c) => !view.excluded?.includes(c.name))} seats={view.seats.length} seatNames={[...names]} alive={view.seats.map((s) => s.alive)} mySeat={me} noteNeeded={a.ask.withNote} votes={a.votes} until={a.until ? Math.max(0, Math.ceil((a.until - now) / 1000)) : undefined}
      onSend={(x) => reply({ seats: x.picks, roles: x.roles, ...(a.ask.options ? { option: x.note } : { text: x.note }), skipped: x.skip })}
    />
  )
}

/** 天亮前十秒：每个人看到的都一样，觉得自己该被叫醒却没有的点一下，由说书人核对 */
function LastCall({ view, me, send }: Pick<TableProps, 'view' | 'me'> & { send: (i: Input) => void }) {
  const now = useNow()
  const { since, asked } = view.last!
  const left = Math.max(0, Math.ceil((since + LAST_GAP - now) / 1000))
  return (
    <>
      <NightView title={<span style={{ fontVariantNumeric: 'tabular-nums' }}>{t('即将天亮')} {left}</span>} sub={t('今晚应被唤醒但未被唤醒的玩家，请询问说书人。')} />
      {view.seats[me] ? <button style={bigButton(true, asked || !left)} disabled={asked || !left} onClick={() => send({ t: 'missed', seat: me })}>{asked ? t('已询问') : t('询问说书人')}</button> : null}
    </>
  )
}

type PartProps = Pick<TableProps, 'view' | 'script' | 'names' | 'me'> & { send: (i: Input) => void; /** “发动能力”的按钮，提名、发言时也放着；这个剧本白天没有能用的就没有 */ act?: React.ReactNode }

/** 处决台上的人的座位；票数保密时不知道有没有人，不画台子 */
const onBlock = (view: View): number | null | undefined => (view.block === 'secret' ? undefined : view.block?.seat ?? null)

/** 提名：点座位选人，没人提名就倒数到结束 */
function Nominate(p: PartProps) {
  const { view, script, names, me, send, act } = p
  const now = useNow()
  const [picked, setPicked] = useState<number | null>(null)
  const noms = view.noms!, { block } = view
  const mine = view.seats[me]
  const left = Math.max(0, Math.ceil((noms.since + NOMS_GAP - now) / 1000))
  const may = view.rights?.noms ?? 0
  const why = !mine ? t('旁观') : !may ? t('死亡玩家不能提名') : noms.done.filter((x) => x.from === me).length >= may ? t('今天已提名过') : ''
  // 旅行者只能流放，不能提名；流放谁都能发起
  const guest = (i: number) => !!mine && !!view.exiles?.includes(i), out = picked !== null && guest(picked)
  const named = (i: number) => !!view.seats[i].traveler || noms.done.some((x) => x.to === i)
  return (
    <>
      <RoundTable roles={travelers(view)} block={onBlock(view)} votes={block && block !== 'secret' ? block.votes : undefined} picked={picked} off={(i) => !guest(i) && (named(i) || (!!why && !!view.exiles?.some(guest)))} onPick={why && !view.exiles?.some(guest) ? undefined : (i) => setPicked(picked === i ? null : i)}>
        <span style={faint}>{t('无人提名则结束')}</span>
        <span style={{ ...bigNumber, fontSize: 32, lineHeight: 1.05 }}>{left}</span>
        {block === 'secret' ? <span style={faint}>{t('票数保密')}</span> : null}
      </RoundTable>
      {canNominateStoryteller(script) && !why ? <button style={bigButton(false)} onClick={() => send({ t: 'nominate', from: me, to: -1 })}>{t('提名说书人')}</button> : null}
      {out ? <button style={bigButton()} onClick={() => askExile(picked, p)}>{t('流放 {who}', { who: seatText(names, picked) })}</button> : (
        <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>{act}<button style={{ ...bigButton(true, !!why || picked === null), flex: 1.6, minWidth: 0 }} disabled={!!why || picked === null} onClick={() => { if (picked !== null) send({ t: 'nominate', from: me, to: picked }) }}>
          {why || (picked === null ? t('点座位选择提名对象') : t('提名 {who}', { who: seatText(names, picked) }))}
        </button></div>
      )}
    </>
  )
}

/** 投票：从被提名的下一位开始往下过，指着谁时他还能举手、放下，指针离开才锁定 */
function Voting({ view, names, me, send }: PartProps) {
  const now = useNow()
  const [tight, setTight] = useState(false)
  const vote = view.vote!
  const mine = view.seats[me]
  const step = Math.floor((now - vote.start) / VOTE_STEP)
  const place = (i: number) => vote.order.indexOf(i)
  const passed = (i: number) => place(i) < Math.max(vote.locked, step)
  const count = vote.hands.filter(passed).length
  const late = passed(me)
  const mineUp = vote.hands.filter((i) => i === me).length, up = mineUp > 0
  const may = view.rights?.votes ?? 0
  const no = !mine ? t('旁观') : !may ? (mine.alive ? t('不能投票') : t('死人票已使用')) : late ? (up ? t('已投票') : t('未投票')) : ''
  const lead = Math.min(VOTE_LEAD / 1000, Math.ceil((vote.start - now) / 1000)), mineIn = Math.ceil((vote.start + place(me) * VOTE_STEP - now) / 1000), mineLeft = Math.max(1, mineIn + VOTE_STEP / 1000)
  const notes = [...(vote.secret ? [t('闭眼投票')] : []), ...(no ? [] : [mineIn > 0 ? t('{n} 秒后轮到你', { n: mineIn }) : t('轮到你，{n} 秒后锁定', { n: mineLeft }), ...(may && !view.rights?.free ? [t('投票将使用死人票')] : [])])]
  // 矮屏上圆盘下半截会被自己的小人挡住，差几票、几秒后计票写到上面那行
  const need = lead > 0 ? (tight ? t('{n} 秒后计票', { n: lead }) : t('秒后计票')) : vote.secret ? '' : count >= vote.goal ? t('票数够了##圆盘') : t('还差 {n} 票##圆盘', { n: vote.goal - count })
  const small: React.CSSProperties = { ...rounded(12.5, 800), color: 'var(--muted)', whiteSpace: 'nowrap' }
  return (
    <>
      <div style={{ ...rounded(20, 900), alignSelf: 'center', textAlign: 'center', flexShrink: 0, padding: '3px 16px', borderRadius: 14, background: 'color-mix(in srgb, var(--mainbg) 88%, transparent)' }}>{t('处决 {who}？', { who: seatText(names, vote.to) })}{tight && need ? <span style={{ ...small, fontSize: 15, marginLeft: 8 }}>{need}</span> : null}</div>
      <RoundTable roles={travelers(view)} to={vote.to} onSeated={setTight} vote={{ hands: vote.hands, counted: passed, order: vote.order, step: Math.max(-1, step), to: vote.to, secret: vote.secret }}>
        <span style={{ ...rounded(lead <= 0 && vote.secret ? 22 : 32, 900), fontVariantNumeric: 'tabular-nums', lineHeight: 1, marginBottom: tight ? 16 : 0 }}>{lead > 0 ? lead : vote.secret ? t('保密') : count}</span>
        {need && !tight ? <span style={small}>{need}</span> : null}
      </RoundTable>
      {/* 没有字也占着一行：不然圆桌会跳一下 */}
      <div style={{ ...faint, textAlign: 'center', fontVariantNumeric: 'tabular-nums', minHeight: 22, flexShrink: 0 }}>{notes.join(isEnglish ? '. ' : '，')}</div>
      {may > 1 && !no ? (
        <div style={{ display: 'flex', gap: 8 }}>
          {Array.from({ length: may }, (_, k) => k + 1).map((n) => (
            <button key={n} style={{ ...bigButton(mineUp === n), flex: 1 }} aria-pressed={mineUp === n} onClick={() => send({ t: 'hand', seat: me, up: mineUp !== n, votes: n })}>{t('投 {n} 票', { n })}</button>
          ))}
        </div>
      ) : <button style={bigButton(!up, !!no)} disabled={!!no} onClick={() => send({ t: 'hand', seat: me, up: !up })}>{no || (up ? t('放下手') : t('举手投票'))}</button>}
    </>
  )
}

/** 小提琴手：两个人里选谁获胜，选了还能改，所有人选完就结束 */
function Duel({ view, names, me, send }: PartProps) {
  const { seats, mine, done } = view.duel!
  return (
    <>
      <TrialView from={seats[0]} to={seats[1]} even title={t('小提琴手对决')} sub={<>{t('选择获胜的玩家，他的阵营赢得游戏，平票时邪恶阵营获胜。')}<br />{t('已选择 {a}/{b}，不限时', { a: done, b: view.seats.length })}</>} />
      {view.seats[me] ? <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
        {seats.map((s) => <button key={s} aria-pressed={mine === s} style={{ ...bigButton(mine === s), flex: 1, minWidth: 0 }} onClick={() => send({ t: 'back', seat: me, to: s })}>{seatText(names, s)}</button>)}
      </div> : null}
    </>
  )
}

/** 要不要启用小提琴手：过半同意就启用，不限时，表决完以前能改 */
function Poll({ view, me, send }: PartProps) {
  const { yes, no, need, mine } = view.poll!
  return (
    <>
      <TownDay hung={false} roles={travelers(view)} />
      <div style={{ borderRadius: 14, background: 'color-mix(in srgb, var(--mainbg) 88%, transparent)', flexShrink: 0, padding: '10px 14px', textAlign: 'center' }}>
        <div style={rounded(20, 900)}>{t('是否启用小提琴手？')}</div>
        <div style={{ ...rounded(14, 700), lineHeight: 1.45 }}>{fiddlerRule()}</div>
        <div style={{ ...rounded(14, 800), marginTop: 2 }}>{t('过半同意即启用，不限时。')}<br />{t('同意 {a}/{b}，不同意 {c}', { a: yes, b: need, c: no })}</div>
      </div>
      {view.seats[me] ? <YesNo mine={mine} me={me} send={send} /> : null}
    </>
  )
}

/** 流放旅行者：谁都能发起，死了的也行，不算提名 */
const askExile = (to: number, { names, me, send }: PartProps) => showAlert({
  title: t('流放 {who}？', { who: seatText(names, to) }), message: t('由全体玩家表决，半数同意即流放，每天对同一旅行者限一次。'),
  buttons: [{ label: t('取消'), role: 'cancel' }, { label: t('发起流放'), action: () => send({ t: 'exile', seat: me, to }) }],
})

/** 流放表决：所有人都能投，不用死人票 */
function Exile({ view, names, me, send }: PartProps) {
  const { from, to, yes, no, need, mine } = view.exile!
  return (
    <>
      <TrialView from={from} to={to} title={t('{a} 提议流放 {b}', { a: seatText(names, from), b: seatText(names, to) })} sub={<>{t('同意 {a}/{b}，不同意 {c}', { a: yes, b: need, c: no })}<br />{t('死亡玩家也可表决，不消耗死人票')}</>} />
      {view.seats[me] ? <YesNo mine={mine} me={me} send={send} /> : null}
    </>
  )
}

/** 写在天上的一块：垫一层底，压着房子也看得清 */
function SkyBox({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  const style: React.CSSProperties = { borderRadius: 14, background: 'color-mix(in srgb, var(--mainbg) 88%, transparent)', width: '100%', flex: '0 1 auto', minHeight: 0, boxSizing: 'border-box', padding: '6px 12px', display: 'flex', gap: 12, overflow: 'hidden', pointerEvents: 'auto', color: 'var(--ink)', textAlign: 'left' }
  // 不用 button：有的浏览器在按钮里滑不动
  return onClick ? <div role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => { if (e.key === 'Enter') onClick() }} style={{ ...style, cursor: 'pointer' }}>{children}</div> : <div style={style}>{children}</div>
}
/** 旅行者的角色，按座位 */
const travelers = (view: View) => view.seats.map((s) => s.traveler)

const YesNo = ({ mine, me, send }: { mine?: boolean; me: number; send: (i: Input) => void }) => (
  <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
    {[false, true].map((ok) => <button key={String(ok)} aria-pressed={mine === ok} style={{ ...bigButton(mine === ok), flex: 1 }} onClick={() => send({ t: 'poll', seat: me, ok })}>{ok ? t('同意') : t('不同意')}</button>)}
  </div>
)

function Daytime({ view, script, plans, names, me, send, talk, text, setText, onAct, onLog }: PartProps & Pick<TableProps, 'talk' | 'plans'> & { text: string; setText: (v: string) => void; onAct: () => void; onLog: () => void }) {
  const { talk: ready, speech } = view
  const say = () => { if (text.trim()) { talk?.say(text.trim()); setText('') } }
  const typing = talk?.typing ? <span style={{ ...rounded(13, 700), color: 'var(--muted)' }}>{t('有人正在发言…')}</span> : null
  const box = talk ? <SayBox value={text} onChange={setText} onSend={say} placeholder={t('输入要说的话')} /> : null
  const act = view.seats[me] && plans.some((x) => x.day !== 'no') ? <button style={{ ...bigButton(false), flex: 1, minWidth: 0, ...rounded(16, 900) }} onClick={onAct}>{t('发动能力')}</button> : null
  if (view.noms) return <Nominate key={view.noms.done.length} act={act} view={view} script={script} names={names} me={me} send={send} />
  if (view.poll) return <Poll view={view} script={script} names={names} me={me} send={send} />
  if (view.exile) return <Exile view={view} script={script} names={names} me={me} send={send} />
  if (view.duel) return <Duel view={view} script={script} names={names} me={me} send={send} />
  if (view.vote) return <Voting view={view} script={script} names={names} me={me} send={send} />
  if (speech) {
    const turn = speech.spoken.includes(speech.from) ? speech.to : speech.from
    return (
      <>
        <TrialView block={onBlock(view)} from={speech.from} to={speech.to} on={turn} title={speech.from === speech.to ? t('{a} 提名自己', { a: seatText(names, speech.from) }) : t('{a} 提名 {b}', { a: seatText(names, speech.from), b: seatText(names, speech.to) })} sub={turn === me ? t('轮到你发言，说完后开始下一步') : t('{who} 发言中', { who: seatText(names, turn) })} />
        {talk ? <Feed log={today(view.log)} lines={talk.lines} names={names} me={me} foot={typing} /> : null}
        {turn === me ? box : null}
        {turn === me || act ? <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>{act}{turn === me ? <button style={{ ...bigButton(), flex: 1.6, minWidth: 0 }} onClick={() => { say(); send({ t: 'spoken', seat: me }) }}>{t('发言完毕')}</button> : null}</div> : null}
      </>
    )
  }
  const on = !!ready?.ready.includes(me), news = today(view.log).filter((e) => e.k !== 'phase' && publicText(e, names)?.text)
  return (
    <>
      {/* 打字聊天时地方留给聊天，谁死了看“玩家” */}
      {talk ? <Feed log={today(view.log)} lines={talk.lines} names={names} me={me} foot={typing ?? (ready && talk.more ? <button onClick={talk.more} style={{ ...rounded(13, 800), color: 'var(--muted)', alignSelf: 'center', padding: '6px 14px', borderRadius: 999, background: 'var(--panel2)' }}>{t('继续讨论')}</button> : null)} />
        : <TownDay hung={false} block={onBlock(view) ?? undefined} roles={travelers(view)} extra={(i) => (view.seats[me] && view.exiles?.includes(i) ? <button onClick={() => askExile(i, { view, script, names, me, send })} style={{ ...rounded(14, 800), flexShrink: 0, height: 42, padding: '0 14px', borderRadius: 12, background: 'var(--ink)', color: 'var(--paper)', whiteSpace: 'nowrap' }}>{t('流放 {who}', { who: seatText(names, i) })}</button> : null)} sky={news.length ? (
        // 今天公开的事写在天上，点开看全部
        <SkyBox onClick={onLog}><Feed brief log={news} names={names} me={me} /></SkyBox>
      ) : undefined} />}
      {ready && box}
      {ready ? (
        <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
          <button style={{ ...bigButton(false), flex: 1, ...rounded(16, 900) }} onClick={onAct}>{t('发动能力')}</button>
          <button style={{ ...bigButton(!on), flex: 1.6, ...rounded(16, 900) }} onClick={() => send({ t: 'ready', seat: me, on: !on })}>{on ? t('已同意 {a}/{b}', { a: ready.ready.length, b: ready.need }) : t('同意开始提名 {a}/{b}', { a: ready.ready.length, b: ready.need })}</button>
        </div>
      ) : <div style={{ ...faint, textAlign: 'center', padding: '10px 0' }}>{t('说书人正在处理…')}</div>}
    </>
  )
}
