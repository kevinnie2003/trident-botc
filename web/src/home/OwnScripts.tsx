// 剧本一栏的“导入”：用自己的剧本开局（导入 JSON、拍剧本图让 AI 做）、去剧本工坊做一份、上传到剧本库
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { playInGrimoire } from '../game/handoff'
import { useAccount } from '../net/account'
import { askLogin } from '../screens/askLogin'
import { MAKER } from '../site'
import { showAlert } from '../ui/Alert'
import { ActionSheet } from '../ui/ActionSheet'
import { BarButton } from '../ui/HomeKit'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { t } from '../i18n'

const AIScriptImport = lazy(() => import('../ai/AIScriptImport').then((m) => ({ default: m.AIScriptImport })))
const LibraryView = lazy(() => import('../screens/LibraryView').then((m) => ({ default: m.LibraryView })))

type Items = Record<string, unknown>[]

async function readJSON(file: File, onUse: (items: Items) => unknown) {
  const fail = (message: string) => showAlert({ title: t('剧本读取失败'), message, buttons: [{ label: t('好') }] })
  let text: string
  try { text = await file.text() } catch { fail(t('文件读取失败。如果存在网盘中，请先下载到手机再试。')); return }
  // 连着英文官方角色库，导入时才下载
  const { parseScriptJSON } = await import('../game/parseScript')
  const parsed = parseScriptJSON(text)
  if ('error' in parsed) fail(parsed.error)
  else await onUse(parsed.items)
}

/** bar：电脑大屏上放在剧本库标题的右边，一排小按钮（剧本工坊在左边的导航里）；别的屏幕是一个“导入”按钮。onUpload：上传到剧本库。onUse：给 AI 说书选剧本，只能导入 */
export function OwnScripts({ onImage, onUpload, onUse, bar = false }: { onImage: () => void; onUpload: () => void; onUse?: (items: Items) => void; bar?: boolean }) {
  const file = useRef<HTMLInputElement>(null)
  const [menu, setMenu] = useState(false)
  const pick = () => { if (file.current) { file.current.value = ''; file.current.click() } }
  const input = <input ref={file} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void readJSON(f, onUse ?? playInGrimoire) }} />
  if (bar) return (
    <>
      <BarButton icon="doc" title={t('导入剧本')} onClick={pick} />
      {onUse ? null : <BarButton icon="photo" title={t('图片生成')} onClick={onImage} />}
      {input}
    </>
  )
  return (
    <>
      <button onClick={onUse ? pick : () => setMenu(true)} style={{ ...rounded(15, 800), color: 'var(--ink)', height: 40, padding: '0 16px 0 12px', borderRadius: 999, background: 'var(--panel2)', display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        <SFIcon name="plus" size={17} weight="bold" />{t('导入')}
      </button>
      {input}
      {menu ? (
        <ActionSheet title={t('导入剧本')} onClose={() => setMenu(false)} actions={[
          { icon: 'doc', title: t('剧本 JSON'), sub: t('导入后开局'), onClick: pick },
          { icon: 'photo', title: t('图片生成'), sub: t('拍一张剧本图'), onClick: onImage },
          { icon: 'pencil', title: t('剧本工坊'), sub: t('自己做剧本'), onClick: () => { location.href = MAKER } },
          { icon: 'square.and.arrow.up', title: t('上传到剧本库'), sub: t('公开给所有用户'), onClick: onUpload },
        ]} />
      ) : null}
    </>
  )
}

/** 图片生成剧本的面板。生成时关掉、换到别的栏照样在跑，所以放在主网站最外层，打开过就一直挂着 */
export function ImageScript({ open, onOpen, onClose, onLogin }: { open: boolean; onOpen: () => void; onClose: () => void; onLogin: () => void }) {
  const [used, setUsed] = useState(open)
  // 从这里打开的剧本库：看库里现成的那份，或者上传做好的；关掉回到图片生成剧本
  const [library, setLibrary] = useState<{ id: string; upload?: Items } | null>(null)
  useEffect(() => { if (open) setUsed(true) }, [open])
  const toLibrary = (v: { id: string; upload?: Items }) => { onClose(); setLibrary(v) }
  const login = () => { onClose(); setLibrary(null); onLogin() }
  if (!used) return null
  return (
    <Suspense fallback={null}>
      <AIScriptImport
        open={open} onClose={onClose} onEnter={(items) => { void playInGrimoire(items) }} onLibrary={(id) => toLibrary({ id })}
        onUpload={(upload) => { if (useAccount.getState().user) toLibrary({ id: '', upload }); else askLogin(login) }}
      />
      {library ? (
        <LibraryView
          open openId={library.id} upload={library.upload} onClose={() => { setLibrary(null); onOpen() }} onLogin={login}
          onUse={(items) => { void import('../ai/imageImport').then((m) => m.resetImport()); void playInGrimoire(items) }}
        />
      ) : null}
    </Suspense>
  )
}
