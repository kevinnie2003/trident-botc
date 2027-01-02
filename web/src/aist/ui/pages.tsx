// 对局里点开的几页：记录、对外自称的角色、发动能力。玩家、角色、笔记、私信、群聊用联机玩家页的（player/）
import { useState } from 'react'
import { t } from '../../i18n'
import { CloseButton } from '../../ui/ActionSheet'
import { bigButton, field, page } from '../../player/styles'
import { CHOOSE_TEAMS } from '../../net/choose'
import { togglePick } from '../../player/choose'
import { useBackLayer } from '../../ui/backLayer'
import { rounded } from '../../ui/kit'
import { PlainTextArea } from '../../ui/PlainTextArea'
import { SFIcon } from '../../ui/SFIcon'
import { roleOf } from '../table'
import type { Input } from '../engine'
import type { RolePlan, Script } from '../types'
import type { View } from '../view'
import { Feed } from './Feed'
import { seatText, type Names } from './words'

type Of = { view: View; script: Script; names: Names; me: number; onClose: () => void }
const note: React.CSSProperties = { ...rounded(13, 600), color: 'var(--muted)', lineHeight: 1.45 }
const head: React.CSSProperties = { ...rounded(15, 900), marginTop: 4 }
const chip = (on: boolean): React.CSSProperties => ({ ...rounded(14, 800), padding: '7px 12px', borderRadius: 12, background: on ? 'var(--ink)' : 'var(--panel2)', color: on ? 'var(--paper)' : 'var(--ink)' })

export function Page({ title, onClose, children, scroll = true }: { title: string; /** 不给就是常驻在电脑版右边的 */ onClose?: () => void; children: React.ReactNode; scroll?: boolean }) {
  useBackLayer(!!onClose, () => onClose?.())
  return (
    <div style={{ ...page, zIndex: 41, gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <div style={{ ...rounded(22, 900), flex: 1 }}>{title}</div>
        {onClose ? <CloseButton onClick={onClose} /> : null}
      </div>
      <div className="scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: scroll ? 'auto' : 'hidden', display: 'flex', flexDirection: 'column', gap: 10 }}>{children}</div>
    </div>
  )
}

/** 私信说书人上面的一行：对外自称的角色，点开挑 */
export function ClaimRow({ view, script, me, send }: Pick<Of, 'view' | 'script' | 'me'> & { send: (i: Input) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 14px', borderRadius: 14, background: 'var(--panel2)', flexShrink: 0, ...rounded(15, 800) }}>
        <span style={{ flex: 1, textAlign: 'left' }}>{t('对外自称的角色')}</span>
        <span style={{ color: view.claim ? undefined : 'var(--muted)' }}>{view.claim ?? t('未填写')}</span>
        <SFIcon name="chevron.right" size={13} weight="bold" />
      </button>
      {open ? (
        <Page title={t('对外自称的角色')} onClose={() => setOpen(false)}>
          <div style={note}>{t('仅说书人可见。筑梦师等信息涉及你时，会参考此处填写的角色。')}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {script.characters.filter((c) => c.team === 'townsfolk' || c.team === 'outsider').map((c) => (
              <button key={c.name} style={chip(view.claim === c.name)} onClick={() => send({ t: 'claim', seat: me, role: view.claim === c.name ? '' : c.name })}>{c.name}</button>
            ))}
          </div>
        </Page>
      ) : null}
    </>
  )
}

/** 小提琴手的规则，申请和表决时都写 */
export const fiddlerRule = () => t('恶魔秘密选择一名对立阵营的玩家，由全体玩家决定两人中谁的阵营获胜。平票时邪恶阵营获胜。')

/** 说书人要替他做的事：会当众宣布的、用掉就没有的，在那条私信下面点确认才做 */
export function OfferRow({ view, id, me, send }: Pick<Of, 'view' | 'me'> & { /** 私信页里这一条的编号，见 room.ts */ id: string; send: (i: Input) => void }) {
  const mail = view.mail.find((m, i) => m.offer && (m.id ?? `m${i}`) === id), offer = mail?.offer
  if (!mail || !offer) return null
  const now = `${view.phase === 'night' ? 'N' : 'D'}${view.n}`
  const ended = offer.done === 'yes' ? t('已确认') : offer.done === 'no' ? t('已取消') : view.phase === 'over' || mail.at !== now ? t('已过期') : ''
  if (ended) return <span style={{ ...rounded(12, 700), color: 'var(--muted)' }}>{ended}</span>
  const button = (ok: boolean, label: string) => (
    <button onClick={() => send({ t: 'deal', seat: me, id: offer.id, ok })} style={{ ...rounded(15, 900), minHeight: 40, padding: '0 18px', borderRadius: 999, background: ok ? 'var(--ink)' : 'var(--panel2)', color: ok ? 'var(--paper)' : 'var(--ink)' }}>{label}</button>
  )
  return <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>{button(true, t('确认'))}{button(false, t('取消'))}</div>
}

/** 申请小提琴手，在给说书人的私信里 */
export function FiddleRow({ view, me, send }: Pick<Of, 'view' | 'me'> & { send: (i: Input) => void }) {
  const [open, setOpen] = useState(false)
  if (!view.fiddle) return null
  const state = view.fiddle === 'wait' ? t('等待表决') : view.fiddle === 'asked' ? t('今天已申请过') : ''
  return (
    <>
      <button onClick={() => setOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 14px', borderRadius: 14, background: 'var(--panel2)', flexShrink: 0, ...rounded(15, 800) }}>
        <span style={{ flex: 1, textAlign: 'left' }}>{t('申请小提琴手')}</span>
        <span style={{ color: 'var(--muted)' }}>{state}</span>
        <SFIcon name="chevron.right" size={13} weight="bold" />
      </button>
      {open ? (
        <Page title={t('小提琴手')} onClose={() => setOpen(false)}>
          <div style={{ ...rounded(16, 700), lineHeight: 1.5 }}>{fiddlerRule()}</div>
          <div style={note}>{t('申请后由全体玩家表决，过半同意即启用，不公布申请人。每人每天可申请一次。')}</div>
          <div style={{ flex: 1 }} />
          <button style={bigButton(true, !!state)} disabled={!!state} onClick={() => { send({ t: 'fiddle', seat: me }); setOpen(false) }}>{state || t('申请小提琴手')}</button>
        </Page>
      ) : null}
    </>
  )
}

export function LogPage({ view, names, me, onClose }: Pick<Of, 'view' | 'names' | 'me'> & { onClose?: () => void }) {
  return <Page title={t('记录')} onClose={onClose} scroll={false}><Feed log={view.log} names={names} me={me} /></Page>
}

export function SayBox({ value, onChange, onSend, placeholder }: { value: string; onChange: (v: string) => void; onSend: () => void; placeholder: string }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexShrink: 0 }}>
      <PlainTextArea value={value} onChange={onChange} maxLength={300} placeholder={placeholder} enterKeyHint="send" onEnter={onSend} style={{ ...field, flex: 1, minHeight: 46, maxHeight: 110, lineHeight: 1.4 }} />
      <button disabled={!value.trim()} onClick={onSend} style={{ ...rounded(16, 900), padding: '0 16px', height: 46, borderRadius: 14, background: 'var(--ink)', color: 'var(--paper)', opacity: value.trim() ? 1 : 0.35, flexShrink: 0 }}>{t('发送')}</button>
    </div>
  )
}

