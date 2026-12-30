// 测试用的入口：不问 Claude，判定用 simulate.ts 的假 AI，玩家说的话是写好的
import { fakeAI, seeded } from '../simulate'
import type { Sample } from './claude'

// 网址后面写 #种子x倍速，比如 #7x4
const [seed, speed = 1] = location.hash.slice(1).split('x').map(Number)
const r = seeded(seed || 120)
Math.random = r
if (speed > 1) {
  const { setTimeout: later, setInterval: every } = window, now = Date.now, t0 = now()
  Object.assign(window, { setTimeout: (f: () => void, ms = 0) => later(f, ms / speed), setInterval: (f: () => void, ms = 0) => every(f, ms / speed) })
  Date.now = () => t0 + (now() - t0) * speed
}
const slow = (ms: number) => new Promise((done) => setTimeout(done, ms))
const seat = () => 2 + Math.floor(r() * 6)
const TALK = ['我先报吧，我是共情者，昨晚是 1。', '3号你有没有信息，先说个范围也行。', '我这边没什么可说的，外来者数不对。', '那 5号你跳一个，不跳我就提你了。', '等等，他昨天可不是这么说的。', '我站 2号，他信息和我对得上。']
const sample: Sample = async (input, o) => {
  const text = input[0].content
  await slow(500)
  let out = ''
  if (text.includes('选本局 MVP')) out = JSON.stringify({ mvp: { 2: 5, 3: 5, 4: 1, 5: 3, 6: 5, 7: 1 }, rate: { 2: true, 3: true, 4: false, 5: true, 6: true, 7: true } })
  else if (text.includes('赛后复盘')) out = JSON.stringify({ headline: '第二天的一票翻盘', opening: '7 人局，恶魔开局就坐在占卜师旁边。', good: '信息报得早，提名敢出手。', evil: '伪装跟得上，可惜第二天没护住。', phases: [{ when: '第1夜', title: '第一刀还没落下', text: '投毒者先手，信息位里混进了一条假信息。', events: [{ seat: 1, did: '得到信息', note: '后来对上了' }] }, { when: '第1天', title: '各报各的', text: '大家互相问角色，没有结论。' }], duels: [], liars: [], players: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ seat: n, line: '第一天就把信息说了出来。' })), mvp_win: { player: '5号', reason: '带头提名' }, mvp_lose: { player: '3号', reason: '装得很像' } })
  else if (text.includes('决定今天这 6 个人')) out = JSON.stringify({ noms: [{ from: 4, to: 6, say: '6号 从头到尾没给过信息，我提他。', reply: '我是士兵，留着我没坏处。', votes: [3, 4, 5, 7] }, { from: 3, to: 1, say: '1号 你也说得太少了。', reply: '', votes: [3, 4] }], tonight: { 2: [5] }, claims: { 6: '士兵' } })
  else if (text.includes('votes 是会举手的人')) out = JSON.stringify({ reply: '不是我，你们看看 6号。', votes: [2, 3, 4, 5].filter(() => r() < 0.6) })
  else if (text.includes('私聊的群')) out = JSON.stringify({ seat: Number(/"seat":(\d)/.exec(text)?.[1] ?? 2), say: '我是有信息的，你先说你是什么。' })
  else if (text.includes('群聊里说了话')) out = JSON.stringify({ seat: Number(/由群里的队友[\s\S]*"seat":(\d)/.exec(text)?.[1] ?? 2), say: '你跳厨师，我今晚下 3号。' })
  else {
    // 真人说了开始提名：大家点同意
    const go = /1号：[^\n]*开始提名[^\n]*\n(?!.*\d号：)/.test(text)
    for (let i = 0; i < 4; i++) {
      const line = `${JSON.stringify(go ? { seat: i + 2, ready: true } : { seat: seat(), say: TALK[Math.floor(r() * TALK.length)] })}\n`
      out += line
      if (o?.signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'cancelled' })
      o?.onText?.({ text: out, delta: line })
      await slow(300)
    }
    return { text: out, truncated: false }
  }
  return { text: out, truncated: false }
}
const judge = fakeAI(r)
Object.assign(window, { fakeSample: sample, fakeStoryteller: async (q: Parameters<typeof judge>[0]) => { await slow(400); return judge(q) } })
// 网址里带 ?live：没有打字框，看正式对局的样子
Object.assign(window, { live: new URLSearchParams(location.search).has('live') })
void import('./main')
