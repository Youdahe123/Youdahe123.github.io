// Homepage media: a rail down the left that drifts upward on its own and can be
// scrolled by hand, plus an "expand" gallery showing everything at once.
//
// Sources: TikTok and YouTube entries live in data/media.json; Substack comes
// live from /api/media (the static file is the fallback on GitHub Pages);
// writing comes from posts.js.
(function () {
    const rail = document.getElementById('mediaRail');
    if (!rail) return;

    const track = rail.querySelector('.mr-track');
    const SPEED = 22;          // auto-scroll, pixels per second
    const RESUME_MS = 2500;    // idle time after a manual scroll before drifting again
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmtDate = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    // A TikTok id carries its post time in the top 32 bits.
    const tiktokDate = id => new Date(Number(BigInt(id) >> 32n) * 1000).toISOString().slice(0, 10);
    const stripTags = s => String(s ?? '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();

    const KINDS = { tiktok: 'TikTok', youtube: 'YouTube', substack: 'Substack', writing: 'Writing' };
    const isVideo = i => i.kind === 'tiktok' || i.kind === 'youtube';
    const hrefOf = i => ({
        tiktok: `https://www.tiktok.com/@dahe928/video/${i.id}`,
        youtube: `https://www.youtube.com/watch?v=${i.id}&t=${i.start || 0}s`,
        substack: i.url,
        writing: `post.html?id=${encodeURIComponent(i.id)}`,
    }[i.kind]);
    const extAttr = i => (i.kind === 'writing' ? '' : ' target="_blank" rel="noopener noreferrer"');

    function frameHTML(item) {
        if (item.kind === 'tiktok') {
            return `<div class="mr-frame mr-frame-tall" data-tiktok="${esc(item.id)}"></div>`;
        }
        if (item.kind === 'youtube') {
            return `<button class="mr-frame mr-yt" type="button" data-youtube="${esc(item.id)}" data-start="${item.start || 0}" aria-label="Play ${esc(item.title)}">
                    <img src="https://i.ytimg.com/vi/${esc(item.id)}/hqdefault.jpg" alt="" loading="lazy">
                    <span class="mr-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M8 5v14l11-7z" fill="currentColor"/></svg></span>
                </button>`;
        }
        return '';
    }

    function itemHTML(item) {
        const meta = `<div class="mr-meta"><span class="mr-src">${KINDS[item.kind].toLowerCase()}</span><span>${esc(fmtDate(item.date))}</span></div>`;
        return `${frameHTML(item)}${meta}<a class="mr-title" href="${esc(hrefOf(item))}"${extAttr(item)}>${esc(item.title)}</a>
            ${!isVideo(item) && item.excerpt ? `<p class="mr-excerpt">${esc(item.excerpt)}</p>` : ''}`;
    }

    // ---- live players: only what is on screen gets one ----

    function tiktokPlayer(id) {
        return `<iframe src="https://www.tiktok.com/player/v1/${id}?autoplay=1&muted=1&loop=1&description=0&music_info=0&rel=0" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen title="TikTok video"></iframe>`;
    }

    function watchPlayers(root) {
        return new IntersectionObserver(entries => {
            for (const { target, isIntersecting } of entries) {
                const live = target.querySelector('iframe');
                if (isIntersecting && !live) target.innerHTML = tiktokPlayer(target.dataset.tiktok);
                else if (!isIntersecting && live) target.innerHTML = '';
            }
        }, { root, threshold: 0.25 });
    }

    function playYouTube(btn, onPlay) {
        const wrap = document.createElement('div');
        wrap.className = btn.className.replace('mr-yt', '').trim();
        wrap.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${btn.dataset.youtube}?start=${btn.dataset.start}&autoplay=1&rel=0" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen title="YouTube video"></iframe>`;
        btn.replaceWith(wrap);
        if (onPlay) onPlay();
    }

    // ---- rail: drifts upward, scrolls by hand, loops without a seam ----
    // The list is rendered twice. Whenever the scroll position passes the end
    // of the first copy it jumps back by exactly that height, which looks
    // identical, so both the drift and a manual scroll go on forever.

    let pos = 0;
    let half = 0;
    let lastFrame = 0;
    let hovering = false;
    let watching = false;
    let galleryOpen = false;
    let idleUntil = 0;

    function wrap() {
        if (!half) return;
        if (rail.scrollTop >= half) rail.scrollTop -= half;
        else if (rail.scrollTop <= 0) rail.scrollTop += half;
    }

    function tick(now) {
        const dt = lastFrame ? Math.min(now - lastFrame, 50) / 1000 : 0;
        lastFrame = now;
        if (!hovering && !watching && !galleryOpen && !document.hidden && now > idleUntil && half) {
            pos += SPEED * dt;
            if (pos >= half) pos -= half;
            rail.scrollTop = pos;
        }
        requestAnimationFrame(tick);
    }

    rail.addEventListener('scroll', () => {
        wrap();
        // Our own writes land within a pixel of pos (the browser rounds them);
        // only a real manual scroll moves the drift's position.
        if (Math.abs(rail.scrollTop - pos) >= 1) pos = rail.scrollTop;
    }, { passive: true });
    const holdOff = () => { idleUntil = performance.now() + RESUME_MS; };
    rail.addEventListener('wheel', holdOff, { passive: true });
    rail.addEventListener('touchstart', () => { hovering = true; holdOff(); }, { passive: true });
    rail.addEventListener('touchend', () => { hovering = false; holdOff(); }, { passive: true });
    rail.addEventListener('mouseenter', () => { hovering = true; });
    rail.addEventListener('mouseleave', () => { hovering = false; holdOff(); });
    rail.addEventListener('click', e => {
        const btn = e.target.closest('[data-youtube]');
        if (btn) playYouTube(btn, () => { watching = true; });
    });

    function renderRail(items) {
        const once = items.map(i => `<li class="mr-item mr-item-${isVideo(i) ? 'video' : 'text'}">${itemHTML(i)}</li>`).join('');
        track.innerHTML = once + once.replace(/<li /g, '<li aria-hidden="true" ');
        const io = watchPlayers(rail);
        track.querySelectorAll('[data-tiktok]').forEach(el => io.observe(el));

        requestAnimationFrame(() => {
            half = track.scrollHeight / 2;
            // Start a little in so scrolling up straight away also loops.
            pos = 1;
            rail.scrollTop = pos;
            if (!reduceMotion) requestAnimationFrame(tick);
        });
    }

    // ---- gallery: everything at once, filterable, like a Notion gallery view ----

    const dialog = document.getElementById('mediaGallery');
    const grid = document.getElementById('mgGrid');
    const tabs = document.getElementById('mgTabs');
    const body = document.getElementById('mgBody');
    let galleryItems = [];
    let filter = 'all';
    let galleryIO = null;
    let lastFocus = null;

    function cardHTML(item) {
        const cover = isVideo(item)
            ? frameHTML(item).replace('mr-frame', 'mg-cover mr-frame')
            : `<a class="mg-cover mg-cover-text" href="${esc(hrefOf(item))}"${extAttr(item)} tabindex="-1" aria-hidden="true"><span>${esc(item.excerpt || item.title)}</span></a>`;
        return `<article class="mg-card mg-card-${item.kind}">
                ${cover}
                <div class="mg-info">
                    <a class="mg-name" href="${esc(hrefOf(item))}"${extAttr(item)}>${esc(item.title)}</a>
                    <div class="mg-props">
                        <span class="mg-tag mg-tag-${item.kind}">${KINDS[item.kind]}</span>
                        <span class="mg-date">${esc(fmtDate(item.date))}</span>
                    </div>
                </div>
            </article>`;
    }

    function renderTabs() {
        const counts = galleryItems.reduce((acc, i) => ({ ...acc, [i.kind]: (acc[i.kind] || 0) + 1 }), {});
        const entries = [['all', 'All', galleryItems.length], ...Object.keys(KINDS).filter(k => counts[k]).map(k => [k, KINDS[k], counts[k]])];
        tabs.innerHTML = entries.map(([key, label, n]) =>
            `<button type="button" class="mg-tab${key === filter ? ' is-on' : ''}" data-filter="${key}" aria-pressed="${key === filter}">${label}<span>${n}</span></button>`
        ).join('');
    }

    function renderGrid() {
        if (galleryIO) galleryIO.disconnect();
        const shown = filter === 'all' ? galleryItems : galleryItems.filter(i => i.kind === filter);
        grid.innerHTML = shown.map(cardHTML).join('');
        galleryIO = watchPlayers(body);
        grid.querySelectorAll('[data-tiktok]').forEach(el => galleryIO.observe(el));
        body.scrollTop = 0;
    }

    function openGallery() {
        lastFocus = document.activeElement;
        renderTabs();
        renderGrid();
        dialog.hidden = false;
        document.body.classList.add('mg-open');
        requestAnimationFrame(() => dialog.classList.add('is-in'));
        galleryOpen = true;
        dialog.querySelector('.mg-close').focus();
    }

    function closeGallery() {
        dialog.classList.remove('is-in');
        document.body.classList.remove('mg-open');
        if (galleryIO) galleryIO.disconnect();
        setTimeout(() => { dialog.hidden = true; grid.innerHTML = ''; }, 180);
        galleryOpen = false;
        if (lastFocus) lastFocus.focus();
    }

    document.getElementById('mediaExpand').addEventListener('click', openGallery);
    dialog.addEventListener('click', e => {
        if (e.target.closest('[data-mg-close]')) closeGallery();
        const tab = e.target.closest('[data-filter]');
        if (tab) { filter = tab.dataset.filter; renderTabs(); renderGrid(); }
        const yt = e.target.closest('[data-youtube]');
        if (yt) playYouTube(yt);
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !dialog.hidden) closeGallery();
    });

    // ---- data ----

    async function load() {
        const [staticData, live, posts] = await Promise.all([
            fetch('data/media.json').then(r => r.json()).catch(() => ({ items: [] })),
            fetch('/api/media').then(r => (r.ok ? r.json() : null)).catch(() => null),
            typeof getPosts === 'function' ? getPosts().catch(() => []) : [],
        ]);

        let items = staticData.items || [];
        // Prefer the live feed for Substack, keeping the static entries only if it fails.
        if (live && Array.isArray(live.items) && live.items.length) {
            items = items.filter(i => i.kind !== 'substack').concat(live.items);
        }
        items = items.map(i => ({
            ...i,
            date: i.kind === 'tiktok' ? tiktokDate(i.id) : i.date,
            excerpt: i.excerpt ? stripTags(i.excerpt) : '',
        }));

        const writing = posts.filter(p => !p.locked).map(p => ({
            kind: 'writing',
            id: p.id,
            title: p.title,
            date: new Date(p.date).toISOString().slice(0, 10),
            excerpt: stripTags(p.preview),
        }));

        const byDate = (a, b) => (a.date < b.date ? 1 : -1);
        // The rail keeps to the latest few posts; the gallery shows all of them.
        galleryItems = items.concat(writing).sort(byDate);
        const railItems = items.concat(writing.slice(0, 4)).sort(byDate);
        if (!railItems.length) { rail.closest('.home-media').hidden = true; return; }
        renderRail(railItems);
    }

    load();
})();
