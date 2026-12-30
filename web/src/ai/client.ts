// 发请求给 Claude 或 OpenAI 兼容接口
// 网页版的请求直接从浏览器发出：Claude 要带 anthropic-dangerous-direct-browser-access 才允许跨域；
// 有的提供商根本不允许网页跨域调用，这时 fetch 直接失败，报 network 错误
import { AISettings, type AIConfig } from './providers'
import { isEnglish, t } from '../i18n'
import { uuid } from '../game/uuid'
import { AIError, errorMessage, parseJSON, SSEParser, StreamAccumulator } from './stream'
export { aiExtractJSON, aiRepairJSON } from './json'
export { AIError, SSEParser, StreamAccumulator } from './stream'

export interface AIChatMessage {
  id: string
  /** "user" 或 "assistant" */
  role: 'user' | 'assistant'
  text: string
  /** 界面上显示的文字；不填就显示 text（预设问题的提示词很长，只显示它的标题） */
  display?: string
}

export const chatMessage = (role: 'user' | 'assistant', text: string, display?: string): AIChatMessage =>
  ({ id: uuid(), role, text, display })

/** 出错时给界面显示的文字 */
export function aiErrorText(e: unknown): string {
  if (e instanceof Error) return e.message
  return String(e)
}

export function trimmedBase(base: string): string {
  let s = base.trim()
  while (s.endsWith('/')) s = s.slice(0, -1)
  return s
}

function makeURL(s: string): URL | null {
  try { return new URL(s) } catch { return null }
}

/** 服务商（或替站长转发的中转）回了错 */
function httpError(cfg: AIConfig, status: number, raw: string, more = ''): AIError {
  const json = parseJSON(raw) as { code?: unknown; error?: unknown } | null
  if (cfg.lent) {
    // 停了、次数用完、Key 失效、登录过期：重新问一次还借不借
    const own = typeof json?.code === 'string' && json.code.startsWith('lent-') && typeof json.error === 'string'
    if (own || status === 401) {
      void import('./lent').then((m) => m.refreshLent())
      return new AIError('lent', own ? t(json.error as string) : t('登录状态已过期，请重新登录。'), status)
    }
  }
  return new AIError('http', errorMessage(json, raw) + more, status)
}

/** fetch 本身失败（没收到任何响应）：多半是提供商不允许网页跨域调用，或者网络不通 */
async function doFetch(url: URL, init: RequestInit, cfg: AIConfig): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new AIError('network', t('网络未连接，请检查网络后重试。'))
    }
    if (cfg.lent) throw new AIError('network', t('网络连接失败，请稍后再试'))
    throw new AIError('network',
      t('连接 {provider}（{host}）失败。请检查网络，或确认该服务商是否允许浏览器直连。', { host: url.host, provider: cfg.provider.name }) +
      t('请在 AI 设置中更换提供商（如 Claude、OpenRouter），或填写代理接口地址。'))
  }
}

function anthropicHeaders(cfg: AIConfig): Record<string, string> {
  if (cfg.lent) return { Authorization: `Bearer ${cfg.apiKey}` }
  return {
    'x-api-key': cfg.apiKey,
    'anthropic-version': '2026-10-21',
    'anthropic-dangerous-direct-browser-access': 'true',
  }
}

