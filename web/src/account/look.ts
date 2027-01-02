// 装扮（QQ 秀）：有哪些东西、怎么解锁、怎么存成一串字。中转也用它核对有没有解锁，不能引用 React 和界面；解锁在 lookUnlock.ts，画在 lookArt.ts。
// 每个列表的顺序就是存下来的编号，只能往后加，不能插队、不能删（测试里锁着）。页面上按“免费、成就、战绩和角色”分组显示，不看这里的顺序。
// 一个人的样子存在账号的头像里（users.avatar），显示头像的地方自动就有；以前的图标头像还能用。
import { t } from '../i18n/core'
import { GIFT_ITEMS } from './giftItems'
import type { TEAMS } from './stats'

/** 怎么解锁：成就（分级的写要到第几级）、当过某个角色、当过某类角色几次、玩过或带过多少；draw 是抽卡抽到的，prize 是抽到的那一份（一件，或者一整套传说） */
export type Unlock =
  | { by: 'badge'; id: string; level: number }
  | { by: 'role'; role: string; n: number }
  | { by: 'team'; team: (typeof TEAMS)[number]; n: number }
  | { by: 'games' | 'scripts' | 'mates'; n: number }
  | { by: 'draw'; prize: string; rarity: 1 | 2 | 3 }
export interface LookItem { id: string; name: () => string; unlock?: Unlock }

const badge = (id: string, level = 1): Unlock => ({ by: 'badge', id, level })
const role = (name: string, n = 1): Unlock => ({ by: 'role', role: name, n })
const team = (name: (typeof TEAMS)[number], n: number): Unlock => ({ by: 'team', team: name, n })
const count = (by: 'games' | 'scripts' | 'mates', n: number): Unlock => ({ by, n })
const it = (id: string, name: () => string, unlock?: Unlock): LookItem => ({ id, name, unlock })
/** 抽卡的：稀有、史诗一件一份，传说一套一份。稀有度一开始就定好，不跟着解锁条件算 */
const draw = (rarity: 1 | 2 | 3, prize: string): Unlock => ({ by: 'draw', prize, rarity })
const none = it('none', () => t('不戴##装扮'))

export const SKINS = ['#f9e0cb', '#f3cba6', '#dfa877', '#bd8156', '#8a5a3c', '#b9c7b4']
export const HAIR_COLORS = ['#2b2127', '#4a2c1e', '#7a4726', '#b06a30', '#d9a94e', '#f0dca4', '#a3342c', '#d9708c', '#6c4a9c', '#35609c', '#3f7d6a', '#d5d6dc']
export const COLORS = ['#3a4668', '#7d1f2b', '#2f5a48', '#5a3f7c', '#8a5a34', '#2b2a33', '#c9853a', '#4d7f9c', '#b7577a', '#8f9a4c', '#d8cdb8', '#6d7480', '#c23b34', '#e3b54a']

