// 电脑大屏的全站搜索（左侧导航的“搜索”、⌘K、Ctrl K、/）：剧本和角色一起搜，上下键选、回车打开。没输入时列最近用过的和收藏的剧本
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CatalogRole } from '../game/roleCatalog'
import { favorites, recentScripts } from '../game/libraryShelf'
import { sortLibrary } from '../game/librarySets'
import { searchLibrary, type LibraryEntry } from '../game/scriptLibrary'
import { teamInk } from '../game/teams'
import { RoleIcon } from '../maker/parts'
import { teamTitle } from '../maker/roleNames'
import { catalogImage } from '../net/library'
import { listed, loadRoles, loadScripts, roleKey, roleQuery, searchRoles, useRoles } from '../roles/roleData'
import { LibraryCover } from '../screens/LibraryCover'
import { useBackLayer } from '../ui/backLayer'
import { rounded } from '../ui/kit'
import { LoadState } from '../ui/LoadState'
import { PlainTextArea } from '../ui/PlainTextArea'
import { SFIcon } from '../ui/SFIcon'
import { t } from '../i18n'

const EACH = 6
interface Hit { key: string; go: () => void; body: React.ReactNode }

export function SearchPalette({ onClose, onScript, onRole, onAllScripts }: {
  onClose: () => void
  onScript: (id: string) => void
  /** query：角色大全网址里的 ?role=… */
  onRole: (query: string) => void
  /** 去剧本库看全部搜到的 */
  onAllScripts?: (query: string) => void
}) {
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  const { roles, have, scripts, scriptsError, error } = useRoles()
  const list = useRef<HTMLDivElement>(null)
  const asked = query.trim() !== ''
  useBackLayer(true, onClose)
  useEffect(() => { void loadScripts(); void loadRoles() }, [])
  // 原创角色多半只出现过一次，搜的时候才下载全部的
  useEffect(() => { if (asked) void loadRoles(true) }, [asked])

  const found = useMemo(() => (asked && scripts ? searchLibrary(sortLibrary(scripts, 'default'), query) : []), [scripts, query, asked])
  const people = useMemo(() => (asked ? searchRoles(roles, query, '', '') : []), [roles, query, asked])
  const shelf = useMemo(() => {
    const byId = new Map((scripts ?? []).map((e) => [e.id, e]))
    const take = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? []).slice(0, EACH)
    const recent = take(recentScripts())
    return { recent, stars: take(favorites().filter((id) => !recent.some((e) => e.id === id))) }
  }, [scripts])

  const open = (go: () => void) => () => { go(); onClose() }
  const script = (e: LibraryEntry): Hit => ({
    key: `s${e.id}`, go: open(() => onScript(e.id)), body: <>
      <LibraryCover compact entry={e} style={{ width: 60, height: 40, borderRadius: 9, overflow: 'hidden', flexShrink: 0, zoom: 0.8 }} />
      <Line title={e.name} sub={e.author || t('无名作者')} />
    </>,
  })
  const person = (r: CatalogRole): Hit => ({
    key: `r${roleKey(r)}`, go: open(() => onRole(roleQuery(roles, r))), body: <>
      <span style={{ width: 48, display: 'flex', justifyContent: 'center', flexShrink: 0 }}><RoleIcon image={catalogImage(r.image)} name={r.name} team={r.team} size={36} /></span>
      <Line title={r.name} color={teamInk(r.team === 'loric' ? 'fabled' : r.team)} tag={teamTitle(r.team)} sub={r.ability} />
    </>,
  })
  // 剧本作者写成传奇角色的说明排在最后
  const sorted = [...people.filter((r) => listed(r)), ...people.filter((r) => !listed(r))]
  const groups: { title: string; hits: Hit[] }[] = (asked ? [
    { title: t('角色'), hits: sorted.slice(0, EACH).map(person) },
    {
      title: t('剧本'), hits: [...found.slice(0, EACH).map(script), ...(onAllScripts && found.length > EACH ? [{
        key: 'all', go: open(() => onAllScripts(query.trim())),
        body: <span style={{ ...rounded(14.5, 700), display: 'flex', alignItems: 'center', gap: 4, padding: '5px 4px' }}>{t('在剧本库查看全部 {n} 份', { n: found.length })}<SFIcon name="chevron.right" size={13} weight="bold" /></span>,
      }] : [])],
    },
  ] : [{ title: t('最近用过'), hits: shelf.recent.map(script) }, { title: t('收藏'), hits: shelf.stars.map(script) }]).filter((g) => g.hits.length)
  const hits = groups.flatMap((g) => g.hits)
  const cur = Math.min(at, hits.length - 1)
  const loading = asked && (!scripts || have !== 'all')

  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }) }, [cur])
  const onKey = (e: React.KeyboardEvent) => {
    // 拼音选字时的上下键、回车是输入法的
    if (e.nativeEvent.isComposing) return
    // 主网站里 Esc 由 HomeApp 统一管，走不到这里；剧本工坊那一页在这里关
    if (e.key === 'Escape') { onClose(); return }
    if (!hits.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt((cur + 1) % hits.length) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setAt((cur - 1 + hits.length) % hits.length) }
  }

  let n = -1
  return (
    <div onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }} style={{ position: 'fixed', inset: 0, zIndex: 900, background: 'var(--sheetdim)', animation: 'st-fade .15s ease-out', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '12vh 24px 24px' }}>
      <div role="dialog" aria-modal="true" aria-label={t('搜索##导航')} className="desk st-raised" onKeyDown={onKey} style={{ width: 620, maxHeight: '70vh', display: 'flex', flexDirection: 'column', borderRadius: 20, overflow: 'hidden', background: 'var(--mainbg)', color: 'var(--ink)', boxShadow: '0 18px 60px rgba(0,0,0,.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, height: 60, padding: '0 20px', flexShrink: 0, borderBottom: '1px solid var(--line)' }}>
          <SFIcon name="magnifyingglass" size={20} weight="bold" />
          <PlainTextArea singleLine autoFocus value={query} onChange={(v) => { setQuery(v); setAt(0) }} maxLength={40} enterKeyHint="search" onEnter={() => hits[cur]?.go()} placeholder={t('搜剧本、作者、角色、能力')} style={{ ...rounded(18, 700), flex: 1, minWidth: 0 }} />
          <kbd style={{ ...rounded(12, 700), color: 'var(--muted)' }}>Esc</kbd>
        </div>
        <div ref={list} role="listbox" className="scroll-y" style={{ overflowY: 'auto', padding: groups.length || loading ? '8px 10px 12px' : 0 }}>
          {groups.map((g) => (
            <div key={g.title}>
              <div style={{ ...rounded(13, 800), color: 'var(--muted)', padding: '10px 10px 6px' }}>{g.title}</div>
              {g.hits.map((h) => {
                const i = ++n
                return (
                  <button key={h.key} role="option" aria-selected={i === cur} tabIndex={-1} onPointerMove={() => { if (i !== cur) setAt(i) }} onClick={h.go} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '7px 10px', borderRadius: 12, textAlign: 'left', color: 'var(--ink)', boxShadow: 'none', background: i === cur ? 'var(--paper)' : 'transparent' }}>{h.body}</button>
                )
              })}
            </div>
          ))}
          {loading ? <LoadState compact error={scriptsError || error} onRetry={() => { void loadScripts(); void loadRoles(true) }} />
            : asked && !hits.length ? <div style={{ ...rounded(15, 700), color: 'var(--muted)', textAlign: 'center', padding: '26px 0 30px' }}>{t('没有找到')}</div> : null}
        </div>
      </div>
    </div>
  )
}

function Line({ title, sub, tag, color }: { title: string; sub: string; tag?: string; color?: string }) {
  const one: React.CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
  return (
    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 7, minWidth: 0 }}>
        <span style={{ ...rounded(15.5, 800), color, ...one }}>{title}</span>
        {tag ? <span style={{ ...rounded(12.5, 600), color: 'var(--muted)', flexShrink: 0 }}>{tag}</span> : null}
      </span>
      <span style={{ ...rounded(13, 600), color: 'var(--muted)', ...one }}>{sub}</span>
    </span>
  )
}
