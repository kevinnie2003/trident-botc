// AI 说书的房间，房主这边：开房间、换剧本、开始、处理停住、提前结束。房主口令只在他自己的浏览器里（localStorage 的 AistRoom）。
// 房主也是桌上的玩家，这些操作都看不到别人的身份
import { talkPrompt, talkVocabulary, talkWords } from '../online/talkWords'
import { AISettings, openAIProvider, VoiceSettings } from '../ai/providers'
import type { RolePlan, Script } from '../aist/types'
import { lang, t } from '../i18n'
import { accountToken } from './account'
import { embeddedIcons, iconsKey } from './icons'
import type { AistKey, AistOrder, RoomError, TalkSetup } from './protocol'
import { announceNextRoom, createRoom, RelayError } from './relay'
import { relayURL } from './relayURL'

const KEY = 'AistRoom'
interface Mine { code: string; token: string }
function mine(): Mine | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Mine | null } catch { return null }
}
/** 这个房间是不是我开的 */
export const ownsRoom = (code: string) => mine()?.code === code

/** 用自己的 Key，没填就用站长借的；都没有是 null */
export function aistKey(): AistKey | null {
  if (!AISettings.isConfigured) return null
  const c = AISettings.config
  if (c.lent) return { lent: true }
  return { style: c.provider.style, base: c.baseURL, model: c.model, key: c.apiKey, ...(c.provider.usesMaxCompletionTokens ? { maxCompletion: true } : {}) }
}

/** 录音转文字用谁、认哪些词。房间还没人坐，昵称先不带 */
function talkSetup(script: Script): TalkSetup {
  const key = VoiceSettings.usesGPT ? AISettings.apiKey(openAIProvider()).trim() : '', en = lang === 'en'
  return {
    ...(key ? { key } : {}), languages: [en ? 'en' : 'zh'], prompt: talkPrompt(en),
    keywords: talkWords(talkVocabulary({ roles: script.characters.map((c) => c.name), names: [], en })),
  }
}

// 读好的处理方式存在本机：同一个剧本再开一局不用再读一遍
const PLANS = 'AistPlans'
interface Saved { key: string; plans: RolePlan[] }
const savedPlans = (): Saved[] => { try { const v = JSON.parse(localStorage.getItem(PLANS) ?? '[]') as Saved[]; return Array.isArray(v) ? v : [] } catch { return [] } }
/** 读剧本的提示词改了、要大家重新读一遍时加一 */
const PLAN_VERSION = 2
function scriptKey(s: Script): string {
  let h = 5381
  for (const x of [...s.characters.map((c) => `${c.name}|${c.team}|${c.ability}`), ...s.rules.map((r) => r.text)]) for (const ch of x) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0
  return `${PLAN_VERSION}-${s.characters.length}-${h.toString(36)}`
}
export function keepPlans(script: Script, all: RolePlan[]) {
  // 旅行者的处理方式是加入时定的，每局重新定
  const plans = all.filter((p) => !script.travelers?.some((c) => c.name === p.role) || script.characters.some((c) => c.name === p.role))
  const key = scriptKey(script), old = savedPlans()
  if (old[0]?.key === key) return
  try { localStorage.setItem(PLANS, JSON.stringify([{ key, plans }, ...old.filter((x) => x.key !== key)].slice(0, 6))) } catch { /* 存不了就下次再读 */ }
}

async function post(room: Mine, path: string, body: unknown): Promise<RoomError | null> {
  try {
    const res = await fetch(`${relayURL()}/rooms/${encodeURIComponent(room.code)}/${path}`, { method: 'POST', headers: { Authorization: `Bearer ${room.token}`, 'Content-Type': 'text/plain' }, body: JSON.stringify(body) })
    if (res.ok) return null
    const e = await res.json().catch(() => null) as Partial<RoomError> | null
    return { error: t(e?.error || '操作失败'), code: e?.code } // i18n-ignore 中转的错误文字
  } catch { return { error: t('网络连接失败') } }
}
/** 对房间做一件事。成功是 null，不成功是写给人看的原因 */
export async function aistOrder(code: string, order: AistOrder): Promise<string | null> {
  const room = mine()
  if (!room || room.code !== code) return t('无权操作此房间')
  return (await post(room, 'aist', order))?.error ?? null
}

/** 把剧本交给房间。嵌在剧本里的小图单独传 */
async function putScript(room: Mine, script: Script): Promise<string | null> {
  const ai = aistKey()
  if (!ai) return t('尚未配置 AI')
  const light = (l: Script['characters']) => l.map((c) => ({ ...c, imageURL: c.imageURL.startsWith('data:') ? '' : c.imageURL }))
  const slim: Script = { ...script, characters: light(script.characters), ...(script.travelers ? { travelers: light(script.travelers) } : {}) }
  const plans = savedPlans().find((x) => x.key === scriptKey(script))?.plans
  const no = await post(room, 'aist', { op: 'open', script: slim, ai, talk: talkSetup(script), ...(plans ? { plans } : {}), ...('lent' in ai ? { account: accountToken() } : {}) } satisfies AistOrder)
  if (no) return no.error
  const icons = embeddedIcons([...script.characters, ...(script.travelers ?? [])]), key = iconsKey(icons)
  if (key) await post(room, 'icons', { key, icons })
  return null
}
export async function changeScript(code: string, script: Script): Promise<string | null> {
  const room = mine()
  return room?.code === code ? putScript(room, script) : t('无权操作此房间')
}

/** 开一个房间，返回房间号。from 是刚打完的那个房间：告诉还在那里的人 */
export async function openAistRoom(script: Script, seats: number, from?: string, remote?: { voice?: true }): Promise<{ code: string } | { error: string }> {
  try {
    const old = mine(), { code, hostToken } = await createRoom(seats), room = { code, token: hostToken }
    const no = await putScript(room, script)
    if (no) { void post(room, 'aist', { op: 'close' }); return { error: no } }
    localStorage.setItem(KEY, JSON.stringify(room))
    if (remote) await post(room, 'aist', { op: 'remote', on: true, voice: !!remote.voice } satisfies AistOrder)
    if (from && old?.code === from) await announceNextRoom(from, old.token, code)
    return { code }
  } catch (e) { return { error: e instanceof RelayError ? e.message : t('创建房间失败，请稍后重试。') } }
}
