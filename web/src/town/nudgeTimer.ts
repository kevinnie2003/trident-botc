import { settings } from '../settings/store'
import { nudgeCountdown } from './timer'

/** “+”“−”键、计时器面板一次加减多少秒 */
export const NUDGE = 30

/** 倒计时加减几秒；没在倒计时时按加，就从这几秒开始倒数 */
export function nudgeTimer(by: number) {
  const { countdownSeconds } = settings()
  const next = nudgeCountdown(by, countdownSeconds)
  if (next !== countdownSeconds) settings().set('countdownSeconds', next)
}