const HAIR: LookItem[] = [
  it('none', () => t('光头')), it('short', () => t('短发')), it('side', () => t('偏分')), it('spiky', () => t('刺头')), it('messy', () => t('乱发')),
  it('slick', () => t('背头')), it('bob', () => t('波波头')), it('long', () => t('长直发')), it('wave', () => t('长卷发')), it('pony', () => t('马尾')),
  it('tails', () => t('双马尾')), it('buns', () => t('丸子头')), it('braid', () => t('麻花辫')), it('curly', () => t('卷发')), it('mohawk', () => t('莫西干')),
  it('flame', () => t('火焰发'), badge('streak', 2)), it('snakes', () => t('蛇发'), badge('snakeCharmer')), it('starry', () => t('星空发'), badge('nightOwl')),
  it('ghost', () => t('幽魂长发'), badge('ghostVote')),
  // 抽卡
  it('rainbow', () => t('彩虹长发'), draw(1, 'hair.rainbow')), it('frost', () => t('霜雪卷发'), draw(1, 'hair.frost')),
  // 第二批
  it('center', () => t('中分')), it('buzz', () => t('寸头')), it('hime', () => t('公主切')), it('wolf', () => t('狼尾')), it('mushroom', () => t('蘑菇头')), it('topknot', () => t('束发')), it('sidepony', () => t('侧马尾')),
  it('dreads', () => t('脏辫')), it('afro', () => t('爆炸头')), it('sidebraid', () => t('侧编发')), it('halfup', () => t('半扎长发')), it('flip', () => t('外翘中发')), it('updo', () => t('低盘发')), it('drills', () => t('公主卷')),
  it('cloudpuff', () => t('云朵发'), count('games', 10)), it('vines', () => t('藤蔓发'), team('townsfolk', 5)), it('octopus', () => t('章鱼头'), role('利维坦')), // i18n-ignore
  it('sakuratails', () => t('樱花双马尾'), draw(1, 'hair.sakuratails')), it('seawave', () => t('海浪长发'), draw(1, 'hair.seawave')), it('cottoncandy', () => t('棉花糖丸子头'), draw(1, 'hair.cottoncandy')),
  it('neonstreak', () => t('霓虹挑染'), draw(1, 'hair.neonstreak')), it('goldlocks', () => t('鎏金长发'), draw(1, 'hair.goldlocks')),
  it('soulbraids', () => t('灰蓝低束发'), draw(3, 'set.patcher')),
  // 前 13 套后来各补的一款（用户 2026-12-31 要每套件数一样）
  it('fiendmane', () => t('血焰狂发'), draw(3, 'set.fiend')), it('moonwaves', () => t('月华长卷发'), draw(3, 'set.seer')), it('coppercurls', () => t('鎏铜侧束发'), draw(3, 'set.lord')), it('tidetresses', () => t('碧海长发'), draw(3, 'set.abyss')),
  it('iciclehair', () => t('冰凌长发'), draw(3, 'set.frost')), it('blossomcurls', () => t('花漾卷发'), draw(3, 'set.forest')), it('flameplumes', () => t('烈羽焰发'), draw(3, 'set.phoenix')), it('haloringlets', () => t('圣金卷发'), draw(3, 'set.seraph')),
  it('gravelocks', () => t('幽冥白发'), draw(3, 'set.reaper')), it('neontails', () => t('霓虹双色马尾'), draw(3, 'set.neon')), it('inkjade', () => t('墨玉长发'), draw(3, 'set.immortal')), it('stormmane', () => t('紫电怒发'), draw(3, 'set.thunder')),
  it('sunsetwaves', () => t('落日卷发'), draw(3, 'set.summer')),
  it('voltcrop', () => t('蓝梢银发'), draw(3, 'set.volt')),
]
const FACE: LookItem[] = [
  it('calm', () => t('平静')), it('smile', () => t('微笑')), it('sly', () => t('坏笑')), it('shy', () => t('害羞')), it('shock', () => t('惊讶')),
  it('sleepy', () => t('犯困')), it('angry', () => t('生气')), it('cry', () => t('委屈')), it('wink', () => t('眨眼')), it('glasses', () => t('圆框眼镜')),
  it('evil', () => t('恶魔之眼'), badge('demonWin')), it('monocle', () => t('单片眼镜'), badge('demonHunter', 2)), it('half', () => t('半脸面具'), badge('twoFaced')),
  it('fox', () => t('狐狸面具'), badge('disguise')), it('shades', () => t('墨镜'), badge('peerEvilMvp')), it('bandage', () => t('绷带'), badge('dodgedDemon')),
  it('blood', () => t('血泪'), badge('tearfulCut')), it('plague', () => t('鸟嘴面具'), role('瘟疫医生')), it('clown', () => t('小丑妆'), role('杂耍艺人')), // i18n-ignore
  it('dizzy', () => t('晕头转向'), role('酒鬼')), it('stitch', () => t('缝线嘴'), role('提线木偶')), it('love', () => t('桃心眼'), role('心上人')), // i18n-ignore
  it('patch', () => t('眼罩'), badge('closeCall')), it('fangs', () => t('獠牙'), role('普卡')), // i18n-ignore
  // 抽卡
  it('gems', () => t('星钻妆'), draw(1, 'face.gems')),
  it('sewn', () => t('缝线异瞳'), draw(3, 'set.patcher')), it('blindfold', () => t('蒙眼布'), draw(3, 'set.ronin')),
  it('yawn', () => t('困倦哈欠'), draw(3, 'set.volt')),
]
const WEAR: LookItem[] = [
  it('shirt', () => t('背带衬衫')), it('suit', () => t('礼服')), it('cloak', () => t('斗篷')), it('robe', () => t('长袍')), it('dress', () => t('围裙长裙')),
  it('coat', () => t('风衣')), it('sweater', () => t('毛衣')), it('vest', () => t('马甲')),
  it('armor', () => t('铠甲'), role('士兵')), it('gold', () => t('金色长袍'), badge('games', 4)), it('star', () => t('星星披风'), badge('peerMvp', 2)), // i18n-ignore
  it('story', () => t('说书人长袍'), badge('host', 2)), it('chef', () => t('厨师服'), role('厨师')), it('monk', () => t('僧袍'), role('僧侣')), // i18n-ignore
  it('ninja', () => t('夜行衣'), role('刺客')), it('pirate', () => t('船长外套'), role('水手')), it('royal', () => t('王袍'), badge('king')), // i18n-ignore
  it('prison', () => t('囚服'), badge('firstBlood')), it('sheet', () => t('幽灵床单'), badge('martyr')), it('mummy', () => t('木乃伊'), badge('revive')),
  it('bones', () => t('骷髅装'), badge('evilWin10')), it('detective', () => t('侦探大衣'), badge('insight')), it('redcape', () => t('红披风'), role('红唇女郎')), // i18n-ignore
  it('farmer', () => t('背带裤'), role('农夫')), it('bard', () => t('吟游服'), role('吟游诗人')), it('priest', () => t('祭司袍'), role('女祭司')), // i18n-ignore
  it('maid', () => t('管家服'), role('管家')), it('patchwork', () => t('百衲衣'), badge('scripts', 3)), it('champion', () => t('冠军礼服'), badge('wins', 4)), // i18n-ignore
  // 抽卡
  it('fiendarmor', () => t('血月战甲'), draw(3, 'set.fiend')), it('seerrobe', () => t('星纹长袍'), draw(3, 'set.seer')), it('clockcoat', () => t('钟匠礼服'), draw(3, 'set.lord')),
  it('gildtux', () => t('鎏金燕尾服'), draw(1, 'wear.gildtux')), it('kimono', () => t('樱花和服'), draw(1, 'wear.kimono')), it('moongown', () => t('月光礼裙'), draw(1, 'wear.moongown')),
  it('dragonrobe', () => t('龙纹锦袍'), draw(1, 'wear.dragonrobe')), it('aurora', () => t('流光礼服'), draw(2, 'wear.aurora')),
  // 最难的成就送的，会动
  it('phoenixrobe', () => t('凤羽霓裳'), draw(3, 'set.phoenix')),
  // 抽卡第二批
  it('abyssarmor', () => t('海王战甲'), draw(3, 'set.abyss')), it('frostgown', () => t('霜雪长裙'), draw(3, 'set.frost')), it('petalgown', () => t('花瓣长裙'), draw(3, 'set.forest')),
  it('lavaarmor', () => t('熔岩铠甲'), draw(2, 'wear.lavaarmor')), it('sailor', () => t('水手服'), draw(1, 'wear.sailor')), it('qipao', () => t('青花旗袍'), draw(1, 'wear.qipao')),
  it('general', () => t('将军铠甲'), draw(1, 'wear.general')), it('fairy', () => t('精灵短裙'), draw(1, 'wear.fairy')), it('rocker', () => t('铆钉皮衣'), draw(1, 'wear.rocker')),
  it('starpajama', () => t('星星睡衣'), draw(1, 'wear.starpajama')), it('witchgown', () => t('魔女礼裙'), draw(1, 'wear.witchgown')), it('spacesuit', () => t('宇航服'), draw(1, 'wear.spacesuit')),
  it('seraphrobe', () => t('炽天使圣袍'), draw(3, 'set.seraph')), it('reaperrobe', () => t('死神长袍'), draw(3, 'set.reaper')), it('neonjacket', () => t('霓虹夹克'), draw(3, 'set.neon')),
  it('immortalrobe', () => t('流云仙袍'), draw(3, 'set.immortal')), it('thunderarmor', () => t('雷霆战甲'), draw(3, 'set.thunder')), it('swimsuit', () => t('条纹泳装'), draw(3, 'set.summer')),
  it('quiltcoat', () => t('绗缝黑衣'), draw(3, 'set.patcher')), it('roninrobe', () => t('浪人旧衣'), draw(3, 'set.ronin')),
  it('voltcoat', () => t('电光机能服'), draw(3, 'set.volt')),
]
const HAT: LookItem[] = [
  none, it('top', () => t('礼帽')), it('beret', () => t('贝雷帽')), it('straw', () => t('草帽')), it('beanie', () => t('毛线帽')), it('hood', () => t('兜帽')),
  it('bow', () => t('蝴蝶结')), it('bandana', () => t('头巾')), it('wreath', () => t('花环')), it('deer', () => t('猎鹿帽')),
  it('sprout', () => t('嫩芽'), badge('games', 1)), it('clip', () => t('星星发夹'), badge('wins', 1)), it('nightcap', () => t('睡帽'), count('games', 5)),
  it('laurel', () => t('桂冠'), badge('wins', 3)), it('halo', () => t('光环'), badge('goodWin10')), it('horns', () => t('恶魔角'), badge('evilWin10')),
  it('witch', () => t('巫师帽'), badge('roles20')), it('demoncrown', () => t('魔王冠'), badge('demonWin', 3)), it('firecrown', () => t('火焰冠'), badge('streak', 3)),
  it('cloud', () => t('小雨云'), badge('loseStreak')), it('sun', () => t('小太阳'), badge('comeback')), it('arrow', () => t('穿头箭'), badge('nineLives')),
  it('catears', () => t('猫耳'), badge('invisible')), it('bunny', () => t('兔耳'), badge('sameRole')), it('viking', () => t('牛角盔'), badge('ironWall')),
  it('pumpkin', () => t('南瓜头'), badge('longGame')), it('propeller', () => t('竹蜻蜓'), badge('marathonDay')), it('candles', () => t('蜡烛冠'), badge('hostHours', 1)),
  it('tower', () => t('钟楼帽'), badge('hours', 3)), it('apple', () => t('头顶苹果'), badge('target')), it('grad', () => t('学士帽'), badge('professorRevive')),
  it('starcrown', () => t('众星冠'), badge('hostAllLikes')), it('antlers', () => t('鹿角'), badge('dayStreak')), it('target', () => t('靶子'), badge('spotlight')),
  it('crown', () => t('王冠'), role('国王')), it('jester', () => t('小丑帽'), role('弄臣')), it('helm', () => t('头盔'), role('士兵')), it('chefhat', () => t('厨师帽'), role('厨师')), // i18n-ignore
  it('cowboy', () => t('牛仔帽'), role('枪手')), it('mitre', () => t('主教冠'), role('主教')), it('veil', () => t('头纱'), role('贞洁者')), // i18n-ignore
  it('tricorn', () => t('三角帽'), role('城镇公告员')), it('mayor', () => t('镇长高帽'), role('镇长')), it('nurse', () => t('头巾软帽'), role('洗衣妇')), // i18n-ignore
  it('moon', () => t('月牙'), role('月之子')), it('hatter', () => t('帽匠礼帽'), role('帽匠')), // i18n-ignore
  // 抽卡
  it('fiendcrown', () => t('炎角冠'), draw(3, 'set.fiend')), it('seercrown', () => t('新月冠'), draw(3, 'set.seer')), it('clockcrown', () => t('齿轮王冠'), draw(3, 'set.lord')),
  it('icecrown', () => t('冰晶冠'), draw(1, 'hat.icecrown')), it('goldrose', () => t('金玫瑰冠'), draw(1, 'hat.goldrose')), it('peacock', () => t('孔雀羽帽'), draw(1, 'hat.peacock')),
  it('stormcrown', () => t('雷云冠'), draw(2, 'hat.stormcrown')), it('butterflies', () => t('蝶舞花冠'), draw(2, 'hat.butterflies')),
  // 最难的成就送的，会动
  it('phoenixcrown', () => t('凤冠'), draw(3, 'set.phoenix')), it('brokenhalo', () => t('碎裂神环'), badge('atheist')),
  // 抽卡第二批
  it('abysscrown', () => t('珊瑚王冠'), draw(3, 'set.abyss')), it('frostcrown', () => t('雪花冠'), draw(3, 'set.frost')), it('antlerwreath', () => t('鹿角花冠'), draw(3, 'set.forest')),
  it('planets', () => t('行星冠'), draw(2, 'hat.planets')), it('songbirds', () => t('百鸟枝冠'), draw(2, 'hat.songbirds')), it('tiara', () => t('公主冠'), draw(1, 'hat.tiara')),
  it('spacehelmet', () => t('宇航头盔'), draw(1, 'hat.spacehelmet')), it('partyhat', () => t('派对帽'), draw(1, 'hat.partyhat')), it('foxears', () => t('狐耳'), draw(1, 'hat.foxears')),
  it('kabuto', () => t('武士头盔'), draw(1, 'hat.kabuto')), it('thorns', () => t('荆棘冠'), draw(1, 'hat.thorns')), it('headphones', () => t('耳机'), draw(1, 'hat.headphones')),
  it('seraphcrown', () => t('圣光冠'), draw(3, 'set.seraph')), it('skullcrown', () => t('骷髅冠'), draw(3, 'set.reaper')), it('neonvisor', () => t('霓虹目镜'), draw(3, 'set.neon')),
  it('jadecrown', () => t('白玉冠'), draw(3, 'set.immortal')), it('thunderhelm', () => t('羽翼战盔'), draw(3, 'set.thunder')), it('sunhat', () => t('扶桑花草帽'), draw(3, 'set.summer')),
  it('bamboohat', () => t('竹斗笠'), draw(3, 'set.ronin')),
]
const BACK: LookItem[] = [
  it('none', () => t('不背')), it('scarf', () => t('长围巾')), it('pack', () => t('背包')),
  it('batwings', () => t('蝙蝠翼'), badge('demonWin', 2)), it('angel', () => t('天使翼'), badge('peerGoodMvp')), it('butterfly', () => t('蝴蝶翼'), badge('reborn')),
  it('swords', () => t('背双剑'), badge('demonHunter', 3)), it('strings', () => t('提线'), badge('teamSacrifice')), it('flames', () => t('烈焰'), badge('demonHunter', 4)),
  it('aura', () => t('金色光芒'), badge('peerMvp', 4)), it('cards', () => t('悬浮纸牌'), badge('scripts', 2)), it('chains', () => t('锁链'), badge('fallen')),
  it('feathers', () => t('黑羽翼'), badge('turncoat')), it('quiver', () => t('箭袋'), role('猎手')), it('coffin', () => t('棺材'), role('送葬者')), // i18n-ignore
  it('tentacles', () => t('触手'), role('利维坦')), it('web', () => t('蛛网'), role('寡妇')), // i18n-ignore
  // 抽卡
  it('fiendwings', () => t('血月魔翼'), draw(3, 'set.fiend')), it('astrolabe', () => t('星盘'), draw(3, 'set.seer')), it('greatclock', () => t('大钟盘'), draw(3, 'set.lord')),
  it('starcape', () => t('星河披风'), draw(1, 'back.starcape')), it('velvetbow', () => t('丝绒蝴蝶结'), draw(1, 'back.velvetbow')), it('firewings', () => t('燃焰之翼'), draw(2, 'back.firewings')),
  it('icewings', () => t('冰晶之翼'), draw(2, 'back.icewings')), it('orbitcards', () => t('环绕卡牌'), draw(2, 'back.orbitcards')),
  // 最难的成就送的，会动
  it('phoenixwings', () => t('凤凰金翼'), draw(3, 'set.phoenix')), it('godring', () => t('封神金轮'), badge('mvp', 4)), it('flyingbooks', () => t('飞舞群书'), badge('scripts', 4)),
  // 抽卡第二批
  it('abysstentacles', () => t('深渊触手'), draw(3, 'set.abyss')), it('frosthalo', () => t('雪花光轮'), draw(3, 'set.frost')), it('fairywings', () => t('精灵之翼'), draw(3, 'set.forest')),
  it('ravens', () => t('群鸦环绕'), draw(2, 'back.ravens')), it('spirits', () => t('幽魂环绕'), draw(2, 'back.spirits')), it('balloons', () => t('气球束'), draw(2, 'back.balloons')),
  it('silkribbon', () => t('流光飘带'), draw(2, 'back.silkribbon')), it('greatsword', () => t('巨剑'), draw(1, 'back.greatsword')), it('foxtail', () => t('狐尾'), draw(1, 'back.foxtail')),
  it('jetpack', () => t('喷气背包'), draw(1, 'back.jetpack')), it('rosewreath', () => t('玫瑰花环'), draw(1, 'back.rosewreath')),
  it('seraphwings', () => t('六翼'), draw(3, 'set.seraph')), it('bonewings', () => t('骸骨之翼'), draw(3, 'set.reaper')), it('holowings', () => t('全息光翼'), draw(3, 'set.neon')),
  it('swordarray', () => t('御剑阵'), draw(3, 'set.immortal')), it('thunderdrums', () => t('雷鼓'), draw(3, 'set.thunder')), it('surfwave', () => t('冲浪板'), draw(3, 'set.summer')),
  it('lostsouls', () => t('游魂'), draw(3, 'set.patcher')), it('strawcape', () => t('蓑衣红巾'), draw(3, 'set.ronin')),
  it('mechwing', () => t('机械雷翼'), draw(3, 'set.volt')),
]
const HAND: LookItem[] = [
  it('none', () => t('空手')), it('lantern', () => t('提灯')), it('umbrella', () => t('雨伞')), it('book', () => t('旧书')), it('candle', () => t('烛台')),
  it('cup', () => t('茶杯')), it('rose', () => t('玫瑰')), it('key', () => t('钥匙')), it('cane', () => t('手杖')),
  it('grimoire', () => t('魔典##装扮'), badge('host', 1)), it('hourglass', () => t('沙漏'), badge('hours', 2)), it('trophy', () => t('奖杯'), badge('peerMvp', 1)),
  it('orb', () => t('水晶球'), badge('ftFirstDemon')), it('crossbow', () => t('十字弩'), badge('slayerShot')), it('sword', () => t('长剑'), badge('vanguard')),
  it('scythe', () => t('镰刀'), badge('deadRevenge')), it('vote', () => t('举手牌'), badge('handRaiser')), it('horn', () => t('喇叭'), badge('nominator')),
  it('melon', () => t('西瓜'), badge('bystander')), it('flag', () => t('白旗'), badge('abstainer')), it('heart', () => t('碎心'), badge('betrayal')),
  it('ace', () => t('王牌'), badge('oneShot')), it('mic', () => t('话筒'), badge('peerVotes', 2)), it('quill', () => t('羽毛笔'), badge('hostScripts')),
  it('scroll', () => t('卷轴'), badge('scripts', 1)), it('torch', () => t('火把'), badge('blitz')), it('mask', () => t('假面'), badge('shapeshifter')),
  it('scales', () => t('天平'), badge('hostBalance')), it('bell', () => t('手摇铃'), badge('hours', 1)), it('kite', () => t('风筝'), badge('soloNom')),
  it('trident', () => t('三叉戟'), team('demon', 3)), it('poison', () => t('毒药瓶'), team('minion', 3)), it('shield', () => t('盾牌'), team('townsfolk', 10)),
  it('shovel', () => t('铲子'), role('送葬者')), it('dagger', () => t('匕首'), role('刺客')), it('axe', () => t('斧头'), role('屠夫')), it('broom', () => t('扫帚'), role('女巫')), // i18n-ignore
  it('lute', () => t('鲁特琴'), role('吟游诗人')), it('wand', () => t('魔术棒'), role('魔术师')), it('mug', () => t('啤酒杯'), role('酒鬼')), it('teapot', () => t('茶壶'), role('茶艺师')), // i18n-ignore
  it('gun', () => t('左轮'), role('枪手')), it('dice', () => t('骰子'), role('赌徒')), it('magnifier', () => t('放大镜'), role('调查员')), it('gavel', () => t('法槌'), role('法官')), // i18n-ignore
  it('balloon', () => t('气球'), role('气球驾驶员')), it('rod', () => t('鱼竿'), role('渔夫')), it('basket', () => t('洗衣篮'), role('洗衣妇')), it('fork', () => t('草叉'), role('农夫')), // i18n-ignore
  it('bomb', () => t('炸弹'), role('炸弹人')), it('puppet', () => t('木偶'), role('提线木偶')), it('snakestaff', () => t('蛇杖'), role('舞蛇人')), it('bouquet', () => t('花束'), role('卖花女孩')), // i18n-ignore
  // 抽卡
  it('fiendscythe', () => t('炎月镰'), draw(3, 'set.fiend')), it('galaxyorb', () => t('银河水晶球'), draw(3, 'set.seer')), it('timekey', () => t('时之钥'), draw(3, 'set.lord')),
  it('icesword', () => t('冰霜剑'), draw(1, 'hand.icesword')), it('starwand', () => t('星星杖'), draw(1, 'hand.starwand')), it('lotuslamp', () => t('莲花灯'), draw(1, 'hand.lotuslamp')),
  it('goldfan', () => t('金羽扇'), draw(1, 'hand.goldfan')), it('soullamp', () => t('魂火灯'), draw(2, 'hand.soullamp')), it('thunderstaff', () => t('雷霆法杖'), draw(2, 'hand.thunderstaff')),
  // 最难的成就送的，会动
  it('phoenixstaff', () => t('涅槃权杖'), draw(3, 'set.phoenix')), it('goldbell', () => t('金钟'), badge('hostLikes', 4)), it('nightlantern', () => t('永夜灯'), badge('hostHours', 4)),
  it('chess', () => t('悬浮棋子'), badge('mastermind')),
  // 抽卡第二批
  it('abysstrident', () => t('深海三叉戟'), draw(3, 'set.abyss')), it('frostscepter', () => t('霜雪权杖'), draw(3, 'set.frost')), it('vinestaff', () => t('藤蔓法杖'), draw(3, 'set.forest')),
  it('fireball', () => t('掌中火球'), draw(2, 'hand.fireball')), it('harp', () => t('竖琴'), draw(2, 'hand.harp')), it('bubblewand', () => t('泡泡棒'), draw(2, 'hand.bubblewand')),
  it('roses', () => t('玫瑰花束'), draw(1, 'hand.roses')), it('katana', () => t('武士刀'), draw(1, 'hand.katana')), it('guitar', () => t('电吉他'), draw(1, 'hand.guitar')),
  it('lollipop', () => t('棒棒糖'), draw(1, 'hand.lollipop')), it('potion', () => t('魔药'), draw(1, 'hand.potion')), it('holyshield', () => t('圣盾'), draw(1, 'hand.holyshield')),
  it('icecream', () => t('冰淇淋'), draw(1, 'hand.icecream')), it('oilparasol', () => t('油纸伞'), draw(1, 'hand.oilparasol')),
  it('holyspear', () => t('圣光长枪'), draw(3, 'set.seraph')), it('bonestaff', () => t('冥火骨杖'), draw(3, 'set.reaper')), it('lightblade', () => t('光刃'), draw(3, 'set.neon')),
  it('immortalsword', () => t('青锋剑'), draw(3, 'set.immortal')), it('thunderhammer', () => t('雷霆战锤'), draw(3, 'set.thunder')), it('watergun', () => t('水枪'), draw(3, 'set.summer')),
  it('soulneedle', () => t('缝魂针'), draw(3, 'set.patcher')), it('blindblade', () => t('盲杖刀'), draw(3, 'set.ronin')),
  it('voltkeys', () => t('闪电钥匙'), draw(3, 'set.volt')),
]
const PET: LookItem[] = [
  it('none', () => t('不带')), it('cat', () => t('黑猫')), it('dog', () => t('小狗')), it('frog', () => t('青蛙')),
  it('raven', () => t('乌鸦'), badge('ravenkeeper')), it('dragon', () => t('小龙'), badge('games', 3)), it('owl', () => t('猫头鹰'), badge('host', 3)),
  it('ghost', () => t('小幽灵'), badge('survivor')), it('phoenix', () => t('凤凰'), badge('streak', 4)), it('turtle', () => t('乌龟'), badge('epic')),
  it('fox', () => t('狐狸'), badge('peerBothSides')), it('chick', () => t('小鸡'), badge('earlyBird')), it('slime', () => t('史莱姆'), badge('goldenCicada')),
  it('imp', () => t('小魔怪'), role('小恶魔')), it('snake', () => t('小蛇'), role('舞蛇人')), it('spider', () => t('蜘蛛'), role('寡妇')), it('wolf', () => t('小狼'), role('半兽人')), // i18n-ignore
  it('rabbit', () => t('兔子'), role('魔术师')), it('bat', () => t('蝙蝠'), count('mates', 5)), it('mouse', () => t('老鼠'), role('投毒者')), // i18n-ignore
  // 抽卡
  it('luckycat', () => t('招财猫'), draw(1, 'pet.luckycat')), it('crystaljelly', () => t('水晶水母'), draw(1, 'pet.crystaljelly')), it('stardragon', () => t('星辉幼龙'), draw(2, 'pet.stardragon')),
  // 最难的成就送的，会动
  it('alleye', () => t('全知之眼'), badge('f4Plays', 4)), it('dove', () => t('戏法白鸽'), badge('alsaahir')),
  // 抽卡第二批
  it('ninetails', () => t('九尾灵狐'), draw(2, 'pet.ninetails')), it('skywhale', () => t('空中小鲸'), draw(2, 'pet.skywhale')), it('panda', () => t('熊猫'), draw(1, 'pet.panda')),
  it('penguin', () => t('企鹅'), draw(1, 'pet.penguin')), it('unicorn', () => t('独角兽'), draw(1, 'pet.unicorn')), it('robot', () => t('机器人'), draw(1, 'pet.robot')),
  // 按大家的昵称做的（用户 2026-12-30 要的）
  it('cabbage', () => t('卷心菜'), draw(2, 'pet.cabbage')), it('tendinos', () => t('十只恐龙'), draw(2, 'pet.tendinos')), it('cory', () => t('鼠鱼'), draw(2, 'pet.cory')),
  it('duckling', () => t('小鸭鸭'), draw(1, 'pet.duckling')), it('tangyuan', () => t('汤圆'), draw(1, 'pet.tangyuan')), it('noodles', () => t('冷面'), draw(1, 'pet.noodles')), it('leafling', () => t('小叶子'), draw(1, 'pet.leafling')),
  it('blossom', () => t('小花朵'), draw(1, 'pet.blossom')), it('scholarbin', () => t('学术垃圾桶'), draw(1, 'pet.scholarbin')), it('pony', () => t('小骏马'), draw(1, 'pet.pony')), it('sheep', () => t('小绵羊'), draw(1, 'pet.sheep')),
  it('lemonade', () => t('柠檬汽水'), draw(1, 'pet.lemonade')), it('hedgehog', () => t('秋叶刺猬'), draw(1, 'pet.hedgehog')), it('pearl', () => t('珠珠'), draw(1, 'pet.pearl')), it('snail', () => t('旅行蜗牛'), draw(1, 'pet.snail')),
  it('gostones', () => t('围棋子'), draw(1, 'pet.gostones')), it('bao', () => t('小笼包'), draw(1, 'pet.bao')), it('swissroll', () => t('瑞士卷'), draw(1, 'pet.swissroll')), it('toycar', () => t('玩具车'), draw(1, 'pet.toycar')),
  it('peach', () => t('水蜜桃'), draw(1, 'pet.peach')), it('trex', () => t('霸王龙'), draw(2, 'pet.trex')),
  // 六个水果，免费的（用户 2026-12-30 定的）
  it('orangeblade', () => t('香橙剑客')), it('pineblade', () => t('菠萝剑客')), it('appleblade', () => t('苹果剑客')),
  it('berryfist', () => t('草莓拳师')), it('peachfist', () => t('蜜桃拳师')), it('grapefist', () => t('葡萄拳师')),
  it('curlycat', () => t('卷毛猫'), draw(2, 'pet.curlycat')),
]
const BG: LookItem[] = [
  it('night', () => t('夜空')), it('dusk', () => t('黄昏')), it('fog', () => t('晨雾')), it('violet', () => t('紫夜')), it('snow', () => t('雪夜')), it('plain', () => t('素色')),
  it('blood', () => t('血月'), team('demon', 1)), it('study', () => t('书房'), count('scripts', 5)), it('hell', () => t('炼狱'), badge('demonWin', 4)),
  it('aurora', () => t('极光'), badge('hours', 4)), it('sunrise', () => t('日出'), badge('longGame')), it('fireworks', () => t('烟花'), badge('streak', 1)),
  it('stage', () => t('舞台'), badge('peerMvp', 3)), it('throne', () => t('王座'), badge('wins', 4)), it('grave', () => t('墓园'), role('送葬者')), // i18n-ignore
  it('sea', () => t('海上'), role('水手')), it('tavern', () => t('酒馆'), role('旅店老板')), it('chapel', () => t('彩窗教堂'), role('僧侣')), // i18n-ignore
  it('clock', () => t('钟面'), badge('hostHours', 2)), it('forest', () => t('森林'), team('outsider', 5)),
  // 抽卡
  it('bloodmoon', () => t('血月之夜'), draw(3, 'set.fiend')), it('galaxy', () => t('银河'), draw(3, 'set.seer')), it('clockwork', () => t('钟楼机芯'), draw(3, 'set.lord')),
  it('goldnight', () => t('鎏金之夜'), draw(1, 'bg.goldnight')), it('crystalcave', () => t('水晶洞'), draw(1, 'bg.crystalcave')), it('sakura', () => t('落樱'), draw(2, 'bg.sakura')),
  it('skylanterns', () => t('天灯夜'), draw(2, 'bg.skylanterns')), it('deepsea', () => t('深海'), draw(2, 'bg.deepsea')),
  // 最难的成就送的，会动
  it('phoenixsky', () => t('朝阳云海'), draw(3, 'set.phoenix')), it('idolstage', () => t('万众瞩目'), badge('peerVotes', 4)),
  // 抽卡第二批
  it('abyss', () => t('深海宫殿'), draw(3, 'set.abyss')), it('icepalace', () => t('极夜冰宫'), draw(3, 'set.frost')), it('fairywood', () => t('精灵之森'), draw(3, 'set.forest')),
  it('storm', () => t('雷雨夜'), draw(2, 'bg.storm')), it('funfair', () => t('夜间游乐园'), draw(2, 'bg.funfair')), it('meteors', () => t('流星雨'), draw(2, 'bg.meteors')),
  it('fireflies', () => t('萤火草原'), draw(2, 'bg.fireflies')), it('lavender', () => t('薰衣草田'), draw(1, 'bg.lavender')), it('beach', () => t('海滩落日'), draw(1, 'bg.beach')),
  it('arcanelibrary', () => t('魔法书房'), draw(1, 'bg.arcanelibrary')), it('candyland', () => t('糖果屋'), draw(1, 'bg.candyland')), it('snowcabin', () => t('雪夜木屋'), draw(1, 'bg.snowcabin')),
  it('heaven', () => t('天国之门'), draw(3, 'set.seraph')), it('styx', () => t('冥河'), draw(3, 'set.reaper')), it('neoncity', () => t('霓虹都市'), draw(3, 'set.neon')),
  it('cloudpeaks', () => t('云海仙山'), draw(3, 'set.immortal')), it('thundertemple', () => t('雷霆神殿'), draw(3, 'set.thunder')), it('lagoon', () => t('碧海沙滩'), draw(3, 'set.summer')),
  it('seamnight', () => t('缝合之夜'), draw(3, 'set.patcher')), it('reedmoon', () => t('芦花月夜'), draw(3, 'set.ronin')),
  it('stormgua', () => t('雷光八卦'), draw(3, 'set.volt')),
]

