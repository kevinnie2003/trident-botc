// 从中转取很多份剧本，一次五十份。一份一份取会用掉一千多次请求，免费版每天一共十万次
/** @returns {Promise<Map<string, unknown[]>>} 编号 → 剧本内容 */
export async function fetchScripts(api, ids) {
  const out = new Map(), todo = [...ids]
  while (todo.length) {
    const res = await fetch(`${api}/library/bulk?ids=${todo.slice(0, 50).map(encodeURIComponent).join(',')}`)
    if (!res.ok) throw new Error(`读不了剧本：${res.status}`)
    // 太大时只给前面几份，剩下的下一轮再要
    const got = Object.entries(await res.json())
    if (!got.length) throw new Error('读不了剧本')
    for (const [id, items] of got) if (items) out.set(id, items)
    const done = new Set(got.map(([id]) => id))
    todo.splice(0, todo.length, ...todo.filter((id) => !done.has(id)))
  }
  return out
}
