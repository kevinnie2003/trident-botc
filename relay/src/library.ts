// 剧本库：所有说书人都能搜、都能用的剧本，登录了的人都能上传。全站一个 Durable Object。
//   GET    /library                 目录 {list: LibraryEntry[]}（不用登录，网页自己搜）
//   GET    /library/<id>            一份剧本的 JSON（不用登录）
//   GET    /library/<id>/icon/<n>  第 n 个恶魔的图标（直接嵌在剧本里的那种，封面上用）
//   GET    /library/<id>/logo       剧本的 logo（直接存着的那种）
//   GET    /library/<id>/item/<n>  剧本里第 n 项直接嵌着的图标（角色总表里写 @<id>/<n> 的）
//   GET    /library/roles           角色总表 {roles, jinxes}（剧本工坊挑角色、角色大全用，web/src/game/roleCatalog.ts 汇总，库变了才重算）；?common=1 只要常见的角色
//   GET    /library/unable          AI 说书开不了的剧本 {ids}（去掉要听玩家说话、看现场的角色以后不够配一局，web/src/aist/unable.ts）
//   POST   /library/<id>/feedback {kind, text, contact}  反馈这个剧本（要下架、署名不对、内容写错），不用登录。只有管理接口看得到
//   POST   /library/played {key, ended: true}  有人用这个剧本玩完了一局，次数加一（最热排序用）。没有 ended 的是旧网页开局时发的，不记。key 是角色和能力的哈希（scriptKey），库里没有的不记；不用登录，不记是谁
//   GET    /library/find/<key>      库里和这份一模一样的剧本 {id}，没有是空的（结算页打分用，key 同上）
//   GET    /me/library              我上传的编号、打过的分、玩过能打分的 {ids, ratings: {编号: 几星}, played}
//   POST   /me/library/<id>/rating {stars}  打分 1 到 5 星。玩过、结束了的说书人和玩家才能打，一人一票，可以改。返回 {rating}
//   POST   /me/library {name, author, items, tags, logo}  上传。tags 是特点（UPLOAD_TAGS），logo 是网址或缩小好的图。返回 {id}；角色、能力和库里的一模一样时返回 {id, exists: true}
//   DELETE /me/library/<id>         删掉我上传的
//   POST   /admin/library {scripts: [{name, author, tags, items, logo, id?}]}  导入一批（tools/library/import.mjs），已经有的只更新特点；带 id 的换掉那一份的内容，编号、收藏、开过几局都留着（大家上传的不换）
//   DELETE /admin/library/<id>      删掉一份（作者不同意、乱传的）
//   PATCH  /admin/library/<id> {name?, author?, tags?, plays?}  改剧本名、署名、特点、玩完了几局
//   POST   /admin/library/<id>/played {users}  补记这几个账号玩过这份（能打分）
//   GET    /admin/feedback、DELETE /admin/feedback/<n>   看反馈、处理完的删掉（tools/library/feedback.mjs）
// 整理、查重、搜索的规则在 web/src/game/scriptLibrary.ts
import { iconThumb } from './thumb'
import { DurableObject } from 'cloudflare:workers'
import { expandOfficialRoles } from '../../web/src/game/officialRoles'
import deadIcons from './deadIcons.json'
import { cannotOpen } from '../../web/src/aist/unable'
import type { Team } from '../../web/src/game/types'
import { buildRoleCatalog, commonCatalog, type RoleCatalog } from '../../web/src/game/roleCatalog'
import { cleanScript, cleanTags, EMBEDDED, FEEDBACK_KINDS, MAX_AUTHOR, MAX_FEEDBACK_CONTACT, MAX_FEEDBACK_TEXT, MAX_LOGO, MAX_NAME, MAX_SCRIPT, scriptKey, scriptSummary, UPLOAD_TAGS, type LibraryEntry, type MyLibrary, type ScriptRating } from '../../web/src/game/scriptLibrary'
import { dumpTables, gunzip, gzip, loadTables, type Result } from './accounts'

/** 一个人一天最多传几份、一共最多几份；全库最多几份 */
export const UPLOADS_PER_DAY = 30
const UPLOADS_PER_USER = 300
const MAX_SCRIPTS = 10_000
/** 反馈最多留几条、一天最多收几条，防人乱刷 */
const MAX_FEEDBACK = 1000
const FEEDBACK_PER_DAY = 100
const DAY = 24 * 60 * 60 * 1000

