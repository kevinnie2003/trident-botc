// “让他选”的设置页：选几个人、几个角色，几项里选一个，能选谁，可不可以不发动（2027-01-02 从 OrderActions.tsx 拆出来，“接着唤醒”也用）
import { useState } from 'react'
import { game } from '../game/store'
import { rounded, STChoice, STPageHeader } from '../ui/kit'
import { SetSegments, SwitchRow } from '../settings/SettingsKit'
import { Sheet } from '../ui/Sheet'
import { useCompact } from '../ui/compact'
import { PlainTextArea } from '../ui/PlainTextArea'
import { lastPicks, sendChoose, type ChooseOptions } from '../net/host'
import { ANY_COUNT, CHOOSE_TEAMS, chooseTeamLabel, chooseWhat } from '../net/choose'
import { t } from '../i18n'

/** 每个座位上次“让他选”的设置（按这一局、座位、角色记），下一晚沿用。存 localStorage，刷新页面也还在 */
const LAST_KEY = 'ChooseLast'
const lastKey = (seat: number, name: string) => `${seat}|${name}`
/** guess 是按能力猜的默认：和上次发的时候猜的不一样了（更新后认得更准了）就不沿用，免得一直用着以前猜错的 */
export function rememberedChoose(seat: number, name: string, guess: ChooseOptions): ChooseOptions | undefined {
  if (!game().gameID) return undefined
  try {
    const v = JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null') as { game?: string; map?: Record<string, ChooseOptions & { guess?: string }> } | null
    const last = v?.game === game().gameID ? v.map?.[lastKey(seat, name)] : undefined
    return last?.guess === JSON.stringify(guess) ? last : undefined
  } catch { return undefined }
}
function rememberChoose(seat: number, name: string, opts: ChooseOptions, guess: ChooseOptions) {
  if (!game().gameID) return
  try {
    const v = JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null') as { game?: string; map?: Record<string, ChooseOptions> } | null
    const map = v?.game === game().gameID ? v.map ?? {} : {}
    localStorage.setItem(LAST_KEY, JSON.stringify({ game: game().gameID, map: { ...map, [lastKey(seat, name)]: { ...opts, guess: JSON.stringify(guess) } } }))
  } catch { /* 存不了就不沿用 */ }
}

