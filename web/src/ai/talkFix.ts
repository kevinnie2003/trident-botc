// AI 校对录音转写：对着这个剧本的角色、昵称、桌上常说的词，把听成同音字的换回来（“宋藏”换成“送葬”）。
// 用说书人自己的 AI。生成复盘时先做这一步，复盘页的“录音”里也能单独点。
// AI 只交“哪一行的哪几个字换成什么”，由代码核对过再换（checkPairs），它没有机会改写、补写玩家说的话；
// 原来的字留在 fixes 里（game/transcript.ts），随时能对比
import type { GameSaveData } from '../game/types'
import { applyFixes, clockOf, privateNote, putLines, rawText, unchecked, type TranscriptLine } from '../game/transcript'
import { game, setGame } from '../game/store'
import { archiveLoad, archiveSave, saveGame } from '../game/persistence'
import { shortName, talkVocabulary, type TalkVocabulary } from '../online/talkWords'
import { sendTalkFix } from '../net/host'
import { aiRequestJSON, isObject } from './common'
import { aiLogLines } from './logText'
import type { AIJobIO } from './jobs'
import { talkFixSystem, talkFixUser } from './prompts'
import { lang, t } from '../i18n'

/** 一次交给 AI 多少字，同时跑几份 */
const CHUNK = 5000
const PARALLEL = 4

type Pair = [from: string, to: string]

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
const has = (text: string, word: string) => text.toLowerCase().includes(word.toLowerCase())
/** 里面的数：阿拉伯数字，和后面跟着“号”“票”的中文数字 */
const numbers = (x: string) => (x.match(/\d+|[一二两三四五六七八九十]+(?=[号票])/g) ?? []).join() // i18n-ignore 比较的是转出来的文字

/** AI 说要换的，哪些能换。只收：原文里真有、换成认识的词、不动数字、不把一个角色（昵称、用语）换成另一个 */
export function checkPairs(raw: string, pairs: readonly { from: unknown; to: unknown }[], v: TalkVocabulary): Pair[] {
  const known = [...new Set([...v.terms, ...v.names, ...v.roles, ...v.roles.map(shortName)])].filter((w) => w.length > 1)
  const out: Pair[] = []
  for (const p of pairs) {
    if (typeof p.from !== 'string' || typeof p.to !== 'string') continue
    const from = p.from.trim(), to = p.to.trim(), max = /[a-z]/i.test(to) ? 40 : 12
    if (from.length < 2 || same(from, to) || from.length > max || to.length > max || !raw.includes(from)) continue
    if (max === 12 && Math.abs(from.length - to.length) > 3) continue
    if (!known.some((w) => has(to, w)) || numbers(from) !== numbers(to)) continue
    if (known.some((w) => same(w, from) || (has(from, w) && !has(to, w)))) continue
    // “处决台”换成“上处决台”，原文本来就是“上处决台”
    if (to.includes(from) && raw.includes(to)) continue
    if (!out.some(([f]) => f === from)) out.push([from, to])
  }
  return out.slice(0, 20)
}

/** 每一天的提名、处决，给 AI 对照这几段在说谁 */
function votesOf(g: GameSaveData, phases: Set<string>): string {
  const out: string[] = []
  let phase = ''
  for (const l of aiLogLines(g.allLogs)) {
    const head = /^—— (.+) ——$/.exec(l)?.[1]
    if (head) phase = head
    else if (phases.has(phase) && /提名了|要流放|被处决|被流放/.test(l)) out.push(`${phase} ${l}`) // i18n-ignore 认给 AI 的记录
  }
  return out.join('\n')
}

