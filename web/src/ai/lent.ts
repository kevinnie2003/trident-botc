// 站长借给我的 AI（relay/src/lend.ts）：自己没填 Key 时用。Key 在中转上，这里只知道是谁借的、哪个模型、今天用了几次
import { accountAPI, accountToken, useAccount } from '../net/account'
import type { AILend } from '../net/protocol'
import { AISettings, setLent } from './providers'

let asking: Promise<void> | null = null
let askedAt = 0

/** 问中转有没有借给我。没登录就是没有；断网时留着上次问到的 */
export function refreshLent(): Promise<void> {
  const token = accountToken()
  if (!token) { setLent(null); return Promise.resolve() }
  askedAt = Date.now()
  asking ??= accountAPI<AILend | null>('/me/ai').then(
    (lent) => { if (accountToken() === token) setLent(lent) },
    (e: { status?: number }) => { if (e.status === 401 || e.status === 404) setLent(null) },
  ).finally(() => { asking = null })
  return asking
}

/** 打开页面、换账号、回到这一页时问一次。自己填了 Key 的不用问 */
export function watchLent(): void {
  const ask = () => { if (AISettings.own.apiKey === '') void refreshLent() }
  ask()
  useAccount.subscribe((s, old) => { if (s.token !== old.token) { setLent(null); ask() } })
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - askedAt > 5 * 60_000) ask() })
}
