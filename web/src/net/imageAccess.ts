/** 取、传聊天图片时用哪个房间、什么口令：说书人端（host.ts）和玩家端（player.ts）连上房间时登记，online/chatImage.ts 用 */
let access: () => { code: string; token: string } = () => ({ code: '', token: '' })
export const setImageAccess = (f: typeof access) => { access = f }
export const imageAccess = () => access()
