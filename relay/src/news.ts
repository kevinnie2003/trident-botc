// 新功能上线时推送一次（用户 2026-12-30 要的）：给开着通知、登录了账号的设备。站长后台没有按钮，部署好以后用管理接口发（POST /admin/news/<编号>），
// 同一条只发得出一次。和年度总结一样由 Accounts 的 alarm 一批批发
import type { PushSub } from '../../web/src/net/protocol'

export const NEWS: Record<string, { zh: string; en: string; url: string }> = {
  looks: { zh: '装扮系统已上线，快来试试吧', en: 'Outfits are here. Come try them on!', url: '/me/?looks=1' }, // i18n-ignore
}

/** 推送的字，按订阅时那台设备的语言 */
export const newsMessage = (sub: Pick<PushSub, 'lang'>, id: string) => {
  const n = NEWS[id], en = sub.lang === 'en'
  return { title: en ? 'Trident' : '三叉戟', body: en ? n.en : n.zh, url: n.url, tag: `news-${id}` } // i18n-ignore
}
