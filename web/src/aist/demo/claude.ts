// 试玩局里问 Claude：发布成 claude.ai 的私人页面后，用看页面的人自己的额度，不用 API Key。
// 出错就停下来等人点“重试”，不自动重发，也不让说书人改用默认规则糊弄过去
import { create } from 'zustand'

interface Turn { role: 'user' | 'assistant'; content: string }
interface Options { onText?: (u: { text: string; delta: string }) => void; signal?: AbortSignal; modelTier?: 'default' | 'complex'; cache?: boolean }
export type Sample = (input: Turn[], o?: Options) => Promise<{ text: string; truncated: boolean }>
type Host = { claude?: { use?: (name: string) => Promise<unknown> }; fakeSample?: Sample }

/** 正在等重试的提示，空的是一切正常 */
export const useTrouble = create<{ text: string; waiting: (() => void)[] }>(() => ({ text: '', waiting: [] }))
export function retryAll() {
  const { waiting } = useTrouble.getState()
  useTrouble.setState({ text: '', waiting: [] })
  waiting.forEach((f) => f())
}
/** 一共问了几次、用了多久，结束时给用户看 */
export const usage = { calls: 0, ms: 0 }

let sample: Promise<Sample | null> | null = null
const host = window as unknown as Host
export const getSample = () => (sample ??= host.fakeSample ? Promise.resolve(host.fakeSample) : (host.claude?.use?.('sample') ?? Promise.resolve(null)) as Promise<Sample | null>)

const wording = (code: string) => (code === 'not_granted' ? '需要允许此页面使用 Claude，请刷新后重试'
  : code === 'rate_limited' ? 'Claude 用量已达上限，请稍后重试'
    : code === 'session_expired' ? 'Claude 登录已过期，请重新登录'
      : code === 'sampling_disabled' ? '当前账号无法使用 Claude' : '网络异常，请重试')

/** 问一次。失败了等人点重试再问；signal 取消的抛出去 */
export async function ask(turns: Turn[], o: Pick<Options, 'onText' | 'signal' | 'modelTier'> = {}): Promise<string> {
  for (;;) {
    const f = await getSample()
    if (!f) { await stuck('请在 claude.ai 中打开此页面'); continue }
    const start = Date.now()
    try {
      usage.calls++
      const { text } = await f(turns, { modelTier: 'default', cache: false, ...o })
      usage.ms += Date.now() - start
      return text
    } catch (e) {
      const code = String((e as { code?: string } | null)?.code ?? '')
      if (code === 'cancelled' || o.signal?.aborted) throw e
      await stuck(wording(code))
    }
  }
}
const stuck = (text: string) => new Promise<void>((done) => { useTrouble.setState((s) => ({ text, waiting: [...s.waiting, done] })) })
