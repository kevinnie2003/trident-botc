// 从模型回复里取出 JSON。纯函数，AI 说书在服务器上也用

/**
 * 从模型回复里取出 JSON。容忍：前后的说明文字、``` 代码块、说明文字里出现的方括号（如“[+1 外来者]”）、
 * 字符串里没有转义的英文双引号、结尾多余的逗号。
 */
export function aiExtractJSON(text: string): unknown {
  // 去掉代码块标记
  const body = text.split('```json').join('').split('```JSON').join('').split('```').join('')
  const chars = Array.from(body)
  // 从每一个 { 或 [ 开始，找到与之配对的结尾，能解析成对象的就用
  const candidates: string[] = []
  for (let i = 0; i < chars.length; i++) {
    if (chars[i] !== '{' && chars[i] !== '[') continue
    const end = matchingBracket(chars, i)
    if (end !== null) candidates.push(chars.slice(i, end + 1).join(''))
  }
  // 优先长的（完整的对象），再试短的
  const len = (s: string) => Array.from(s).length
  candidates.sort((a, b) => len(b) - len(a))
  for (const candidate of candidates) {
    const parsed = parseLoose(candidate)
    if (parsed !== undefined) return parsed
  }
  // 配对失败时（常见于字符串里有没转义的引号），退回到“第一个 { 到最后一个 }”再修复
  const start = chars.indexOf('{')
  const end = chars.lastIndexOf('}')
  if (start >= 0 && end > start) {
    const parsed = parseLoose(chars.slice(start, end + 1).join(''))
    return parsed === undefined ? null : parsed
  }
  return null
}

/** 解析，失败时修复常见问题再试一次。都失败返回 undefined */
function parseLoose(text: string): unknown {
  const strict = (t: string): unknown => {
    try {
      const v = JSON.parse(t)
      // JSONSerialization 默认只认对象和数组
      return v !== null && typeof v === 'object' ? v : undefined
    } catch {
      return undefined
    }
  }
  const first = strict(text)
  if (first !== undefined) return first
  return strict(aiRepairJSON(text))
}

/** 找到与 chars[start] 配对的括号位置（跳过字符串里的内容） */
function matchingBracket(chars: string[], start: number): number | null {
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < chars.length; i++) {
    const c = chars[i]
    if (inString) {
      if (escaped) escaped = false
      else if (c === '\\') escaped = true
      else if (c === '"') inString = false
      continue
    }
    if (c === '"') inString = true
    else if (c === '{' || c === '[') depth += 1
    else if (c === '}' || c === ']') {
      depth -= 1
      if (depth === 0) return i
    }
  }
  return null
}

/** 修复：字符串内部没转义的英文双引号改成中文引号；去掉 } 或 ] 前多余的逗号 */
export function aiRepairJSON(text: string): string {
  const chars = Array.from(text)
  let out = ''
  let inString = false
  let escaped = false
  let openQuote = true
  const nextNonSpace = (i: number): string | null => {
    for (let j = i + 1; j < chars.length; j++) {
      if (!/\s/u.test(chars[j])) return chars[j]
    }
    return null
  }
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]
    if (inString) {
      if (escaped) { escaped = false; out += c; continue }
      if (c === '\\') { escaped = true; out += c; continue }
      if (c === '"') {
        // 结构上的结束引号后面紧跟 : , } ] 或者文本结束
        const next = nextNonSpace(i)
        if (next === null || next === ':' || next === ',' || next === '}' || next === ']') {
          inString = false
          out += c
        } else {
          out += openQuote ? '“' : '”'
          openQuote = !openQuote
        }
        continue
      }
      if (c === '\n') { out += '\\n'; continue }
      out += c
    } else {
      if (c === '"') { inString = true; openQuote = true }
      out += c
    }
  }
  // 去掉多余的结尾逗号
  let cleaned = out
  for (;;) {
    const next = cleaned.replace(/,\s*([}\]])/, '$1')
    if (next === cleaned) break
    cleaned = next
  }
  return cleaned
}

/** 回的不是合法 JSON 时，把它的回复交回去，再说这一句 */
export const JSON_AGAIN = '你上面的回复不是合法的 JSON，程序无法读取。请把同样的内容重新输出成一个合法的 JSON 对象：只输出 JSON 本身，不要任何说明文字和代码块标记，字符串里不要出现英文双引号。' // i18n-ignore 给 AI 看的
