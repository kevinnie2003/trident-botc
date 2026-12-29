// 站长把自己的 AI Key 借给别的说书人用（2026-12-29 用户要的）：站长不在、或者自己在玩的时候，他们也能用 AI。
// Key 存在 Accounts 里（不备份），只有这里读得到，哪个接口都不返回。借用的人把请求发到这里，换上 Key 再转给 AI 服务商，
// 只能用站长借出的那个模型，每人每天限次数（Cloudflare 和 AI 服务商都不会替我们封顶）。
//   GET    /me/ai                         借给我的 AI {from, provider, model, limit, used}，没借是 null
//   POST   /me/ai/v1/messages             Claude 的请求；POST /me/ai/chat/completions 是 OpenAI 兼容的请求。回复原样流回去
//   站长后台（owner.ts 里已经认过是站长）：
//   GET    /me/owner/lend                 借出的情况 {lend, people}，people 是能用的人和今天、最近 7 天用了几次
//   POST   /me/owner/lend {provider, style, base, model, key}   借出，或换成新的 Key 和模型
//   POST   /me/owner/lend/limit {limit}   每人每天几次，0 是不限
//   POST   /me/owner/lend/people {id, on} 给谁用、不给谁用
//   DELETE /me/owner/lend                 停止借出：Key 删掉，名单留着
import type { Env } from './index'
import type { Accounts } from './accounts'
import type { AccountUser, AILendStyle, LentErrorCode } from '../../web/src/net/protocol'

const headers = { 'Access-Control-Allow-Origin': '*' }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })
const no = (code: LentErrorCode, error: string, status: number) => json({ error, code }, status)
const accountsOf = (env: Env) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global')) as DurableObjectStub<Accounts>

/** 0 是不限，只记次数（用户只借给信得过的人） */
export const LEND_LIMITS = [20, 50, 100, 0]
/** 带图片的请求（图片生成剧本）也够 */
const MAX_BODY = 12_000_000
const MAX_TOKENS = 64_000
/** 只转网页自己会发的这几项：模型由站长定，也不能加联网搜索这类另外收费的工具 */
const FIELDS: Record<AILendStyle, string[]> = {
  anthropic: ['messages', 'system', 'max_tokens', 'stream', 'output_config', 'thinking'],
  openAI: ['messages', 'max_tokens', 'max_completion_tokens', 'stream'],
}

const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : '')

export async function handleOwnerLend(request: Request, env: Env, what: string | undefined, user: AccountUser): Promise<Response> {
  const accounts = accountsOf(env)
  const method = request.method
  if (!what && method === 'GET') return json(await accounts.lendState())
  if (!what && method === 'DELETE') { await accounts.stopLending(); return json(await accounts.lendState()) }
  const b = method === 'POST' ? ((await request.json().catch(() => null)) as Record<string, unknown> | null) : null
  if (!b) return json({ error: '格式不正确' }, 400)
  if (!what) {
    const style = b.style === 'anthropic' || b.style === 'openAI' ? b.style : null
    const [provider, base, model, key] = [text(b.provider, 40), text(b.base, 300).replace(/\/+$/, ''), text(b.model, 200), text(b.key, 400)]
    if (!style || !provider || !model || !key || !/^https:\/\/[^\s/]+/.test(base) || /[^\x21-\x7e]/.test(key)) return json({ error: '格式不正确' }, 400)
    await accounts.lendKey({ owner: user.id, provider, style, base, model, key })
  } else if (what === 'limit') {
    if (!LEND_LIMITS.includes(b.limit as number)) return json({ error: '格式不正确' }, 400)
    await accounts.setLendLimit(b.limit as number)
  } else if (what === 'people') {
    if (typeof b.id !== 'string' || !(await accounts.lendTo(b.id, b.on !== false))) return json({ error: '账号不存在' }, 400)
  } else return json({ error: 'not found' }, 404)
  return json(await accounts.lendState())
}

export async function handleLentAI(request: Request, env: Env, path: string, user: AccountUser): Promise<Response> {
  const accounts = accountsOf(env)
  if (!path && request.method === 'GET') return json(await accounts.lentTo(user.id))
  const style: AILendStyle | null = path === 'v1/messages' ? 'anthropic' : path === 'chat/completions' ? 'openAI' : null
  if (!style || request.method !== 'POST') return json({ error: 'not found' }, 404)

  const raw = await request.text()
  if (raw.length > MAX_BODY) return json({ error: '内容过大' }, 413)
  let sent: Record<string, unknown>
  try { sent = JSON.parse(raw) as Record<string, unknown> } catch { return json({ error: '格式不正确' }, 400) }
  if (!sent || !Array.isArray(sent.messages)) return json({ error: '格式不正确' }, 400)

  // 先占一次再发，没成的退回去：同时发好几条也超不了
  const lend = await accounts.useLent(user.id)
  if (lend === 'none') return no('lent-off', '借用已停止', 403)
  if (lend === 'limit') return no('lent-limit', '今日借用次数已用完，请明天再试', 429)
  const giveBack = () => accounts.useLent(user.id, -1).catch(() => {})
  // 站长刚换了另一种接口的模型，网页还不知道：让它重新问一次
  if (lend.style !== style) { await giveBack(); return no('lent-changed', '借用的模型已更换，请重试', 409) }

  const body: Record<string, unknown> = { model: lend.model }
  for (const k of FIELDS[style]) if (sent[k] !== undefined) body[k] = sent[k]
  for (const k of ['max_tokens', 'max_completion_tokens']) if (typeof body[k] === 'number') body[k] = Math.min(body[k] as number, MAX_TOKENS)
  let res: Response
  try {
    res = await fetch(`${lend.base}/${path}`, {
      method: 'POST', signal: request.signal, body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(style === 'anthropic' ? { 'x-api-key': lend.key, 'anthropic-version': '2026-10-21' } : { Authorization: `Bearer ${lend.key}` }) },
    })
  } catch (e) {
    await giveBack()
    console.error('lent ai failed', String(e))
    return no('lent-down', 'AI 服务连接失败，请稍后重试', 502)
  }
  if (!res.ok) {
    await giveBack()
    // 只记站长要管的：Key 失效、余额不足、太频繁。请求本身写错的不算
    if ([401, 402, 403, 429].includes(res.status)) await accounts.noteLendError(res.status)
    // Key 的问题借用的人改不了，服务商回的话里还可能带着 Key 的一部分：不转给他
    if (res.status === 401 || res.status === 403) { await res.body?.cancel(); return no('lent-key', '借用的 Key 已失效，请联系站长', 502) }
  } else await accounts.noteLendError(0)
  return new Response(res.body, { status: res.status, headers: { 'Content-Type': res.headers.get('Content-Type') ?? 'application/json', ...headers } })
}

/** 借出的那一份（带 Key 和接口地址），只在中转里用 */
export interface LendRow { owner: string; provider: string; style: AILendStyle; base: string; model: string; key: string }
