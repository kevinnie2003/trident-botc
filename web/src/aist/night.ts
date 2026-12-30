// 夜里叫谁由 AI 定：每晚开始先看着魔典逐个想一遍，写出叫谁、怎么问；判定时有人死了、换了角色，再改后面的安排。
// 这里列出可能要叫的人给它看，读它写的安排，照一般规则核对有没有说不通的（只问，不替它改）
import { isObj, readAsk, seatNo, trial } from './ops'
import { canAct, doingAt, isInfoRow, LAST, lateFirst, noEvil, offstage, orderOf, planOf, roleOf, rowsLeft, rowKey, showsFirst, type Row } from './table'
import type { Ask, Game, NightDo, Op, Planned, Wake } from './types'

const no = (i: number) => (i < 0 ? '' : `${i + 1}号 `)
const nameOf = (r: { seat: number; role: string }) => `${no(r.seat)}${r.role}`
const keyOf = (r: { seat: number; role: string }) => rowKey(r.seat, r.role)

/** 今晚可能要叫的一个。usual 是照处理方式会叫的，passed 是顺序已经过了的 */
export interface Slot extends Row { usual: boolean; passed: boolean }
/** 今晚还没叫过、可能要叫的，按夜晚顺序。前几天就死了、死后没有能力的不列 */
export function slots(g: Game): Slot[] {
  const out: Slot[] = rowsLeft(g).map((r) => ({ ...r, usual: true, passed: false }))
  const at = (r: Row) => r.order < g.cursor[0] || (r.order === g.cursor[0] && r.seat <= g.cursor[1])
  g.seats.forEach((s, seat) => {
    if (!s.alive && !g.diedTonight.includes(seat) && !g.diedToday.includes(seat) && !canAct(g, seat)) return
    for (const role of new Set([s.role, s.card, ...s.gains])) {
      if (noEvil(roleOf(g.script, role)?.ability ?? '')) continue
      const row: Row = { seat, role, order: orderOf(g, role) || LAST, do: doingAt(g, role) }
      if ((row.order === LAST && row.do === 'no') || g.woken.includes(keyOf(row)) || out.some((r) => keyOf(r) === keyOf(row))) continue
      const passed = at(row)
      // 顺序过了的只列新出现的：之前想过、决定不叫的不再提
      if (passed && g.declined?.includes(keyOf(row))) continue
      out.push({ ...row, usual: false, passed })
    }
  })
  return out.sort((a, b) => a.order - b.order || a.seat - b.seat)
}

/** 读 AI 写的安排：seat 写 0 的是没有人拿着的角色 */
export function readWakes(v: unknown, g: Game): { wakes: Wake[]; bad: string[] } {
  const wakes: Wake[] = [], bad: string[] = []
  for (const x of Array.isArray(v) ? v.slice(0, 40).filter(isObj) : []) {
    const seat = Number(x.seat) === 0 ? -1 : seatNo(x.seat, g.seats.length), role = String(x.role ?? '').trim()
    const say = (what: string) => { bad.push(`wakes 里的 ${String(x.seat)}号 ${role}：${what}`) }
    if (seat < 0 && Number(x.seat) !== 0) { say('座位号不对'); continue }
    if (!roleOf(g.script, role) && !isInfoRow({ role }) && !g.script.rules.some((r) => r.name === role)) { say('剧本里没有这个角色'); continue }
    const why = typeof x.why === 'string' ? x.why.trim().slice(0, 120) : ''
    // 问法写在 do 里，也有写成 "do": "ask", "ask": {…} 的
    const own = isObj(x.do) ? readAsk(x.do) : x.do === 'ask' && isObj(x.ask) ? readAsk(x.ask) : null
    if (x.do !== 'ask' && x.do !== 'judge' && x.do !== 'no' && !own) { say('do 要写 "ask"、"judge"、"no" 或者一个问法对象'); continue }
    const line = typeof x.line === 'string' ? x.line.trim().slice(0, 120) : ''
    let what: NightDo = own ?? (x.do as 'ask' | 'judge' | 'no') as NightDo
    if (x.do !== 'no' && showsFirst(roleOf(g.script, role)?.ability ?? '', g.n === 1 || lateFirst(g, seat, role))) what = 'judge'
    else if (x.do === 'ask' && !own) {
      const usual = lateFirst(g, seat, role) ? planOf(g, role)!.first : doingAt(g, role)
      if (typeof usual === 'string') { say('处理方式里没有写要他选什么，do 要写成问法对象，不用他选的写 "judge"'); what = 'judge' } else what = usual
    }
    if (typeof what !== 'string' && line) what = { ...what, line } as Ask
    if (!wakes.some((w) => w.seat === seat && w.role === role)) wakes.push({ seat, role, do: what, why })
  }
  return { wakes, bad }
}

/** 加进来的排在哪：补首夜能力的、没写顺序的在最后，不在场的角色再往后 */
const placeOf = (g: Game, w: { seat: number; role: string }) => {
  if (w.seat < 0) return offstage(g).includes(w.role) ? LAST + 1 : g.script.rules.find((r) => r.name === w.role)?.night?.[g.n === 1 ? 0 : 1] || orderOf(g, w.role) || LAST
  return lateFirst(g, w.seat, w.role) && (g.n > 1 || orderOf(g, w.role) <= g.cursor[0]) ? LAST : orderOf(g, w.role) || LAST
}
/** 把安排改进原来的里面：不叫的拿掉，新加的按夜晚顺序插进去 */
export function arrange(g: Game, now: readonly Planned[], wakes: readonly Wake[]): Planned[] {
  let out = [...now]
  for (const w of wakes) {
    const i = out.findIndex((r) => keyOf(r) === keyOf(w))
    if (w.do === 'no') { if (i >= 0) out.splice(i, 1); continue }
    const row: Planned = { seat: w.seat, role: w.role, order: i >= 0 ? out[i].order : isInfoRow(w) ? g.script.infoOrder[0] : placeOf(g, w), do: w.do }
    if (i >= 0) out[i] = row
    else { const k = out.findIndex((r) => r.order > row.order || (r.order === row.order && r.seat > row.seat)); out = k < 0 ? [...out, row] : [...out.slice(0, k), row, ...out.slice(k)] }
  }
  return out
}