const hash = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, '0')).join('')
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 12)

/** 嵌着的图标只当图片发出去；svg 里能写脚本，不发 */
const DATA_IMAGE = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/

type Row = { id: string; name: string; author: string; roles: string; counts: string; icons: string; tag: string; at: number; born: number | null; likes: number | null; logo: string; up: number; plays: number | null; rn: number | null; ra: number | null }
export type Feedback = { n: number; id: string; name: string; author: string; kind: string; text: string; contact: string; at: number }

/** 目录、打分接口里的评分：平均分留两位，几个人打的 */
const ratingOf = (n: number | null, avg: number | null): ScriptRating | null => (n && avg ? { avg: Math.round(avg * 100) / 100, n } : null)

/** 一局用的剧本（存档的 playableCharacters）的哈希，和库里的 key、网页的 net/library.ts 算法一样；没有角色是空的 */
export async function keyOfGame(game: unknown): Promise<string> {
  const chars = (game as { playableCharacters?: unknown } | null)?.playableCharacters
  if (!Array.isArray(chars) || !chars.length) return ''
  const key = scriptKey(cleanScript(chars, '', ''))
  return key ? hash(key) : ''
}
/** 这几个账号玩完了这一局：剧本库里有这份剧本就记下，他们能给它打分 */
export async function noteScriptPlayed(env: { LIBRARY: DurableObjectNamespace<Library> }, game: unknown, users: string[]): Promise<void> {
  const key = users.length ? await keyOfGame(game) : ''
  if (!key) return
  const lib = libraryOf(env)
  const id = await lib.find(key)
  if (id) await lib.playedBy(id, users)
}

/** 用这份剧本玩完了一局，次数加一；库里没有的不记。目录有缓存，最多晚五分钟看到 */
export async function noteScriptEnded(env: { LIBRARY: DurableObjectNamespace<Library> }, game: unknown): Promise<void> {
  const key = await keyOfGame(game)
  if (key) await libraryOf(env).played(key)
}

/** 去掉做不到的角色以后，AI 说书配不出一局的剧本 */
const unableOf = (items: unknown[]) => cannotOpen(items.flatMap((x) => {
  const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
  return typeof r.name === 'string' && typeof r.team === 'string' && typeof r.ability === 'string' ? [{ name: r.name, team: r.team as Team, ability: r.ability }] : []
}))

/** 每月最多缩多少张图标：Cloudflare 免费版一个月 5,000 张，超了也不收钱，只是缩不了 */
const THUMBS_PER_MONTH = 4500

export class Library extends DurableObject<object> {
  constructor(ctx: DurableObjectState, env: object) {
    super(ctx, env)
    const sql = ctx.storage.sql
    sql.exec('CREATE TABLE IF NOT EXISTS scripts (id TEXT PRIMARY KEY, name TEXT NOT NULL, author TEXT NOT NULL, roles TEXT NOT NULL, counts TEXT NOT NULL, icons TEXT NOT NULL, tag TEXT NOT NULL, logo TEXT NOT NULL, at INTEGER NOT NULL, user_id TEXT, key TEXT NOT NULL, data BLOB NOT NULL)')
    // born：剧本发布的时间（tools/library/dates.mjs 填），没填就按加进来的时间排
    // likes：B站那一期帖子的点赞数（tools/library/likes.mjs 填），没填就不写
    const has = new Set(sql.exec<{ name: string }>('PRAGMA table_info(scripts)').toArray().map((c) => c.name))
    for (const c of ['born', 'likes']) if (!has.has(c)) sql.exec(`ALTER TABLE scripts ADD COLUMN ${c} INTEGER`)
    // logo 的图（data: 网址）。不放进每天的备份：一共十几 MB，丢了只是改成显示文字
    sql.exec('CREATE TABLE IF NOT EXISTS logos (id TEXT PRIMARY KEY, data TEXT NOT NULL)')
    // 反馈。name、author 记当时的，剧本删了也知道说的是哪份。留了联系方式，所以不放进备份，处理完就删
    sql.exec('CREATE TABLE IF NOT EXISTS feedback (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, name TEXT NOT NULL, author TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, contact TEXT NOT NULL, at INTEGER NOT NULL)')
    // 用它玩完了几局。只有次数，不记是谁、什么时候
    sql.exec('CREATE TABLE IF NOT EXISTS plays (id TEXT PRIMARY KEY, n INTEGER NOT NULL)')
    // 谁玩过哪份（结束了的局，说书人和玩家都算）：能打分的人。谁打了几分只给他自己看，目录里只有平均分和人数
    sql.exec('CREATE TABLE IF NOT EXISTS played_by (id TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (id, user_id))')
    sql.exec('CREATE TABLE IF NOT EXISTS ratings (id TEXT NOT NULL, user_id TEXT NOT NULL, stars INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (id, user_id))')
    // 每个月缩了几张图标（thumb.ts）
    sql.exec('CREATE TABLE IF NOT EXISTS thumbs (month TEXT PRIMARY KEY, n INTEGER NOT NULL)')
    sql.exec('CREATE INDEX IF NOT EXISTS scripts_key ON scripts(key)')
    sql.exec('CREATE INDEX IF NOT EXISTS scripts_user ON scripts(user_id)')
  }

