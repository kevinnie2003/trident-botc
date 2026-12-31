import { chromium } from 'playwright-core'
import { useAppleLikeFonts } from './appleFonts.mjs'
import WebSocket from 'ws'
import { writeFileSync } from 'node:fs'
import { LIBRARY, LOOKS, dressRoom, fakeAccount, me as fakeMe, statsPlays as fakePlays } from './fake.mjs'
const B = process.env.WEB || 'http://localhost:5190'
// README_LANG=en 拍英文版：浏览器语言设成 en-US，localStorage 的 Language 设成 en（界面默认中文，不跟系统），剧本用只写 id 的英文暗流涌动，截图存在 shots-en/
const EN = process.env.README_LANG === 'en'
const D = EN ? 'shots-en/' : 'shots/'
// 对局里用到的文字。酒鬼不发牌（酒鬼是“是酒鬼”标记），板子里放管家当外来者
const L = EN ? {
  script: '/grimoire/demo-trouble-brewing-en.json',
  board: ['Washerwoman', 'Fortune Teller', 'Empath', 'Poisoner', 'Butler', 'Imp', 'Undertaker', 'Monk'],
  bluffs: ['Chef', 'Slayer', 'Mayor'],
  marks: [[2, 'Washerwoman', 'Townsfolk'], [6, 'Washerwoman', 'Wrong'], [1, 'Poisoner', 'Poisoned'], [7, 'Fortune Teller', 'Red Herring']],
  names: ['Alex', 'Sam', 'Ben', 'Dana', 'Leo', 'Jay', 'Mia', 'Tom'],
  choose: 'Fortune Teller: choose 2 players',
  notepad: 'You are the Washerwoman ',
  // 私信截图：邪恶阵营的群（4号投毒者、6号小恶魔）、一条没读的私信、旁观的人、私信窗口里拼的话
  group: 'Evil team', groupSay: [[3, 'Who do we kill tonight?'], [5, 'Not #2 yet, they might be the Monk']],
  whisper: 'I missed that, could you show me again?', spectator: 'Kim', chatTail: 'one is the Demon',
  notes: 'Day 1\n#1 claims Washerwoman, says #3 or #7 is the Empath\n#2 claims Fortune Teller, checked #3 and #6, no Demon\n#3 claims Empath, both neighbours good\nKeep an eye on #5',
  // 笔记圆盘：座位、报的身份、像善良还是邪恶、备注
  circle: [[0, 'Washerwoman', 'good', 'Says #3 or #7 is the Empath'], [1, 'Fortune Teller', 'unsure', 'Checked #3 and #6, no Demon'], [2, 'Empath', 'good', ''], [4, '', 'evil', 'Keep an eye on them']],
  // 梦殒春宵（只在 choose.jpg 的麻脸巫婆那台手机上用）：英文官方剧本只写 id
  sv: {
    json: [{ id: '_meta', name: 'Sects & Violets', author: 'The Pandemonium Institute' }, ...'clockmaker dreamer snakecharmer mathematician flowergirl towncrier oracle savant seamstress philosopher artist juggler sage mutant sweetheart barber klutz eviltwin witch cerenovus pithag fanggu vigormortis nodashii vortox'.split(' ')],
    board: ['Clockmaker', 'Dreamer', 'Snake Charmer', 'Mathematician', 'Flowergirl', 'Barber', 'Pit-Hag', 'Vortox'], bluffs: ['Oracle', 'Savant', 'Sage'], pick: 'Fang Gu',
  },
  says: {
    d1: [[0, 'I am the Washerwoman, #3 or #7 is the Empath'], [1, 'I am the Fortune Teller, checked #3 and #6 last night, no Demon'], [2, 'I am the Empath, both my neighbours are good']],
    d2: [[4, 'I am the Butler, I picked #6 as my master']],
    d3: [[6, 'I am the Undertaker, yesterday we executed the Butler'], [1, 'I am the Fortune Teller, checked #6 and #7 last night, one is the Demon']],
    // 占卜师（2号）每晚收到的信息：第一晚是说书人从手机发的，第二、三晚直接写进记录（“看表现”那张图的时间线里有）
    ft: ['No', 'No', 'Yes'], to: 'To #2: ',
  },
  // 复盘里的“公聊”：录下来转成的文字，分不出是谁说的
  talk: [
    ['第1天', 'OK so I\'m the Washerwoman, I saw a Townsfolk, it\'s either three or seven, three or seven is the Empath.'],
    ['第1天', 'I\'m the Fortune Teller, I checked three and six, no Demon. So three looks good to me.'],
    ['第1天', 'Then who do we nominate? I nominate eight, nobody has heard anything from eight all day.'],
    ['第2天', 'I\'m the Butler, I picked six as my master last night, so I vote with six.'],
    ['第3天', 'Fortune Teller again, last night six and seven, and I got a yes. Seven is the Undertaker, so it\'s six.'],
    ['第3天', 'Everyone vote on six, we only need four votes, come on.'],
  ],
  recap: {
    winner: 'Good', headline: 'Three nights of checks, and the last vote hit the Demon',
    opening: 'The Fortune Teller was poisoned on night one and got a "no" on the Demon. Good executed two of its own before turning it around on day three.',
    phases: [
      { night: true, n: 1, title: 'A false reading', text: 'The Poisoner picked #2, so their check on #3 and #6 came back wrong.', events: [{ seat: 2, did: 'Checked #3 and #6: no', note: 'False, #6 is the Imp' }, { seat: 1, did: 'Learned #3 or #7 is the Empath', note: 'True, it is #3' }], chats: [{ seats: [4, 6], text: '#4 asked who to kill. #6 suspected #2 was the Monk and held off.', group: true, quote: 'Not #2 yet, they might be the Monk', by: 6 }] },
      { night: false, n: 1, title: 'The silent Monk goes first', text: '#1, #2 and #3 all claimed. #8 said nothing all day and was the first to be nominated.', events: [], chats: [] },
      { night: true, n: 2, title: 'The Washerwoman dies', text: '#1 had claimed on day one and was killed that night.', events: [{ seat: 2, did: 'Checked #5 and #7: no', note: 'True' }], chats: [] },
      { night: false, n: 2, title: 'The Butler is executed', text: '#2 still trusted #6 and nominated #5 instead.', events: [], chats: [] },
      { night: true, n: 3, title: 'The Demon is found', text: 'The Poisoner chose someone else, and #2 finally got a true answer.', events: [{ seat: 2, did: 'Checked #6 and #7: yes', note: 'True, #6 is the Imp' }], chats: [] },
      { night: false, n: 3, title: 'Three votes on the Imp', text: '#7 claimed Undertaker, which left #6 as the only Demon candidate for #2.', events: [], chats: [] },
    ],
    duels: [{ day: 1, from: 3, to: 8, attack: 'Nobody has heard from #8 all day', defense: '', truth: '#8 was the Monk, and Good lost its protection' }, { day: 3, from: 2, to: 6, attack: 'I checked #6 and #7, one is the Demon', defense: '', truth: '#6 was the Imp. Good wins' }],
    liars: [], good: '#2 checked every night and shared every result. #1 kept a dead vote and spent it on the Demon.', evil: 'Poisoning the Fortune Teller on night one kept #6 safe for two days. The Poisoner never hit #2 again.',
    mvpWinPlayer: '#2 Fortune Teller', mvpWinReason: 'Found the Demon on night three, then nominated and executed #6.', mvpLosePlayer: '#4 Poisoner', mvpLoseReason: 'Poisoned the Fortune Teller at once, so they cleared the Demon for two days.',
    players: [{ seat: 1, line: 'Claimed early with true info, and the dead vote counted.' }, { seat: 2, line: 'Trusted the wrong player, then changed course on new info.' }, { seat: 3, line: 'Nominated #8 too soon. It was the Monk.' }, { seat: 4, line: 'Poisoned the right player and lived to the end.' }, { seat: 5, line: 'Claimed Butler on day two, a little too late.' }, { seat: 6, line: 'Hid well for two days, but had no answer on day three.' }, { seat: 7, line: 'A timely claim that ruled out one suspect for #2.' }, { seat: 8, line: 'Speak up sooner. The Monk is worth keeping.' }],
  },
} : {
  script: '/grimoire/demo-trouble-brewing.json',
  board: ['洗衣妇', '占卜师', '共情者', '投毒者', '管家', '小恶魔', '送葬者', '僧侣'],
  bluffs: ['厨师', '猎手', '镇长'],
  marks: [[2, '洗衣妇', '镇民'], [6, '洗衣妇', '错误'], [1, '投毒者', '中毒'], [7, '占卜师', '红鲱鱼']],
  names: ['阿明', '小红', '老王', '大刘', '小周', '阿杰', '小雨', '老陈'],
  choose: '占卜师：请选择 2 名玩家',
  notepad: '你是 洗衣妇 ',
  group: '邪恶阵营', groupSay: [[3, '今晚刀谁？'], [5, '先别动 2号，可能是僧侣']],
  whisper: '刚才没看清，能再给我看一下吗？', spectator: '小林', chatTail: '其中有恶魔',
  notes: '第一天\n1号 自称洗衣妇，说 3号或7号是共情者\n2号 跳了占卜师，昨晚查 3、6 没有恶魔\n3号 自称共情者，两边都是好人\n要盯一下 5号',
  circle: [[0, '洗衣妇', 'good', '说 3号或7号是共情者'], [1, '占卜师', 'unsure', '昨晚查 3、6 没有恶魔'], [2, '共情者', 'good', ''], [4, '', 'evil', '要盯一下']],
  sv: {
    id: '2f3d2i6p732r',
    board: ['钟表匠', '筑梦师', '舞蛇人', '数学家', '卖花女孩', '理发师', '麻脸巫婆', '涡流'], bluffs: ['神谕者', '博学者', '贤者'], pick: '方古',
  },
  says: {
    d1: [[0, '我是洗衣妇，3号或7号是共情者'], [1, '我是占卜师，昨晚查了 3号和6号，没有恶魔'], [2, '我是共情者，我两边都是好人']],
    d2: [[4, '我是管家，昨晚选了 6号当主人']],
    d3: [[6, '我是送葬者，昨天被处决的是管家'], [1, '我是占卜师，昨晚查了 6号和7号，有恶魔']],
    ft: ['没有', '没有', '有'], to: '发给2号：',
  },
  talk: [
    ['第1天', '那我先说吧，我是洗衣妇，我看到的是一个镇民，3号或者7号，其中一个是共情者。'],
    ['第1天', '我是占卜师，我昨晚查的是3号和6号，没有恶魔，所以3号我觉得是好人。'],
    ['第1天', '那今天提谁呀？我提8号吧，8号一直没说话。'],
    ['第2天', '我是管家，我昨晚选的主人是6号，所以我跟着6号投票。'],
    ['第3天', '占卜师再报一下，昨晚查6号和7号，有恶魔。7号刚才跳了送葬者，那就是6号。'],
    ['第3天', '大家都投6号吧，四票就够了。'],
  ],
  recap: {
    winner: '善良', headline: '占卜师连查三晚，最后一票投中恶魔',
    opening: '占卜师第一晚中了毒，查到恶魔却得到“没有”。好人前两天处决的都是自己人，到第三天才翻过来。',
    phases: [
      { night: true, n: 1, title: '占卜师拿到假信息', text: '投毒者选了2号占卜师，查3号和6号得到的结果是假的。', events: [{ seat: 2, did: '查3号和6号，得到“没有”', note: '假的，6号就是小恶魔' }, { seat: 1, did: '得知3号或7号是共情者', note: '真的，3号是共情者' }], chats: [{ seats: [4, 6], text: '4号问今晚杀谁，6号怀疑2号是僧侣，决定先不动。', group: true, quote: '先别动2号，可能是僧侣', by: 6 }] },
      { night: false, n: 1, title: '僧侣没说话，先被处决', text: '1号、2号、3号都报了身份，8号一整天没有开口，成了第一个被提名的人。', events: [], chats: [] },
      { night: true, n: 2, title: '洗衣妇死亡', text: '1号第一天就报了身份，当晚被恶魔杀死。', events: [{ seat: 2, did: '查5号和7号，得到“没有”', note: '真的' }], chats: [] },
      { night: false, n: 2, title: '管家被处决', text: '2号还相信6号是好人，转头提名了5号。', events: [], chats: [] },
      { night: true, n: 3, title: '查到恶魔', text: '投毒者这晚毒了别人，2号终于拿到真信息。', events: [{ seat: 2, did: '查6号和7号，得到“有”', note: '真的，6号是小恶魔' }], chats: [] },
      { night: false, n: 3, title: '三票处决小恶魔', text: '7号报出送葬者，2号据此认定恶魔是6号。', events: [], chats: [] },
    ],
    duels: [{ day: 1, from: 3, to: 8, attack: '8号一直没说话', defense: '', truth: '8号是僧侣，好人少了一个能保护别人的角色' }, { day: 3, from: 2, to: 6, attack: '昨晚查6号和7号，有恶魔', defense: '', truth: '6号就是小恶魔，善良获胜' }],
    liars: [], good: '2号三晚都在查人，把每晚的结果都告诉了大家。1号死后留着死人票，最后投给了恶魔。', evil: '第一晚毒中占卜师是最有用的一步，6号因此安全了两天。后面没有再毒到2号。',
    mvpWinPlayer: '2号占卜师', mvpWinReason: '第三晚查到恶魔，当天提名并处决了6号。', mvpLosePlayer: '4号投毒者', mvpLoseReason: '第一晚就毒中占卜师，让2号替恶魔说了两天话。',
    players: [{ seat: 1, line: '第一天就报身份，信息是真的，死人票也投对了。' }, { seat: 2, line: '第一天信错了6号，拿到新信息后马上改口。' }, { seat: 3, line: '提名8号太急，处决的是僧侣。' }, { seat: 4, line: '毒对了人，活到了最后。' }, { seat: 5, line: '第二天才报管家，已经来不及了。' }, { seat: 6, line: '前两天藏得很好，第三天没有再找理由。' }, { seat: 7, line: '送葬者报得及时，帮2号排除了一个人。' }, { seat: 8, line: '下次早点说话，僧侣值得多活几天。' }],
  },
}
// 界面文字按中文写，英文版去网页的英文字典里查（拿到字典之前先原样返回）
let dict = {}
const T = (zh) => (EN ? dict[zh] ?? zh : zh)

