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

async function getPosts() {
    const posts = (await fetchJSON(POSTS_API)) || (await fetchJSON(POSTS_SEED)) || [];
    return posts.sort((a, b) => new Date(b.date) - new Date(a.date));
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
    const posts = await getPosts();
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

function renderPostContent(content) {
    return content.split('\n').filter(l => l.trim()).map(line => {
        const imgMatch = line.trim().match(/^\{\{img:(.+?)\}\}$/);
        if (imgMatch) {
            return `<img src="${imgMatch[1]}" alt="Post image" class="post-image">`;
        }
        // `{{youtube:ID}}` or `{{youtube:ID?start=SECONDS}}` becomes a playable embed
        const ytMatch = line.trim().match(/^\{\{youtube:([\w-]{11})(?:\?start=(\d+))?\}\}$/);
        if (ytMatch) {
            const start = ytMatch[2] ? `?start=${ytMatch[2]}` : '';
            return `<div class="post-video"><iframe src="https://www.youtube-nocookie.com/embed/${ytMatch[1]}${start}" title="YouTube video" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>`;
        }
        // `## text` on its own line becomes a section heading
        const headingMatch = line.trim().match(/^##\s+(.+)$/);
        if (headingMatch) {
            return `<h2 class="post-h2">${headingMatch[1]}</h2>`;
        }
        return `<p>${line}</p>`;
    }).join('');
}