/** 白天公开发动能力、私下问说书人。别的角色也能用（装成那个角色）。要填什么按处理方式里写的来 */
export function ActPage({ view, script, plans, names, me, onClose, send }: Of & { plans: readonly RolePlan[]; send: (i: Input) => void }) {
  const can = plans.filter((p) => p.day !== 'no')
  const [role, setRole] = useState(can.find((p) => p.role === view.card)?.role ?? '')
  const [seats, setSeats] = useState<number[]>([])
  const [roles, setRoles] = useState<string[]>([])
  const [option, setOption] = useState('')
  const [text, setText] = useState('')
  const plan = can.find((p) => p.role === role), ask = plan?.dayAsk
  const change = (next: string) => { setRole(next); setSeats([]); setRoles([]); setOption('') }
  const off = (i: number) => !!(ask?.notSelf && i === me) || !!(ask?.aliveOnly && !view.seats[i].alive) || !!(ask?.deadOnly && view.seats[i].alive)
  const enough = (have: number, want = 0) => !want || (ask?.fewer ? have >= 1 : have === want)
  const ready = !ask || (enough(seats.length, ask.count) && enough(roles.length, ask.roles) && (!ask.options || !!option) && (!ask.withNote || !!text.trim()))
  const done = () => {
    if (!plan || !ready) return
    send({ t: plan.day === 'public' ? 'act' : 'consult', seat: me, role, reply: { seats, roles, text: text.trim(), option, skipped: false } })
    onClose()
  }
  const row: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8 }
  return (
    <Page title={t('发动能力')} onClose={onClose}>
      <div style={note}>{can.length ? t('可以选择自己的角色，也可以伪装成其他角色。') : t('本剧本没有白天发动的能力')}</div>
      <div style={row}>{can.map((p) => <button key={p.role} style={chip(role === p.role)} onClick={() => change(p.role)}>{p.role}</button>)}</div>
      {plan ? <>
        <div style={{ ...rounded(15, 600), lineHeight: 1.45 }}>{roleOf(script, role)?.ability ?? script.rules.find((r) => r.name === role)?.text}</div>
        {ask?.count ? <>
          <div style={head}>{t('选玩家')}</div>
          <div style={row}>
            {view.seats.map((s, i) => <button key={i} disabled={off(i)} style={{ ...chip(seats.includes(i)), opacity: off(i) ? 0.25 : s.alive || seats.includes(i) ? 1 : 0.5 }} onClick={() => setSeats((l) => togglePick(l, i, ask.count!))}>{seatText(names, i)}</button>)}
          </div>
        </> : null}
        {ask?.roles ? <>
          <div style={head}>{t('选角色')}</div>
          {CHOOSE_TEAMS.filter((x) => !ask.roleTeams || ask.roleTeams.includes(x)).map((team) => (
            <div key={team} style={row}>
              {script.characters.filter((c) => c.team === team).map((c) => <button key={c.name} style={{ ...chip(roles.includes(c.name)), ...(roles.includes(c.name) ? {} : { color: `var(--${team})` }) }} onClick={() => setRoles((l) => togglePick(l, c.name, ask.roles!))}>{c.name}</button>)}
            </div>
          ))}
        </> : null}
        {ask?.options ? <div style={row}>{ask.options.map((x) => <button key={x} style={chip(option === x)} onClick={() => setOption(x)}>{x}</button>)}</div> : null}
        {!ask || ask.withNote ? <PlainTextArea value={text} onChange={setText} maxLength={300} placeholder={ask ? ask.line || t('写下要怎么用能力') : t('补充说明（选填）')} style={{ ...field, lineHeight: 1.4, minHeight: 70, maxHeight: 160, flexShrink: 0 }} /> : null}
        <div style={{ flex: 1 }} />
        {plan.day === 'public' ? <div style={{ ...note, textAlign: 'center' }}>{t('所有玩家都会看到')}</div> : null}
        <button style={bigButton(true, !ready)} disabled={!ready} onClick={done}>{plan.day === 'public' ? t('公开发动') : t('私下询问说书人')}</button>
      </> : null}
    </Page>
  )
}