  private get sql() { return this.ctx.storage.sql }
  /** 目录的 JSON，改了才重新拼 */
  private indexCache: { text: string; tag: string } | null = null
  /** 角色总表的 JSON。要把每份剧本解压一遍，所以只在剧本变了以后第一次有人要时算 */
  private rolesCache: Record<'all' | 'common' | 'unable', { text: string; tag: string }> | null = null
  /** 库里所有剧本用到的图标网址，和角色总表一起算 */
  private icons = new Set<string>()
  /** 剧本的内容变了（不是玩了几局这类） */
  private changed() { this.indexCache = null; this.rolesCache = null }

  async roles(which: 'all' | 'common' | 'unable' = 'all'): Promise<{ text: string; tag: string }> {
    if (!this.rolesCache) {
      const rows = this.sql.exec<{ id: string; data: ArrayBuffer }>('SELECT id, data FROM scripts').toArray()
      const scripts = []
      for (const r of rows) scripts.push({ id: r.id, items: expandOfficialRoles(JSON.parse(await gunzip(r.data))).items })
      const pack = async (what: RoleCatalog | { ids: string[] }) => { const text = JSON.stringify(what); return { text, tag: `"${(await hash(text)).slice(0, 16)}"` } }
      this.icons = new Set(scripts.flatMap((s) => s.items.flatMap((x) => { const image = (x as { image?: unknown } | null)?.image; return Array.isArray(image) ? image : [image] })).filter((u): u is string => typeof u === 'string' && /^https?:/i.test(u)))
      const catalog = buildRoleCatalog(scripts, new Set(deadIcons))
      this.rolesCache = { all: await pack(catalog), common: await pack(commonCatalog(catalog)), unable: await pack({ ids: scripts.filter((s) => unableOf(s.items)).map((s) => s.id) }) }
    }
    return this.rolesCache[which]
  }

  /** 是不是库里的图标：只替它们缩图，不然谁都能拿中转去抓别的网站 */
  async hasIcon(url: string): Promise<boolean> { await this.roles(); return this.icons.has(url) }
  /** 要缩一张图标：这个月的次数还够就记一次 */
  async useThumb(month: string): Promise<boolean> {
    const n = this.sql.exec<{ n: number }>('SELECT n FROM thumbs WHERE month = ?', month).toArray()[0]?.n ?? 0
    if (n >= THUMBS_PER_MONTH) return false
    this.sql.exec('INSERT INTO thumbs (month, n) VALUES (?, 1) ON CONFLICT (month) DO UPDATE SET n = n + 1', month)
    return true
  }

