// 私信里说书人替玩家做的事：AI 听懂他想干什么，写成一件事，和他自己点按钮走同一个入口（engine.ts 的 take），规则都在那里查
import type { Input } from './engine'
import { isObj, seatNo } from './ops'
import { planOf, roleOf } from './table'
import { noReply, type Ask, type Game, type Reply } from './types'

/** deal：他用文字确认（取消）上一件问过他的事 */
export type Deed = Extract<Input, { t: 'act' | 'consult' | 'reply' | 'missed' | 'ready' | 'group' | 'claim' | 'fiddle' | 'deal' }>

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** 他要填的内容。座位、角色认不出来的不悄悄丢掉，返回问题 */
function replyOf(x: Record<string, unknown>, g: Game, ask?: Ask): Reply | string {
  const seats = list(x.seats).map((s) => seatNo(s, g.seats.length)), roles = list(x.roles).map((r) => str(r, 40))
  if (seats.some((s) => s < 0)) return `座位号不对：${JSON.stringify(x.seats)}` // i18n-ignore 退给 AI 看的
  const odd = roles.find((r) => !roleOf(g.script, r))
  if (odd !== undefined) return `剧本里没有角色“${odd}”` // i18n-ignore 退给 AI 看的
  return { ...noReply, seats, roles, option: str(x.option, 80), text: ask && !ask.withNote ? '' : str(x.text, 600), skipped: x.skip === true }
}

/** 读 AI 写的 do。一次最多三件，读不懂的写进 bad，退给它重写 */
export function readDeeds(reply: Record<string, unknown>, g: Game, seat: number): { deeds: Deed[]; bad: string[] } {
  const deeds: Deed[] = [], bad: string[] = []
  const w = g.wait, ask = w?.t === 'answer' ? w.asks.find((a) => a.seat === seat)?.ask : undefined
  for (const x of list(reply.do).slice(0, 3)) {
    if (!isObj(x)) { bad.push('do 里的每一件要写成对象'); continue } // i18n-ignore 退给 AI 看的
    switch (x.do) {
      case 'ability': {
        const role = str(x.role, 40), plan = planOf(g, role)
        if (!plan) { bad.push(`剧本里没有“${role}”`); break } // i18n-ignore 退给 AI 看的
        if (plan.day === 'no') { bad.push(`${role}白天没有要自己发动的能力`); break } // i18n-ignore 退给 AI 看的
        const r = replyOf(x, g, plan.dayAsk)
        if (typeof r === 'string') { bad.push(r); break }
        deeds.push({ t: plan.day === 'public' ? 'act' : 'consult', seat, role, reply: plan.dayAsk ? r : noReply })
        break
      }
      case 'pick': {
        const r = replyOf(x, g, ask)
        if (typeof r === 'string') bad.push(r); else deeds.push({ t: 'reply', seat, reply: r.skipped ? { ...noReply, skipped: true } : r })
        break
      }
      case 'missed': deeds.push({ t: 'missed', seat }); break
      case 'ready': deeds.push({ t: 'ready', seat, on: x.on !== false }); break
      case 'group': {
        const seats = list(x.seats).map((s) => seatNo(s, g.seats.length))
        if (!seats.length || seats.some((s) => s < 0)) { bad.push('group 的 seats 要写拉哪几个座位'); break } // i18n-ignore 退给 AI 看的
        deeds.push({ t: 'group', seat, name: str(x.name, 20), seats })
        break
      }
      case 'claim': deeds.push({ t: 'claim', seat, role: str(x.role, 40) }); break
      case 'fiddler': deeds.push({ t: 'fiddle', seat }); break
      case 'confirm': case 'cancel': {
        const open = openOffer(g, seat)
        if (open) deeds.push({ t: 'deal', seat, id: open.id, ok: x.do === 'confirm' }); else bad.push('现在没有等他确认的事') // i18n-ignore 退给 AI 看的
        break
      }
      default: bad.push(`不认识的事“${str(x.do, 20)}”`) // i18n-ignore 退给 AI 看的
    }
  }
  return { deeds, bad }
}

/** 还在等他确认的那一件；换了白天、夜晚就不算了 */
export const openOffer = (g: Pick<Game, 'mail'>, seat: number, now?: string) => {
  const m = g.mail.findLast((x) => x.seat === seat && x.offer && !x.offer.done)
  return m && (now === undefined || m.at === now) ? m.offer : undefined
}

/** 整局只能用一次的能力 */
const ONCE = /每局(?:游戏)?(?:仅?限|只能|仅能).{0,4}一次|每局.{0,4}一次|once per game/i // i18n-ignore 匹配能力文字
/** 先问他一声再做的：会当众宣布的，用掉就没有的。写了一段话的夜里的回答，程序本来就会复述给他确认 */
export function mustAsk(g: Game, d: Deed): boolean {
  const once = (role: string) => ONCE.test(roleOf(g.script, role)?.ability ?? '')
  if (d.t === 'act') return true
  if (d.t === 'consult') return once(d.role)
  const w = g.wait, one = d.t === 'reply' && w?.t === 'answer' ? w.asks.find((a) => a.seat === d.seat) : undefined
  return d.t === 'reply' && !!one && !d.reply.skipped && !d.reply.text && once(one.role)
}
