import { t } from '../i18n'
import { showAlert } from '../ui/Alert'

/** 断网时点了没发出去：说一声。选的还留着，连上后再点一次。发出去了返回 true，按钮上写“发送中…” */
export const sent = (ok: boolean) => {
  if (!ok) showAlert({ title: t('连接失败'), message: t('发送失败，请等待重新连接后再试。'), buttons: [{ label: t('好') }] })
  return ok
}