  async index(): Promise<{ text: string; tag: string }> {
    if (!this.indexCache) {
      const list = this.sql.exec<Row>('SELECT s.id, name, author, roles, counts, icons, tag, logo, at, born, likes, user_id IS NOT NULL AS up, p.n AS plays, r.n AS rn, r.a AS ra FROM scripts s LEFT JOIN plays p ON p.id = s.id LEFT JOIN (SELECT id, COUNT(*) AS n, AVG(stars) AS a FROM ratings GROUP BY id) r ON r.id = s.id').toArray()
        .map((r): LibraryEntry => ({ id: r.id, name: r.name, author: r.author, roles: JSON.parse(r.roles), counts: JSON.parse(r.counts), demonIcons: JSON.parse(r.icons), tags: cleanTags(r.tag), at: r.at, ...(r.born === null ? {} : { born: r.born }), ...(r.likes ? { likes: r.likes } : {}), ...(r.up ? { uploaded: true as const } : {}), ...(r.logo ? { logo: r.logo } : {}), ...(r.plays ? { plays: r.plays } : {}), ...(r.rn ? { rating: ratingOf(r.rn, r.ra) ?? undefined } : {}) }))
      const text = JSON.stringify({ list })
      this.indexCache = { text, tag: `"${(await hash(text)).slice(0, 16)}"` }
    }
    return this.indexCache
  }

  /** 一次取好几份（tools/library 的脚本用，一份一份取要用掉一千多次请求）：{ 编号: 内容 }，太大就只给前面几份，剩下的再要一次 */
  async scripts(ids: string[]): Promise<string> {
    const out: string[] = []
    let size = 0
    for (const id of ids) {
      const text = await this.script(id) ?? 'null'
      if (out.length && size + text.length > BULK_CHARS) break
      out.push(`${JSON.stringify(id)}:${text}`)
      size += text.length
    }
    return `{${out.join(',')}}`
  }

  async script(id: string): Promise<string | null> {
    const row = this.sql.exec<{ data: ArrayBuffer }>('SELECT data FROM scripts WHERE id = ?', id).toArray()[0]
    return row ? gunzip(row.data) : null
  }

  async logo(id: string): Promise<string | null> {
    return this.sql.exec<{ data: string }>('SELECT data FROM logos WHERE id = ?', id).toArray()[0]?.data ?? null
  }

  /** 我的：上传的编号、打过的分、玩过能打分的 */
  async mine(userId: string): Promise<MyLibrary> {
    const ids = (sql: string) => this.sql.exec<{ id: string }>(sql, userId).toArray().map((r) => r.id)
    return {
      ids: ids('SELECT id FROM scripts WHERE user_id = ?'), played: ids('SELECT id FROM played_by WHERE user_id = ?'),
      ratings: Object.fromEntries(this.sql.exec<{ id: string; stars: number }>('SELECT id, stars FROM ratings WHERE user_id = ?', userId).toArray().map((r) => [r.id, r.stars])),
    }
  }

  /** 库里角色和能力一模一样的那一份 */
  async find(key: string): Promise<string> {
    return this.sql.exec<{ id: string }>('SELECT id FROM scripts WHERE key = ?', key).toArray()[0]?.id ?? ''
  }

  /** 这几个人用它玩完了一局：以后能打分。库里没有的不记 */
  async playedBy(id: string, users: string[]): Promise<number> {
    if (!users.length || !this.sql.exec('SELECT 1 FROM scripts WHERE id = ?', id).toArray().length) return 0
    let n = 0
    for (const u of users) n += this.sql.exec('INSERT OR IGNORE INTO played_by (id, user_id) VALUES (?, ?)', id, u).rowsWritten ? 1 : 0
    return n
  }

