const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = matchMedia('(max-width: 999px)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const SVG = 'http://www.w3.org/2000/svg';

/* مقارنة Lace وTasty */
(() => {
  const box = $('#compare'), grip = $('.grip', box), btns = $$('.compare-bar>button');
  let x = 50, raf;
  const set = v => {
    x = clamp(v, 0, 100); box.style.setProperty('--x', x + '%');
    grip.setAttribute('aria-valuenow', Math.round(x));
    grip.setAttribute('aria-valuetext', x < 12 ? 'Lace' : x > 88 ? 'Tasty' : 'التصميمان معاً');
    btns.forEach(b => b.classList.toggle('on', Math.abs(+b.dataset.to - x) < 12));
  };
  const go = (to, ms = 700) => {
    cancelAnimationFrame(raf); if (calm) return set(to);
    const from = x, t0 = performance.now();
    const step = t => { const k = clamp((t - t0) / ms, 0, 1), e = 1 - (1 - k) ** 3; set(from + (to - from) * e); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  };
  const at = e => { const r = box.getBoundingClientRect(); return (e.clientX - r.left) / r.width * 100; };
  let drag = false;
  box.addEventListener('pointerdown', e => { drag = true; cancelAnimationFrame(raf); box.setPointerCapture(e.pointerId); if (e.pointerType === 'mouse' || e.target.closest('.grip')) set(at(e)); });
  box.addEventListener('pointermove', e => { if (drag) set(at(e)); });
  ['pointerup', 'pointercancel'].forEach(n => box.addEventListener(n, () => drag = false));
  grip.addEventListener('keydown', e => {
    const d = { ArrowLeft: -5, ArrowRight: 5, Home: -100, End: 100 }[e.key]; if (d) { e.preventDefault(); set(x + d); }
  });
  btns.forEach(b => b.addEventListener('click', () => go(+b.dataset.to)));
  $('#scene-zoom').addEventListener('click', () => Viewer.open(x > 50 ? 'img/scene_tasty.webp' : 'img/scene_lace.webp', 'مجموعة البكيني'));
  $('#trio-zoom').addEventListener('click', () => Viewer.open('img/scrubs.webp', 'تصاميم مقشر السكر الخمسة'));
  set(12); setTimeout(() => go(50, 1400), 500);
})();

/* لوحات الشرح */
class Stage {
  constructor(el) {
    this.el = el; this.g = GROUPS[el.dataset.group]; this.i = 0; this.on = -1;
    const g = this.g, first = g.items[0];
    el.style.setProperty('--ink', g.ink); el.style.setProperty('--bg', first.bg || g.bg);
    const tabs = g.items.length > 1 ? `<div class="tabs" role="tablist" aria-label="منتجات ${g.title}">${g.items.map((p, i) => `<button class="tab" role="tab" id="t-${p.id}" aria-selected="${!i}" tabindex="${i ? -1 : 0}" aria-label="${p.ar}"><img src="img/${p.id}.webp" alt="" loading="lazy"><span>${p.name}</span></button>`).join('')}</div>` : '';
    const vars = first.variants ? `<div class="variants" role="group" aria-label="لون اللوتس على الغطاء">${first.variants.map((v, i) => `<button aria-pressed="${!i}" data-v="${v[0]}">${v[1]}</button>`).join('')}</div>` : '';
    el.innerHTML = `<div class="st-head"><h2>${g.title}${g.sub ? `<small dir="ltr">${g.sub}</small>` : ''}</h2><p>${g.intro}</p>${tabs}${vars}</div>
      <div class="board"><div class="fig"><div class="shade"></div></div><svg class="wires" aria-hidden="true"></svg><ul class="tags"></ul></div>
      <div class="st-foot"><p class="hint"></p><span class="meta"></span><button class="zoom">كبّر الصورة</button></div>`;
    this.board = $('.board', el); this.fig = $('.fig', el); this.wires = $('.wires', el); this.tags = $('.tags', el);
    this.src = first.id;
    this.tabs = $$('.tab', el);
    this.tabs.forEach((t, i) => {
      t.addEventListener('click', () => this.show(i));
      t.addEventListener('keydown', e => {
        const d = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (!d) return; e.preventDefault();
        const n = (i + d + this.tabs.length) % this.tabs.length; this.show(n); this.tabs[n].focus();
      });
    });
    $$('.variants button', el).forEach(b => b.addEventListener('click', () => {
      $$('.variants button', el).forEach(o => o.setAttribute('aria-pressed', o === b));
      this.swap(b.dataset.v); this.crops();
    }));
    $('.st-foot .zoom', el).addEventListener('click', () => Viewer.open(`img/${this.src}.webp`, this.item.name));
    /* الخط مخفي دائماً، ولا يظهر إلا عند المرور على وصف أو على جزء من العبوة */
    this.board.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !narrow.matches) this.focus(this.at(e)); });
    this.board.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !narrow.matches) this.focus(-1); });
    this.board.addEventListener('pointerdown', e => { this.touch = e.pointerType !== 'mouse'; });
    this.board.addEventListener('click', e => {
      if (e.target.closest('a') || !(this.touch || narrow.matches)) return;
      const k = this.at(e), n = k === this.on ? -1 : k; this.focus(n);
      if (n >= 0 && narrow.matches) this.center(n);
    });
    let tick; this.tags.addEventListener('scroll', () => {
      if (!narrow.matches || performance.now() < this.hold) return;
      cancelAnimationFrame(tick); tick = requestAnimationFrame(() => this.follow());
    }, { passive: true });
    this.show(0);
  }
  get item() { return this.g.items[this.i]; }
  show(i) {
    this.i = i; const p = this.item;
    this.tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; });
    this.el.style.setProperty('--bg', p.bg || this.g.bg);
    $('.meta', this.el).textContent = `${p.name} ${p.size}`;
    this.on = -1; this.hold = performance.now() + 400; this.board.classList.remove('focus');
    this.tags.innerHTML = p.pts.map((q, k) => `<li class="tag" data-k="${k}" tabindex="0"><div class="crop"></div><h3>${q[3]}</h3><p>${q[4]}</p></li>`).join('');
    this.swap(p.variants ? this.src : p.id);
    $$('.tag', this.tags).forEach((t, k) => { t.addEventListener('focus', () => { if (t.matches(':focus-visible')) this.focus(k); }); t.addEventListener('blur', () => this.focus(-1)); });
    this.tags.scrollLeft = 0;
    this.layout(); this.crops();
  }
  swap(id) {
    const old = $$('img', this.fig), im = new Image();
    im.alt = `${this.g.title}، ${this.item.ar || this.item.name}`; im.style.opacity = 0; im.src = `img/${id}.webp`; im.decoding = 'async';
    im.addEventListener('click', () => { if (!this.touch && !narrow.matches) Viewer.open(im.src, im.alt); });
    this.fig.append(im); this.src = id; this.place(im);
    const ready = () => { requestAnimationFrame(() => { im.style.opacity = 1; old.forEach(o => { o.style.opacity = 0; setTimeout(() => o.remove(), 460); }); }); };
    im.decode ? im.decode().then(ready, ready) : im.onload = ready;
  }
  place(im) { const b = this.box; if (b && im) Object.assign(im.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }); }
  layout() {
    const p = this.item, W = this.board.clientWidth, small = narrow.matches;
    this.fig.style.height = small ? Math.min(innerHeight * .54, 470, W * .88 / p.r + 40) + 'px' : '';
    const H = small ? this.fig.clientHeight : this.board.clientHeight;
    const pad = parseFloat(getComputedStyle(this.el).getPropertyValue('--pad')) || 0;
    const edge = small ? 0 : parseFloat(getComputedStyle(this.board).paddingLeft);
    const maxW = small ? W * .88 : Math.min(W * (p.r > 1 ? .47 : .42), 660), maxH = small ? H - 14 : H - 26;
    const w = Math.min(maxW, maxH * p.r), h = w / p.r;
    this.box = { x: (W - w) / 2, y: small ? (H - h) / 2 : (H - h) / 2 - 4, w, h };
    $$('img', this.fig).forEach(im => this.place(im));
    const s = $('.shade', this.fig), flat = /soap/.test(p.id);
    Object.assign(s.style, { left: this.box.x - w * .04 + 'px', width: w * 1.08 + 'px', top: this.box.y + h - (flat ? h * .02 : Math.max(12, w * .055)) + 'px', height: Math.max(22, w * (flat ? .06 : .11)) + 'px' });
    const A = p.pts.map(q => ({ x: this.box.x + q[1] * w, y: this.box.y + q[2] * h, side: q[0] })); this.A = A;
    this.wires.innerHTML = '';
    const tags = $$('.tag', this.tags);
    this.lines = A.map(() => { const g = document.createElementNS(SVG, 'g'), a = document.createElementNS(SVG, 'path'), b = document.createElementNS(SVG, 'path'); const c = document.createElementNS(SVG, 'circle'); a.setAttribute('class', 'halo'); c.setAttribute('r', 3); g.append(a, b, c); this.wires.append(g); return g; });
    const wire = (k, d) => { $$('path', this.lines[k]).forEach(q => q.setAttribute('d', d)); const c = $('circle', this.lines[k]); c.setAttribute('cx', A[k].x); c.setAttribute('cy', A[k].y); };
    if (small) {
      /* على الجوال يصعد الخط بجانب العبوة لا فوقها */
      tags.forEach(t => t.removeAttribute('style'));
      const br = this.board.getBoundingClientRect(), y0 = tags[0].getBoundingClientRect().top - br.top, m = (W - tags[0].offsetWidth) / 2;
      A.forEach((q, k) => { const l = q.side === 'l', gx = l ? Math.max(7, this.box.x - 12) : Math.min(W - 7, this.box.x + w + 12); wire(k, `M${l ? m : W - m} ${y0}L${gx} ${y0 - 20}V${q.y}H${q.x}`); });
      return;
    }
    const col = (W - w) / 2 - edge, tw = clamp(col - 54, 190, 316); this.board.style.setProperty('--tw', tw + 'px');
    ['r', 'l'].forEach(side => {
      const L = tags.map((t, k) => ({ t, k, a: A[k], h: 0 })).filter(o => o.a.side === side).sort((m, n) => m.a.y - n.a.y);
      L.forEach(o => { o.t.style.left = side === 'l' ? edge + 'px' : W - edge - tw + 'px'; o.t.style.right = 'auto'; o.h = o.t.offsetHeight; o.rule = $('h3', o.t).offsetHeight; });
      const total = L.reduce((s, o) => s + o.h, 0), gap = clamp((H - total) / Math.max(1, L.length), 10, 30);
      let y = 0; L.forEach(o => { o.y = Math.max(y, o.a.y - o.rule - 10); y = o.y + o.h + gap; });
      let lim = H; [...L].reverse().forEach(o => { o.y = Math.min(o.y, lim - o.h); lim = o.y - gap; });
      if (L.length && L[0].y < 0) { let s = 0; L.forEach(o => { o.y = Math.max(o.y, s); s = o.y + o.h + 8; }); }
      L.forEach(o => {
        o.t.style.top = o.y + 'px';
        const ry = o.y + o.rule - .8, ix = side === 'l' ? edge + tw : W - edge - tw, k = side === 'l' ? 1 : -1;
        const gx = side === 'l' ? this.box.x - 16 : this.box.x + w + 16;
        wire(o.k, `M${ix} ${ry}h${k * 10}L${gx} ${o.a.y}H${o.a.x}`);
      });
    });
  }
  at(e) {
    const t = e.target.closest('.tag'); if (t) return +t.dataset.k;
    const r = this.board.getBoundingClientRect(), b = this.box, x = (e.clientX - r.left - b.x) / b.w, y = (e.clientY - r.top - b.y) / b.h;
    if (x < 0 || x > 1 || y < 0 || y > 1) return -1;
    let best = -1, size = 9, near = .05 * b.h, nk = -1;
    this.item.pts.forEach((q, k) => q[5].forEach(([x0, y0, x1, y1]) => {
      const dx = Math.max(x0 - x, 0, x - x1) * b.w, dy = Math.max(y0 - y, 0, y - y1) * b.h, d = Math.hypot(dx, dy), s = (x1 - x0) * (y1 - y0);
      if (!d) { if (s < size) { size = s; best = k; } } else if (d < near) { near = d; nk = k; }
    }));
    return best >= 0 ? best : nk;
  }
  focus(k) {
    if (k === this.on) return; this.on = k; this.board.classList.toggle('focus', k >= 0);
    $$('.tag', this.board).forEach(n => n.classList.toggle('on', +n.dataset.k === k));
    this.lines.forEach((g, n) => g.classList.toggle('on', n === k));
    if (k < 0 || calm) return;
    $$('path', this.lines[k]).forEach(q => { const l = q.getTotalLength(); q.animate([{ strokeDasharray: l, strokeDashoffset: l }, { strokeDasharray: l, strokeDashoffset: 0 }], { duration: 280, easing: 'cubic-bezier(.22,.8,.3,1)' }); });
    $('circle', this.lines[k]).animate([{ opacity: 0 }, { opacity: 0, offset: .7 }, { opacity: 1 }], { duration: 320 });
  }
  crop(el, k, z, R) {
    const [x0, y0, x1, y1] = this.item.pts[k][5][0], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = this.box.w * z, h = this.box.h * z;
    el.style.backgroundImage = `url(img/${this.src}.webp)`; el.style.backgroundSize = `${w}px ${h}px`;
    el.style.backgroundPosition = `${R - 2 - cx * w}px ${R - 2 - cy * h}px`;
  }
  crops() { $$('.crop', this.tags).forEach((c, k) => this.crop(c, k, this.box.w < 150 ? 2.6 : 1.7, 46)); }
  center(k) {
    const t = $$('.tag', this.tags)[k], r = t.getBoundingClientRect(); this.hold = performance.now() + 700;
    this.tags.scrollBy({ left: r.left + r.width / 2 - innerWidth / 2, behavior: calm ? 'auto' : 'smooth' });
  }
  follow() {
    let best = 0, bd = 1e9;
    $$('.tag', this.tags).forEach((t, k) => { const r = t.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - innerWidth / 2); if (d < bd) { bd = d; best = k; } });
    this.focus(best);
  }
}
const stages = $$('.stage').map(el => new Stage(el));
const hints = () => $$('.hint').forEach(h => h.textContent = matchMedia('(hover: hover)').matches && !narrow.matches ? 'مرّر المؤشر على وصف أو على جزء من العبوة ليظهر الخط' : 'اضغط على جزء من العبوة أو اسحب الأوصاف ليظهر الخط'); hints(); narrow.addEventListener('change', hints);
const relayout = () => stages.forEach(s => { s.hold = performance.now() + 400; s.focus(-1); s.layout(); s.crops(); });
let rz, lastW = innerWidth; addEventListener('resize', () => { if (narrow.matches && innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rz); rz = setTimeout(relayout, 120); });
document.fonts.ready.then(relayout);

