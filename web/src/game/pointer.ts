// 计票的指针：从被提名的下一位开始往下过，指着谁时他还能举手、放下，离开才锁定。AI 说书和线上局的普通房间共用
/** 开始前留几秒给大家举手（3 秒来不及），之后每个座位过多久 */
export const VOTE_LEAD = 10_000
export const VOTE_STEP = 2_000
/** 最后一个人锁定以后停多久再公布 */
export const VOTE_TAIL = 1_000
/** 指针离开前最后一刻举的手，路上慢了这么多也算 */
export const VOTE_LATE = 500
/** 计票的顺序，被提名的人最后（to 是 -1：提名的是说书人，从 1 号开始） */
export const voteOrder = (players: number, to: number) => Array.from({ length: players }, (_, i) => ((to < 0 ? 0 : to + 1) + i) % players)
/** 指针过了几个人 */
export const passedBy = (start: number, now: number) => Math.floor((now - start) / VOTE_STEP)
