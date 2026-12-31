// README 截图用的假数据：账号、战绩、好友。shots.mjs 和 site.mjs 共用。
// 拍图时没法真的登录，中转的账号接口由脚本拦下来喂这些；返回里照线上一样不带别人的账号编号。
export const EN = process.env.README_LANG === 'en'

export const NAMES = EN ? ['Alex', 'Sam', 'Ben', 'Dana', 'Leo', 'Jay', 'Mia', 'Tom'] : ['阿明', '小红', '老王', '大刘', '小周', '阿杰', '小雨', '老陈']
const day = 86400000

/** 每个座位穿的装扮（account/look.ts 的编码，清单只往后加，所以一直认得）。2号 是占卜师套装，7号 森林，6号 雷霆；3号、8号 是像素版 */
export const LOOKS = ['look-q000402010f0015010013020f', 'look-q000708010u001b010i1i010lzzzzzz02010000', 'look-p00050b090l00090100170407', 'look-q010q00020e000001060t0a0p',
  'look-q000603030q00170100140b0g', 'look-q000309021i002001172c051a', 'look-q0008070114001m010u1w0h0w', 'look-p010m01000d000504000o090h']

/** 拍图的玩家都没有真账号：中转发来的房间信息里给坐了人的座位配上装扮，结束时的头像也一样 */
export async function dressRoom(page) {
  const dress = (m) => {
    try {
      const d = JSON.parse(m)
      if (d.type !== 'room') return m
      d.room.seats.forEach((s, i) => { if (s.taken) s.avatar = LOOKS[i] })
      if (d.room.ended) d.room.ended.avatars = LOOKS
      return JSON.stringify(d)
    } catch { return m }
  }
  await page.routeWebSocket(/:8787/, (ws) => {
    const up = ws.connectToServer()
    ws.onMessage((m) => up.send(m)); up.onMessage((m) => ws.send(dress(m)))
  })
}

/** 登录的“我”：2号 小红 */
export const me = () => ({ id: 'readme-me', username: NAMES[1], createdAt: Date.now() - 200 * day, avatar: LOOKS[1] })

/** 抽卡：剩几张券、几个碎片、已经有的（穿在身上的占卜师套装在里面） */
const draw = () => ({ tickets: 12, shards: 165, owned: ['set.seer', 'pet.raven', 'hat.moon', 'hand.starwand', 'bg.fireworks'], sinceEpic: 4, sinceLegend: 21, recent: [] })
const outfits = () => (EN ? ['Fortune Teller', 'Forest', 'Tavern'] : ['占卜师', '森林', '酒馆']).map((name, i) => ({ name, look: LOOKS[[1, 6, 4][i]] }))

