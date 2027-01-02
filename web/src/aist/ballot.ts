// 一起投票决定的（net/ballot.ts）：AI 说书里的回答换成票
import { tally, type BallotVote, type Tally } from '../net/ballot'
import type { Reply } from './types'

export const voteOf = (seat: number, r: Reply | undefined): BallotVote =>
  (!r ? { seat } : r.skipped ? { seat, skipped: true } : { seat, picks: r.seats, roles: r.roles, ...(r.option || r.text ? { note: r.option || r.text } : {}) })
export const ballotOf = (items: readonly { seat: number; reply?: Reply }[]): Tally => tally(items.map((x) => voteOf(x.seat, x.reply)))
