// Shared behaviour for every page: scroll reveal, counters, project filter, page transitions.
(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Scroll reveal (with a small stagger inside grids) ----
  document.querySelectorAll('[data-stagger]').forEach(group => {
    const step = parseFloat(group.dataset.stagger) || 0.07;
    const cols = parseInt(group.dataset.cols || '4', 10);
    [...group.children].forEach((el, i) => {
      el.setAttribute('data-reveal', '');
      el.style.setProperty('--d', ((i % cols) * step) + 's');
    });
  });

  const revealIO = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target;
      el.classList.add('in');
      revealIO.unobserve(el);
      // Once revealed, hand control back to the element's own hover transitions
      const delay = parseFloat(getComputedStyle(el).getPropertyValue('--d')) || 0;
      setTimeout(() => { el.removeAttribute('data-reveal'); el.classList.remove('in'); }, delay * 1000 + 900);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('[data-reveal]').forEach(el => revealIO.observe(el));

  // ---- Animated number counters ----
  function runCounter(el) {
    const target = parseFloat(el.dataset.count);
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    const out = el.querySelector('.num') || el;
    if (reduceMotion) { out.textContent = target.toFixed(decimals); return; }
    const duration = 1600;
    const start = performance.now();
    function tick(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      out.textContent = (target * eased).toFixed(decimals);
      if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  const countIO = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      runCounter(e.target);
      countIO.unobserve(e.target);
    });
  }, { threshold: 0.5 });
  document.querySelectorAll('[data-count]').forEach(el => countIO.observe(el));

  // ---- Project filter ----
  const buttons = document.querySelectorAll('.filters button');
  const cards = document.querySelectorAll('.card');
  buttons.forEach(btn => btn.addEventListener('click', () => {
    buttons.forEach(b => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
    btn.classList.add('active');
    btn.setAttribute('aria-selected', 'true');
    const f = btn.dataset.filter;
    let shown = 0;
    cards.forEach(c => {
      const show = f === 'all' || c.dataset.cat === f;
      c.classList.toggle('hide', !show);
      c.classList.remove('pop');
      if (show) {
        c.classList.add('in');
        void c.offsetWidth; // restart the animation
        c.style.animationDelay = (shown++ * 0.05) + 's';
        c.classList.add('pop');
      }
    });
  }));

  // =====================================================================
  // Story layer: split headlines, reading scrub, scroll-linked motion,
  // chapter navigator, "View" cursor, magnetic buttons, tilt.
  // =====================================================================
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Wrap every word of an element in spans, keeping <em>, <br> and other markup
  function wrapWords(root, make) {
    let n = 0;
    (function walk(node) {
      [...node.childNodes].forEach(child => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(part => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            frag.appendChild(make(part, n++));
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1 && child.tagName !== 'BR') {
          walk(child);
        }
      });
    })(root);
    return n;
  }

  // Headlines rise in word by word
  const splitIO = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('split-in');
    splitIO.unobserve(e.target);
  }), { threshold: 0.3 });
  document.querySelectorAll('[data-split]').forEach(el => {
    el.setAttribute('aria-label', el.innerHTML.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim());
    wrapWords(el, (word, i) => {
      const w = document.createElement('span'); w.className = 'w'; w.setAttribute('aria-hidden', 'true');
      const inner = document.createElement('span'); inner.textContent = word; inner.style.setProperty('--i', i);
      w.appendChild(inner); return w;
    });
    if ('splitNow' in el.dataset) requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('split-in')));
    else splitIO.observe(el);
  });

  // Manifesto words light up as they are read
  const scrubs = [...document.querySelectorAll('[data-scrub]')].map(el => {
    wrapWords(el, word => { const s = document.createElement('span'); s.className = 'sw'; s.textContent = word; return s; });
    return { el, words: [...el.querySelectorAll('.sw')] };
  });

  const progressEls = [...document.querySelectorAll('[data-progress]')];
  const parallaxEls = [...document.querySelectorAll('[data-parallax]')];
  const innerParallax = [...document.querySelectorAll('[data-parallax-inner] img')];
  const bar = document.querySelector('.progress');

  // Everything scroll-linked runs once per frame
  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const vh = window.innerHeight;
      const max = document.documentElement.scrollHeight - vh;
      if (bar) bar.style.setProperty('--p', max > 0 ? (window.scrollY / max).toFixed(4) : 0);

      scrubs.forEach(({ el, words }) => {
        const r = el.getBoundingClientRect();
        // 0 when the text enters at 85% of the screen, 1 when its bottom reaches 45%
        const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.4)));
        const lit = Math.round(p * words.length);
        words.forEach((w, i) => w.classList.toggle('lit', i < lit));
      });

      progressEls.forEach(el => {
        const r = el.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, (vh * 0.9 - r.top) / (r.height * 0.9)));
        el.style.setProperty('--p', p.toFixed(3));
      });

      if (reduceMotion) return;
      parallaxEls.forEach(el => {
        const y = window.scrollY;
        if (el.classList.contains('art') && y > vh * 1.2) return; // hero is off screen
        el.style.setProperty('--py', (y * parseFloat(el.dataset.parallax)).toFixed(1) + 'px');
      });
      innerParallax.forEach(img => {
        const r = img.parentElement.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        const c = (r.top + r.height / 2 - vh / 2) / vh; // -1 … 1 around screen centre
        img.style.setProperty('--py', (c * -14).toFixed(1) + 'px');
      });
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  // Chapter navigator: highlight the chapter on screen
  const layers = document.querySelector('.layers');
  if (layers) {
    const links = [...layers.querySelectorAll('a')];
    const chapterIO = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      links.forEach(a => a.classList.toggle('active', a.dataset.chapter === e.target.id));
    }), { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('.chapter').forEach(s => chapterIO.observe(s));
    const showIO = new IntersectionObserver(([e]) => layers.classList.toggle('show', !e.isIntersecting), { threshold: 0.35 });
    showIO.observe(document.querySelector('.hero'));
  }

  if (finePointer && !reduceMotion) {
    // "View" cursor over projects
    const cv = document.querySelector('.cursor-view');
    if (cv) {
      let cx = 0, cy = 0, tx = 0, ty = 0, running = false;
      const follow = () => {
        cx += (tx - cx) * 0.22; cy += (ty - cy) * 0.22;
        cv.style.transform = `translate(${cx}px, ${cy}px)`;
        if (Math.abs(tx - cx) > 0.3 || Math.abs(ty - cy) > 0.3) requestAnimationFrame(follow); else running = false;
      };
      window.addEventListener('mousemove', e => {
        tx = e.clientX; ty = e.clientY;
        const over = e.target.closest('[data-cursor]');
        if (over && !cv.classList.contains('on')) { cx = tx; cy = ty; }
        cv.classList.toggle('on', !!over);
        if (!running) { running = true; requestAnimationFrame(follow); }
      }, { passive: true });
      document.addEventListener('mouseleave', () => cv.classList.remove('on'));
    }

    // Hero artwork drifts gently with the mouse
    const art = document.querySelector('[data-mouse]');
    const hero = document.querySelector('.hero');
    if (art && hero) {
      const amt = parseFloat(art.dataset.mouse);
      hero.addEventListener('mousemove', e => {
        const r = hero.getBoundingClientRect();
        art.style.setProperty('--mx', (((e.clientX - r.left) / r.width - 0.5) * amt).toFixed(1) + 'px');
        art.style.setProperty('--my', (((e.clientY - r.top) / r.height - 0.5) * amt).toFixed(1) + 'px');
      });
      hero.addEventListener('mouseleave', () => { art.style.setProperty('--mx', '0px'); art.style.setProperty('--my', '0px'); });
    }

    // Magnetic buttons lean toward the pointer
    document.querySelectorAll('[data-magnetic]').forEach(b => {
      b.addEventListener('mousemove', e => {
        const r = b.getBoundingClientRect();
        b.style.setProperty('--tx', ((e.clientX - r.left - r.width / 2) * 0.18).toFixed(1) + 'px');
        b.style.setProperty('--ty', ((e.clientY - r.top - r.height / 2) * 0.3).toFixed(1) + 'px');
      });
      b.addEventListener('mouseleave', () => { b.style.setProperty('--tx', '0px'); b.style.setProperty('--ty', '0px'); });
    });

    // Featured images tilt toward the pointer
    document.querySelectorAll('[data-tilt]').forEach(m => {
      m.addEventListener('mousemove', e => {
        const r = m.getBoundingClientRect();
        m.style.setProperty('--rx', (((e.clientX - r.left) / r.width - 0.5) * 6).toFixed(2) + 'deg');
        m.style.setProperty('--ry', (((e.clientY - r.top) / r.height - 0.5) * -6).toFixed(2) + 'deg');
      });
      m.addEventListener('mouseleave', () => { m.style.setProperty('--rx', '0deg'); m.style.setProperty('--ry', '0deg'); });
    });
  }

  // ---- "How I work": scroll-driven. As the section moves up the screen the
  // light travels along the track and each step lights up in turn. Hover,
  // tap or focus a step to jump to it; scrolling takes over again. ----
  const flow = document.querySelector('[data-flow]');
  if (flow) {
    const steps = [...flow.querySelectorAll('.step')];
    const last = steps.length - 1;
    let hold = false, ticking = false;
    const paint = pos => {                       // pos: 0 … last (can be fractional)
      flow.style.setProperty('--a', pos.toFixed(3));
      const i = Math.round(pos);
      steps.forEach((s, j) => { s.classList.toggle('active', j === i); s.classList.toggle('done', j < i); });
    };
    const fromScroll = () => {
      ticking = false;
      if (hold) return;
      const r = flow.getBoundingClientRect(), vh = innerHeight;
      // starts when the steps sit at 85% of the screen, finishes at 35%
      const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (vh * 0.5)));
      paint(p * last);
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(fromScroll); } };
    steps.forEach((s, i) => {
      s.addEventListener('mouseenter', () => { hold = true; flow.classList.add('jump'); paint(i); });
      s.addEventListener('mouseleave', () => { hold = false; flow.classList.remove('jump'); fromScroll(); });
      s.addEventListener('focus', () => { hold = true; flow.classList.add('jump'); paint(i); });
      s.addEventListener('blur', () => { hold = false; flow.classList.remove('jump'); fromScroll(); });
      s.addEventListener('click', () => paint(i));
      s.addEventListener('keydown', e => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); steps[Math.min(last, i + 1)].focus(); }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); steps[Math.max(0, i - 1)].focus(); }
      });
    });
    if (reduceMotion) paint(last);
    else { fromScroll(); addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); }
  }

  // ---- Experience deck: 500apps, Sismos and Milletbank stay in the list,
  // right under the card above. As they scroll up the screen, Sismos glides
  // onto 500apps, then Milletbank onto both. Covered cards ease back. ----
  const deckEl = document.querySelector('[data-deck]');
  if (deckEl && !reduceMotion) {
    const cards = [...deckEl.querySelectorAll('.deck-card')];
    const GAP = 12, OFF = 16;                       // list gap, and how much of each covered card peeks out
    const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const clamp01 = v => Math.min(1, Math.max(0, v));
    let nat = [], fin = [], hs = [], sh = 0, queued = false;

    const measure = () => {
      deckEl.classList.remove('deck-on');           // read the cards' natural list positions first
      hs = cards.map(c => c.offsetHeight);
      nat = []; let y = 0;
      hs.forEach(h => { nat.push(y); y += h + GAP; });
      sh = y - GAP;
      fin = cards.map((_, i) => i * OFF);           // cards land on top of 500apps, each peeking 16px
      deckEl.style.setProperty('--sh', sh + 'px');
      deckEl.classList.add('deck-on');
      paint();
    };
    const paint = () => {
      queued = false;
      // starts when the deck's top is 80% down the screen, done at 35%
      const p = clamp01((innerHeight * 0.8 - deckEl.getBoundingClientRect().top) / (innerHeight * 0.45));
      const t = [ease(clamp01(p / 0.5)), ease(clamp01((p - 0.5) / 0.5))];  // card 2 arrives, then card 3
      const move = [0, t[0], t[1]];
      let bottom = 0;
      cards.forEach((c, i) => {
        const covered = t.slice(i).reduce((a, b) => a + b, 0);            // cards now lying on top of this one
        const y = nat[i] + (fin[i] - nat[i]) * move[i];
        bottom = Math.max(bottom, y + hs[i]);
        c.style.setProperty('--y', y.toFixed(1) + 'px');
        c.style.setProperty('--s', (1 - 0.045 * covered).toFixed(4));
        c.style.setProperty('--b', (1 - 0.05 * covered).toFixed(4));
      });
      // the list closes up under the deck as it forms, so no empty gap is left
      deckEl.style.setProperty('--stage-h', bottom.toFixed(1) + 'px');
    };
    const req = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
    let rt; const onResize = () => { clearTimeout(rt); rt = setTimeout(measure, 120); };
    measure();
    addEventListener('load', measure);              // fonts and logos can change card heights
    addEventListener('scroll', req, { passive: true });
    addEventListener('resize', onResize);
  }

  // ---- Page transitions between the site's own pages ----
  document.addEventListener('click', e => {
    const a = e.target.closest('a');
    if (!a || reduceMotion) return;
    const href = a.getAttribute('href') || '';
    const internalPage = /^[\w-]+\.html(#.*)?$/.test(href);
    if (!internalPage || a.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    document.body.classList.add('leaving');
    setTimeout(() => { window.location.href = href; }, 260);
  });
  // Coming back with the browser's Back button: undo the fade-out
  window.addEventListener('pageshow', () => document.body.classList.remove('leaving'));
})();
