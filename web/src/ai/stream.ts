// 请求 AI 出的错、流式回复怎么读。网页（client.ts）和中转（AI 说书结束后写复盘）都用，不能引用界面和设置
import { t } from '../i18n/core'

export type AIErrorKind = 'lent' | 'notConfigured' | 'badURL' | 'http' | 'refusal' | 'empty' | 'truncated' | 'badFormat' | 'network'

export class AIError extends Error {
  kind: AIErrorKind
  code: number
  detail: string
  constructor(kind: AIErrorKind, detail = '', code = 0) {
    super(AIError.describe(kind, detail, code))
    this.kind = kind
    this.code = code
    this.detail = detail
  }

  static describe(kind: AIErrorKind, detail: string, code: number): string {
    switch (kind) {
      case 'notConfigured': return t('尚未配置 AI，请先在 AI 设置中填写 Key 和模型。')
      case 'badURL': return t('接口地址不正确，请检查 AI 设置。')
      case 'http':
        if (code === 401 || code === 403) return t('API Key 无效或无权限（{code}）：{detail}', { code, detail })
        if (code === 429) return t('请求过于频繁或额度不足（429）：{detail}', { detail })
        return t('请求失败（{code}）：{detail}', { code, detail })
      case 'refusal': return t('模型拒绝了本次请求，请调整输入或更换模型后重试。')
      case 'empty': return t('模型没有返回内容，请重试。')
      case 'truncated': return t('模型回复超长被截断，请重试或更换模型。')
      case 'badFormat': return t('无法解析 AI 回复，请重试：{detail}', { detail })
      case 'network': case 'lent': return detail
    }
  }
}

export function errorMessage(json: unknown, raw: string): string {
  const j = json as Record<string, unknown> | null
  if (j && typeof j === 'object') {
    const err = j.error as Record<string, unknown> | string | undefined
    if (err && typeof err === 'object' && typeof err.message === 'string') return err.message
    if (typeof err === 'string') return err
    if (typeof j.message === 'string') return j.message
  }
  return Array.from(raw).slice(0, 300).join('')
}

export function parseJSON(text: string): unknown {
  try { return JSON.parse(text) } catch { return null }
}

/** 把 SSE 的事件一条条交出来（只看 data: 行），给流式请求和测试共用 */
export class SSEParser {
  private buffer = ''
  private decoder = new TextDecoder()
  /** 喂进一段字节，返回这段里完整的 data 负载 */
  push(chunk: Uint8Array | string, end = false): string[] {
    this.buffer += typeof chunk === 'string' ? chunk : this.decoder.decode(chunk, { stream: !end })
    const lines = this.buffer.split('\n')
    this.buffer = end ? '' : (lines.pop() ?? '')
    const out: string[] = []
    for (let line of lines) {
      if (line.endsWith('\r')) line = line.slice(0, -1)
      if (!line.startsWith('data:')) continue
      out.push(line.slice(5).trim())
    }
    return out
  }
}

/** 流式的状态：一条条事件喂进来，累积文字、思考和结束原因 */
export class StreamAccumulator {
  text = ''
  thinking = ''
  stop = ''
  done = false
  private isAnthropic: boolean
  constructor(isAnthropic: boolean) { this.isAnthropic = isAnthropic }
  /** 处理一条 data 负载。遇到错误事件会抛出 */
  handle(payload: string) {
    if (payload === '[DONE]') {
      this.done = true
      return
    }
    const event = parseJSON(payload) as Record<string, unknown> | null
    if (!event || typeof event !== 'object' || Array.isArray(event)) return
    if (this.isAnthropic) {
      const type = typeof event.type === 'string' ? event.type : ''
      const delta = event.delta as Record<string, unknown> | undefined
      if (type === 'content_block_delta' && delta && delta.type === 'text_delta') {
        this.text += typeof delta.text === 'string' ? delta.text : ''
      } else if (type === 'content_block_delta' && delta && delta.type === 'thinking_delta') {
        this.thinking += typeof delta.thinking === 'string' ? delta.thinking : ''
      } else if (type === 'message_delta' && delta && typeof delta === 'object') {
        if (typeof delta.stop_reason === 'string') this.stop = delta.stop_reason
      } else if (type === 'error') {
        throw new AIError('http', errorMessage(event, payload), 0)
      }
    } else {
      if (event.error != null) throw new AIError('http', errorMessage(event, payload), 0)
      const choice = (Array.isArray(event.choices) ? event.choices[0] : undefined) as Record<string, unknown> | undefined
      if (choice) {
        const delta = choice.delta as Record<string, unknown> | undefined
        if (delta && typeof delta === 'object') {
          if (typeof delta.content === 'string') this.text += delta.content
          if (typeof delta.reasoning_content === 'string') this.thinking += delta.reasoning_content
        }
        if (typeof choice.finish_reason === 'string') this.stop = choice.finish_reason
      }
    }
  }
  /** 结束后检查结束原因，返回完整回复 */
  finish(): string {
    if (this.stop === 'refusal') throw new AIError('refusal')
    if (this.stop === 'max_tokens' || this.stop === 'length') throw new AIError('truncated')
    if (this.text === '') throw new AIError('empty')
    return this.text
  }
}
