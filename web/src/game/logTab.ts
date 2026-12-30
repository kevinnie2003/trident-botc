// 说书人的“记录”打开时在哪一页：关了再打开还在上次那一页（翻昨天的提名往往要看好几次），快捷键 V 直接到提名
import type { LogKind } from './logSeat'

export type LogTab = 'all' | LogKind | 'talk'
let last: LogTab = 'all'
export const lastLogTab = () => last
export const showLogTab = (tab: LogTab) => { last = tab }
