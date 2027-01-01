// 分享图、长图用的浅色：不管页面是不是深色，画出来的图都一样
/** 浅色的颜色变量，和 theme.css 的 :root 一样 */
export const lightVars = {
  '--mainbg': '#f4f3f1', '--paper': '#ffffff', '--panel2': '#e9e7e4', '--line': '#e6e3df', '--muted': '#78736d',
  '--accent': '#191817', '--accentInk': '#ffffff', '--ink': '#191817', '--disc': '#f4f3f1',
  '--inkTownsfolk': '#1f63b5', '--inkOutsider': '#1d7887', '--inkMinion': '#c04a12', '--inkDemon': '#741031', '--inkTraveler': '#6a2fa0', '--inkFabled': '#b0701a',
  '--goodTextBg': '#f6f1e2', '--evilTextBg': '#f6f1e2',
  '--townsfolk': '#0e7fcf', '--outsider': '#3988a0', '--minion': '#c04a12', '--demon': '#741031', '--traveler': '#670eab',
  '--fabled': '#ffa648', '--warningRed': '#94100c', '--minionInk': '#c04a12', '--demonInk': '#741031', colorScheme: 'light',
} as React.CSSProperties
