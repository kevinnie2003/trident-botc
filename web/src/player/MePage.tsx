// 玩家页的“我的”：和主网站的“我的”是同一页（home/MeTab.tsx），盖在房间上面，用到时才下载
import { useEffect } from 'react'
import '../home/home.css'
import { InstallTip } from '../home/InstallTip'
import { MeTab, NOTIFY_CHANGED, type MeRoom } from '../home/MeTab'
import { syncPush, usePlayer } from '../net/player'
import { t } from '../i18n'
import { useCompact } from '../ui/compact'
import { STPageHeader } from '../ui/kit'
import { Sheet } from '../ui/Sheet'

export function MePage({ open, onClose, ...room }: { open: boolean; onClose: () => void } & Omit<MeRoom, 'header'>) {
  const compact = useCompact()
  // 在这里开了通知：入座了就把订阅交给房间，页面上红色的提醒也收起来
  useEffect(() => {
    const changed = () => { if (usePlayer.getState().seat >= 0) void syncPush(); window.dispatchEvent(new Event('push-state')) }
    window.addEventListener(NOTIFY_CHANGED, changed)
    return () => window.removeEventListener(NOTIFY_CHANGED, changed)
  }, [])
  return (
    <Sheet open={open} onClose={onClose} width="min(calc(100vw - 48px), 640px)">
      {open ? (
        <>
          <MeTab room={{ ...room, header: <div style={{ padding: compact ? '12px 16px 0' : '24px 28px 0', flexShrink: 0 }}><STPageHeader title={t('我的')} onClose={onClose} /></div> }} />
          <InstallTip auto={false} />
        </>
      ) : null}
    </Sheet>
  )
}
