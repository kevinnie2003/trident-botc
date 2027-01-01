/**
 * 导出、导入全部存档：换手机、换浏览器、换网址时用（浏览器里的存档是按网址分开存的，换了网址就看不到了）。
 * 导出的文件里有存档、AI 复盘、继续上一局和设置，没有 AI Key。“对局”页的更多、玩家页的说书记录共用
 */
import { useRef, useState } from 'react'
import { downloadBlob } from '../ai/common'
import { makeBackup, restoreBackup } from '../game/backup'
import { backupFileName, parseBackup, type BackupFile } from '../game/backupFile'
import { useSync } from '../game/cloudSync'
import { useAccount } from '../net/account'
import { showAlert } from '../ui/Alert'
import { t } from '../i18n'

export function useBackup() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const exportAll = async () => {
    setBusy(true)
    try {
      const b = await makeBackup()
      downloadBlob(new Blob([JSON.stringify(b)], { type: 'application/json' }), backupFileName())
    } catch (e) {
      showAlert({ title: t('导出失败'), message: (e as Error).message, buttons: [{ label: t('好') }] })
    }
    setBusy(false)
  }

  const importFile = async (file: File) => {
    let b: BackupFile
    try {
      b = parseBackup(await file.text())
    } catch (e) {
      showAlert({ title: t('无法导入'), message: (e as Error).message, buttons: [{ label: t('好') }] })
      return
    }
    showAlert({
      title: t('导入 {n} 局存档？', { n: b.games.length }),
      message: t('已有对局将保留，同局以较新版本为准；设置将替换为文件内容，AI Key 需重新填写。导入后页面自动刷新。'),
      buttons: [
        { label: t('取消'), role: 'cancel' },
        {
          label: t('导入'), action: () => {
            setBusy(true)
            void restoreBackup(b).then((r) => {
              setBusy(false)
              const parts = [t('导入了 {n} 局存档', { n: r.games })]
              if (r.recaps) parts.push(t('{n} 份 AI 复盘', { n: r.recaps }))
              if (r.keptLocal) parts.push(t('{n} 局本地已有较新版本，未覆盖', { n: r.keptLocal }))
              showAlert({
                title: t('导入完成'),
                message: `${parts.join(t('，'))}${t('。')}`,
                buttons: [{ label: t('好'), action: () => location.reload() }],
              })
            }).catch((e: Error) => {
              setBusy(false)
              showAlert({ title: t('导入失败'), message: e.message, buttons: [{ label: t('好') }] })
            })
          },
        },
      ],
    })
  }

  const pick = () => fileRef.current?.click()
  /** 放在页面里，选文件用 */
  const input = (
    <input
      ref={fileRef}
      type="file"
      accept="application/json,.json"
      style={{ display: 'none' }}
      onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) void importFile(f)
      }}
    />
  )
  return { busy, exportAll: () => { void exportAll() }, pick, input }
}

/** 同步到哪了；没登录时说怎么换设备 */
export function useSyncLine(): { text: string; bad: boolean } {
  const user = useAccount((s) => s.user)
  const syncing = useSync((s) => s.syncing)
  const error = useSync((s) => s.error)
  const skipped = useSync((s) => s.skipped)
  if (!user) return { text: t('更换设备或浏览器时可通过导出与导入迁移存档，登录后自动同步。'), bad: false }
  if (syncing) return { text: t('正在同步…'), bad: false }
  if (error) return { text: t('同步失败：{error}', { error: t(error) }), bad: true }
  return skipped ? { text: skipped, bad: true } : { text: t('已登录 {name}，存档自动同步', { name: user.username }), bad: false }
}