/* عائلات الألوان */
(() => {
  const fig = $('.range-fig'), g = $('#fshapes'), bs = $$('.fam button');
  bs.forEach(b => b.addEventListener('click', () => {
    bs.forEach(o => o.setAttribute('aria-pressed', o === b)); const f = b.dataset.fam;
    if (f) g.innerHTML = FAMILIES[f].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="40"/>`).join('');
    fig.classList.toggle('dim', !!f);
    if (f && narrow.matches) fig.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }));
  $('.range .zoom').addEventListener('click', e => Viewer.open(e.target.dataset.zoom, e.target.dataset.alt));
})();

/* مقارنة الخط */
(() => {
  const w = $('#words'), en = $('.w-en', w), th = $('.w-th', w), svg = $('svg', w), inp = $('#blur'), bs = $$('.pairs button');
  const P = [[.622, .41, .566, .49, .036], [.685, .115, .672, .1, .036], [.262, .9, .32, .44, .04]]; let k = 0;
  const line = () => {
    const [ax, ay, bx, by, r] = P[k], W = w.clientWidth, R = Math.max(13, r * W);
    const A = [en.offsetLeft + ax * en.clientWidth, en.offsetTop + ay * en.clientHeight], B = [th.offsetLeft + bx * th.clientWidth, th.offsetTop + by * th.clientHeight];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
    [['.r1', A], ['.r2', B]].forEach(([s, c]) => { const e = $(s, svg); e.setAttribute('cx', c[0]); e.setAttribute('cy', c[1]); e.setAttribute('r', R); });
    $('.lk', svg).setAttribute('d', L > 2 * R ? `M${A[0] + u[0] * R} ${A[1] + u[1] * R}L${B[0] - u[0] * R} ${B[1] - u[1] * R}` : '');
  };
  const blur = () => { const v = +inp.value / 100; w.style.setProperty('--b', ((1 - v) ** 1.4 * w.clientWidth / 50).toFixed(2) + 'px'); w.style.setProperty('--o', v > .8 ? 1 : 0); };
  inp.addEventListener('input', blur);
  bs.forEach((b, n) => b.addEventListener('click', () => { k = n; bs.forEach(o => o.setAttribute('aria-pressed', o === b)); inp.value = 100; blur(); line(); }));
  addEventListener('resize', () => { line(); blur(); }); [en, th].forEach(i => i.addEventListener('load', line)); line(); blur();
})();

/* عارض التكبير */
const Viewer = (() => {
  const d = $('#viewer'), st = $('.v-stage', d), im = $('img', st); let s = 1, x = 0, y = 0, fit = 1; const pt = new Map(); let gap = 0;
  const put = () => { im.style.transform = `translate(${x}px,${y}px) scale(${s})`; };
  const bound = () => { const W = st.clientWidth, H = st.clientHeight, w = im.naturalWidth * s, h = im.naturalHeight * s; x = w <= W ? (W - w) / 2 : clamp(x, W - w, 0); y = h <= H ? (H - h) / 2 : clamp(y, H - h, 0); };
  const zoom = (f, cx = st.clientWidth / 2, cy = st.clientHeight / 2) => { const n = clamp(s * f, fit, Math.max(fit * 8, 1.5)); x = cx - (cx - x) * n / s; y = cy - (cy - y) * n / s; s = n; bound(); put(); };
  const reset = () => { fit = s = Math.min(st.clientWidth / im.naturalWidth, (st.clientHeight - 90) / im.naturalHeight); bound(); y = Math.max(10, (st.clientHeight - 80 - im.naturalHeight * s) / 2); put(); };
  im.addEventListener('load', reset);
  st.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0016), e.clientX, e.clientY); }, { passive: false });
  st.addEventListener('dblclick', e => s > fit * 1.2 ? reset() : zoom(3, e.clientX, e.clientY));
  st.addEventListener('pointerdown', e => { st.setPointerCapture(e.pointerId); pt.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
  st.addEventListener('pointermove', e => {
    const o = pt.get(e.pointerId); if (!o) return; const n = [e.clientX, e.clientY]; pt.set(e.pointerId, n);
    if (pt.size === 1) { x += n[0] - o[0]; y += n[1] - o[1]; bound(); put(); }
    else { const [a, b] = [...pt.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(g / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = g; }
  });
  ['pointerup', 'pointercancel'].forEach(n => st.addEventListener(n, e => { pt.delete(e.pointerId); gap = 0; }));
  d.addEventListener('click', e => { const v = e.target.dataset.v; if (v === 'in') zoom(1.6); if (v === 'out') zoom(1 / 1.6); if (v === 'close') d.close(); });
  d.addEventListener('close', () => { document.documentElement.style.overflow = ''; });
  addEventListener('resize', () => { if (d.open) reset(); });
  return { open(src, alt) { im.alt = alt || ''; d.showModal(); document.documentElement.style.overflow = 'hidden'; if (im.src.endsWith(src.replace(/^.*img/, 'img')) && im.naturalWidth) reset(); else im.src = src; } };
})();

/* القسم الحالي في الشريط العلوي */
(() => {
  const map = { lace: 'lace', tasty: 'tasty', range: 'tasty', scrub: 'scrub', emerald: 'scrub', leaf: 'scrub', thai: 'scrub', orchid: 'scrub', chiangmai: 'scrub', type: 'type' }, nav = $('.top nav');
  const o = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; $$('a', nav).forEach(a => { const c = a.hash === '#' + map[e.target.id]; c ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); });
  }), { rootMargin: '-45% 0px -50% 0px' });
  $$('main>section').forEach(s => o.observe(s));
})();
