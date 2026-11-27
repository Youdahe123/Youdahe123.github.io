// The high five widget on the landing page. GitHub Pages has no server, so the
// count lives in Abacus (abacus.jasoncameron.dev), a free hosted counter that
// any site can call. The admin key for resetting it is in .abacus-admin.json,
// which is gitignored. The celebration is
// canvas-confetti (vendor/confetti.min.js), which is optional: without it the
// widget still counts, it just does not throw hands across the page.
(function highFive() {
    const root = document.getElementById('highFive');
    if (!root) return;

    const button = document.getElementById('highFiveButton');
    const number = document.getElementById('highFiveNumber');
    const note = document.getElementById('highFiveNote');

    const COUNTER = 'https://abacus.jasoncameron.dev';
    const KEY = 'youdahe123.github.io/highfive';

    const STORAGE_KEY = 'highfived';
    const CACHE_KEY = 'highfiveCount';
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Abacus runs on Fly, which suspends idle apps, so the first request after
    // a quiet spell can hang for a long time. Never let the widget wait on it:
    // show the last count this browser saw right away, accept clicks at once,
    // and give each request a deadline.
    const TIMEOUT_MS = 6000;

    function readStore(key) {
        try { return localStorage.getItem(key); } catch { return null; }
    }
    function writeStore(key, value) {
        try { localStorage.setItem(key, value); } catch {}
    }

    const cached = Number(readStore(CACHE_KEY));
    let count = Number.isFinite(cached) && readStore(CACHE_KEY) !== null ? cached : null;
    let mine = readStore(STORAGE_KEY) === '1';
    let inFlight = false;

    function fetchCount(path, attempts = 2) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
        return fetch(`${COUNTER}/${path}/${KEY}`, { signal: controller.signal, cache: 'no-store' })
            .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
            .then((data) => {
                if (typeof data.value !== 'number') return Promise.reject('bad payload');
                writeStore(CACHE_KEY, String(data.value));
                return data.value;
            })
            .catch((err) => (attempts > 1 ? fetchCount(path, attempts - 1) : Promise.reject(err)))
            .finally(() => clearTimeout(timer));
    }

    number.textContent = count === null ? '\u2026' : count.toLocaleString();

    // Count up to the new number instead of snapping to it. Short enough that
    // it reads as a tick, not an animation you have to wait out.
    function render(value, animate) {
        if (!animate || reduceMotion || count === null) {
            number.textContent = value.toLocaleString();
            return;
        }

        const from = count;
        const start = performance.now();
        const span = Math.min(600, 120 + Math.abs(value - from) * 12);

        (function step(now) {
            const t = Math.min(1, (now - start) / span);
            const eased = 1 - Math.pow(1 - t, 3);
            number.textContent = Math.round(from + (value - from) * eased).toLocaleString();
            if (t < 1) requestAnimationFrame(step);
        })(start);
    }

    function setMine(value) {
        mine = value;
        root.classList.toggle('is-mine', value);
        note.textContent = value ? "you're in the count" : '';
        button.setAttribute('aria-pressed', String(value));
        try {
            if (value) localStorage.setItem(STORAGE_KEY, '1');
            else localStorage.removeItem(STORAGE_KEY);
        } catch {
            // Private mode. They can high five again next visit; it is one click.
        }
    }

    // A short, small burst in the page's own two colours. On a page this quiet
    // a shower of emoji would be the loudest thing on it.
    function celebrate() {
        if (typeof window.confetti !== 'function') return;

        const box = root.getBoundingClientRect();
        const origin = {
            x: (box.left + 20) / window.innerWidth,
            y: (box.top + box.height / 2) / window.innerHeight,
        };

        // canvas-confetti sits this out on its own when the visitor asked for
        // reduced motion, so there is no branch for it here.
        confetti({
            particleCount: 18,
            spread: 55,
            startVelocity: 22,
            scalar: 0.7,
            ticks: 90,
            gravity: 1.1,
            colors: ['#f0e9dd', '#8f897f'],
            origin,
            disableForReducedMotion: true,
        });
    }

    // Restart the nod on every click, so a repeat five still registers as
    // contact even though it does not count twice.
    function slap() {
        root.classList.remove('is-slapped');
        void root.offsetWidth;
        root.classList.add('is-slapped');
    }

    button.addEventListener('click', () => {
        slap();

        // A second click is a real thing to do and should feel like something,
        // but it is not a second person, so it never touches the server and
        // does not get the confetti.
        // The count does not have to be loaded first: the hit itself returns
        // the new total, so a click before the first fetch lands still counts.
        if (mine || inFlight) return;

        inFlight = true;
        celebrate();

        if (count !== null) {
            const optimistic = count + 1;
            render(optimistic, true);
            count = optimistic;
        }
        setMine(true);

        fetchCount('hit', 1)
            .then((value) => {
                render(value, value !== count);
                count = value;
            })
            .catch(() => {
                // The optimistic bump stands for this visit rather than
                // flickering back down, but the click never landed, so drop
                // the flag and let them try again next load.
                try { localStorage.removeItem(STORAGE_KEY); } catch {}
            })
            .finally(() => {
                inFlight = false;
            });
    });

    // Abacus only counts; it cannot tell who clicked. The flag in this
    // browser is what keeps one person to one high five.
    setMine(mine);

    fetchCount('get')
        .then((value) => {
            // A click may have landed first and already set a newer total.
            if (inFlight) return;
            render(value, true);
            count = value;
        })
        .catch(() => {
            // Keep the last known count if there is one. With nothing to show
            // at all, hide the widget rather than advertise a number that
            // never moves.
            if (count === null && !mine) root.hidden = true;
        });
}());
