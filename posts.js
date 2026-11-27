// Shared posts API client, used by admin.html, writing.html, and post.html.
// Reads and writes both go through /api/posts, which the Worker serves from KV
// so a post published from the admin page is live without a redeploy.
const POSTS_API = '/api/posts';
// GitHub Pages has no Worker, so /api/posts 404s there. The build ships the
// same file as a static asset, which keeps the writing page readable.
const POSTS_SEED = 'data/posts.json';

// Shown next to posts marked `locked: true`. Their text is stripped from the
// public build and the API, so the lock is real, not just a hidden link.
const LOCK_ICON = '<svg class="lock-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-label="Locked" role="img"><rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>';

// Posts marked `draft: true` never appear in a listing. They open only by
// direct link, for previewing locally, and build.sh strips them from the
// public build entirely.
async function getPosts({ includeDrafts = false } = {}) {
    const posts = (await fetchJSON(POSTS_API)) || (await fetchJSON(POSTS_SEED)) || [];
    return posts
        .filter(p => includeDrafts || !p.draft)
        .sort((a, b) => new Date(b.date) - new Date(a.date));
}

// Returns null instead of throwing so getPosts can fall through to the seed.
// Always checked with the server: GitHub Pages lets a browser keep a file for
// ten minutes, which hid a newly published post for that long.
async function fetchJSON(url) {
    try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) return null;
        const data = await res.json();
        return Array.isArray(data) ? data : null;
    } catch {
        return null;
    }
}

async function addPost(title, content, preview, date) {
    const res = await fetch(POSTS_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content, preview, date }),
    });
    return res.json();
}

async function deletePost(id) {
    await fetch(`${POSTS_API}?id=${id}`, { method: 'DELETE' });
}

async function getPost(id) {
    const posts = await getPosts({ includeDrafts: true });
    return posts.find(p => p.id === id) || null;
}

async function uploadImage(file) {
    const res = await fetch('/api/upload', {
        method: 'POST',
        headers: {
            'Content-Type': file.type,
            'x-filename': file.name,
        },
        body: file,
    });
    const data = await res.json();
    return data.url;
}

function escapeHTML(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Post bodies are one block per line. Supported markup:
//   ## heading, ### subheading, - list item (consecutive lines form one list),
//   > caption (a figure caption under a diagram or image),
//   {{img:URL}}, {{youtube:ID}}, {{shot:text}} (a placeholder for a screenshot
//   still to be added), and ``` fenced blocks, kept verbatim and monospaced,
//   for code and ASCII diagrams. Anything else becomes a paragraph.
function renderPostContent(content) {
    const out = [];
    const lines = content.split('\n');
    let list = null;

    const closeList = () => {
        if (list) { out.push(`<ul class="post-list">${list.join('')}</ul>`); list = null; }
    };

    for (let i = 0; i < lines.length; i++) {
        const raw = lines[i];
        const line = raw.trim();

        const fence = line.match(/^```(\w*)$/);
        if (fence) {
            closeList();
            const block = [];
            while (++i < lines.length && lines[i].trim() !== '```') block.push(lines[i]);
            const kind = fence[1] === 'diagram' ? ' post-diagram' : '';
            out.push(`<pre class="post-pre${kind}"><code>${escapeHTML(block.join('\n'))}</code></pre>`);
            continue;
        }

        if (!line) continue;

        const item = line.match(/^-\s+(.+)$/);
        if (item) {
            (list ||= []).push(`<li>${item[1]}</li>`);
            continue;
        }
        closeList();

        const imgMatch = line.match(/^\{\{img:(.+?)\}\}$/);
        if (imgMatch) {
            out.push(`<img src="${imgMatch[1]}" alt="Post image" class="post-image">`);
            continue;
        }
        // `{{youtube:ID}}` or `{{youtube:ID?start=SECONDS}}` becomes a playable embed
        const ytMatch = line.match(/^\{\{youtube:([\w-]{11})(?:\?start=(\d+))?\}\}$/);
        if (ytMatch) {
            const start = ytMatch[2] ? `?start=${ytMatch[2]}` : '';
            out.push(`<div class="post-video"><iframe src="https://www.youtube-nocookie.com/embed/${ytMatch[1]}${start}" title="YouTube video" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`);
            continue;
        }
        const shot = line.match(/^\{\{shot:(.+)\}\}$/);
        if (shot) {
            // Placeholders are a writing aid: shown on a local preview, never live.
            if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
                out.push(`<div class="post-shot"><span class="post-shot-label">screenshot to add</span>${shot[1]}</div>`);
            }
            continue;
        }
        const h3 = line.match(/^###\s+(.+)$/);
        if (h3) { out.push(`<h3 class="post-h3">${h3[1]}</h3>`); continue; }
        // `## text` on its own line becomes a section heading
        const headingMatch = line.match(/^##\s+(.+)$/);
        if (headingMatch) { out.push(`<h2 class="post-h2">${headingMatch[1]}</h2>`); continue; }
        const caption = line.match(/^>\s+(.+)$/);
        if (caption) { out.push(`<p class="post-caption">${caption[1]}</p>`); continue; }

        out.push(`<p>${line}</p>`);
    }
    closeList();
    return out.join('');
}