/** 校对还没校对过的几段，返回校对好的（一处没改的也算校对过）。几份里有没成的，成了的照样算，全没成才报错 */
export async function checkTalk(g: GameSaveData, names: readonly string[], { progress, signal }: Pick<AIJobIO, 'progress' | 'signal'>): Promise<TranscriptLine[]> {
  const todo = unchecked(g.transcript)
  const seated = new Set(g.playersAssignedCharacters.map((c) => c.name))
  const roles = [...g.playableCharacters, ...g.travelers, ...g.selectedFabledCharacters].filter((c) => c.team !== 'traveler' || seated.has(c.name)).map((c) => c.name)
  const v = talkVocabulary({ roles, names: [...names], en: lang === 'en' })
  const chunks: TranscriptLine[][] = []
  let size = Infinity
  for (const l of todo) {
    if (size + l.text.length > CHUNK) { chunks.push([]); size = 0 }
    chunks[chunks.length - 1].push(l)
    size += l.text.length + 12
  }
  let finished = 0
  const label = () => t('正在校对录音（{n}/{total}）…', { n: Math.min(finished + 1, chunks.length), total: chunks.length })
  const done: TranscriptLine[] = [], errors: unknown[] = []
  const run = async (lines: TranscriptLine[]) => {
    try {
      const user = talkFixUser({
        words: v, seats: names.map((n, i) => (n ? `${i + 1}号 ${n}` : '')).filter(Boolean), votes: votesOf(g, new Set(lines.map((l) => l.phase))), // i18n-ignore 给 AI
        lines: lines.map((l, i) => `${i + 1}. [${clockOf(l.at)}]${privateNote(l)} ${l.text}`),
      })
      const r = await aiRequestJSON(talkFixSystem, user, label(), { signal, progress: () => progress(label()) }, 'low', 8000)
      const fixes = (Array.isArray(r.fixes) ? r.fixes : []).filter(isObject)
      done.push(...lines.map((l, i) => applyFixes(l, checkPairs(rawText(l), fixes.filter((f) => Number(f.n) === i + 1).map((f) => ({ from: f.from, to: f.to })), v))))
    } catch (e) { errors.push(e) }
    finished++
  }
  if (chunks.length) progress(label())
  const queue = [...chunks]
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    for (let c = queue.shift(); c && !signal.aborted; c = queue.shift()) await run(c)
  }))
  if (errors.length && (!done.length || signal.aborted)) throw errors[0]
  return done
}

/** 校对好的换进去：校对的时候又转好了几段、原文变了的不动 */
export function mergeChecked(lines: readonly TranscriptLine[], checked: readonly TranscriptLine[]): TranscriptLine[] {
  return lines.map((l) => {
    const c = checked.find((x) => x.at === l.at && x.private?.seat === l.private?.seat && rawText(x) === rawText(l))
    if (!c) return l
    // 校对的时候又手动改了的：留手动改的
    if (l.parts || c.parts) return l.parts?.length === c.parts?.length ? { ...l, text: c.text, parts: c.parts, fixes: [] } : { ...l, fixes: [] }
    return { ...l, text: c.text, fixes: c.fixes }
  })
}

/** 手动改好的几段存下来，房间里存的一起改。返回这一局现在的全部录音 */
export async function saveEdited(g: GameSaveData, changed: readonly TranscriptLine[]): Promise<TranscriptLine[]> {
  if (!changed.length) return g.transcript ?? []
  if (game().gameID === g.gameID) {
    setGame((s) => ({ transcript: putLines(s.transcript, changed) }))
    sendTalkFix(changed, true)
    await saveGame().catch(() => {})
    return game().transcript
  }
  const d = (g.gameID ? await archiveLoad(g.gameID).catch(() => null) : null) ?? g
  const transcript = putLines(d.transcript ?? [], changed)
  await archiveSave({ ...d, transcript }).catch(() => {})
  return transcript
}

/** 存下来：正开着的这一局连房间里的一起改（结束后玩家看的也是校对过的），别的改存档。返回这一局现在的全部录音 */
export async function saveChecked(g: GameSaveData, checked: readonly TranscriptLine[]): Promise<TranscriptLine[]> {
  if (!checked.length) return g.transcript ?? []
  if (game().gameID === g.gameID) {
    setGame((s) => ({ transcript: mergeChecked(s.transcript, checked) }))
    sendTalkFix(checked)
    await saveGame().catch(() => {})
    return game().transcript
  }
  const d = (g.gameID ? await archiveLoad(g.gameID).catch(() => null) : null) ?? g
  const transcript = mergeChecked(d.transcript ?? [], checked)
  await archiveSave({ ...d, transcript }).catch(() => {})
  return transcript
}
