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
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let count = null;
    let mine = localStorage.getItem(STORAGE_KEY) === '1';
    let inFlight = false;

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
        if (mine || inFlight || count === null) return;

        inFlight = true;
        celebrate();

        const optimistic = count + 1;
        render(optimistic, true);
        count = optimistic;
        setMine(true);

        fetch(`${COUNTER}/hit/${KEY}`)
            .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
            .then((data) => {
                if (typeof data.value !== 'number') return;
                render(data.value, data.value !== count);
                count = data.value;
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

    fetch(`${COUNTER}/get/${KEY}`)
        .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
        .then((data) => {
            if (typeof data.value !== 'number') return;
            render(data.value, true);
            count = data.value;
            // Abacus only counts; it cannot tell who clicked. The flag in this
            // browser is what keeps one person to one high five.
            setMine(mine);
        })
        .catch(() => {
            // No count, no widget. Better than a sticker advertising a zero
            // that never moves, which is what GitHub Pages would show.
            root.hidden = true;
        });
}());
