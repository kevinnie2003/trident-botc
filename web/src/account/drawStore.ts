// 抽卡的情况（几张券、几片碎片、有了哪些）：“我的”的入口、装扮页、抽卡页、结算页共用一份，抽完、兑换完马上都是新的
import { create } from 'zustand'
import { drawPrizes, exchangePrize, fetchDraw, useAccount } from '../net/account'
import type { DrawState } from './drawPool'

export const useDraw = create<{ uid?: string; state: DrawState | null }>(() => ({ state: null }))
/** 换了账号的话，上一个人的不算 */
export const useDrawState = () => { const uid = useAccount((s) => s.user?.id); return useDraw((s) => (s.uid === uid ? s.state : null)) }
const keep = (state: DrawState) => { useDraw.setState({ uid: useAccount.getState().user?.id, state }); return state }
export const loadDraw = () => fetchDraw().then(keep)
export const draw = (times: 1 | 10) => drawPrizes(times).then((r) => { keep(r.state); return r.got })
export const exchange = (prize: string) => exchangePrize(prize).then(keep)