/** 社区的帖子：GET /community 和点开的一帖。编的内容，不拿真帖子 */
const POSTS = () => {
  const at = (h) => Date.now() - h * 3600000, who = (i) => ({ name: NAMES[i], avatar: LOOKS[i] })
  const [meet, look, talk] = EN
    ? [['Saturday night, 3 seats left', 'New players welcome. We start with a rules walkthrough.', 'Board game café, 2nd floor'], ['Forest outfit complete', 'The antler wreath took me the longest.'], ['When should the Washerwoman come out?', 'I claim on day one, but the Demon always gets me that night. What do you do?']]
    : [['周六晚上，还缺 3 人', '欢迎新手，开局前会讲一遍规则。', '桌游吧二楼'], ['森林套装集齐了', '鹿角花冠抽了最久。'], ['洗衣妇第一天要不要跳？', '我一般第一天就跳，可当晚就被恶魔杀了。大家怎么打？']]
  const sat = new Date(Date.now() + 3 * day); sat.setHours(19, 30, 0, 0)
  return [
    { id: 'p1', kind: 'meet', title: meet[0], text: meet[1], at: at(2), author: who(0), comments: 4, joined: 6, likes: 8, meet: { when: sat.getTime(), tz: sat.getTimezoneOffset(), place: meet[2], need: 9 } },
    { id: 'p2', kind: 'look', title: look[0], text: look[1], at: at(5), author: who(6), comments: 7, joined: 0, likes: 23, look: LOOKS[6] },
    { id: 'p3', kind: 'talk', title: talk[0], text: talk[1], at: at(9), author: who(4), comments: 15, joined: 0, likes: 12 },
    { id: 'p4', kind: 'look', title: EN ? 'Thunder looks great in the dark' : '雷霆套装配夜景', text: '', at: at(26), author: who(5), comments: 3, joined: 0, likes: 17, look: LOOKS[5] },
  ]
}
export async function fakeCommunity(context) {
  await context.route((url) => url.port === '8787' && url.pathname.startsWith('/community'), (route) => {
    const id = new URL(route.request().url()).pathname.split('/')[2], list = POSTS()
    const says = EN ? ['Congratulations! The rabbit goes well with it.', 'I still need the wings.', 'Pulled it on my third draw yesterday.'] : ['恭喜！兔子和它很配。', '我还差翅膀。', '我昨天第三抽就出了。']
    const body = id ? { ...list.find((p) => p.id === id), thread: says.map((text, i) => ({ n: i + 1, text, at: Date.now() - (4 - i) * 3600000, author: { name: NAMES[[0, 4, 5][i]], avatar: LOOKS[[0, 4, 5][i]] }, likes: 3 - i })) } : { list, more: false }
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) })
  })
}

/** 好友：一起玩过的人自动加上，其中一个正在别的房间里 */
export const friends = () => [
  { id: 'readme-f1', name: NAMES[0], avatar: LOOKS[0], since: Date.now() - 120 * day, room: { code: 'KTQP', role: 'player', at: Date.now() - 600000 } },
  { id: 'readme-f2', name: NAMES[5], avatar: LOOKS[5], since: Date.now() - 90 * day },
  { id: 'readme-f3', name: NAMES[2], avatar: LOOKS[2], since: Date.now() - 30 * day },
]

/**
 * “查战绩”用的假战绩：这一局（2号，赢了）是第 50 局，前面 49 局造好。从新到旧排，和中转给的一样。
 * 这局刚好达成：局数升级到小镇元老（50 局）、连胜升级到五连胜（前 4 局都赢）、火眼金睛又一次（投票处决了小恶魔）。
 * info：这一局的 gameID、剧本名、每个座位的角色（name、team、imageURL）
 */
