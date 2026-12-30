// AI 停住时写给玩家看的原因
import { t } from '../../i18n'
import type { AistStuck } from '../../net/protocol'

export function stuckText(why: AistStuck): string {
  switch (why) {
    case 'key': return t('AI Key 无效')
    case 'money': return t('AI 账户余额不足')
    case 'bad': return t('AI 设置不正确，请检查模型和接口地址')
    case 'lent': return t('借用已停止')
    case 'limit': return t('今日借用次数已用完')
    case 'many': return t('本局 AI 请求次数已达上限')
    case 'slow': return t('AI 回复超时，请重试或更换更快的模型')
    case 'down': return t('AI 服务连接失败')
  }
}
