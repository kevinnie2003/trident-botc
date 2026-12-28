// 网站上有的文件直接由 Cloudflare 给，不经过这里；只有找不到的才到这里，回 404 并且不让浏览器存下来。
// 不写这个的话 404 会带上 /assets/ 的响应头（存一年）：发新版的那几秒新页面到了、脚本还没同步到，手机存下“不存在”，之后一直打不开（2026-12-28）
export default {
  fetch: () => new Response('404', { status: 404, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' } }),
}
