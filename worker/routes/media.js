import { json, methodNotAllowed } from '../lib/respond.js';

const FEED = 'https://youdahe.substack.com/feed';
const TTL = 3600;

// Pulls the latest Substack posts so the homepage media rail picks up a new
// post without a redeploy. TikTok and YouTube entries are static in
// data/media.json because neither exposes a usable public feed.
export default async function handler(request, env, ctx) {
  if (request.method !== 'GET') return methodNotAllowed();

  const cache = caches.default;
  const key = new Request('https://media.youdahe.com/substack');
  const hit = await cache.match(key);
  if (hit) return hit;

  const upstream = await fetch(FEED, { headers: { 'user-agent': 'youdahe.com' } });
  if (!upstream.ok) return json({ error: 'upstream unavailable' }, 502);

  const xml = await upstream.text();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 10).map(([, item]) => ({
    kind: 'substack',
    title: field(item, 'title'),
    url: field(item, 'link'),
    date: new Date(field(item, 'pubDate')).toISOString().slice(0, 10),
    excerpt: field(item, 'description'),
  })).filter(i => i.title && i.url);

  const response = json({ items }, 200, { 'cache-control': `public, max-age=${TTL}` });
  ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}

function field(item, tag) {
  const m = item.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`));
  return m ? m[1].trim() : '';
}
