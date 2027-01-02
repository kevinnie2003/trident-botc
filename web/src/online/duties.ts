// 每个角色该做什么的数据（net/duty.ts）：几百 KB，进了夜晚顺序才下载。没下载完、下载失败就照旧按规则猜
import { useEffect } from 'react'
import { create } from 'zustand'
import { setDuties } from '../net/duty'

const useLoaded = create(() => ({ ready: false }))
let loading: Promise<void> | undefined
export const loadDuties = (): Promise<void> => (loading ??= import('../net/duties.json').then((m) => {
  setDuties(m.default)
  useLoaded.setState({ ready: true })
}).catch(() => { loading = undefined }))

/** 下载好了会重画一次 */
export function useDuties(): boolean {
  useEffect(() => { void loadDuties() }, [])
  return useLoaded((s) => s.ready)
}