// 截图前等角色图标都下载好（图标从网上加载，刚开局时还没到，截出来是空的圆）
// 只看屏幕里的图：剧本列表下面懒加载的图标在屏幕外，不滚过去永远不会加载，也不在截图里
const unloaded = () => [...document.images].filter((i) => {
  const r = i.getBoundingClientRect()
  const onScreen = r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
  return onScreen && !(i.complete && i.naturalWidth > 0)
}).map((i) => i.src.split('/').pop())
const waitIcons = (p) => p.waitForFunction(`(${unloaded})().length === 0`, null, { timeout: 20000 })
  .catch(async () => console.log('  （有图标没加载出来）', (await p.evaluate(`(${unloaded})()`)).join(' ')))
const snap = async (p, opts) => { await waitIcons(p); await p.waitForTimeout(300); return p.screenshot(opts) }
const step = async (name, fn) => { try { await fn(); console.log('ok', name) } catch (e) { console.log('FAIL', name, e.message.split('\n')[0]) } }
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, headless: true } : { channel: 'chrome', headless: true })
const ctx = async (w, h) => {
  const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: EN ? 'en-US' : 'zh-CN' })
  await useAppleLikeFonts(c)
  await c.addInitScript((en) => { try { localStorage.setItem('RoomFirstHint', '1'); localStorage.setItem('RoomIntroSeen', '1'); localStorage.setItem('InstallTip', '1'); localStorage.setItem('RoomPushHint', 'default'); Object.defineProperty(Notification, 'permission', { get: () => 'granted' }); if (en) localStorage.setItem('Language', 'en') } catch {} }, EN)
  const p = await c.newPage(); p.on('pageerror', (e) => console.log('pageerror', e.message)); await dressRoom(p); return p
}
const st = await ctx(1180, 820)
// 魔典页没有自己的首页了（主网站的首页、剧本库在 site.mjs 里拍），?stay 停在空白页，下面用脚本直接开局
await st.goto(B + '/grimoire/?stay')
await st.waitForTimeout(1500)
if (EN) dict = await st.evaluate(async () => ({ ...(await import('/src/i18n/english.ts')).default }))
// 排一个 8 人板子开局：剧本 JSON、发的牌、恶魔伪装、首夜过后会有的标记
const setupBoard = (page, game) => page.evaluate(async (L) => {
  const nav = await import('/src/nav.ts')
  const json = L.json ?? await (await fetch(L.script)).json()
  nav.useNav.setState({ playJSON: json, loadLast: false, viewNumber: 1, demo: false })
  await new Promise((r) => setTimeout(r, 1500))
  const a = await import('/src/game/actions.ts')
  const { useGame } = await import('/src/game/store.ts')
  for (let k = 0; k < 20 && useGame.getState().playerCount < 8; k++) a.addPlayer()
  const s0 = useGame.getState()
  const byName = (n) => s0.playableCharacters.find((c) => c.name === n)
  useGame.getState().set({
    playersAssignedCharacters: L.board.map(byName),
    notPresentedGoodCharacters: L.bluffs.map(byName),
  })
  a.startGame()
  await new Promise((r) => setTimeout(r, 800))
  const s = useGame.getState()
  const find = (from, word) => s.allReminders.find((r) => r.from === from && r.effect.includes(word)) ?? { from, effect: word, team: 0, isGlobal: false, playerId: -1, isReversed: false }
  const states = s.playersStates.map((x) => [...x])
  for (const [seat, from, word] of L.marks ?? []) {
    // playerId 是标记从哪个座位来的（“中毒”写投毒者的号码），不是放在谁身上
    states[seat] = [...states[seat], { ...find(from, word), playerId: L.board.indexOf(from) }]
  }
  s.set({ playersStates: states })
  return useGame.getState().playersAssignedCharacters.map((c) => c.name + '/' + c.team)
}, game)
// 截图里的房间号只用字母：开出带数字的就关掉重开（中转一分钟最多开 10 个）
const openRoom = (page) => page.evaluate(async () => {
  const h = await import('/src/net/host.ts')
  for (let k = 0; k < 8; k++) {
    await h.openRoom()
    await new Promise((r) => setTimeout(r, 1500))
    const code = h.useHost.getState().code
    if (/^[A-Z]+$/.test(code) || k === 7) return code
    h.closeRoom(); await new Promise((r) => setTimeout(r, 800))
  }
})
// 暗流涌动：一个正常的 8 人板子，5 镇民、1 外来者、1 爪牙、1 恶魔；首夜过后的标记有洗衣妇的“镇民”“错误”、投毒者的“中毒”、占卜师的“红鲱鱼”
const tb = { script: L.script, board: L.board, bluffs: L.bluffs, marks: L.marks }
const setup = { chars: await setupBoard(st, tb) }
setup.code = await openRoom(st)
console.log(JSON.stringify(setup))
const { code, chars } = setup
const names = L.names
const seatA = 1 // 占卜师
const seatB = chars.findIndex((c) => c.endsWith('/demon'))
const bots = []
const bot = {} // 按座位号找机器人
const seatPoisoner = chars.findIndex((c) => c.endsWith('/minion'))
const answered = new Set()
for (let s = 0; s < 8; s++) {
  if (s === seatA || s === seatB) continue
  const ws = new WebSocket(`ws://localhost:8787/rooms/${code}/ws`)
  await new Promise((r) => ws.on('open', r))
  ws.send(JSON.stringify({ type: 'hello' })); ws.send(JSON.stringify({ type: 'claim', seat: s, name: names[s] }))
  ws.on('message', (d) => {
    const m = JSON.parse(d)
    if (m.type !== 'inbox') return
    for (const x of m.messages) {
      if (!x.readAt && x.kind !== 'choose' && x.kind !== 'ask') ws.send(JSON.stringify({ type: 'ack', id: x.id }))
      // 投毒者让他选时选 6号（夜晚顺序那一行就会出现“给 6号 加上‘中毒’”）
      if (s === seatPoisoner && x.kind === 'choose' && !x.picks && !answered.has(x.id)) { answered.add(x.id); ws.send(JSON.stringify({ type: 'respond', id: x.id, picks: [seatB] })) }
    }
  })
  bots.push(ws); bot[s] = ws
}
// 一个旁观的人（房间面板的“旁观”里有他）
{
  const ws = new WebSocket(`ws://localhost:8787/rooms/${code}/ws`)
  await new Promise((r) => ws.on('open', r))
  ws.send(JSON.stringify({ type: 'hello' })); ws.send(JSON.stringify({ type: 'watch', name: L.spectator }))
  bots.push(ws)
}
const join = async (seat) => {
  const p = await ctx(390, 844)
  await p.goto(`${B}/online/?room=${code}`)
  await p.locator(`[data-placeholder="${T('大家都认得的名字')}"]`).fill(names[seat])
  // 玩家用手机打开房间链接：填好昵称、点自己的座位（别的座位已经有机器人坐着）
  if (seat === seatA) { await p.waitForTimeout(600); await snap(p, { path: D + 'p-seat.png' }) }
  await p.locator('button', { hasText: new RegExp(`^${seat + 1}`) }).first().click()
  await p.waitForTimeout(800)
  return p
}
const pA = await join(seatA)
const pB = await join(seatB)
await st.evaluate(async () => {
  const h = await import('/src/net/host.ts'); const { useGame } = await import('/src/game/store.ts')
  const s = useGame.getState()
  h.sendRoles(s.playersAssignedCharacters.map((c, seat) => ({ seat, role: h.roleInfo(c), actual: c.name })))
})
await pA.waitForTimeout(3000)
for (const p of [pA, pB]) await p.getByText(T('记住了')).click().catch(() => {})
// ——— 夜里 ———
await step('night role', async () => {
  // 开始游戏后身份自动锁住（可能晚一两秒才锁），等锁上了再点锁解开
  const unlock = pA.locator(`[aria-label="${T('解锁身份')}"]`)
  await unlock.waitFor({ timeout: 8000 }).catch(() => {})
  if (await unlock.count()) { await unlock.click(); await pA.waitForTimeout(400) }
  const btn = pA.getByText(T('长按查看我的角色')).first(); await btn.waitFor({ state: 'visible' }); const box = await btn.boundingBox()
  await pA.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await pA.mouse.down(); await pA.waitForTimeout(2500)
  await snap(pA, { path: D + 'p-role.png' }); await pA.mouse.up()
})
await step('ipad night', async () => { await st.getByText(T('首夜'), { exact: true }).first().click().catch(() => {}); await st.waitForTimeout(800); await snap(st, { path: D + 'ipad-night.png' }) })
await step('demon draft', async () => {
  await st.setViewportSize({ width: 390, height: 844 }); await st.waitForTimeout(1500)
  await st.getByText(T('发到手机…')).nth(1).click(); await st.waitForTimeout(1000); await snap(st, { path: D + 'phone-draft.png' })
  await st.getByText(T('发送'), { exact: true }).last().click(); await st.waitForTimeout(800)
  await st.setViewportSize({ width: 1180, height: 820 }); await st.waitForTimeout(800)
})
await step('player info', async () => { await pB.waitForTimeout(500); await snap(pB, { path: D + 'p-info.png' }); await pB.getByText(T('知道了')).click() })
// 夜晚顺序里某个角色那一行的按钮（比如占卜师的“让他选”）
const rowButton = async (role, label) => {
  await st.evaluate(([role, label]) => {
    document.querySelectorAll('[data-readme]').forEach((el) => el.removeAttribute('data-readme'))
    const same = (b) => b.textContent.trim() === label
    for (const b of [...document.querySelectorAll('button')].filter(same)) {
      // 往上找到这一行：包含角色名、只有这一个同名按钮
      let el = b.parentElement
      while (el && [...el.querySelectorAll('button')].filter(same).length === 1) {
        if (el.textContent.includes(role)) { b.setAttribute('data-readme', '1'); return }
        el = el.parentElement
      }
    }
  }, [role, label])
  return st.locator('[data-readme="1"]')
}
// “让他选”面板底下的按钮：“发给 2号”
const sendTo = (seat) => T('发给 {n}号').replace('{n}', String(seat + 1))
// 让他选：占卜师那一行点“让他选”，面板按能力预先选好 2 名玩家，发到 2号 手机上
await step('choose sheet', async () => {
  await st.setViewportSize({ width: 390, height: 844 }); await st.waitForTimeout(1500)
  await (await rowButton(L.board[1], T('让他选'))).click(); await st.waitForTimeout(800)
  await snap(st, { path: D + 'phone-choose.png' })
  await st.getByText(sendTo(seatA), { exact: true }).last().click(); await st.waitForTimeout(800)
  await st.setViewportSize({ width: 1180, height: 820 }); await st.waitForTimeout(800)
})
await step('player choose', async () => {
  await pA.waitForTimeout(800)
  await pA.locator('button', { hasText: /^3/ }).first().click(); await pA.locator('button', { hasText: /^6/ }).first().click()
  await snap(pA, { path: D + 'p-choose.png' })
  await pA.getByText(new RegExp('^' + T('确认'))).click(); await pA.waitForTimeout(500)
})
// 说书人把占卜师的结果发到 2号 手机上（2号 被下了毒，3号、6号 报“没有”）
await step('fortune teller info', async () => {
  await st.evaluate(async (text) => { (await import('/src/net/host.ts')).sendText(1, text) }, L.says.ft[0])
  await pA.waitForTimeout(1500); await pA.getByText(T('知道了')).click().catch(() => {})
  // 小镇：夜里大家睡着
  await pA.waitForTimeout(1500); await snap(pA, { path: D + 'p-town-night.png' })
})
// 投毒者（机器人）选了 6号：说书人手机上夜晚顺序那一行出现“给 6号 加上‘中毒’”
await step('poisoner pick', async () => {
  await (await rowButton(L.board[3], T('让他选'))).click(); await st.waitForTimeout(800)
  await st.getByText(sendTo(seatPoisoner), { exact: true }).last().click(); await st.waitForTimeout(1500)
  await st.setViewportSize({ width: 390, height: 844 }); await st.waitForTimeout(1500)
  const mark = T('给 {seats} 加上“{effect}”').replace('{seats}', T('{n}号').replace('{n}', String(seatB + 1))).replace('{effect}', L.marks[2][2])
  await st.getByText(mark, { exact: true }).first().evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await st.waitForTimeout(600); await snap(st, { path: D + 'phone-mark.png' })
  await st.setViewportSize({ width: 1180, height: 820 }); await st.waitForTimeout(800)
})
// ——— 私信（说书人手机）：私信列表带群聊、和 2号 的私信窗口用词块拼一句话、点“展示”全屏大字 ———
await step('whispers', async () => {
  // 邪恶阵营的群：4号投毒者、6号小恶魔，各说一句；5号发来一条私信还没读
  await st.evaluate(async ([seats, name]) => { const h = await import('/src/net/host.ts'); h.saveGroup('readme-evil', name, seats) }, [[seatPoisoner, seatB], L.group])
  await st.waitForTimeout(800)
  for (const [seat, text] of L.groupSay) {
    if (seat === seatB) await pB.evaluate(async (text) => { const p = await import('/src/net/player.ts'); p.sayInGroup('readme-evil', text) }, text)
    else bot[seat].send(JSON.stringify({ type: 'groupSay', group: 'readme-evil', id: `g-${seat}`, text }))
    await st.waitForTimeout(500)
  }
  bot[4].send(JSON.stringify({ type: 'whisper', id: 'w-readme', kind: 'text', text: L.whisper }))
  await st.waitForTimeout(1000)
  await st.setViewportSize({ width: 390, height: 844 }); await st.waitForTimeout(1200)
  const clear = () => st.evaluate(async () => { (await import('/src/ui/Toasts.tsx')).clearToasts() })
  await st.evaluate(async () => { (await import('/src/net/host.ts')).openWhisperList() })
  await st.waitForTimeout(1000); await clear(); await snap(st, { path: D + 'phone-whispers.png' })
  // 和 2号 的私信：上面是这一晚的往来（让他选、他选了谁），下面点词块拼一句话
  // 词块默认收着，先展开
  await st.evaluate(async (seat) => { (await import('/src/settings/store.ts')).useSettings.setState({ chatWords: true }); (await import('/src/net/host.ts')).openWhisper(seat, true) }, seatA)
  await st.waitForTimeout(800)
  const word = (w) => st.locator('button', { hasText: new RegExp(`^${w}$`) }).last().click()
  await word(T('{n}号').replace('{n}', '3')); await word(T('{n}号').replace('{n}', '6'))
  await st.locator(`[data-placeholder^="${T('发给 {who}').split('{who}')[0]}"]`).evaluate((el, tail) => { el.focus(); document.getSelection().selectAllChildren(el); document.getSelection().collapseToEnd(); document.execCommand('insertText', false, tail); el.blur() }, L.chatTail)
  // 点座位号时词块往下滚过，拍之前滚回最上面
  await st.evaluate((w) => { for (const e of document.querySelectorAll('.scroll-hidden')) if (e.textContent.startsWith(w)) e.scrollTop = 0 }, T('常用词'))
  await st.waitForTimeout(500); await clear(); await snap(st, { path: D + 'phone-chat.png' })
  await st.getByText(T('展示'), { exact: true }).last().click(); await st.waitForTimeout(600)
  await snap(st, { path: D + 'phone-show.png' })
  await st.getByText(T('点一下关闭'), { exact: true }).click(); await st.waitForTimeout(300)
  await st.evaluate(async () => { const h = await import('/src/net/host.ts'); h.closeWhisper(); h.closeWhisperList() })
  await st.setViewportSize({ width: 1180, height: 820 }); await st.waitForTimeout(800)
})
// ——— 天亮 ———
const goDay = (page) => page.evaluate(async () => {
    const a = await import('/src/game/actions.ts'); a.goDay()
    await new Promise((r) => setTimeout(r, 500))
    const { useGame } = await import('/src/game/store.ts')
    const { settings } = await import('/src/settings/store.ts'); const t = await import('/src/town/timer.ts')
    settings().set('countdownSeconds', 300); t.timerState.previousTimerElapsed = 0; t.timerState.timerTimeStart = Date.now() - 74000; t.timerState.timerStopped = false
    t.timerState.gameStartTime = Date.now() - 1000 * 60 * 31; t.timerState.dayTimeStart = Date.now() - 1000 * 260; t.bumpTimer()
})
await step('go day', async () => { await goDay(st); await st.waitForTimeout(1500) })
// 小镇：白天围成一圈，有人做动作、有人扔番茄
await step('town', async () => {
  for (const pg of [pA, pB]) await pg.getByText(T('知道了'), { exact: true }).click({ timeout: 3000 }).catch(() => {})
  await pA.waitForTimeout(1500); await waitIcons(pA)
  await pA.evaluate(async () => {
    const { showAct } = await import('/src/net/acts.ts'), { showGift } = await import('/src/net/gifts.ts')
    showAct(0, 'cheer'); showAct(6, 'wave'); showAct(3, 'jump')
    showGift({ id: 'readme-1', from: 7, to: 5, what: 'tomato' }); showGift({ id: 'readme-2', from: 2, to: 4, what: 'flower' })
  })
  // 顶上“几号向几号扔出”的提示会盖住顶栏，先藏起来
  const hide = await pA.addStyleTag({ content: '[aria-hidden] .st-raised { visibility: hidden !important }' })
  await pA.waitForTimeout(1100); await pA.screenshot({ path: D + 'p-town.png' })
  await hide.evaluate((el) => el.remove())
  if (process.env.UNTIL === 'town') { await browser.close(); process.exit() } // 只重拍首夜到小镇
  await pA.waitForTimeout(6000)
})
await step('ipad day', async () => { await snap(st, { path: D + 'ipad-day.png' }) })
// 录公聊转文字：白天提名投票面板上点了麦克风、已经录了一会儿（不真的拿麦克风，直接改录音的状态）
await step('record', async () => {
  await st.setViewportSize({ width: 390, height: 844 }); await st.waitForTimeout(1500)
  await st.evaluate(async () => {
    ;(await import('/src/mobile/uiStore.ts')).setMobileUI({ sheetExpanded: true })
    ;(await import('/src/online/recorder.ts')).useRecorder.setState({ on: true, since: Date.now() - 7 * 60000 - 23000, busy: 0, done: 12, left: null, failed: 0 })
    ;(await import('/src/ui/Toasts.tsx')).clearToasts()
  })
  await st.waitForTimeout(1200); await snap(st, { path: D + 'phone-record.png' })
  await st.evaluate(async () => {
    ;(await import('/src/online/recorder.ts')).useRecorder.setState({ on: false, since: 0, done: 0 })
    ;(await import('/src/mobile/uiStore.ts')).setMobileUI({ sheetExpanded: false })
  })
  await st.setViewportSize({ width: 1180, height: 820 }); await st.waitForTimeout(800)
})
// 手机说书：开着房间的这一局（座位下面有昵称、底栏是“私信”），卡片、圆桌、名册三种摆法，底下的流程面板收起来露出整个小镇
await step('phone layouts', async () => {
  await st.setViewportSize({ width: 390, height: 844 }); await st.waitForTimeout(1500)
  for (const layout of ['cards', 'ring', 'ledger', 'token']) {
    await st.evaluate(async (layout) => {
      const { setSeatMode } = await import('/src/settings/store.ts'); setSeatMode(layout)
      ;(await import('/src/mobile/uiStore.ts')).setMobileUI({ sheetExpanded: false })
      ;(await import('/src/ui/Toasts.tsx')).clearToasts()
    }, layout)
    await st.waitForTimeout(1200); await snap(st, { path: D + `phone-${layout}.png` })
  }
  await st.evaluate(async () => { const { settings } = await import('/src/settings/store.ts'); settings().set('seatLayout', 'cards'); settings().set('ringToken', false) })
  await st.setViewportSize({ width: 1180, height: 820 }); await st.waitForTimeout(800)
})
await step('ipad room', async () => {
  await st.evaluate(async () => { const h = await import('/src/net/host.ts'); h.useHost.setState({ showPanel: true }) })
  await st.waitForTimeout(1200)
  // 截图里显示线上的玩家页网址，不显示本机开发服务器的地址
  await st.evaluate(() => { const local = `${location.origin}/`; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.nodeValue.includes(local)) n.nodeValue = n.nodeValue.replace(local, 'https://tridentbotc.com/') })
  await snap(st, { path: D + 'ipad-room.png' })
  // 手机上往下滑：玩家私信、拉群、旁观
  await st.setViewportSize({ width: 390, height: 844 }); await st.waitForTimeout(1200)
  await st.getByText(L.spectator, { exact: true }).first().evaluate((el) => { el.scrollIntoView({ block: 'end' }); el.closest('.scroll-hidden').scrollTop += 24 })
  await st.waitForTimeout(500); await snap(st, { path: D + 'phone-room.png' })
  await st.setViewportSize({ width: 1180, height: 820 }); await st.waitForTimeout(800)
  await st.evaluate(async () => { const h = await import('/src/net/host.ts'); h.useHost.setState({ showPanel: false }) })
})
await step('player day locked', async () => {
  // 先关掉“天亮了”的提示卡
  for (const pg of [pA, pB]) await pg.getByText(T('知道了'), { exact: true }).click({ timeout: 3000 }).catch(() => {})
  const lock = pA.locator(`[aria-label="${T('锁住身份')}"]`)
  if (await lock.count()) await lock.click()
  await pA.waitForTimeout(1500); await snap(pA, { path: D + 'p-day-locked.png' })
})
await step('player notes', async () => {
  // 笔记里的魔典：几个座位标了报的身份、像善良还是邪恶，放了一个标记和两个恶魔伪装（存在手机上，按房间号存）
  await pB.evaluate(async ([code, circle, mark, bluffs]) => {
    const { usePlayer } = await import('/src/net/player.ts')
    const chars = usePlayer.getState().script?.characters ?? []
    const seats = {}
    for (const [seat, role, side, note] of circle) {
      const c = chars.find((x) => x.name === role)
      seats[seat] = { ...(c ? { role: c.name, icon: c.imageURL, team: c.team } : {}), side, note }
    }
    const from = chars.find((x) => x.name === mark[1])
    if (from) seats[mark[0]] = { ...seats[mark[0]], tags: [{ from: from.name, effect: mark[2], team: ['townsfolk', 'outsider', 'minion', 'demon'].indexOf(from.team), isGlobal: false, playerId: -1, isReversed: false }] }
    localStorage.setItem('RoomSeatNotes', JSON.stringify({ code, seats, bluffs }))
    localStorage.setItem('RoomNotesTab', 'grimoire')
  }, [code, L.circle, L.marks[2], L.bluffs.slice(0, 2)])
  await pB.getByRole('button', { name: T('笔记'), exact: true }).click(); await pB.waitForTimeout(800)
  await snap(pB, { path: D + 'p-notes-circle.png' })
  await pB.getByText(T('文字'), { exact: true }).click(); await pB.waitForTimeout(300)
  await pB.locator('.plain-textarea').fill(L.notes)
  await pB.waitForTimeout(300); await snap(pB, { path: D + 'p-notes.png' })
  await pB.locator(`[aria-label="${T('关闭')}"]`).click()
})
await step('player script', async () => {
  await pB.locator(`[aria-label="${T('全部角色')}"]`).click(); await pB.waitForTimeout(1500); await snap(pB, { path: D + 'p-script.png' })
  await pB.getByRole('button', { name: new RegExp(`${T('关闭')}|${T('完成')}`) }).first().click().catch(() => {})
})
// 说书人的投票页选好了提名的人，玩家的小镇里两个人站到中间
await step('nominate', async () => {
  await st.evaluate(async () => { (await import('/src/game/store.ts')).useGame.getState().set({ voteDraft: { ...(await import('/src/game/store.ts')).useGame.getState().voteDraft, from: 2, to: 7 } }) })
  await pA.waitForTimeout(2500); await snap(pA, { path: D + 'p-trial.png' })
  if (process.env.UNTIL === 'nominate') { await browser.close(); process.exit() } // 只重拍首夜到提名
  await st.evaluate(async () => { (await import('/src/game/store.ts')).useGame.getState().set({ voteDraft: { ...(await import('/src/game/store.ts')).useGame.getState().voteDraft, from: -1, to: -1 } }) })
  await st.waitForTimeout(500)
})
await step('play out the game', async () => {
  await st.evaluate(async ([says, talk]) => {
    const a = await import('/src/game/actions.ts'); const { useGame } = await import('/src/game/store.ts')
    const { makeLog } = await import('/src/game/log.ts'); const { team2Int } = await import('/src/game/loadScript.ts')
    const g = () => useGame.getState()
    const ch = (i) => g().playersAssignedCharacters[i]
    const add = (log) => g().set({ allLogs: [...g().allLogs, makeLog(log)] })
    const say = (seat, text) => add({ message: text, messager: seat + 1, type: 3, characterName: ch(seat).name, playerCharacters: [ch(seat).name], playerTeams: [team2Int(ch(seat).team)] })
    const nominate = (from, to, voters) => {
      const who = (i) => ({ n: i + 1, c: ch(i).name, t: team2Int(ch(i).team) })
      add({ message: '', messager: from + 1, type: 4, characterName: ch(from).name, playerNumbers: [from + 1, to + 1], playerCharacters: [ch(from).name, ch(to).name], playerTeams: [who(from).t, who(to).t] })
      add({ message: '', messager: from + 1, type: 5, characterName: ch(from).name, playerNumbers: voters.map((v) => v + 1), playerCharacters: voters.map((v) => ch(v).name), playerTeams: voters.map((v) => who(v).t) })
    }
    const wait = () => new Promise((r) => setTimeout(r, 120))
    // 占卜师（2号）夜里选了两个人、说书人发回结果
    const check = (seats, answer) => {
      add({ message: '', messager: 2, type: 3, characterName: ch(1).name, playerCharacters: [ch(1).name], playerTeams: [0], playerNumbers: seats })
      add({ message: says.to + answer, messager: 21, type: 3, characterName: '', playerCharacters: [], playerTeams: [5], sentTo: 2, sentKind: 'text' })
    }
    // 第 1 天
    for (const [seat, text] of says.d1) say(seat, text)
    nominate(2, 7, [0, 1, 2, 3, 5]); await wait(); a.toggleAlive(7); await wait()
    // 第 2 夜：恶魔杀了洗衣妇
    a.goNight(); await wait(); check([5, 7], says.ft[1]); a.toggleAlive(0); await wait(); a.goDay(); await wait()
    for (const [seat, text] of says.d2) say(seat, text)
    nominate(1, 4, [1, 2, 3, 5, 6]); await wait(); a.toggleAlive(4); await wait()
    // 第 3 夜：恶魔杀了共情者
    a.goNight(); await wait(); check([6, 7], says.ft[2]); a.toggleAlive(2); await wait(); a.goDay(); await wait()
    // 投毒者前一晚毒的是别人，占卜师这次拿到真信息；白天处决恶魔，善良获胜（大部分对局都是这样在白天结束）
    for (const [seat, text] of says.d3) say(seat, text)
    nominate(1, 5, [0, 1, 6]); await wait(); a.toggleAlive(5); await wait()
    // 白天录公聊转出来的文字（每段 30 秒，按时间存）
    const start = Date.now() - 50 * 60000
    g().set({ transcript: talk.map(([phase, text], i) => ({ at: start + i * 7 * 60000, phase, text })) })
  }, [L.says, L.talk])
  await st.waitForTimeout(800)
  // 放过标记的人死亡时，网站会问他留下的标记要不要移除，每死一个问一次，全部关掉
  const leave = st.locator('button', { hasText: new RegExp(`^${T('保持不变')}$`) }).last()
  for (let i = 0; i < 8 && await leave.isVisible(); i++) { await leave.click(); await st.waitForTimeout(400) }
})
await step('end game', async () => {
  await st.evaluate(async () => { const e = await import('/src/online/endGame.ts'); e.confirmEndGame() })
  await st.waitForTimeout(500); await st.locator('button', { hasText: new RegExp(`^${T('结束游戏')}$`) }).last().click(); await st.waitForTimeout(500)
  await st.getByText(T('善良阵营胜利'), { exact: true }).click()
  // 2号占卜师赢了（有礼炮）：评 MVP 投了 7号，给说书人点了赞
  await pA.waitForTimeout(1500)
  await pA.evaluate(async () => { (await import('/src/net/player.ts')).voteMvp(6) })
  await pA.locator(`[aria-label="${T('点赞')}"]`).click(); await pA.waitForTimeout(800)
  await pA.evaluate(() => document.querySelectorAll('.scroll-hidden').forEach((el) => { el.scrollTop = 0 }))
  await snap(pA, { path: D + 'p-win.png' })
  // 6号小恶魔输了：也投了票、点了赞，停在最上面露出“失败”
  await pB.evaluate(async () => { (await import('/src/net/player.ts')).voteMvp(1) })
  await pB.locator(`[aria-label="${T('点赞')}"]`).click(); await pB.waitForTimeout(800)
  await pB.evaluate(() => document.querySelectorAll('.scroll-hidden').forEach((el) => { el.scrollTop = 0 }))
  await pB.waitForTimeout(400); await snap(pB, { path: D + 'p-lose.png' })
  // 说书人的结算页：玩家评选 MVP 的进度、玩家评价、全场表现
  // 往下滑到“全场表现”的生命线图
  await st.waitForTimeout(1200)
  await st.setViewportSize({ width: 390, height: 844 }); await st.waitForTimeout(1500)
  // 手机上停在最上面：玩家评选 MVP、玩家评价，往下是全场表现
  await st.waitForTimeout(500); await snap(st, { path: D + 'phone-review.png' })
  // 复盘页的“公聊”分页：白天录下来转成的文字
  await st.getByRole('button', { name: T('公聊'), exact: true }).first().click(); await st.waitForTimeout(800)
  await snap(st, { path: D + 'phone-talk.png' })
  await st.getByRole('button', { name: T('结算'), exact: true }).first().click().catch(() => {})
  await st.setViewportSize({ width: 1180, height: 820 }); await st.waitForTimeout(800)
})
// ——— AI 复盘长图：内容是照这一局写好的，不请求 AI ———
await step('recap', async () => {
  // 存成图片时用不了替换的字体，先撤掉，不然量好的框和字对不上、叠在一起
  const png = await st.evaluate(async ([recap, names, looks]) => {
    document.getElementById('apple-like-fonts')?.remove()
    const { useGame } = await import('/src/game/store.ts'), { normalizeRecap } = await import('/src/ai/recapData.ts'), { renderRecapPoster } = await import('/src/ai/RecapPoster.tsx')
    const blob = await renderRecapPoster(useGame.getState(), normalizeRecap(recap), names, looks)
    return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob) })
  }, [L.recap, names, LOOKS])
  writeFileSync(D + 'recap.png', Buffer.from(png.split(',')[1], 'base64'))
})
// ——— 看表现：6号 手机上的全场表现（每人一条生命线），玩家页默认展开自己那一行，下面是他每一天做了什么 ———
await step('perf everyone', async () => {
  const tab = pB.getByRole('button', { name: T('全场表现'), exact: true }).first()
  await tab.click(); await pB.waitForTimeout(600)
  await tab.evaluate((el) => { el.scrollIntoView({ block: 'start' }); el.closest('.scroll-hidden').scrollTop -= 16 })
  await pB.waitForTimeout(500); await snap(pB, { path: D + 'p-perf-all.png' })
})
// ——— 查战绩：2号 登录了账号，这局是第 50 局 ———
// 拍图时没法真的用 Google 登录，账号接口（中转的 /me…）由脚本拦下来，喂一份造好的 49 局战绩加上这一局
await step('stats', async () => {
  const info = await pA.evaluate(async () => {
    const { usePlayer } = await import('/src/net/player.ts')
    const g = usePlayer.getState().final?.game ?? {}
    return { gameID: g.gameID, playName: g.playName, chars: (g.playersAssignedCharacters ?? []).map((c) => ({ name: c.name, team: c.team, imageURL: c.imageURL })) }
  })
  const me = fakeMe()
  await fakeAccount(pA.context(), { user: me, plays: fakePlays(info, me) })
  // 先登录，等中转回过“账号不对”（拍图用的口令是假的），再说这个座位记进了账号
  await pA.evaluate(async (me) => { const { useAccount } = await import('/src/net/account.ts'); useAccount.setState({ token: 'readme', user: me }) }, me)
  await pA.waitForTimeout(1500)
  await pA.evaluate(async (name) => { const { usePlayer } = await import('/src/net/player.ts'); usePlayer.setState({ accountName: name }) }, me.username)
  await pA.getByText(T('这局达成的成就'), { exact: true }).waitFor({ timeout: 10000 })
  // 结算页上这局达成的成就：等礼炮放完（30 秒），彩纸不挡字
  await pA.waitForTimeout(30000)
  await pA.getByText(T('这局达成的成就'), { exact: true }).first().evaluate((el) => { el.scrollIntoView({ block: 'start' }); el.closest('.scroll-hidden').scrollTop -= 16 })
  await pA.waitForTimeout(500); await snap(pA, { path: D + 'p-end-badges.png' })
  // 看表现：2号 的“我的表现”（每晚选了谁、收到什么、白天提名投票）
  await pA.getByRole('button', { name: T('我的表现'), exact: true }).first().evaluate((el) => { el.scrollIntoView({ block: 'start' }); el.closest('.scroll-hidden').scrollTop -= 16 })
  await pA.waitForTimeout(500); await snap(pA, { path: D + 'p-perf-mine.png' })
})
bots.forEach((b) => b.close())
await st.evaluate(async () => { const h = await import('/src/net/host.ts'); h.closeRoom() })