/** 让他在手机上选：选几个人、几个角色，能选哪种角色，不能选自己、只选活的或死的、不能选上一晚的，可以不发动、附带一句话 */
export function ChooseSheet({ seat, name, guess, remembered, memory = name, tag, onSend, onClose }: {
  seat: number; name: string; guess: ChooseOptions; remembered?: ChooseOptions; /** 记住设置用的名字：一晚要问两次的分开记 */ memory?: string
  /** 替别的角色问的（恶魔替理发师选）：记在这一步的编号前面，不和他自己那一次混 */
  tag?: string
  /** 发之前：先算唤醒了这一行，记录里“被唤醒”排在“发给几号”前面 */
  onSend: () => void; onClose: () => void
}) {
  const compact = useCompact()
  // 这一局给这个座位发过就沿用上次的设置（说书人改过的不用每晚重调），没发过按能力猜
  const initial = remembered ?? guess
  const [opts, setOpts] = useState<ChooseOptions>(initial)
  // 附带的说明：手机上大标题已经写了“请选 1 名玩家”，默认空着；不带角色名（认知覆盖这类板子写了会露馅）
  const [prompt, setPrompt] = useState('')
  const update = (patch: Partial<ChooseOptions>) => setOpts((o) => ({ ...o, ...patch }))
  const count = opts.count ?? 1
  const roles = opts.roles ?? 0
  const teams: string[] = opts.roleTeams ?? [...CHOOSE_TEAMS]
  // 人和角色都不选：让他打字回答，一定要写
  const options = opts.options && opts.options.length > 1 ? opts.options : undefined
  const textOnly = count === 0 && roles === 0 && !options
  const lastSeats = lastPicks(seat, !!opts.notUsed)
  // 最多选几个才有“少选”一说
  const many = count > 1 || roles > 1
  const anyNumber = count >= ANY_COUNT || roles >= ANY_COUNT
  const ready = !roles || teams.length > 0
  const toggleTeam = (team: string) => {
    const next = teams.includes(team) ? teams.filter((x) => x !== team) : CHOOSE_TEAMS.filter((x) => x === team || teams.includes(x))
    update({ roleTeams: next.length === CHOOSE_TEAMS.length ? undefined : next })
  }
  const final: ChooseOptions = {
    count, roles, fewer: many && (opts.fewer || anyNumber), oneEach: roles > 1 && opts.oneEach,
    roleTeams: roles ? opts.roleTeams : undefined,
    notSelf: count > 0 && opts.notSelf, aliveOnly: count > 0 && opts.aliveOnly, deadOnly: count > 0 && opts.deadOnly,
    notLast: count > 0 && opts.notLast, notUsed: count > 0 && opts.notUsed, canSkip: opts.canSkip, withNote: !options && (textOnly || opts.withNote), ...(options ? { options } : {}),
  }
  const send = () => {
    onSend()
    if (sendChoose(seat, final, prompt.trim(), tag)) { if (!tag) rememberChoose(seat, memory, final, guess); onClose() }
  }
  // 手机上会看到的规矩，预览里列出来
  const rules = [
    final.notSelf ? t('不能选自己') : '',
    final.aliveOnly ? t('只能选活着的') : final.deadOnly ? t('只能选死了的') : '',
    final.notUsed && lastSeats.length ? t('以前选过的变灰') : final.notLast && lastSeats.length ? t('上一晚选过的变灰') : '',
    roles && opts.roleTeams ? t('角色只能从{teams}里选', { teams: opts.roleTeams.map(chooseTeamLabel).join(t('、')) }) : '',
    final.oneEach ? t('每种类型只能选一个') : '',
    final.canSkip ? t('可以不发动') : '',
    options ? options.join(' / ') : '',
    final.withNote && !textOnly ? t('可以附带一句话') : '',
  ].filter(Boolean)
  const heading = (text: string) => <div style={{ ...rounded(14, 800), opacity: 0.6, margin: '2px 2px -4px' }}>{text}</div>
  const divider: React.CSSProperties = { borderTop: '1.5px solid color-mix(in srgb, var(--ink) 15%, transparent)' }
  return (
    <Sheet open onClose={onClose} width="min(calc(100vw - 48px), 560px)" height="min(calc(100vh - 48px), 780px)">
      <div
        data-tour="choose.sheet"
        onPointerDown={(e) => e.stopPropagation()}
        style={{ flex: 1, minHeight: 0, padding: compact ? '12px 16px 0' : '28px 28px 0', display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <STPageHeader title={t('让 {n}号 {name} 选', { n: seat + 1, name })} onClose={onClose} closeLabel={t('取消')} />
        <div className="scroll-hidden" style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 4 }}>
          {/* 他手机上看到的样子 */}
          <div style={{ border: '2.5px dashed color-mix(in srgb, var(--ink) 45%, transparent)', borderRadius: 16, padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 4, textAlign: 'center' }}>
            <div style={{ ...rounded(12, 800), opacity: 0.5 }}>{t('他手机上看到')}</div>
            <div style={rounded(21, 900)}>{textOnly ? t('说书人请你发动能力') : t('请选 {what}', { what: chooseWhat(final) })}</div>
            {prompt.trim() ? <div style={{ ...rounded(15, 600), opacity: 0.8, whiteSpace: 'pre-wrap' }}>{prompt.trim()}</div> : null}
            {/* 没有限制也占着这一行，开关时下面的内容不跳 */}
            <div style={{ ...rounded(13, 700), opacity: 0.6, minHeight: '1.3em' }}>{rules.length ? rules.join(' · ') : t('没有别的限制')}</div>
          </div>
          <div style={{ ...rounded(13, 600), opacity: 0.55, margin: '0 2px' }}>
            {remembered ? t('沿用上次发给他的设置') : t('已按能力选好，可以修改')}
          </div>

          {heading(t('他要选'))}
          <div style={choosePanel}>
            <div style={chooseLine}>
              <span style={{ ...rounded(16, 800), flex: 1 }}>{t('玩家')}</span>
              <SetSegments options={[[0, t('不选')], ...numbers(count), [ANY_COUNT, t('任意')]]} value={count} onChange={(n) => update({ count: n })} />
            </div>
            <div style={{ ...chooseLine, ...divider }}>
              <span style={{ ...rounded(16, 800), flex: 1 }}>{t('角色')}</span>
              <SetSegments options={[[0, t('不选')], ...numbers(roles), [ANY_COUNT, t('任意')]]} value={roles} onChange={(n) => update({ roles: n })} />
            </div>
            {roles ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '0 0 10px' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {CHOOSE_TEAMS.map((team) => (
                    <STChoice key={team} selected={teams.includes(team)} onClick={() => toggleTeam(team)} style={{ padding: '5px 11px', borderRadius: 999 }}>
                      <span style={rounded(14, 800)}>{chooseTeamLabel(team)}</span>
                    </STChoice>
                  ))}
                </div>
                {!teams.length ? <div style={{ ...rounded(13, 700), color: 'var(--warningRed)' }}>{t('至少选一种')}</div> : null}
              </div>
            ) : null}
            {roles > 1 ? (
              <CheckRow style={divider} on={!!opts.oneEach} title={t('每种类型只能选一个')} hint={t('再点同类型的会替换前一个')} onClick={() => update({ oneEach: !opts.oneEach })} />
            ) : null}
            {many && !anyNumber ? (
              <CheckRow style={divider} on={!!opts.fewer} title={t('可以少选')} hint={t('关闭时须选满指定数量')} onClick={() => update({ fewer: !opts.fewer })} />
            ) : null}
            {guess.options ? (
              <CheckRow style={divider} on={!!options} title={t('选一项')} hint={guess.options.join(' / ')} onClick={() => update({ options: options ? undefined : guess.options })} />
            ) : null}
            {textOnly ? (
              <div style={{ ...rounded(14, 600), opacity: 0.7, lineHeight: 1.4, padding: '0 0 10px' }}>{t('都不选：他在手机上打字回答，比如失忆者猜能力、巫师许愿')}</div>
            ) : null}
          </div>

          {count ? (
            <>
              {heading(t('能选谁'))}
              <div style={choosePanel}>
                <div style={chooseLine}>
                  <SetSegments
                    options={[['all', t('都能选')], ['alive', t('活着的')], ['dead', t('死了的')]]}
                    value={opts.aliveOnly ? 'alive' : opts.deadOnly ? 'dead' : 'all'}
                    onChange={(v) => update({ aliveOnly: v === 'alive', deadOnly: v === 'dead' })}
                    full
                  />
                </div>
                <CheckRow style={divider} on={!!opts.notSelf} title={t('不能选自己')} onClick={() => update({ notSelf: !opts.notSelf })} />
                <CheckRow
                  style={divider} on={!!opts.notLast} title={t('不能选上一晚选过的')}
                  hint={opts.notLast ? (lastSeats.length ? t('上一晚他选了 {seats}，这次在他手机上变灰', { seats: lastSeats.map((n) => t('{n}号', { n: n + 1 })).join(t('、')) }) : t('上一晚他没有选过人')) : undefined}
                  onClick={() => update({ notLast: !opts.notLast, notUsed: false })}
                />
                <CheckRow
                  style={divider} on={!!opts.notUsed} title={t('不能选以前选过的')}
                  hint={opts.notUsed ? (lastSeats.length ? t('以前他选过 {seats}，这次在他手机上变灰', { seats: lastSeats.map((n) => t('{n}号', { n: n + 1 })).join(t('、')) }) : t('以前他没有选过人')) : undefined}
                  onClick={() => update({ notUsed: !opts.notUsed, notLast: false })}
                />
              </div>
            </>
          ) : null}

          {heading(t('他还可以'))}
          <div style={choosePanel}>
            <CheckRow on={!!opts.canSkip} title={t('这次不发动')} hint={t('手机上多一个“这次不发动”按钮')} onClick={() => update({ canSkip: !opts.canSkip })} />
            {textOnly || options ? null : (
              <CheckRow style={divider} on={!!opts.withNote} title={t('附带一句话')} hint={t('选好后可以写一句话给你')} onClick={() => update({ withNote: !opts.withNote })} />
            )}
          </div>

          {heading(t('给他的说明（可不填）'))}
          <PlainTextArea
            value={prompt}
            onChange={setPrompt}
            maxLength={300}
            placeholder={t('写在标题下面，比如：今晚只能选你的邻座')}
            style={{
              ...rounded(16, 600), width: '100%', padding: '10px 12px', borderRadius: 14, border: '1px solid var(--line)',
              background: 'var(--paper)', color: 'var(--ink)', lineHeight: 1.4, outline: 'none', minHeight: '3.2em', flexShrink: 0,
            }}
          />
        </div>
        <div style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
          <STChoice selected disabled={!ready} onClick={send} style={{ width: '100%', padding: '11px 14px' }}>
            <span style={rounded(18, 900)}>{t('发给 {n}号', { n: seat + 1 })}</span>
          </STChoice>
        </div>
      </div>
    </Sheet>
  )
}

/** 选几个的格子：1 到 4，猜出来更多的（比如五名）把第一格换掉，一行放得下 */
const numbers = (value: number): [number, string][] => (value > 4 && value < ANY_COUNT ? [2, 3, 4, value] : [1, 2, 3, 4]).map((n) => [n, `${n}`])

const choosePanel: React.CSSProperties = {
  background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: 16, padding: '0 14px', display: 'flex', flexDirection: 'column',
}
const chooseLine: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0' }

/** 一行开关，样子和设置里一样 */
const CheckRow = ({ on, title, hint, onClick, style }: { on: boolean; title: string; hint?: string; onClick: () => void; style?: React.CSSProperties }) =>
  <SwitchRow on={on} title={title} hint={hint} onChange={onClick} style={{ padding: '11px 0', ...style }} />