function messagesPayload(messages: AIChatMessage[], imageJPEG: string | null | undefined, anthropic: boolean): Record<string, unknown>[] {
  return messages.map((m, i) => {
    if (i === 0 && imageJPEG) {
      if (anthropic) {
        return {
          role: m.role, content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imageJPEG } },
            { type: 'text', text: m.text },
          ],
        }
      }
      return {
        role: m.role, content: [
          { type: 'text', text: m.text },
          { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${imageJPEG}` } },
        ],
      }
    }
    return { role: m.role, content: m.text }
  })
}

export interface SendOptions {
  system: string
  messages: AIChatMessage[]
  /** 图片的 JPEG，base64（不带 data: 前缀），附在第一条用户消息上 */
  imageJPEG?: string | null
  maxTokens?: number
  thorough?: boolean
  /** 系统提示词短时间内会原样再发几次：让 Claude 记住，再发时便宜也快（别家自己会记） */
  cacheSystem?: boolean
  config?: AIConfig
}

/**
 * 英文界面时，提示词照旧是中文，末尾加一段让 AI 用英文回答（见 i18n/index.ts 的说明）。
 * JSON 的键和提示词里规定好的固定值不能变，角色名、标记名照剧本里写的用（英文剧本就是英文名）
 */
export function systemWithLanguage(system: string): string {
  if (!isEnglish) return system
  return `${system}

IMPORTANT: The Storyteller uses this app in English. Write every human-readable part of your answer in English, including text inside JSON values. Keep JSON keys, and any fixed values the instructions above require, exactly as specified. Use character names and reminder names exactly as they are written in the script (the script may be in English). Seats are numbered the same way; write "#3" instead of "3号". Text you are asked to copy word for word from a recording stays in its original language.` // i18n-ignore 给 AI 的英文说明，举例用了中文写法
}

/** 发送一次对话，返回模型的文字回复。图片会附在第一条用户消息上。 */
export async function aiSend(o: SendOptions): Promise<string> {
  const cfg = o.config ?? AISettings.config
  if (cfg.apiKey === '' || cfg.model === '') throw new AIError('notConfigured')
  try {
    if (cfg.provider.style === 'anthropic') return await sendAnthropic(cfg, o)
    return await sendOpenAI(cfg, o)
  } catch (e) {
    if (e instanceof AIError && e.kind === 'http' && o.imageJPEG && e.code === 400) {
      throw new AIError('http', e.detail + t('（当前模型可能不支持图片输入，请更换支持视觉输入的模型）'), 400)
    }
    throw e
  }
}

/** 拼好 Claude Messages API 的请求，单独拿出来方便检查 */
export function buildAnthropicRequest(cfg: AIConfig, o: SendOptions & { stream?: boolean; effort?: string | null; wantThinking?: boolean }) {
  const url = makeURL(trimmedBase(cfg.baseURL) + '/v1/messages')
  if (!url) throw new AIError('badURL')
  const official = cfg.lent ? cfg.lent.official : url.hostname.endsWith('anthropic.com')
  const body: Record<string, unknown> = o.stream
    ? { model: cfg.model, stream: true, max_tokens: o.maxTokens ?? 32000, messages: messagesPayload(o.messages, o.imageJPEG, true) }
    : { model: cfg.model, max_tokens: o.maxTokens ?? 16000, messages: messagesPayload(o.messages, o.imageJPEG, true) }
  const system = systemWithLanguage(o.system)
  if (o.system !== '') body.system = o.cacheSystem && official ? [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }] : system
  const model = cfg.model.toLowerCase()
  // 4.5 这一代的 Haiku、Sonnet 和更早的型号不认思考强度（effort），带上就整个请求报错（Opus 4.5 认）
  const effortOK = official && !/haiku-4|sonnet-4-5|sonnet-4-2|opus-4-1|opus-4-2|-4-0|-3-/.test(model)
  if (o.stream) {
    if (o.effort && effortOK) body.output_config = { effort: o.effort }
    // 让 Claude 把思考过程的摘要也流式发回来，用来显示进度。旧型号不支持这种写法，跳过。
    const oldModel = model.includes('haiku-4') || model.includes('-4-5') || model.includes('-4-1') || model.includes('-3-')
    if (o.wantThinking && official && !oldModel) body.thinking = { type: 'adaptive', display: 'summarized' }
  } else if (o.thorough && effortOK) {
    // 配板这类要反复权衡的任务，让 Claude 用更高的思考强度。只对官方接口发这个参数，第三方的 Claude 兼容接口不一定认识它。
    body.output_config = { effort: 'high' }
  }
  return {
    url,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...anthropicHeaders(cfg) },
      body: JSON.stringify(body),
    } satisfies RequestInit,
    body,
  }
}

/** 拼好 OpenAI 兼容接口的请求 */
export function buildOpenAIRequest(cfg: AIConfig, o: SendOptions & { stream?: boolean }) {
  const url = cfg.baseURL === '' ? null : makeURL(trimmedBase(cfg.baseURL) + '/chat/completions')
  if (!url) throw new AIError('badURL')
  const msgs: Record<string, unknown>[] = []
  if (o.system !== '') msgs.push({ role: 'system', content: systemWithLanguage(o.system) })
  msgs.push(...messagesPayload(o.messages, o.imageJPEG, false))
  const body: Record<string, unknown> = { model: cfg.model, messages: msgs, stream: !!o.stream }
  body[cfg.provider.usesMaxCompletionTokens ? 'max_completion_tokens' : 'max_tokens'] = o.maxTokens ?? (o.stream ? 32000 : 16000)
  return {
    url,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify(body),
    } satisfies RequestInit,
    body,
  }
}

async function sendAnthropic(cfg: AIConfig, o: SendOptions): Promise<string> {
  const { url, init } = buildAnthropicRequest(cfg, o)
  const resp = await doFetch(url, init, cfg)
  const raw = await resp.text()
  const json = parseJSON(raw) as Record<string, unknown> | null
  if (resp.status !== 200) throw httpError(cfg, resp.status, raw)
  const stop = typeof json?.stop_reason === 'string' ? json.stop_reason : ''
  if (stop === 'refusal') throw new AIError('refusal')
  if (stop === 'max_tokens') throw new AIError('truncated')
  const blocks = Array.isArray(json?.content) ? (json.content as Record<string, unknown>[]) : []
  const text = blocks.filter((b) => b?.type === 'text').map((b) => (typeof b.text === 'string' ? b.text : '')).join('')
  if (text === '') throw new AIError('empty')
  return text
}

async function sendOpenAI(cfg: AIConfig, o: SendOptions): Promise<string> {
  const { url, init } = buildOpenAIRequest(cfg, o)
  const resp = await doFetch(url, init, cfg)
  const raw = await resp.text()
  const json = parseJSON(raw) as Record<string, unknown> | null
  if (resp.status !== 200) throw httpError(cfg, resp.status, raw)
  const choice = (Array.isArray(json?.choices) ? json.choices[0] : undefined) as Record<string, unknown> | undefined
  const message = choice?.message as Record<string, unknown> | undefined
  if (choice?.finish_reason === 'length') throw new AIError('truncated')
  let text = typeof message?.content === 'string' ? message.content : ''
  if (text === '' && Array.isArray(message?.content)) {
    text = (message.content as Record<string, unknown>[]).map((p) => (typeof p?.text === 'string' ? p.text : '')).join('')
  }
  if (text === '') throw new AIError('empty')
  return text
}

// MARK: 流式请求

export interface StreamOptions extends SendOptions {
  /** 只对 Claude 官方接口生效，可以是 "low"、"medium"、"high" */
  effort?: string | null
  onThinking?: (thinking: string) => void
  onProgress: (text: string) => void
  signal?: AbortSignal
}

/** 流式发送，边生成边通过 onProgress 回报目前已经写出的全部文字，结束后返回完整回复。 */
export async function aiSendStreaming(o: StreamOptions): Promise<string> {
  const cfg = o.config ?? AISettings.config
  if (cfg.apiKey === '' || cfg.model === '') throw new AIError('notConfigured')
  const isAnthropic = cfg.provider.style === 'anthropic'
  if (cfg.baseURL === '') throw new AIError('badURL')
  const opts = { ...o, stream: true, maxTokens: o.maxTokens ?? 32000 }
  const { url, init } = isAnthropic
    ? buildAnthropicRequest(cfg, { ...opts, wantThinking: o.onThinking != null })
    : buildOpenAIRequest(cfg, opts)
  const resp = await doFetch(url, { ...init, signal: o.signal }, cfg)
  if (resp.status !== 200) {
    let raw = ''
    try { raw = (await resp.text()).slice(0, 20000) } catch { /* 读不出来就算了 */ }
    throw httpError(cfg, resp.status, raw, o.imageJPEG && resp.status === 400 ? t('（当前模型可能不支持图片输入，请更换支持视觉输入的模型）') : '')
  }
  if (!resp.body) throw new AIError('empty')

  const parser = new SSEParser()
  const acc = new StreamAccumulator(isAnthropic)
  let lastReport = 0
  const reader = resp.body.getReader()
  const report = () => {
    if (Date.now() - lastReport > 250) {
      lastReport = Date.now()
      if (acc.text === '' && o.onThinking && acc.thinking !== '') o.onThinking(acc.thinking)
      else o.onProgress(acc.text)
    }
  }
  try {
    outer: for (;;) {
      const { value, done } = await reader.read()
      const payloads = parser.push(value ?? new Uint8Array(), done)
      for (const p of payloads) {
        acc.handle(p)
        if (acc.done) break outer
        report()
      }
      if (done) break
    }
  } catch (e) {
    if (e instanceof AIError) throw e
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new AIError('network', t('连接中断，请重试（{error}）。', { error: aiErrorText(e) }))
  } finally {
    reader.cancel().catch(() => {})
  }
  const final = acc.finish()
  o.onProgress(final)
  return final
}

/** 向提供商查询可用的模型 ID */
export async function aiListModels(cfg: AIConfig): Promise<string[]> {
  const path = cfg.provider.style === 'anthropic' ? '/v1/models?limit=100' : '/models'
  const url = cfg.baseURL === '' ? null : makeURL(trimmedBase(cfg.baseURL) + path)
  if (!url) throw new AIError('badURL')
  const headers: Record<string, string> = cfg.provider.style === 'anthropic'
    ? anthropicHeaders(cfg)
    : { Authorization: `Bearer ${cfg.apiKey}` }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 30000)
  try {
    const resp = await doFetch(url, { headers, signal: ctrl.signal }, cfg)
    const raw = await resp.text()
    const json = parseJSON(raw) as Record<string, unknown> | null
    if (resp.status !== 200) throw new AIError('http', errorMessage(json, raw), resp.status)
    const list = Array.isArray(json?.data) ? (json.data as Record<string, unknown>[]) : []
    return list.map((m) => m?.id).filter((id): id is string => typeof id === 'string')
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw new AIError('network', t('AI 响应超时，请检查网络或接口地址。'))
    throw e
  } finally {
    clearTimeout(timer)
  }
}
