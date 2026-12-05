// Contours gribouillés à la main + effet « saccadé » (boil) façon animation image par image.
// Toute boîte avec la classe .sk reçoit : une ombre, un fond et 2 à 3 traits de contour
// tremblants, redessinés en 3 versions qui alternent.
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const FRAMES = 3;
  const INK = '#1d1a17';

  // filtres pour faire trembler l'écriture (3 graines = 3 images)
  const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
    ${[3, 11, 27].map((seed, i) => `<filter id="boil${i}" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="${seed}"/>
      <feDisplacementMap in="SourceGraphic" scale="3.2" xChannelSelector="R" yChannelSelector="G"/>
    </filter>`).join('')}
  </svg>`;
  document.body.insertAdjacentHTML('afterbegin', defs);

  // petit générateur aléatoire reproductible (même gribouillis pour une même boîte)
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }

  // points le long d'un rectangle aux coins arrondis, avec tremblement
  function outline(w, h, r, amp, rand, overshoot) {
    const pts = [];
    const corner = Math.min(r, w / 2, h / 2);
    const step = 34;
    const per = 2 * (w + h);
    const n = Math.max(12, Math.round(per / step));
    let drift = 0;
    const total = Math.round(n * (1 + overshoot));
    const start = rand() * per;
    for (let i = 0; i <= total; i++) {
      const d = (start + (i / n) * per) % per;
      let x, y, nx, ny;
      if (d < w) { x = d; y = 0; nx = 0; ny = -1; }
      else if (d < w + h) { x = w; y = d - w; nx = 1; ny = 0; }
      else if (d < 2 * w + h) { x = w - (d - w - h); y = h; nx = 0; ny = 1; }
      else { x = 0; y = h - (d - 2 * w - h); nx = -1; ny = 0; }
      // arrondir les coins
      const cx = Math.min(Math.max(x, corner), w - corner);
      const cy = Math.min(Math.max(y, corner), h - corner);
      const dx = x - cx, dy = y - cy, dist = Math.hypot(dx, dy);
      if (dist > corner) { x = cx + (dx / dist) * corner; y = cy + (dy / dist) * corner; }
      drift = drift * 0.72 + (rand() - 0.5) * amp;
      pts.push([x + nx * drift + (rand() - 0.5) * amp * 0.4, y + ny * drift + (rand() - 0.5) * amp * 0.4]);
    }
    return pts;
  }

  // courbe lisse passant par les points (Catmull-Rom -> Bézier)
  function smooth(pts, close) {
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return close ? d + 'Z' : d;
  }

  function el(tag, attrs) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }

  let uid = 1;
  function draw(box) {
    const w = box.offsetWidth, h = box.offsetHeight;
    if (!w || !h) return;
    if (box._skSize === w + 'x' + h) return;
    box._skSize = w + 'x' + h;
    if (!box._skSeed) box._skSeed = uid++ * 7919;
    const minDim = Math.min(w, h);
    const big = minDim > 90;
    const r = parseFloat(box.dataset.skRadius || (big ? 20 : 12));
    const amp = parseFloat(box.dataset.skAmp || Math.min(6.5, Math.max(1.8, minDim * 0.05)));
    const strokes = Number(box.dataset.skStrokes || (big ? 3 : 2));
    const shadow = box.dataset.skShadow !== 'none' ? Number(box.dataset.skShadow || (big ? 5 : 3)) : 0;
    const fill = getComputedStyle(box).getPropertyValue('--sk-fill').trim() || '#e5e4df';

    let svg = box.querySelector(':scope > svg.sk-svg');
    if (!svg) {
      svg = el('svg', { class: 'sk-svg', 'aria-hidden': 'true' });
      box.prepend(svg);
    }
    svg.setAttribute('viewBox', `-12 -12 ${w + 24} ${h + 24}`);
    svg.replaceChildren();
    for (let f = 0; f < FRAMES; f++) {
      const rand = rng(box._skSeed + f * 101);
      const g = el('g', { class: 'sk-f' });
      g.style.animationDelay = `${-f * 0.16}s`;
      if (shadow) {
        const sp = outline(w, h, r, amp * 0.6, rand, 0).map(([x, y]) => [x + shadow, y + shadow + 1]);
        g.append(el('path', { d: smooth(sp, true), fill: INK }));
      }
      g.append(el('path', { d: smooth(outline(w, h, r, amp * 0.5, rand, 0), true), fill }));
      for (let s = 0; s < strokes; s++) {
        const pts = outline(w, h, r, amp * (1 + s * 0.6), rand, 0.08 + rand() * 0.18);
        g.append(el('path', {
          d: smooth(pts, false), fill: 'none', stroke: INK,
          'stroke-width': (s === 0 ? 2.3 : 1.3 + rand() * 0.6).toFixed(2),
          'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: s === 0 ? 1 : 0.85,
        }));
      }
      svg.append(g);
    }
  }

  const ro = new ResizeObserver((entries) => entries.forEach((e) => draw(e.target)));
  function attach(box) {
    if (box._skOn) return;
    box._skOn = true;
    box.classList.add('sk-on');
    ro.observe(box);
    draw(box);
  }
  const SEL = '.sk, .card, button:not(.plain), .count, .tag, .stat, .toast, .msg, .pill, .banner, .help';
  const SKIP = '.tools button, .no-sk';
  function scan(root) {
    if (root.nodeType !== 1) return;
    if (root.matches(SEL) && !root.matches(SKIP)) attach(root);
    root.querySelectorAll(SEL).forEach((b) => { if (!b.matches(SKIP)) attach(b); });
  }
  scan(document.body);
  new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach(scan)))
    .observe(document.body, { childList: true, subtree: true });
  // la police manuscrite change la taille des boîtes une fois chargée
  document.fonts?.ready.then(() => document.querySelectorAll('.sk-on').forEach((b) => { b._skSize = ''; draw(b); }));
})();