/** 传说套装的名字，键是抽到的那一份的编号 */
export const FX_SET_NAMES: Record<string, () => string> = { 'set.fiend': () => t('血月恶魔'), 'set.seer': () => t('星空占卜师'), 'set.lord': () => t('钟楼之主##装扮'), 'set.abyss': () => t('深海君王'), 'set.frost': () => t('冰雪女王'), 'set.forest': () => t('森林女神'),
  'set.phoenix': () => t('浴火凤凰'), 'set.seraph': () => t('炽天使'), 'set.reaper': () => t('幽冥死神'), 'set.neon': () => t('霓虹骇客'), 'set.immortal': () => t('云海剑仙'), 'set.thunder': () => t('雷霆战神'), 'set.summer': () => t('夏日泳装'), 'set.patcher': () => t('缝魂人'), 'set.ronin': () => t('过客##装扮'), 'set.volt': () => t('苍雷行者') }

/** 照着哪位玩家做的（用户 2026-12-31 要写上），键是抽到的那一份的编号，值是昵称 */
export const INSPIRED: Record<string, string> = {
  'set.patcher': '命运', 'set.ronin': '过客', 'set.volt': 'Rakan', 'pet.curlycat': 'Rakan', // i18n-ignore 昵称，下同
  'pet.cabbage': '卷心菜', 'pet.tendinos': '十只恐龙', 'pet.cory': '鼠鱼', 'pet.duckling': '小鸭鸭', 'pet.tangyuan': '汤圆', 'pet.noodles': '冷面', // i18n-ignore
  'pet.leafling': '叶叶叶', 'pet.blossom': '朵儿', 'pet.scholarbin': '学术垃圾', 'pet.pony': '骏_', 'pet.sheep': '羊...', 'pet.lemonade': 'lemonade', // i18n-ignore
  'pet.hedgehog': '白秋', 'pet.pearl': '珠珠', 'pet.snail': '过客', 'pet.gostones': 'WeiqiZhou', 'pet.bao': '吃了吗', 'pet.swissroll': '卷', 'pet.toycar': '玩具车', 'pet.peach': 'MoMo', // i18n-ignore
}

