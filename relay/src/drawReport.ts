// 大家抽卡抽到了什么（用户 2026-12-31 要的）：管理接口和站长后台共用。只读，不补券；一次要问遍所有账号，不要定时刷新
import type { Env } from './index'
import type { DrawReportRow } from '../../web/src/account/drawPool'

export async function drawReport(env: Env): Promise<DrawReportRow[]> {
  const users = await env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global')).userLooks()
  return Promise.all(users.map(async (u) => ({ ...u, ...(await env.USERDATA.get(env.USERDATA.idFromName(u.id)).drawSummary()) })))
}
