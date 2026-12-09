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

  // ---- "How I work": the light walks through the four steps; hover, tap or
  // focus a step to jump to it (auto-play pauses while you're on one) ----
  const flow = document.querySelector('[data-flow]');
  if (flow) {
    const steps = [...flow.querySelectorAll('.step')];
    let active = 0, timer = null, hold = false;
    const setStep = i => {
      active = i;
      flow.style.setProperty('--a', i);
      steps.forEach((s, j) => { s.classList.toggle('active', j === i); s.classList.toggle('done', j < i); });
    };
    const play = () => { if (reduceMotion || timer) return; timer = setInterval(() => { if (!hold) setStep((active + 1) % steps.length); }, 2600); };
    const stop = () => { clearInterval(timer); timer = null; };
    steps.forEach((s, i) => {
      s.addEventListener('mouseenter', () => { hold = true; setStep(i); });
      s.addEventListener('mouseleave', () => { hold = false; });
      s.addEventListener('focus', () => { hold = true; setStep(i); });
      s.addEventListener('blur', () => { hold = false; });
      s.addEventListener('click', () => setStep(i));
      s.addEventListener('keydown', e => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); steps[(i + 1) % steps.length].focus(); }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); steps[(i + steps.length - 1) % steps.length].focus(); }
      });
    });
    setStep(0);
    new IntersectionObserver(([e]) => (e.isIntersecting ? play() : stop()), { threshold: 0.3 }).observe(flow);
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