// ——— 配板（手机）：选牌页上选好这一局的 8 张，底下是“盲选”“玩家开抽” ———
await step('phone setup', async () => {
  const ph = await ctx(390, 844)
  await ph.goto(B + '/grimoire/?stay'); await ph.waitForTimeout(1500)
  await ph.evaluate(async (L) => {
    const nav = await import('/src/nav.ts')
    const json = await (await fetch(L.script)).json()
    nav.useNav.setState({ playJSON: json, loadLast: false, viewNumber: 1, demo: false })
    await new Promise((r) => setTimeout(r, 1500))
    const a = await import('/src/game/actions.ts'); const { useGame, setGame } = await import('/src/game/store.ts')
    for (let k = 0; k < 20 && useGame.getState().playerCount < 8; k++) a.addPlayer()
    setGame({ showSetup: true })
    await new Promise((r) => setTimeout(r, 1200))
    const f = await import('/src/setup/flowState.ts')
    const deck = f.useSetupFlow.getState().deck
    f.setFlow({ picked: deck.map((c) => L.board.includes(c.name)) })
  }, { script: L.script, board: L.board })
  await ph.getByText(T('撤销'), { exact: true }).first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {})
  await ph.waitForTimeout(800); await snap(ph, { path: D + 'phone-setup.png' })
  await ph.context().close()
})