  /** 打分，再打一次就是改。返回现在的平均分和人数 */
  async rate(id: string, userId: string, stars: unknown): Promise<{ rating: ScriptRating | null } | { error: string; code?: 'not-played' }> {
    if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 1 || stars > 5) return { error: '格式不正确' }
    if (!this.sql.exec('SELECT 1 FROM scripts WHERE id = ?', id).toArray().length) return { error: '剧本库中已无此剧本' }
    if (!this.sql.exec('SELECT 1 FROM played_by WHERE id = ? AND user_id = ?', id, userId).toArray().length) return { error: '用此剧本完成一局后才能评分', code: 'not-played' }
    this.sql.exec('INSERT OR REPLACE INTO ratings (id, user_id, stars, at) VALUES (?, ?, ?, ?)', id, userId, stars, Date.now())
    this.indexCache = null
    const r = this.sql.exec<{ n: number; a: number | null }>('SELECT COUNT(*) AS n, AVG(stars) AS a FROM ratings WHERE id = ?', id).one()
    return { rating: ratingOf(r.n, r.a) }
  }

  /** 放进一份。userId 是上传的人，null 是管理接口导入的（不限数量、不限角色数） */
  async add(raw: { name?: unknown; author?: unknown; tags?: unknown; items?: unknown; logo?: unknown; id?: unknown }, userId: string | null): Promise<Result<{ id: string; exists?: boolean }>> {
    const name = typeof raw.name === 'string' ? raw.name.trim() : '', author = typeof raw.author === 'string' ? raw.author.trim() : ''
    if (!name) return { error: '请填写剧本名称' }
    const items = cleanScript(raw.items, name.slice(0, MAX_NAME), author.slice(0, MAX_AUTHOR))
    const full = expandOfficialRoles(items).items
    const { roles, counts, demonIcons } = scriptSummary(full)
    if (roles.length < (userId ? 5 : 1)) return { error: '剧本至少需要 5 个角色' }
    const text = JSON.stringify(items)
    if (text.length > MAX_SCRIPT) return { error: '剧本文件过大' }
    const key = await hash(scriptKey(full))
    const data = await gzip(text)
    // 上面等过别的，从这里开始不再等：两个人同时传同一份也只留一份
    const same = this.sql.exec<{ id: string; user_id: string | null }>('SELECT id, user_id FROM scripts WHERE key = ?', key).toArray()[0]
    // 自己传过的，再传同名同作者的是改版：换成新的，编号不变。管理接口导入的写明换哪一份
    const old = userId
      ? this.sql.exec<{ id: string; at: number; born: number | null; likes: number | null }>('SELECT id, at, born, likes FROM scripts WHERE user_id = ? AND name = ? AND author = ?', userId, name.slice(0, MAX_NAME), author.slice(0, MAX_AUTHOR)).toArray()[0]
      : typeof raw.id === 'string' ? this.sql.exec<{ id: string; at: number; born: number | null; likes: number | null }>('SELECT id, at, born, likes FROM scripts WHERE id = ? AND user_id IS NULL', raw.id).toArray()[0] : undefined
    const tag = cleanTags(raw.tags, userId ? UPLOAD_TAGS : undefined).join(',')
    if (same && !(old && same.id === old.id)) {
      // 重新导入剧本大全：已经有的只更新特点（大家上传的不动）
      if (!userId && !same.user_id) { this.sql.exec('UPDATE scripts SET tag = ? WHERE id = ?', tag, same.id); this.changed() }
      return { id: same.id, exists: true }
    }
    // 导入时换内容的不算新加的，“最新”里还排在原来的位置；加一毫秒让图片的网址变一下，不用存着的旧图
    const now = !userId && old ? old.at + 1 : Date.now()
    if (userId && !old) {
      const count = (where: string, ...args: SqlStorageValue[]) => this.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM scripts ${where}`, ...args).one().n
      if (count('WHERE user_id = ? AND at > ?', userId, now - DAY) >= UPLOADS_PER_DAY) return { error: '今日上传次数已达上限，请明天再试' }
      if (count('WHERE user_id = ?', userId) >= UPLOADS_PER_USER || count('') >= MAX_SCRIPTS) return { error: '剧本库容量已满' }
    }
    const id = old?.id ?? newId()
    const given = typeof raw.logo === 'string' ? raw.logo.trim() : ''
    const image = given.length <= MAX_LOGO && DATA_IMAGE.test(given) ? given : ''
    const logo = image ? EMBEDDED : /^https?:\/\//i.test(given) && given.length <= 600 ? given : ''
    this.sql.exec('INSERT OR REPLACE INTO scripts (id, name, author, roles, counts, icons, tag, logo, at, born, likes, user_id, key, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, name.slice(0, MAX_NAME), author.slice(0, MAX_AUTHOR), JSON.stringify(roles), JSON.stringify(counts), JSON.stringify(demonIcons.map((u) => (u.startsWith('http') ? u : DATA_IMAGE.test(u) ? EMBEDDED : ''))), tag, logo, now, old?.born ?? null, old?.likes ?? null, userId, key, data)
    if (image) this.sql.exec('INSERT OR REPLACE INTO logos (id, data) VALUES (?, ?)', id, image)
    else this.sql.exec('DELETE FROM logos WHERE id = ?', id)
    this.changed()
    return { id }
  }

  /** 删一份；给了 userId 就只能删他自己传的 */
  async remove(id: string, userId?: string): Promise<boolean> {
    const n = userId === undefined
      ? this.sql.exec('DELETE FROM scripts WHERE id = ?', id).rowsWritten
      : this.sql.exec('DELETE FROM scripts WHERE id = ? AND user_id = ?', id, userId).rowsWritten
    if (n) { for (const t of ['logos', 'plays', 'played_by', 'ratings']) this.sql.exec(`DELETE FROM ${t} WHERE id = ?`, id); this.changed() }
    return n > 0
  }

  /** 有人用它玩完了一局 */
  async played(key: string): Promise<void> {
    const row = this.sql.exec<{ id: string }>('SELECT id FROM scripts WHERE key = ?', key).toArray()[0]
    if (!row) return
    this.sql.exec('INSERT INTO plays (id, n) VALUES (?, 1) ON CONFLICT(id) DO UPDATE SET n = n + 1', row.id)
    this.indexCache = null
  }

  /** 改剧本名、署名、特点（作者反馈署名不对时用），玩完了几局（记错了时用） */
  async edit(id: string, to: { name?: unknown; author?: unknown; tags?: unknown; plays?: unknown }): Promise<Result<{ id: string }>> {
    const row = this.sql.exec<{ name: string; author: string; tag: string; data: ArrayBuffer }>('SELECT name, author, tag, data FROM scripts WHERE id = ?', id).toArray()[0]
    if (!row) return { error: '剧本库中已无此剧本' }
    const name = (typeof to.name === 'string' && to.name.trim() || row.name).slice(0, MAX_NAME)
    const author = (typeof to.author === 'string' ? to.author.trim() : row.author).slice(0, MAX_AUTHOR)
    const tag = to.tags === undefined ? row.tag : cleanTags(to.tags).join(',')
    const data = await gzip(JSON.stringify(cleanScript(JSON.parse(await gunzip(row.data)), name, author)))
    this.sql.exec('UPDATE scripts SET name = ?, author = ?, tag = ?, data = ? WHERE id = ?', name, author, tag, data, id)
    if (typeof to.plays === 'number' && Number.isInteger(to.plays) && to.plays >= 0) {
      if (to.plays) this.sql.exec('INSERT OR REPLACE INTO plays (id, n) VALUES (?, ?)', id, to.plays)
      else this.sql.exec('DELETE FROM plays WHERE id = ?', id)
    }
    this.changed()
    return { id }
  }

  /** 填剧本发布的时间（毫秒）或者 B站点赞数，null 是清掉。大家上传的不动 */
  async fill(column: 'born' | 'likes', values: Record<string, unknown>): Promise<{ set: number }> {
    let set = 0
    for (const [id, v] of Object.entries(values)) {
      if (v !== null && !(typeof v === 'number' && Number.isInteger(v) && v >= 0)) continue
      set += this.sql.exec(`UPDATE scripts SET ${column} = ? WHERE id = ? AND user_id IS NULL`, v, id).rowsWritten ? 1 : 0
    }
    this.indexCache = null
    return { set }
  }

  async addFeedback(id: string, raw: { kind?: unknown; text?: unknown; contact?: unknown } | null): Promise<Result<{ ok: true }>> {
    const row = this.sql.exec<{ name: string; author: string }>('SELECT name, author FROM scripts WHERE id = ?', id).toArray()[0]
    if (!row) return { error: '剧本库中已无此剧本' }
    const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
    const kind = str(raw?.kind, 20), text = str(raw?.text, MAX_FEEDBACK_TEXT)
    if (!(FEEDBACK_KINDS as readonly string[]).includes(kind)) return { error: '格式不正确' }
    if (!text) return { error: '请填写问题描述' }
    const now = Date.now()
    const count = (where: string, ...args: SqlStorageValue[]) => this.sql.exec<{ n: number }>(`SELECT COUNT(*) AS n FROM feedback ${where}`, ...args).one().n
    if (count('') >= MAX_FEEDBACK || count('WHERE at > ?', now - DAY) >= FEEDBACK_PER_DAY) return { error: '今日反馈提交已达上限，请明天再试' }
    this.sql.exec('INSERT INTO feedback (id, name, author, kind, text, contact, at) VALUES (?, ?, ?, ?, ?, ?, ?)', id, row.name, row.author, kind, text, str(raw?.contact, MAX_FEEDBACK_CONTACT), now)
    return { ok: true }
  }

  async feedback(): Promise<Feedback[]> { return this.sql.exec<Feedback>('SELECT * FROM feedback ORDER BY n').toArray() }
  async removeFeedback(n: number): Promise<boolean> { return this.sql.exec('DELETE FROM feedback WHERE n = ?', n).rowsWritten > 0 }

  /** 删账号时：他上传的、打的分也删掉 */
  async removeUser(userId: string): Promise<void> {
    for (const t of ['logos', 'plays', 'played_by', 'ratings']) this.sql.exec(`DELETE FROM ${t} WHERE id IN (SELECT id FROM scripts WHERE user_id = ?)`, userId)
    for (const t of ['played_by', 'ratings']) this.sql.exec(`DELETE FROM ${t} WHERE user_id = ?`, userId)
    this.sql.exec('DELETE FROM scripts WHERE user_id = ?', userId)
    this.changed()
  }

  async exportGz(): Promise<ArrayBuffer> { return gzip(JSON.stringify(dumpTables(this.sql, ['scripts', 'plays', 'played_by', 'ratings']))) }
  async importGz(buf: ArrayBuffer): Promise<void> {
    const dump = JSON.parse(await gunzip(buf))
    this.ctx.storage.transactionSync(() => loadTables(this.sql, dump))
    this.changed()
  }
}

/** 一次最多取几份、多少字 */
const BULK_IDS = 50
const BULK_CHARS = 4_000_000

export const libraryOf = (env: { LIBRARY: DurableObjectNamespace<Library> }) => env.LIBRARY.get(env.LIBRARY.idFromName('global'))

/** 存着的图（data: 网址）当图片发出去。网址里带着上传时间，改版了网址就变，可以一直存着 */
function picture(data: string | null | undefined): Response | null {
  const m = DATA_IMAGE.exec(data ?? '')
  if (!m) return null
  try {
    const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))
    return new Response(bytes, { headers: { 'Content-Type': m[1], 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=2592000, s-maxage=86400' } })
  } catch { return null }
}

const headers = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }

/** 不用登录的：目录、一份剧本、反馈、记玩完了几局 */
type Listing = 'index' | 'all' | 'common' | 'unable'
const LISTINGS: Listing[] = ['index', 'all', 'common', 'unable']
const listingKey = (url: string, what: Listing) => new Request(`${new URL(url).origin}/library?listing=${what}`)
/** 目录、角色表：每个打开剧本库的人都要，Cloudflare 的缓存里放五分钟，不用每次都问 LIBRARY */
async function listing(url: string, what: Listing, read: () => Promise<{ text: string; tag: string }>): Promise<{ text: string; tag: string }> {
  const key = listingKey(url, what), hit = await caches.default.match(key)
  if (hit) return { text: await hit.text(), tag: hit.headers.get('X-Tag') ?? '' }
  const r = await read()
  await caches.default.put(key, new Response(r.text, { headers: { 'Content-Type': 'application/json', 'X-Tag': r.tag, 'Cache-Control': 's-maxage=300' } }))
  return r
}
/** 上传、删除、打分以后：这一处的缓存马上作废，别处最多晚五分钟 */
export const forgetListings = (url: string) => Promise.all(LISTINGS.map((what) => caches.default.delete(listingKey(url, what))))

export async function handleLibrary(request: Request, env: { LIBRARY: DurableObjectNamespace<Library>; ROOM_LIMIT?: RateLimit; BACKUP?: R2Bucket; IMAGES?: ImagesBinding }, parts: string[]): Promise<Response> {
  const notFound = new Response(JSON.stringify({ error: '剧本库中已无此剧本' }), { status: 404, headers })
  const lib = libraryOf(env)
  if (request.method === 'POST' && parts.length === 3 && parts[2] === 'feedback') {
    const reply = (body: unknown, status: number) => new Response(JSON.stringify(body), { status, headers })
    // 和开房间共用一个限流（各算各的次数）
    const ip = request.headers.get('CF-Connecting-IP') ?? ''
    if (env.ROOM_LIMIT && ip && !(await env.ROOM_LIMIT.limit({ key: `feedback:${ip}` })).success) return reply({ error: '提交过于频繁，请 1 分钟后重试' }, 429)
    const text = await request.text()
    let raw = null
    try { raw = text.length < 10_000 ? JSON.parse(text) : null } catch { /* 下面回格式不对 */ }
    const r = await lib.addFeedback(parts[1].slice(0, 40), raw)
    return reply(r, 'error' in r ? 400 : 200)
  }
  if (request.method === 'POST' && parts.length === 2 && parts[1] === 'played') {
    const ok = new Response(JSON.stringify({ ok: true }), { headers })
    const ip = request.headers.get('CF-Connecting-IP') ?? ''
    if (env.ROOM_LIMIT && ip && !(await env.ROOM_LIMIT.limit({ key: `played:${ip}` })).success) return ok
    const text = (await request.text()).slice(0, 200)
    const key = /"key"\s*:\s*"([0-9a-f]{64})"/.exec(text)?.[1]
    if (key && /"ended"\s*:\s*true/.test(text)) { await lib.played(key); await forgetListings(request.url) }
    return ok
  }
  if (request.method !== 'GET' || parts.length > 4) return notFound
  const cached = async ({ text, tag }: { text: string; tag: string }) => {
    // 几百 KB（传输时压缩）：没变过就回 304，浏览器用存着的
    const h = { ...headers, ETag: tag, 'Cache-Control': 'no-cache' }
    const asked = (request.headers.get('If-None-Match') ?? '').replace(/^W\//, '')
    return asked === tag ? new Response(null, { status: 304, headers: h }) : new Response(text, { headers: h })
  }
  if (parts.length === 3 && parts[1] === 'find') return new Response(JSON.stringify({ id: /^[0-9a-f]{64}$/.test(parts[2]) ? await lib.find(parts[2]) : '' }), { headers })
  if (parts.length === 2 && parts[1] === 'roles') { const which = new URL(request.url).searchParams.has('common') ? 'common' : 'all'; return cached(await listing(request.url, which, () => lib.roles(which))) }
  if (parts.length === 2 && parts[1] === 'thumb') return iconThumb(request, env)
  if (parts.length === 2 && parts[1] === 'bulk') {
    const ids = (new URL(request.url).searchParams.get('ids') ?? '').split(',').filter(Boolean).slice(0, BULK_IDS).map((id) => id.slice(0, 40))
    return new Response(await lib.scripts(ids), { headers })
  }
  if (parts.length === 2 && parts[1] === 'unable') return cached(await listing(request.url, 'unable', () => lib.roles('unable')))
  if (parts.length === 1) return cached(await listing(request.url, 'index', () => lib.index()))
  const id = parts[1].slice(0, 40)
  // 图片：目录里一千多份剧本的 logo 都在这里，每张都去问 LIBRARY 会用掉很多每天的请求数。网址带版本号（?v=）的存在 Cloudflare 的缓存里，一天后重新取（picture 的 s-maxage），所以剧本删掉后图最多还留一天
  const image = async (read: () => Promise<Response | null>) => {
    const key = new URL(request.url).searchParams.has('v') ? new Request(request.url) : null, hit = key && await caches.default.match(key)
    if (hit) return hit
    const res = await read()
    if (!res) return notFound
    if (key) await caches.default.put(key, res.clone())
    return res
  }
  if (parts.length === 3) return parts[2] === 'logo' ? image(async () => picture(await lib.logo(id))) : notFound
  if (parts.length === 4) {
    return image(async () => {
      const text = await lib.script(id), n = Number(parts[3])
      if (!text) return null
      if (parts[2] === 'item') return picture((JSON.parse(text) as { image?: string }[])[n]?.image)
      return parts[2] === 'icon' ? picture(scriptSummary(expandOfficialRoles(JSON.parse(text)).items).demonIcons[n]) : null
    })
  }
  const text = await lib.script(id)
  return text ? new Response(text, { headers }) : notFound
}
