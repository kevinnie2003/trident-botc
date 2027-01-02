// 社区里点名字加好友、管理员处理帖子和回复（删除、封禁、放出来、置顶）。帖子页和“待处理”共用
import { askFriend, communityPath, moderate, votePost } from '../net/community'
import { alertInputValue, showAlert, type AlertButton } from '../ui/Alert'
import { showToast } from '../ui/Toasts'
import { voted, type CommunityRole, type ModAction, type Vote, type Votes } from '../game/community'
import { t } from '../i18n'

const fail = (title: string) => (e: Error) => showAlert({ title, message: e.message, buttons: [{ label: t('好') }] })
/** 赞、踩：先显示点了的样子，没成再改回来；n 是哪条回复 */
export function castVote(id: string, now: Votes, v: Vote, put: (next: Votes) => void, n?: number) {
  const next = voted(now, v)
  put(next)
  return votePost(id, next.vote ?? 0, n).then(put, (e: Error) => { put(now); fail(t('操作失败'))(e) })
}

export function sharePost(id: string) {
  const url = new URL(communityPath(id), location.href).href
  if (navigator.share) { void navigator.share({ url }).catch(() => { /* 取消了 */ }); return }
  navigator.clipboard.writeText(url).then(() => showToast({ id: 'post-link', group: 'post-link', title: t('链接已复制') })).catch(() => showAlert({ title: t('帖子链接'), message: url, buttons: [{ label: t('好') }] }))
}

const cancel: AlertButton = { label: t('取消'), role: 'cancel' }

/**
 * 点了别人的名字：加为好友（发申请，对方同意才加上）。站长（owner）点普通人的名字还能设为管理员，
 * role 是这个人现在的身份；changed 设好以后（重新读取，名字旁边才有“管理员”）
 */
export function friendSheet(name: string, post: string, n: number | undefined, anchor?: HTMLElement | null, o: { owner?: boolean; role?: CommunityRole; changed?: () => void } = {}) {
  const ask = () => {
    askFriend(post, n).then(({ state }) => showToast({
      id: 'friend-ask', group: 'friend-ask',
      title: state === 'friends' ? t('已是好友') : state === 'added' ? t('已成为好友') : t('已发送好友申请'),
      ...(state === 'sent' ? { message: t('等待 {name} 同意。', { name }) } : {}),
    })).catch(fail(t('发送失败')))
  }
  const promote = () => showAlert({
    title: t('让 {name} 成为社区管理员？', { name }), message: t('管理员可审核、删除、置顶内容并封禁普通用户。可在“社区管理”中撤销。'),
    buttons: [cancel, { label: t('设为管理员'), action: () => { moderate('promote', n === undefined ? post : `${post}#${n}`).then(() => { showToast({ id: 'mod', group: 'mod', title: t('已将 {name} 设为管理员', { name }) }); o.changed?.() }).catch(fail(t('操作失败'))) } }],
  })
  showAlert({
    title: name, message: t('成为好友后，双方可查看对方所在房间和战绩。'), sheet: true, anchor,
    buttons: [{ label: t('加为好友'), action: ask }, ...(o.owner && !o.role ? [{ label: t('设为管理员'), action: promote }] : []), cancel],
  })
}

/** 删除、封禁前问原因：会推送给被删的人，可以不写 */
function withReason(title: string, label: string, action: ModAction, target: string, done: () => void) {
  showAlert({
    title, message: t('原因将推送给发布者，选填。'), input: { placeholder: t('原因'), value: '' },
    buttons: [cancel, { label, role: 'destructive', action: () => { moderate(action, target, alertInputValue().trim()).then(done).catch(fail(t('操作失败'))) } }],
  })
}

/**
 * 管理员点“管理”：target 是帖子编号或“编号#第几条”。hidden 是举报的人多先藏起来了；pinned 只有帖子才有；
 * mine 是自己写的（不能封自己）；done 处理完以后（重新读取，删掉的帖子返回列表）
 */
export function modSheet(o: { target: string; post: boolean; hidden?: boolean; pinned?: boolean; mine?: boolean; role?: CommunityRole; owner?: boolean; anchor?: HTMLElement | null; done: (action: ModAction) => void }) {
  // 站长谁也封不了，管理员只有站长能封（封了也就不是管理员了）
  const canBan = !o.mine && (!o.role || (o.role === 'admin' && o.owner))
  const run = (action: ModAction) => () => { moderate(action, o.target).then(() => o.done(action)).catch(fail(t('操作失败'))) }
  const buttons: AlertButton[] = [
    ...(o.hidden ? [{ label: t('审核通过'), action: run('ok') }] : []),
    ...(o.post ? [{ label: o.pinned ? t('取消置顶') : t('置顶'), action: run(o.pinned ? 'unpin' : 'pin') }] : []),
    { label: o.post ? t('删除这个帖子') : t('删除这条回复'), role: 'destructive', action: () => withReason(o.post ? t('删除这个帖子？') : t('删除这条回复？'), t('删除'), 'remove', o.target, () => o.done('remove')) },
    ...(!canBan ? [] : [{ label: t('删除并封禁发布者'), role: 'destructive' as const, action: () => withReason(o.post ? t('删除此帖子并封禁发布者？') : t('删除此回复并封禁发布者？'), t('封禁'), 'ban', o.target, () => o.done('ban')) }]),
    cancel,
  ]
  showAlert({ title: o.post ? t('管理这个帖子') : t('管理这条回复'), sheet: true, anchor: o.anchor, buttons })
}