// ——— 夜里选人和角色：梦殒春宵的麻脸巫婆（暗流涌动里没有人夜里选角色），第二夜 ———
await step('pit-hag', async () => {
  const sv = { ...L.sv }
  // 中文的梦殒春宵剧本不在仓库里，从线上剧本库取（只读）
  if (sv.id) sv.json = await (await fetch(`${LIBRARY}/library/${sv.id}`)).json()
  const host = await ctx(1180, 820)
  await host.goto(B + '/grimoire/?stay'); await host.waitForTimeout(1500)
  await setupBoard(host, sv)
  await host.evaluate(async () => { const a = await import('/src/game/actions.ts'); a.goDay(); await new Promise((r) => setTimeout(r, 300)); a.goNight() })
  const room = await openRoom(host)
  const hag = 6 // 7号 麻脸巫婆
  const ws = []
  for (let seat = 0; seat < 8; seat++) {
    if (seat === hag) continue
    const w = new WebSocket(`ws://localhost:8787/rooms/${room}/ws`)
    await new Promise((r) => w.on('open', r))
    w.send(JSON.stringify({ type: 'hello' })); w.send(JSON.stringify({ type: 'claim', seat, name: names[seat] }))
    ws.push(w)
  }
  const p = await ctx(390, 844)
  await p.goto(`${B}/online/?room=${room}`)
  await p.locator(`[data-placeholder="${T('大家都认得的名字')}"]`).fill(names[hag])
  await p.locator('button', { hasText: new RegExp(`^${hag + 1}`) }).first().click()
  await p.waitForTimeout(1200)
  // 和夜晚顺序里点“让他选”一样：按能力预先选好（一名玩家、一个角色），说明默认空着
  await host.evaluate(async (seat) => {
    const h = await import('/src/net/host.ts')
    const { guessChoose } = await import('/src/net/guessChoose.ts')
    const { useGame } = await import('/src/game/store.ts')
    const c = useGame.getState().playersAssignedCharacters[seat]
    const o = guessChoose(c.ability, '')
    h.sendChoose(seat, o, '')
  }, hag)
  await p.waitForTimeout(1500)
  // 点完座位页面会自己平滑滚到“选角色”，等它滚完再选、再往下滑，不然会被拉回镇民那一组
  await p.locator('button', { hasText: /^3/ }).first().click(); await p.waitForTimeout(1200)
  await p.locator('button', { hasText: new RegExp(`^${sv.pick}$`) }).first().click(); await p.waitForTimeout(600)
  // 滑到选中的方古：看得到外来者、爪牙、恶魔几组，底下的按钮写着“确认 3号、方古”
  await p.locator('button', { hasText: new RegExp(`^${sv.pick}$`) }).first().evaluate((el) => el.scrollIntoView({ block: 'end' }))
  await p.waitForTimeout(400); await snap(p, { path: D + 'p-choose-role.png' })
  ws.forEach((w) => w.close())
  await host.evaluate(async () => { (await import('/src/net/host.ts')).closeRoom() })
  await p.context().close(); await host.context().close()
})
await browser.close()