/** 他今晚是什么情况，写给 AI 看 */
export function lifeText(g: Game, seat: number): string {
  if (g.seats[seat].alive) return '活着'
  if (g.diedTonight.includes(seat)) return '今晚刚死（死在夜里）'
  if (g.diedToday.includes(seat)) return g.day.executed === seat ? '今天白天被处决死亡（不是死在夜里）' : '今天白天死亡（不是死在夜里）'
  return '前几天就死了'
}

/** 每晚的安排哪里说不通：没写到的、死了还叫的、用掉了还叫的、顺序乱的 */
export function reviewNight(g: Game, list: readonly Slot[], wakes: readonly Wake[]): string[] {
  const out: string[] = []
  for (const s of list) {
    const w = wakes.find((x) => keyOf(x) === keyOf(s))
    if (!w) { out.push(`没有写 ${nameOf(s)} 怎么办`); continue }
    if (s.usual && w.do === 'no' && !w.why) out.push(`照处理方式今晚要叫 ${nameOf(s)}，不叫的话写明为什么`)
    if (s.usual && w.do === 'judge' && typeof s.do !== 'string' && !w.why) out.push(`处理方式里 ${nameOf(s)} 要自己选，确定不问他吗`)
  }
  for (const w of wakes) if (w.do !== 'no' && w.seat >= 0) out.push(...oddWake(g, w))
  const orders = wakes.filter((w) => w.do !== 'no').map((w) => ({ w, order: list.find((s) => keyOf(s) === keyOf(w))?.order ?? 0 })).filter((x) => x.order && x.order < LAST)
  orders.forEach((x, i) => { const last = orders[i - 1]; if (last && x.order < last.order) out.push(`夜晚顺序里 ${nameOf(x.w)} 在 ${nameOf(last.w)} 前面，叫的先后写反了`) })
  return out
}
/** 叫这个人哪里不对劲 */
function oddWake(g: Game, w: { seat: number; role: string }): string[] {
  const s = g.seats[w.seat], out: string[] = []
  if (s.role !== w.role && s.card !== w.role && !s.gains.includes(w.role)) out.push(`${no(w.seat)}现在不是${w.role}`)
  else if (!s.alive && !rowsLeft(g).some((r) => keyOf(r) === keyOf(w))) out.push(`${nameOf(w)} ${lifeText(g, w.seat)}，能力写的是“${roleOf(g.script, w.role)?.ability ?? ''}”，确定今晚还要叫他吗`)
  if (s.marks.some((m) => m.kind === 'used' && m.role === w.role)) out.push(`${nameOf(w)} 的能力已经用掉了，确定还要叫他吗`)
  if (g.woken.includes(keyOf(w))) out.push(`${nameOf(w)} 今晚已经叫过了`)
  return out
}

/** 他说今晚应该叫醒他：要么回答，要么补叫；回答不能说出他不知道的事 */
export function reviewMissed(g: Game, seat: number, ops: readonly Op[], wakes: readonly Wake[]): string[] {
  const s = g.seats[seat], out: string[] = []
  const late = wakes.filter((w) => w.do !== 'no'), told = ops.flatMap((x) => (x.do === 'tell' && x.seat === seat ? [x.text] : []))
  if (!told.length && !late.some((w) => w.seat === seat) && !ops.some((x) => x.do === 'ask' && x.seat === seat)) out.push(`没有回答${no(seat)}，也没有补叫他`)
  for (const text of told) {
    if (/醉酒|中毒/.test(text) || (s.role !== s.card && text.includes(s.role))) out.push(`告诉${no(seat)}的话里说出了他不知道的事`)
    if (s.alive && /(今晚|已经?)死(亡|了)/.test(text)) out.push(`${no(seat)}还活着，却告诉他已经死亡`)
  }
  for (const w of late) if (w.seat >= 0) out.push(...oddWake(g, w))
  return out
}

/** 这次判定让该叫的人变了，后面的安排有没有跟着改 */
export function reviewRest(g: Game, ops: readonly Op[], plan: readonly Planned[]): string[] {
  const before = new Set(rowsLeft(g).map(keyOf)), then = trial(g, ops)
  const now = rowsLeft(then), after = new Set(now.map(keyOf))
  return [
    ...plan.filter((r) => r.seat >= 0 && before.has(keyOf(r)) && !after.has(keyOf(r))).flatMap((r) => oddWake(then, r)).map((x) => `今晚后面还安排了叫他：${x}`),
    ...now.filter((r) => !before.has(keyOf(r)) && !plan.some((p) => keyOf(p) === keyOf(r))).map((r) => `照处理方式，${nameOf(r)} 今晚应该接着叫（${r.seat < 0 ? '在场' : lifeText(then, r.seat)}），wakes 里没有写，确定不叫吗`),
  ]
}

/** AI 一直没给出能用的安排：照处理方式来 */
export const usualNight = (g: Game): Planned[] => rowsLeft(g).flatMap((r) => (r.do === 'no' ? [] : [{ seat: r.seat, role: r.role, order: r.order, do: r.do }]))
