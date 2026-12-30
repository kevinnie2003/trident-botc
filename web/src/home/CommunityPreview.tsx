// 首页上的社区：最新的几个帖子；一个都没有（或者取不到）就写社区能做什么
import { useEffect, useState } from 'react'
import type { PostSummary } from '../game/community'
import { fetchPosts } from '../net/community'
import { listTimeText } from '../online/gameTime'
import { rounded } from '../ui/kit'
import { SFIcon } from '../ui/SFIcon'
import { t } from '../i18n'
import { clamp, KINDS, meetLeft, meetTime, tint } from './PostParts'

const ABOUT = [
  { kind: 'meet', title: t('发起组局'), sub: t('填写时间、地点和所需人数') },
  { kind: 'game', title: t('分享对局和剧本'), sub: t('从战绩或剧本库中选择') },
  { kind: 'talk', title: t('讨论剧本和规则'), sub: t('交流配板思路和说书经验') },
] as const

export function CommunityAbout({ plain = false }: { plain?: boolean }) {
  return <>{ABOUT.map((p, i) => <Row key={p.kind} kind={p.kind} title={p.title} sub={p.sub} line={!plain || !!i} />)}</>
}

function Row({ kind, title, sub, line, onClick }: { kind: PostSummary['kind']; title: string; sub: string; line: boolean; onClick?: () => void }) {
  const k = KINDS[kind]
  const Box = onClick ? 'button' : 'div'
  return (
    <div style={{ flex: 1, display: 'flex', borderTop: line ? '1px solid var(--line)' : undefined }}>
    <Box onClick={onClick} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 13, padding: '13px 0', color: 'var(--ink)', textAlign: 'left' }}>
      <span style={{ width: 38, height: 38, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: k.color, background: tint(k.color) }}><SFIcon name={k.icon} size={19} /></span>
      <span style={{ minWidth: 0 }}>
        <span style={{ ...rounded(15.5, 800), ...clamp(1), overflowWrap: 'anywhere' }}>{title}</span>
        <span style={{ ...rounded(13, 600), ...clamp(1), marginTop: 3, color: 'var(--muted)', overflowWrap: 'anywhere' }}>{sub}</span>
      </span>
    </Box>
    </div>
  )
}

export function CommunityPreview({ onOpen }: { onOpen: (id: string) => void }) {
  const [posts, setPosts] = useState<PostSummary[]>([])
  useEffect(() => { let alive = true; fetchPosts('').then((r) => { if (alive) setPosts(r.list.slice(0, 3)) }, () => {}); return () => { alive = false } }, [])
  const sub = (p: PostSummary) => (p.meet
    ? [meetTime(p.meet), p.meet.place, meetLeft(p)]
    : [p.author.name, listTimeText(p.at), p.likes ? t('{n} 个赞', { n: p.likes }) : '', p.comments ? t('{n} 条回复', { n: p.comments }) : '']).filter(Boolean).join(' · ')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
      {posts.length ? posts.map((p) => <Row key={p.id} kind={p.kind} title={p.title} sub={sub(p)} line onClick={() => onOpen(p.id)} />) : <CommunityAbout />}
    </div>
  )
}