export function statsPlays(info, user) {
  const now = Date.now()
  const chars = info.chars
  const others = EN ? ['Bad Moon Rising', 'Sects & Violets'] : ['黯月初升', '梦殒春宵']
  const names = NAMES.filter((_, i) => i !== 1)
  // 输赢：前 4 局赢，再往前是一局输，其余的连胜不超过 3
  const old = 'WWWWL' + 'WWLWLWWWLWLLWWLWWWLWLWWLLWWWLWLWWLWLWWWLLWLW'
  const evilOf = (c) => c.team === 'minion' || c.team === 'demon'
  const at = (k) => { const d = new Date(now - k * 3 * day); d.setHours(21, 30, 0, 0); return d.getTime() }
  const base = { roomCode: 'READ', nickname: user.username }
  const plays = [{
    ...base, gameId: info.gameID, playName: info.playName, seat: 1, playerCount: chars.length, role: chars[1].name, evil: false, win: true, winner: 'good',
    endedAt: at(0), detail: true, team: chars[1].team, icon: chars[1].imageURL, alive: true,
    perf: { nominations: 2, nominated: 0, votes: 3, votedOut: 3, votedDemon: 1, days: 3, nights: 3, minutes: 34 }, mvp: [],
    mates: names.slice(0, 4).map((name, i) => ({ id: `m${i}`, name, evil: evilOf(chars[i === 0 ? 0 : i + 1]) })),
  }]
  for (let k = 1; k < 50; k++) {
    const c = chars[(k * 5) % chars.length]
    const evil = evilOf(c)
    const win = old[k - 1] === 'W'
    const death = k % 5 === 1 ? 'night' : k % 5 === 3 ? 'executed' : k % 11 === 6 ? 'day' : undefined
    plays.push({
      ...base, gameId: `old-${k}`, playName: k % 5 === 2 ? others[0] : k % 7 === 4 ? others[1] : info.playName, seat: k % 8, playerCount: 7 + (k % 6),
      role: c.name, evil, win, winner: win === evil ? 'evil' : 'good', endedAt: at(k), detail: k < 12, team: c.team, icon: c.imageURL, alive: !death,
      perf: { nominations: k % 3, nominated: k % 4 === 0 ? 1 : 0, votes: 2 + (k % 3), votedOut: 1 + (k % 2), votedDemon: k % 7 === 3 ? 1 : 0, days: 3 + (k % 3), nights: 3 + (k % 3), minutes: 50 + ((k * 7) % 40), ...(death ? { death, deathDay: 2 } : {}) },
      mvp: [2, 9, 15, 23, 31].includes(k) ? [win ? 'win' : 'lose'] : [],
      // 同桌玩家评选 MVP 是后来才有的：只有最近 19 局有，当选了 4 次
      ...(k < 20 ? { peerMvp: [3, 7, 12, 16].includes(k), peerVotes: [3, 7, 12, 16].includes(k) ? 3 + (k % 2) : k % 3 } : {}),
      mates: names.flatMap((name, i) => ((k + i) % 3 !== 0 ? [{ id: `m${i}`, name, evil: (k + i) % 4 === 0 }] : [])),
    })
  }
  return plays
}

/**
 * 拦下中转的账号接口（/me…）喂假数据；站长接口一律 403（不拍站长后台）。
 * extra(path) 可以先接管某些路径，返回 undefined 时照这里的默认
 */
export async function fakeAccount(context, { user = me(), plays = [], chars = [], extra } = {}) {
  await context.route((url) => url.port === '8787' && url.pathname.startsWith('/me'), (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    const reply = (status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) })
    const pick = extra?.(path, req)
    if (pick !== undefined) return reply(200, pick)
    if (path.startsWith('/me/owner')) return reply(403, { error: 'forbidden' })
    if (path === '/me/sync') return reply(200, { push: [], pull: [], remove: [], recapPush: [], recapPull: [] })
    if (req.method() !== 'GET' && path !== '/me/favorites') return reply(200, { ok: true })
    const body = path === '/me' ? user : path === '/me/plays' ? plays : path === '/me/hosted' ? [] : path === '/me/friends' ? friends()
      : path === '/me/friends/requests' || path === '/me/gifts' ? [] : path === '/me/draw' ? draw() : path === '/me/outfits' ? outfits()
      : path === '/me/achievement-rates' ? { players: 120, done: {} } : path === '/me/favorites' ? { ids: [] } : path === '/me/library' ? { ids: [], ratings: {}, played: [] } : null
    return body ? reply(200, body) : reply(404, { error: 'not found' })
  })
}

/**
 * 剧本库、角色总表：本地中转的剧本库是空的，GET 转去线上剧本库取（只读）；POST（开过几局的计数、反馈、上传）一律拦掉，不往线上记
 */
export const LIBRARY = process.env.LIBRARY_URL || 'https://api.tridentbotc.com'
export async function liveLibrary(context) {
  await context.route((url) => url.port === '8787' && url.pathname.startsWith('/library'), async (route) => {
    const req = route.request()
    if (req.method() !== 'GET') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"ok":true}' })
    const u = new URL(req.url())
    try {
      const r = await fetch(LIBRARY + u.pathname + u.search)
      const headers = { 'Access-Control-Allow-Origin': '*', 'Content-Type': r.headers.get('content-type') || 'application/json' }
      return route.fulfill({ status: r.status, headers, body: Buffer.from(await r.arrayBuffer()) })
    } catch { return route.abort() }
  })
}
