// 试玩的对局存一份到页面自带的数据库（只有页面的主人读得到），出了问题能照着流程查。
// 一个文档最多 256 KB：去掉剧本（带着图标），按长度分几段存
interface Doc { set: (data: Record<string, unknown>) => Promise<void> }
interface Db { doc: (path: string) => Doc }
type Host = { claude?: { use?: (name: string) => Promise<unknown> } }

let db: Promise<Db | null> | null = null
const open = () => (db ??= ((window as unknown as Host).claude?.use?.('db') ?? Promise.resolve(null)) as Promise<Db | null>)

const PART = 60_000
let line: Promise<unknown> = Promise.resolve()
const waiting = new Map<string, () => Promise<void>>()

/** 存一局。正在存的时候又来，只留最后一次 */
export function backup(saved: { id: string; game: object }) {
  const { script, ...game } = saved.game as { script?: { name?: string } }
  const text = JSON.stringify({ ...saved, game: { ...game, script: script?.name } })
  const job = async () => {
    const to = await open()
    if (!to || !saved.id) return
    const parts = Math.ceil(text.length / PART)
    for (let k = 0; k < parts; k++) await to.doc(`games/${saved.id}-${k}`).set({ game: saved.id, part: k, parts, at: new Date().toISOString(), text: text.slice(k * PART, (k + 1) * PART) })
  }
  const first = !waiting.has(saved.id)
  waiting.set(saved.id, job)
  if (first) line = line.then(async () => { const f = waiting.get(saved.id); waiting.delete(saved.id); try { await f?.() } catch { /* 存不上不影响玩 */ } })
}

/** 打开页面时，把这台设备上还留着的对局补存一份（以前的版本只存在本机） */
export function backupOld(keys: readonly string[]) {
  for (const key of keys) {
    try { const s = JSON.parse(localStorage.getItem(key) ?? 'null'); if (s?.game && s.id) backup({ ...s, id: `${s.id}${key === keys[0] ? '' : 'old'}` }) } catch { /* 读不懂的不管 */ }
  }
}