/** 要挑的部位和里面的东西 */
export const LOOK_ITEMS = { hair: HAIR, face: FACE, wear: WEAR, hat: HAT, back: BACK, hand: HAND, pet: PET, bg: BG }
export type LookSlot = keyof typeof LOOK_ITEMS
export const LOOK_SLOTS = Object.keys(LOOK_ITEMS) as LookSlot[]
/** 头像框：有哪套传说就能戴哪个，穿什么都行（用户 2026-12-31 定的）。跟着套装送，后面几个是高难成就送的，都不算进解锁了几件，所以不在 LOOK_ITEMS 里。顺序也是存下来的编号，只能往后加 */
export const FRAME_ITEMS: LookItem[] = [none, ...['fiend', 'seer', 'lord', 'abyss', 'frost', 'forest', 'phoenix', 'seraph', 'reaper', 'neon', 'immortal', 'thunder', 'summer', 'patcher', 'ronin'].map((id) => it(id, FX_SET_NAMES[`set.${id}`], draw(3, `set.${id}`))),
  // 分级成就到最高一级送的，名字就是那个成就的
  it('legend', () => t('小镇传说'), badge('games', 4)), it('victor', () => t('战无不胜'), badge('wins', 4)), it('tenstreak', () => t('十连胜'), badge('streak', 4)), it('scholar', () => t('博览群书'), badge('scripts', 4)),
  it('archfiend', () => t('万魔之主'), badge('demonWin', 4)), it('slayer', () => t('屠魔英雄'), badge('demonHunter', 4)), it('renown', () => t('名留魔典'), badge('peerMvp', 4)), it('raconteur', () => t('传奇说书人'), badge('host', 4)),
  it('volt', FX_SET_NAMES['set.volt'], draw(3, 'set.volt')),
]
// 动作、死亡特效、登场特效（道具在 giftItems.ts）：用户 2026-12-31 定的：前面的大多免费，后来加的都要抽（免费的够多了）。顺序是存下来的编号，只能往后加。动作怎么动在 lookMoves.ts，特效画在 lookEffects.tsx
export const MOVE_ITEMS: LookItem[] = [
  it('none', () => t('站着##动作')), it('wave', () => t('挥手')), it('bow', () => t('鞠躬')), it('jump', () => t('蹦跳')), it('cheer', () => t('欢呼')), it('cry', () => t('大哭')), it('rage', () => t('气炸'), team('demon', 1)),
  it('doze', () => t('打瞌睡')), it('dance', () => t('跳舞')), it('spin', () => t('转圈'), count('games', 5)), it('heart', () => t('比心')), it('swing', () => t('挥舞'), team('minion', 1)), it('float', () => t('悬浮'), draw(2, 'move.float')), it('dead', () => t('装死'), role('僵怖')), // i18n-ignore
  it('flip', () => t('空翻'), draw(1, 'move.flip')), it('kiss', () => t('飞吻'), draw(1, 'move.kiss')), it('aura', () => t('气场全开'), draw(2, 'move.aura')), it('clones', () => t('分身术'), draw(2, 'move.clones')),
  it('laugh', () => t('捧腹大笑'), draw(1, 'move.laugh')),
]
export const DEATH_ITEMS: LookItem[] = [
  it('none', () => t('普通幽灵')), it('bats', () => t('蝙蝠##特效')), it('pumpkin', () => t('南瓜灯')), it('petals', () => t('落花')), it('ice', () => t('冰封'), count('games', 10)), it('angel', () => t('升天'), role('圣徒')), it('stars', () => t('星尘'), draw(2, 'death.stars')), // i18n-ignore
  it('ash', () => t('化为灰烬'), draw(1, 'death.ash')), it('portrait', () => t('挂上遗像'), draw(1, 'death.portrait')), it('reaper', () => t('死神收割'), draw(2, 'death.reaper')), it('blackhole', () => t('黑洞吞噬'), draw(2, 'death.blackhole')),
]
export const ENTER_ITEMS: LookItem[] = [
  it('none', () => t('直接登场')), it('drop', () => t('从天而降')), it('smoke', () => t('烟雾弹')), it('portal', () => t('传送门'), count('scripts', 3)), it('swarm', () => t('蝙蝠聚拢'), role('小恶魔')), it('bolt', () => t('雷霆降临'), draw(2, 'enter.bolt')), // i18n-ignore
  it('coffin', () => t('棺中苏醒'), draw(1, 'enter.coffin')), it('blossom', () => t('花瓣旋风'), draw(1, 'enter.blossom')), it('meteor', () => t('陨石坠落'), draw(2, 'enter.meteor')), it('rebirth', () => t('凤凰降临'), draw(2, 'enter.rebirth')),
]
/** 提名别人、被人提名时的特效，各选各的（用户 2027-01-02 要做进装扮里）。画在 NominateFx.tsx。以免费和成就为主，成就挑达成的人多的，抽卡的稀有、史诗各一款（也是用户定的） */
export const ACCUSE_ITEMS: LookItem[] = [
  it('none', () => t('直接提名')), it('beam', () => t('一道光束')), it('arrow', () => t('离弦之箭')), it('writ', () => t('一纸诉状')),
  it('gavel', () => t('法槌定音'), badge('calledDemon')), it('crows', () => t('群鸦蔽日'), badge('faceOff')), it('dragon', () => t('烈焰火龙'), draw(2, 'accuse.dragon')), it('cards', () => t('漫天飞牌'), draw(1, 'accuse.cards')),
]
export const ACCUSED_ITEMS: LookItem[] = [
  it('none', () => t('吓一跳')), it('spot', () => t('聚光灯')), it('rain', () => t('乌云压顶')), it('cage', () => t('铁笼落下')), it('shield', () => t('圣光护盾'), badge('blockSaved')),
  it('hands', () => t('鬼手缠身'), badge('selfVote')), it('eye', () => t('深渊凝视'), badge('oneShort')), it('throne', () => t('王座降临'), draw(2, 'accused.throne')), it('web', () => t('蛛网缠身'), draw(1, 'accused.web')),
]
/** 投票举手时手里举着的。画在 RaiseFx.tsx。和提名特效一样以免费和容易的成就为主，抽卡的稀有、史诗各一款 */
export const RAISE_ITEMS: LookItem[] = [
  it('none', () => t('空手举起')), it('glow', () => t('掌心之光')), it('flag', () => t('摇旗呐喊')), it('balloon', () => t('一把气球')),
  it('torch', () => t('正义火炬'), badge('demonHunter')), it('wisp', () => t('幽冥鬼火'), badge('ghostVote')), it('sword', () => t('圣剑出鞘'), draw(2, 'raise.sword')), it('sparkler', () => t('手持烟花'), draw(1, 'raise.sparkler')),
]
/** 夜里睡的床，画在 Bed.tsx。怎么解锁和举手一样的分法 */
export const SLEEP_ITEMS: LookItem[] = [
  it('none', () => t('木板床')), it('cloud', () => t('云朵床')), it('tent', () => t('露营睡袋')), it('nest', () => t('树梢鸟巢')),
  it('moon', () => t('月亮船'), badge('longGame')), it('coffin', () => t('血族棺床'), badge('minionWin')), it('dragon', () => t('巨龙宝窟'), draw(2, 'sleep.dragon')), it('tub', () => t('泡泡浴缸'), draw(1, 'sleep.tub')),
]
/** 圆桌上名字的底板，画在 Plate.tsx。下面三样也照举手的分法：免费的、容易的成就为主，抽卡稀有、史诗各一款 */
export const PLATE_ITEMS: LookItem[] = [
  it('none', () => t('素色名牌')), it('wood', () => t('木头招牌')), it('ribbon', () => t('红色丝带')), it('leaf', () => t('藤蔓绿叶')),
  it('gold', () => t('鎏金铭牌'), badge('finalThree')), it('bat', () => t('蝙蝠之夜'), badge('tearfulCut')), it('crown', () => t('皇家冠冕'), draw(2, 'plate.crown')), it('paw', () => t('粉红猫爪'), draw(1, 'plate.paw')),
]
/** 聊天气泡，样子在 online/chatSkin.css；顺序和 online/chatSkin.ts 的 SKINS 一样 */
export const BUBBLE_ITEMS: LookItem[] = [
  it('none', () => t('黑白气泡')), it('paper', () => t('羊皮古卷')), it('note', () => t('便利贴')), it('cloud', () => t('云朵气泡')),
  it('pixel', () => t('像素对话框'), badge('mvp')), it('wax', () => t('火漆战书'), badge('rivals')), it('starry', () => t('星河夜语'), draw(2, 'bubble.starry')), it('candy', () => t('糖果包装'), draw(1, 'bubble.candy')),
]
/** 拿到 MVP 时的舞台，画在 MvpArt.tsx */
export const MVP_ITEMS: LookItem[] = [
  it('none', () => t('剧院舞台')), it('carpet', () => t('红毯之夜')), it('firework', () => t('烟花庆典')), it('petals', () => t('樱花小径')),
  it('throne', () => t('荣耀王座'), badge('peerMvp')), it('laurel', () => t('月桂圣殿'), badge('doubleMvp')), it('galaxy', () => t('银河加冕'), draw(2, 'mvp.galaxy')), it('disco', () => t('迪斯科舞池'), draw(1, 'mvp.disco')),
]
/** 不算穿在身上的几样：头像框、动作和各种特效 */
export const EXTRA_PARTS = ['frame', 'move', 'death', 'enter', 'accuse', 'accused', 'raise', 'sleep', 'plate', 'bubble', 'mvp'] as const
/** 装扮页上能挑的：各个部位，加上不算穿在身上的 */
export type LookPart = LookSlot | (typeof EXTRA_PARTS)[number]
/** 能解锁的，再加上道具 */
export type AnyPart = LookPart | 'gift'
const EXTRAS = { frame: FRAME_ITEMS, move: MOVE_ITEMS, death: DEATH_ITEMS, enter: ENTER_ITEMS, accuse: ACCUSE_ITEMS, accused: ACCUSED_ITEMS, raise: RAISE_ITEMS, sleep: SLEEP_ITEMS, plate: PLATE_ITEMS, bubble: BUBBLE_ITEMS, mvp: MVP_ITEMS, gift: GIFT_ITEMS as LookItem[] }
export const ALL_PARTS: AnyPart[] = [...LOOK_SLOTS, ...EXTRA_PARTS, 'gift']
export const partItems = (p: AnyPart): LookItem[] => (p in EXTRAS ? EXTRAS[p as keyof typeof EXTRAS] : LOOK_ITEMS[p as LookSlot])

