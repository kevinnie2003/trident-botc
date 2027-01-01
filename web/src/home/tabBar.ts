// 手机底栏浮在内容上面：点开一份剧本、一个帖子这些整页的内容时收起来
import { useEffect } from 'react'
import { create } from 'zustand'
import type { Tab } from './SiteTopBar'

export const useCovered = create<Partial<Record<Tab, boolean>>>(() => ({}))

/** 这一栏现在开着整页的内容 */
export function useCoverTabs(tab: Tab, on: boolean) {
  useEffect(() => { useCovered.setState({ [tab]: on }); return () => useCovered.setState({ [tab]: false }) }, [tab, on])
}

/** 一栏最底下留多高：手机上让开浮着的底栏，HomeApp 按屏幕写 --tabpad */
export const TAB_PAD = 'var(--tabpad, 28px)'
