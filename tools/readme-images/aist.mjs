// 拍 AI 说书的 README 截图：等待开局、提名、投票。中转要用假的 AI（不花钱）：wrangler dev 加 --var AI_FAKE:8
// 房间、入座、开始都是真的；提名和投票直接把那一刻的公开信息放进页面，不等一整局走到那里
import { chromium } from 'playwright-core'
import WebSocket from 'ws'
import { useAppleLikeFonts } from './appleFonts.mjs'
import { EN, NAMES, dressRoom } from './fake.mjs'

const B = process.env.WEB || 'http://localhost:5190', R = 'http://localhost:8787'
const D = EN ? 'shots-en/' : 'shots/'
const N = 8, ME = 1
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const post = async (path, token, body) => (await fetch(R + path, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) })).json()

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, headless: true } : { channel: 'chrome', headless: true })
const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: EN ? 'en-US' : 'zh-CN' })
await useAppleLikeFonts(c)
await c.addInitScript((en) => {
  Object.defineProperty(Notification, 'permission', { get: () => 'granted' })
  for (const k of ['InstallTip', 'RoomIntroSeen', 'RoomFirstHint']) localStorage.setItem(k, '1')
  localStorage.setItem('RoomPushHint', 'default'); if (en) localStorage.setItem('Language', 'en')
}, EN)
const p = await c.newPage()
p.on('pageerror', (e) => console.log('pageerror', e.message))
await dressRoom(p)
await p.goto(B + '/?stay'); await p.waitForTimeout(1500)
const dict = EN ? await p.evaluate(async () => ({ ...(await import('/src/i18n/english.ts')).default })) : {}
const T = (zh) => dict[zh] ?? zh
const script = await p.evaluate(async (url) => {
  const { loadGameData } = await import('/src/game/loadScript.ts'), { toScript } = await import('/src/aist/setup.ts')
  return toScript(loadGameData(await (await fetch(url)).json()))
}, EN ? '/grimoire/demo-trouble-brewing-en.json' : '/grimoire/demo-trouble-brewing.json')

// 截图里的房间号只用字母
let room
for (let k = 0; k < 8; k++) {
  room = await post('/rooms', null, { seats: N })
  if (/^[A-Z]+$/.test(room.code)) break
}
const { code, hostToken } = room
const opened = await post(`/rooms/${code}/aist`, hostToken, { op: 'open', script, ai: { style: 'anthropic', base: 'https://ai.test', model: 'claude', key: 'x' } })
if (!opened.ok) throw new Error(JSON.stringify(opened))
const sit = async (seat) => {
  const ws = new WebSocket(`ws://localhost:8787/rooms/${code}/ws`)
  await new Promise((r) => ws.on('open', r))
  ws.send(JSON.stringify({ type: 'hello' })); ws.send(JSON.stringify({ type: 'claim', seat, name: NAMES[seat] }))
}
for (const s of [0, 2, 3, 4, 6]) await sit(s)
await p.evaluate((x) => localStorage.setItem('AistRoom', x), JSON.stringify({ code, token: hostToken }))
await p.goto(`${B}/online/?room=${code}`); await p.waitForTimeout(1500)
await p.locator(`[data-placeholder="${T('大家都认得的名字')}"]`).fill(NAMES[ME])
await p.locator('button', { hasText: new RegExp(`^${ME + 1}`) }).first().click()
await p.waitForTimeout(2000); await p.screenshot({ path: D + 'aist-lobby.png' }); console.log('ok lobby')
for (const s of [5, 7]) await sit(s)
for (let i = 0; i < 40 && !(await post(`/rooms/${code}/aist`, hostToken, { op: 'start' })).ok; i++) await wait(300)

const ok = async () => {
  const b = p.locator('button:visible', { hasText: new RegExp(`^(${T('记住了')}|${T('知道了')})$`) })
  while (await b.count()) { await b.last().click({ timeout: 800 }).catch(() => {}); await wait(200) }
}
// 发到角色以后再改画面
for (let i = 0; i < 60; i++) { await ok(); if (await p.evaluate(async () => !!(await import('/src/net/player.ts')).usePlayer.getState().view)) break; await wait(300) }
await wait(1500); await ok()
await p.evaluate(async () => (await import('/src/player/roleLock.ts')).useRoleLock.setState({ locked: false }))
const put = (view) => p.evaluate(async (view) => {
  const u = (await import('/src/net/player.ts')).usePlayer
  window.__set ??= u.setState; u.setState = () => {}
  const s = u.getState(), v = window.__v ??= s.view, room = window.__r ??= s.room, dead = [4], now = Date.now() + (s.clockOffset ?? 0)
  const seats = v.seats.map((x, i) => ({ ...x, alive: !dead.includes(i), ghost: dead.includes(i) }))
  const base = { ...v, phase: 'day', n: 2, seats, ask: undefined, last: undefined, mine: v.mine.filter((e) => e.k === 'mine'), rights: { noms: 1, votes: 1, free: true }, log: [{ at: 'D2', k: 'phase', i: 0, time: Date.now() }] }
  for (const k of ['talk', 'noms', 'speech', 'vote', 'exile', 'duel', 'poll']) delete base[k]
  const fix = JSON.parse(JSON.stringify(view), (k, y) => ((k === 'since' || k === 'start') && typeof y === 'number' ? now + y : y))
  window.__set({ room: { ...room, phase: '第2天', night: false, alive: seats.map((x) => x.alive), deadVote: seats.map((x) => x.ghost), timer: { ...room.timer, night: false } }, view: { ...base, ...fix } })
}, view)
const order = Array.from({ length: N }, (_, k) => (5 + 1 + k) % N)
await put({ stage: 'noms', noms: { since: -3000, done: [{ from: 2, to: 7 }] }, block: { seat: 7, votes: 4 } })
await wait(800); await ok(); await p.locator('button[data-seat="5"]').click({ timeout: 3000 }); await wait(700)
await p.screenshot({ path: D + 'aist-nominate.png' }); console.log('ok nominate')
await put({ stage: 'vote', vote: { from: ME, to: 5, start: -9200, order, locked: 0, hands: [0, 1, 2, 6], goal: 5 } })
await wait(400); await ok(); await wait(300)
await p.screenshot({ path: D + 'aist-vote.png' }); console.log('ok vote')
await post(`/rooms/${code}/aist`, hostToken, { op: 'close' })
await browser.close()
process.exit(0)