/** 一个人的样子。style：q 是 Q 版，p 是像素；颜色是上面三个颜色表里的第几个 */
/** 头像取哪一块：左上角和边长，按全身图的格子算（宽 0 到 200，高 -26 到 260） */
export interface Crop { x: number; y: number; s: number }
export interface Look extends Record<LookPart, string> { style: 'q' | 'p'; skin: number; hairColor: number; wearColor: number; hatColor: number; /** 自己选的头像范围，没选过就照着头 */ crop?: Crop }
export const DEFAULT_LOOK: Look = { style: 'q', skin: 0, hair: 'short', hairColor: 1, face: 'calm', wear: 'shirt', wearColor: 0, hat: 'none', hatColor: 1, back: 'none', hand: 'lantern', pet: 'none', bg: 'night', frame: 'none', move: 'none', death: 'none', enter: 'none', accuse: 'none', accused: 'none', raise: 'none', sleep: 'none', plate: 'none', bubble: 'none', mvp: 'none' }

// 存的顺序，只能往后加
const ORDER: (LookSlot | 'skin' | 'hairColor' | 'wearColor' | 'hatColor')[] = ['skin', 'hair', 'hairColor', 'face', 'wear', 'wearColor', 'hat', 'hatColor', 'back', 'hand', 'pet', 'bg']
const PALETTES = { skin: SKINS, hairColor: HAIR_COLORS, wearColor: COLORS, hatColor: COLORS }
/** 颜色画死的衣服、帽子（lookTint.ts）换过颜色的，存的是第几个颜色加这个数；没加的是原色。以前存的都没加，样子不变 */
export const TINT = 500
export const tinted = (n: number) => n >= TINT
const isColor = (k: string): k is keyof typeof PALETTES => k in PALETTES

