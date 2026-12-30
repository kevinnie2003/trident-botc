// 试玩局的房间：数据从这一局算，玩家在联机页面里发的私信、群聊交给这一局
import { openLocalRoom, usePlayer } from '../../net/player'
import type { ClientMessage, FinalInfo, ServerMessage } from '../../net/protocol'
import { showAlert } from '../../ui/Alert'
import type { Script } from '../types'
import { inboxOf, inputOf, roomInfo, scriptInfo } from '../ui/room'
import { refusedText } from '../ui/words'
import type { View } from '../view'
import { act, castMvp, castRate, endInfo, useTrial } from './game'
import { ME, NAMES } from './players'

let receive: ((msg: ServerMessage) => void) | null = null
let open = ''
let last: { view: View; script: Script } | null = null

async function onSend(msg: ClientMessage) {
  if (msg.type === 'mvpVote') { if (msg.seat !== null) castMvp(msg.seat); return }
  if (msg.type === 'rateHost') { if (msg.up !== null) castRate(msg.up); return }
  if (msg.type === 'groupAsk' && !msg.ask) { receive?.({ type: 'groupAsks', asks: [] }); return }
  const input = inputOf(msg, ME)
  if (!input) return
  const refused = await act(input)
  // 群拉好了，去掉“等说书人同意”
  if (!refused && msg.type === 'groupAsk') receive?.({ type: 'groupAsks', asks: [] })
  if (!refused || !last) return
  if (msg.type === 'groupAsk' && msg.ask) receive?.({ type: 'groupAsks', asks: [{ ...msg.ask, from: ME, at: Date.now(), declined: true }] })
  else showAlert({ title: refusedText(refused), buttons: [{ label: '好' }] })
  // 没有收下的不再显示“发送中”
  const { messages, sent } = inboxOf(last.view, last.script, ME)
  if (msg.type === 'whisper') receive?.({ type: 'inbox', messages, sent: [...sent, { id: msg.id, seat: ME, kind: 'text', text: '', phase: '', sentAt: 0 }] })
  if (msg.type === 'groupSay') receive?.({ type: 'groups', groups: [] })
  syncRoom(open, last.view, last.script)
}

/** final 是结束后的复盘，还没结束是 null */
export function syncRoom(id: string, view: View, script: Script, final: FinalInfo | null = usePlayer.getState().final) {
  if (open !== id || !receive) {
    receive = openLocalRoom(id, ME, NAMES[ME], (msg) => { void onSend(msg) })
    open = id
    receive({ type: 'script', script: scriptInfo(script) })
  }
  last = { view, script }
  const { end } = useTrial.getState()
  receive({ type: 'room', room: roomInfo(view, id, NAMES, view.over ? endInfo(end) : {}) })
  if (view.over) {
    if (ME in end.mvp) receive({ type: 'mvpPick', seat: end.mvp[ME] })
    if (ME in end.rate) receive({ type: 'ratePick', up: end.rate[ME] })
    if (usePlayer.getState().final !== final) usePlayer.setState({ final })
  }
  receive({ type: 'inbox', ...inboxOf(view, script, ME) })
  receive({ type: 'groups', groups: view.groups })
}
