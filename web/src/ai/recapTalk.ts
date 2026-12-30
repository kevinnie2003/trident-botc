// 网页上写 AI 复盘：说书人、玩家代生成、站长补复盘都走这里。放不下时怎么办见 recapWrite.ts
import { aiRequestJSON } from './common'
import { aiSendStreaming, chatMessage } from './client'
import type { AIJobIO } from './jobs'
import type { AIGameContext } from './recapPrompt'
import { writeRecap } from './recapWrite'
import { t } from '../i18n'

export const recapJSON = (system: string, ctx: AIGameContext, io: Pick<AIJobIO, 'progress' | 'signal'>): Promise<Record<string, unknown>> => writeRecap(system, ctx, {
  json: (sys, user, max) => aiRequestJSON(sys, user, t('正在生成复盘…'), io, 'high', max),
  text: (sys, user, max, n, total) => {
    io.progress(t('公聊内容较长，正在分段摘要（{n}/{total}）…', { n, total }))
    return aiSendStreaming({ system: sys, messages: [chatMessage('user', user)], maxTokens: max, effort: 'low', signal: io.signal, onProgress: () => {} })
  },
  stopped: () => !!io.signal?.aborted,
})
