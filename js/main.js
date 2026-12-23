(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  $('#year').textContent = new Date().getFullYear();

  $('#theme').addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch (e) {}
  });

  const menu = $('#menu'), burger = $('#burger');
  const setMenu = open => {
    menu.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', open);
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };
  burger.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  // Show images/profile.jpg automatically once it has been uploaded
  $$('[data-photo]').forEach(img => {
    const test = new Image();
    test.onload = () => { img.src = img.dataset.photo; };
    test.src = img.dataset.photo;
  });

  // Gallery and lightbox
  const gallery = $('#gallery');
  if (gallery && typeof WORKS !== 'undefined') {
    const box = document.createElement('dialog');
    box.className = 'lightbox';
    box.innerHTML = '<button class="icon-btn close" aria-label="Close">✕</button><div class="media"></div><div class="info"><button class="icon-btn prev" aria-label="Previous">←</button><div><h3></h3><p></p></div><button class="icon-btn next" aria-label="Next">→</button></div>';
    document.body.appendChild(box);
    let visible = [], at = 0;

    const show = i => {
      at = (i + visible.length) % visible.length;
      const w = visible[at], media = $('.media', box);
      let el;
      if (w.youtube) {
        el = document.createElement('iframe');
        el.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(w.youtube);
        el.allow = 'autoplay; fullscreen; picture-in-picture';
        el.allowFullscreen = true;
      } else {
        el = document.createElement('img');
        el.src = w.image;
      }
      el.title = el.alt = w.title;
      media.replaceChildren(el);
      $('h3', box).textContent = w.title;
      $('p', box).textContent = w.text;
    };

    const render = filter => {
      const limit = +gallery.dataset.limit || WORKS.length;
      visible = WORKS.filter(w => filter === 'all' || w.category === filter).slice(0, limit);
      gallery.replaceChildren(...visible.map((w, i) => {
        const b = document.createElement('button');
        b.className = 'tile';
        const img = document.createElement('img');
        img.src = w.image; img.alt = ''; img.loading = 'lazy';
        const cap = document.createElement('span');
        cap.textContent = w.title;
        b.append(img, cap);
        b.addEventListener('click', () => { show(i); box.showModal(); });
        return b;
      }));
      const empty = $('#empty');
      if (empty) empty.hidden = visible.length > 0;
    };

    $('.close', box).onclick = () => box.close();
    $('.prev', box).onclick = () => show(at - 1);
    $('.next', box).onclick = () => show(at + 1);
    box.addEventListener('click', e => { if (e.target === box) box.close(); });
    box.addEventListener('close', () => $('.media', box).replaceChildren()); // stops video
    box.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') show(at - 1);
      if (e.key === 'ArrowRight') show(at + 1);
    });

    const buttons = $$('.filters button');
    const select = key => {
      if (!buttons.some(b => b.dataset.filter === key)) key = 'all';
      buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === key));
      render(key);
    };
    buttons.forEach(b => b.addEventListener('click', () => select(b.dataset.filter)));
    select(new URLSearchParams(location.search).get('c') || 'all');
  }

  // Reveal on scroll
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); }
  }), { threshold: .1 });
  $$('.reveal').forEach(el => io.observe(el));

  // Contact form
  const form = $('#form');
  if (form) form.addEventListener('submit', e => {
    e.preventDefault();
    const d = new FormData(form);
    const subject = `${d.get('service')} enquiry from ${d.get('name')}`;
    location.href = `mailto:hello@definesha.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(d.get('message'))}`;
  });
  const copy = $('#copy');
  if (copy) copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(copy.dataset.email); copy.textContent = 'Copied ✓'; }
    catch (e) { copy.textContent = 'Copy failed'; }
  });

  // Rotating 3D wireframe torus (plain canvas)
  const canvas = $('#wire');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    const U = 36, V = 14;
    const pts = [];
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
      const u = i / U * Math.PI * 2, v = j / V * Math.PI * 2, r = 1 + .38 * Math.cos(v);
      pts.push([r * Math.cos(u), r * Math.sin(u), .38 * Math.sin(v)]);
    }
    let t = 0;
    const draw = () => {
      const size = canvas.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(size * dpr)) canvas.width = canvas.height = Math.round(size * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const p = pts.map(([x, y, z]) => {
        const a = .9 + Math.sin(t * .6) * .3, b = t * .5;
        const y1 = y * Math.cos(a) - z * Math.sin(a), z1 = y * Math.sin(a) + z * Math.cos(a);
        const x2 = x * Math.cos(b) + z1 * Math.sin(b), z2 = -x * Math.sin(b) + z1 * Math.cos(b);
        const s = size * .33 * 4 / (4 - z2);
        return [size / 2 + x2 * s, size / 2 + y1 * s];
      });
      ctx.strokeStyle = getComputedStyle(root).getPropertyValue('--accent');
      ctx.globalAlpha = .35;
      ctx.beginPath();
      for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
        const k = i * V + j;
        for (const n of [((i + 1) % U) * V + j, i * V + (j + 1) % V]) {
          ctx.moveTo(...p[k]); ctx.lineTo(...p[n]);
        }
      }
      ctx.stroke();
      if (!calm) { t += .008; requestAnimationFrame(draw); }
    };
    draw();
  }
})();