export const MIN_CROP = 60, MAX_CROP = 286
const TOP = -26
/** 不出全身图；比图还宽时左右居中，两边由背景铺满 */
export function clampCrop({ x, y, s }: Crop): Crop {
  const size = Math.round(Math.min(MAX_CROP, Math.max(MIN_CROP, s))), room = 200 - size
  return { x: room <= 0 ? room / 2 : Math.round(Math.min(room, Math.max(0, x))), y: Math.round(Math.min(TOP + MAX_CROP - size, Math.max(TOP, y))), s: size }
}
const LOOK_RE = /^look-([qp])((?:[0-9a-z]{2})+)$/

export const isLook = (avatar?: string | null): boolean => !!avatar && LOOK_RE.test(avatar)
const two = (n: number) => n.toString(36).padStart(2, '0')
/** 又有帽子又有发型的，发型是后来补的，不算进“穿齐”：以前穿着五件的，存的字里没写头像框，算进来框就掉了 */
const lateHair = (prize: string) => LOOK_ITEMS.hat.some((x) => x.unlock?.by === 'draw' && x.unlock.prize === prize)
const SETS = FRAME_ITEMS.filter((f) => f.unlock?.by === 'draw').map((f) => ({ id: f.id, wear: LOOK_SLOTS.filter((s) => s !== 'hair' || !lateHair(`set.${f.id}`)).flatMap((s) => LOOK_ITEMS[s].filter((x) => x.unlock?.by === 'draw' && x.unlock.prize === `set.${f.id}`).map((x) => [s, x.id] as const)) }))
/** 没单独选过头像框的：穿齐一套就是那一套的，不然没有（以前只有这一种，存的字里没写） */
export const setFrame = (l: Record<LookSlot, string>): string => SETS.find((x) => x.wear.every(([s, id]) => l[s] === id))?.id ?? 'none'
const TAIL = ['move', 'death', 'enter', 'accuse', 'accused', 'raise', 'sleep', 'plate', 'bubble', 'mvp'] as const
/** 分三次加的，写到第几样为止。后来加的没选就不写，存的字和以前一样 */
const TAIL_ENDS = [3, 5, 10]
const NO_CROP = 'zzzzzz'
const indexIn = (list: LookItem[], id: string) => two(Math.max(0, list.findIndex((x) => x.id === id)))
/** 头像范围后面那一截。几样特效都没选：头像范围选过才有（六位），头像框和 setFrame 不一样才有（两位）；选了就都写上：头像范围（没选过写 NO_CROP）、头像框、各样特效。以后加部位接在最后 */
const tail = (l: Look): string => {
  const crop = l.crop ? [Math.max(0, l.crop.x), l.crop.y - TOP, l.crop.s].map(two).join('') : '', frame = indexIn(FRAME_ITEMS, l.frame), more = TAIL.slice(0, TAIL_ENDS.find((n) => TAIL.slice(n).every((k) => l[k] === 'none'))).map((k) => indexIn(EXTRAS[k], l[k])).join('')
  return Number.parseInt(more, 36) ? (crop || NO_CROP) + frame + more : crop + (l.frame === setFrame(l) ? '' : frame)
}
/** 存成一串字：look- 加画风，后面每个部位两位，再是 tail */
export const encodeLook = (l: Look): string => `look-${l.style}${ORDER.map((k) => {
  const i = isColor(k) ? l[k] : LOOK_ITEMS[k].findIndex((x) => x.id === l[k])
  return two(Math.max(0, i))
}).join('')}${tail(l)}`
/** 读出来；有认不出的编号（新版才有的东西）就用默认的。strict：有认不出的就返回 null，存的时候用 */
export function decodeLook(avatar?: string | null, strict = false): Look | null {
  const m = LOOK_RE.exec(avatar ?? '')
  const len = ORDER.length * 2
  if (!m || (strict && ![0, 2, 6, 8, ...TAIL_ENDS.map((n) => 8 + n * 2)].includes(m[2].length - len))) return null
  const out = { ...DEFAULT_LOOK, style: m[1] as Look['style'] }
  for (const [i, k] of ORDER.entries()) {
    const code = m[2].slice(i * 2, i * 2 + 2)
    if (!code) break
    const n = parseInt(code, 36)
    const ok = k === 'wearColor' || k === 'hatColor' ? n < TINT * 2 && n % TINT < COLORS.length : n < (isColor(k) ? PALETTES[k].length : LOOK_ITEMS[k].length)
    if (!ok) { if (strict) return null; continue }
    if (isColor(k)) out[k] = n
    else out[k] = LOOK_ITEMS[k][n].id
  }
  const rest = m[2].length - len, full = rest >= 14
  if (rest >= 6 && !(full && m[2].slice(len, len + 6) === NO_CROP)) {
    const [x, y, size] = [0, 2, 4].map((i) => parseInt(m[2].slice(len + i, len + i + 2), 36)), crop = clampCrop({ x, y: y + TOP, s: size })
    if (crop.s === size && Math.max(0, crop.x) === x && crop.y - TOP === y) out.crop = crop
    else if (strict) return null
  }
  out.frame = setFrame(out)
  const read = (k: 'frame' | (typeof TAIL)[number], from: number) => {
    const x = EXTRAS[k][parseInt(m[2].slice(len + from, len + from + 2), 36)]
    if (x) out[k] = x.id
    return !!x
  }
  if ((rest === 2 || rest === 8 || full) && !read('frame', rest === 2 ? 0 : 6) && strict) return null
  if (full && !TAIL.slice(0, Math.floor((rest - 8) / 2)).map((k, i) => read(k, 8 + i * 2)).every(Boolean) && strict) return null
  return out
}
export const lookItem = (part: AnyPart, id: string): LookItem => partItems(part).find((x) => x.id === id) ?? partItems(part)[0]
