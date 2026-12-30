// 写 AI 复盘的过程。公聊录音多长都整段给（2026-12-21 用户要的，以前只给最后 12000 字）；模型放不下（上下文超了）时，先把公聊切成几段，
// 让 AI 一段一段总结成要点，再拿要点去写；一段还是放不下就切得更细再来。
// 说书人、玩家代生成、站长补复盘（recapTalk.ts）和中转（AI 说书结束后自动写）都走这里，不能引用界面和设置
import { transcriptChunks } from '../game/transcript'
import { recapUser, talkSummarySystem, talkSummaryUser, type AIGameContext } from './recapPrompt'
import { AIError } from './stream'

/** 一开始每段多少字；放不下就减半，最少这么多 */
const FIRST_CHUNK = 40000
const MIN_CHUNK = 3000

/** 这个错误是不是“内容太长、模型放不下”（各家写法不一样，按错误文字认） */
export function isTooLong(e: unknown): boolean {
  if (!(e instanceof AIError) || e.kind !== 'http' || e.code === 401 || e.code === 403 || e.code === 429) return false
  return /context|too long|too many tokens|maximum.{0,20}tokens|token limit|exceed|reduce the length|input length|上下文|超出|超过|过长|太长/i.test(e.detail) // i18n-ignore 认报错用的词
}

/** 这个错误是不是“这个模型一次写不了这么多”（max_tokens 超过了它的上限） */
const isCapTooHigh = (e: unknown) => e instanceof AIError && e.kind === 'http' && /max_(?:completion_|output_)?tokens|output tokens/i.test(e.detail)

/** 怎么发请求，网页和中转各自给。max 是最多写多少 token */
export interface RecapIO {
  /** 要一个 JSON 对象，思考多一点 */
  json(system: string, user: string, max: number): Promise<Record<string, unknown>>
  /** 要一段文字，思考少一点。n、total 是第几段、共几段 */
  text(system: string, user: string, max: number, n: number, total: number): Promise<string>
  /** 用户点了停止 */
  stopped?(): boolean
}

/** 复盘写得长，想的和写的又一起算，给 32000；用户自己填的模型上限没这么高的，减一半再来 */
async function write(system: string, ctx: AIGameContext, io: RecapIO): Promise<Record<string, unknown>> {
  for (let max = 32000; ; max /= 2) {
    try { return await io.json(system, recapUser(ctx), max) } catch (e) {
      if (!isCapTooHigh(e) || max <= 8000 || io.stopped?.()) throw e
    }
  }
}

/** 先整段给；放不下而且有公聊，就先总结公聊再写 */
export async function writeRecap(system: string, ctx: AIGameContext, io: RecapIO): Promise<Record<string, unknown>> {
  try {
    return await write(system, ctx, io)
  } catch (e) {
    if (!isTooLong(e) || !ctx.transcript?.length || io.stopped?.()) throw e
  }
  return write(system, { ...ctx, talkSummary: await summarizeTalk(ctx, io) }, io)
}

async function summarizeTalk(ctx: AIGameContext, io: RecapIO): Promise<string> {
  for (let size = FIRST_CHUNK; ; size = Math.floor(size / 2)) {
    const chunks = transcriptChunks(ctx.transcript, size)
    try {
      const out: string[] = []
      // 每次提名两边各留一句原话，会思考的模型想的也算在 8000 里面
      for (let i = 0; i < chunks.length; i++) out.push((await io.text(talkSummarySystem, talkSummaryUser(chunks[i], i + 1, chunks.length), 8000, i + 1, chunks.length)).trim())
      return out.join('\n\n')
    } catch (e) {
      // 放不下，或者要点太多写到一半断了：切小一点再来
      const cut = e instanceof AIError && e.kind === 'truncated'
      if (!(isTooLong(e) || cut) || size / 2 < MIN_CHUNK || io.stopped?.()) throw e
    }
  }
}
