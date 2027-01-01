import { afterAll, expect, it, vi } from 'vitest'
import type { ClientMessage, RoomInfo } from './protocol'

vi.stubGlobal('document', { visibilityState: 'visible', hasFocus: () => true, documentElement: {}, addEventListener: () => {} })
vi.stubGlobal('window', { addEventListener: () => {}, matchMedia: () => ({ matches: false, addEventListener: () => {} }) })
vi.stubGlobal('location', new URL('https://tridentbotc.com/online/'))
afterAll(() => vi.unstubAllGlobals())

const room = (ended: boolean) => ({ code: 'DEMO', ...(ended ? { ended: { version: 1 } } : {}) }) as unknown as RoomInfo

it('换了新的一局：上一局投的 MVP、点的赞踩、计不计入战绩清掉，结算时可以再投', async () => {
  const { openLocalRoom, usePlayer } = await import('./player')
  const receive = openLocalRoom('DEMO', 0, '', () => {})
  const picks = () => { const { mvpPick, ratePick, countPick } = usePlayer.getState(); return [mvpPick, ratePick, countPick] }
  const vote = () => { receive({ type: 'room', room: room(true) }); receive({ type: 'mvpPick', seat: 3 }); receive({ type: 'ratePick', up: false }); receive({ type: 'countPick', yes: false }) }
  vote()
  expect(picks()).toEqual([3, false, false])
  // 还在结算页：别的更新不会清掉
  receive({ type: 'room', room: room(true) })
  expect(picks()).toEqual([3, false, false])
  // 同一个房间开了新的一局，没有下载到上一局的复盘也一样
  receive({ type: 'room', room: room(false) })
  expect(picks()).toEqual([null, null, null])
  vote()
  openLocalRoom('DEMO2', 0, '', () => {})
  expect(picks()).toEqual([null, null, null])
})

it('AI 说书的房间：私信、群聊换成这一局里的操作发，没收下的不再补发、告诉界面', async () => {
  const { openLocalRoom, sendAist, sendWhisper, usePlayer, whenRefused } = await import('./player')
  const out: ClientMessage[] = [], refused: unknown[] = []
  whenRefused((no) => refused.push(no))
  const receive = openLocalRoom('AISTT', 2, '', (m) => out.push(m))
  receive({ type: 'room', room: { ...room(false), code: 'AISTT', aist: { stage: 'play' } } as RoomInfo })
  sendWhisper('text', '投毒者能选自己吗')
  const dm = out.at(-1) as Extract<ClientMessage, { type: 'aist' }>
  expect(dm).toMatchObject({ type: 'aist', input: { t: 'dm', seat: 2, text: '投毒者能选自己吗' } })
  // 操作：等回音，返回没收下的原因
  const no = sendAist({ t: 'ready', seat: 2, on: true }), ready = out.at(-1) as Extract<ClientMessage, { type: 'aist' }>
  receive({ type: 'aistDone', id: ready.id, no: 'late' })
  expect(await no).toBe('late')
  const yes = sendAist({ t: 'ready', seat: 2, on: true }), again = out.at(-1) as Extract<ClientMessage, { type: 'aist' }>
  // 断线重连、坐回座位：没收到回音的两条都再发一次，编号不变；收到过回音的不发
  out.length = 0
  receive({ type: 'seated', seat: 2, name: '', seatToken: 't' })
  expect(out.filter((m) => m.type === 'aist').map((m) => m.id).sort()).toEqual([dm.id, again.id].sort())
  receive({ type: 'aistDone', id: again.id, no: null })
  expect(await yes).toBeNull()
  receive({ type: 'aistDone', id: dm.id, no: 'many' })
  expect(refused).toEqual(['many'])
  out.length = 0
  receive({ type: 'seated', seat: 2, name: '', seatToken: 't' })
  expect(out.filter((m) => m.type === 'aist')).toEqual([])
  // 中转照常发来的空私信、空群聊不盖掉这一局里的
  usePlayer.setState({ groups: [{ id: 'g' }] as never })
  receive({ type: 'groups', groups: [] })
  expect(usePlayer.getState().groups).toHaveLength(1)
})
