// THE GREAT WAR:WW2 — 지도 그리기 (확대·이동, 영토 색, 부대 칩, 강조, 화살표)
(function () {
  const GW = window.GW;
  const MAP = window.GW_MAP;
  const NS = 'http://www.w3.org/2000/svg';
  const MV = GW.MapView = {};
  let svg, vp, layers = {}, view = { x: 0, y: 0, k: 1 }, fitK = 1, handlers = {}, st = null;
  const pathEl = {};

  const millerY = lat => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * Math.PI / 180));
  const K = MAP.W / (2 * Math.PI), YTOP = millerY(80);
  const proj = (lon, lat) => [(lon - MAP.LON0) / 360 * MAP.W, (YTOP - millerY(lat)) * K];

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  MV.init = function (svgEl, h) {
    svg = svgEl; handlers = h;
    svg.setAttribute('viewBox', `0 0 ${svg.clientWidth || 1000} ${svg.clientHeight || 600}`);
    const sym = Object.keys(GW.UNIT_ART).map(t => `<symbol id="sym-${t}" viewBox="0 0 64 64">${GW.UNIT_ART[t]}</symbol>`).join('');
    svg.innerHTML = `<defs>
      <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="${GW.NEU_COLOR}"/><path d="M0 0v6" stroke="#9c937a" stroke-width="1.6"/></pattern>
      <pattern id="paper" width="256" height="256" patternUnits="userSpaceOnUse"><image href="${GW.paperTexture()}" width="256" height="256"/></pattern>
      <radialGradient id="ocean" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#2f5f78"/><stop offset=".7" stop-color="#21465c"/><stop offset="1" stop-color="#163244"/></radialGradient>
      <pattern id="waves" width="40" height="16" patternUnits="userSpaceOnUse"><path d="M0 8 q5 -4 10 0 t10 0 t10 0 t10 0" fill="none" stroke="#b8e0ee" stroke-opacity=".07" stroke-width="1"/></pattern>
      <marker id="arrowhead" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker>
      ${sym}
    </defs>`;
    vp = el('g', { id: 'viewport' }, svg);
    el('rect', { x: -40, y: -40, width: MAP.W + 80, height: MAP.H + 80, fill: 'url(#ocean)' }, vp);
    el('rect', { x: -40, y: -40, width: MAP.W + 80, height: MAP.H + 80, fill: 'url(#waves)' }, vp);
    // 경위선
    const grat = el('g', { stroke: '#cfe8f0', 'stroke-opacity': .1, 'stroke-width': .6, fill: 'none' }, vp);
    for (let lon = -165; lon <= 185; lon += 15) { const [x] = proj(lon, 0); el('path', { d: `M${x} 0V${MAP.H}` }, grat); }
    for (let lat = -45; lat <= 75; lat += 15) { const [, y] = proj(0, lat); el('path', { d: `M0 ${y}H${MAP.W}`, 'stroke-dasharray': lat === 0 ? '' : '4 6' }, grat); }
    for (const k of ['seas', 'lands', 'paper', 'hl', 'labels', 'marks', 'units', 'fx']) layers[k] = el('g', { id: 'ly-' + k }, vp);
    el('rect', { x: 0, y: 0, width: MAP.W, height: MAP.H, fill: 'url(#paper)', 'pointer-events': 'none', opacity: .55, style: 'mix-blend-mode:multiply' }, layers.paper);
    for (const r of MAP.regions) {
      const p = el('path', { d: r.d, 'data-id': r.id, class: r.k === 'S' ? 'sea' : ('land' + (r.isl ? ' isl' : '')), 'fill-rule': 'evenodd' }, r.k === 'S' ? layers.seas : layers.lands);
      pathEl[r.id] = p;
    }
    // 지명
    for (const r of MAP.regions) {
      if (r.k === 'S') el('text', { x: r.lx, y: r.ly - 9, class: 'sea-name' }, layers.labels).textContent = r.n;
      else el('text', { x: r.lx, y: r.ly - 10, class: 'reg-name' }, layers.labels).textContent = r.n;
    }
    // 생산력 배지
    for (const r of MAP.regions) {
      if (r.k !== 'L') continue;
      const v = GW.value(r.id);
      if (!v || GW.TERR[r.id][0] === 'NEU') continue;
      const g = el('g', { class: 'val-badge', transform: `translate(${r.lx + 13} ${r.ly - 12})` }, layers.labels);
      el('circle', { r: 4.6 }, g);
      el('text', {}, g).textContent = v;
    }
    layers.labels.insertAdjacentHTML('beforeend', GW.mapCartouche(proj(-165, -46)[0], proj(-165, -46)[1]));
    bindInput();
    window.addEventListener('resize', () => { svg.setAttribute('viewBox', `0 0 ${svg.clientWidth} ${svg.clientHeight}`); computeFit(); apply(); });
    computeFit();
    MV.fit();
  };

  function computeFit() {
    const w = svg.clientWidth || 1000, h = svg.clientHeight || 600;
    fitK = Math.min(w / MAP.W, h / MAP.H);
  }
  function apply() {
    vp.setAttribute('transform', `translate(${view.x.toFixed(1)} ${view.y.toFixed(1)}) scale(${view.k.toFixed(4)})`);
    const zin = view.k / fitK;
    layers.labels.style.display = '';
    svg.classList.toggle('z-names', zin > 1.9);
    for (const t of layers.labels.querySelectorAll('.reg-name')) t.style.display = zin > 1.9 ? '' : 'none';
    for (const t of layers.labels.querySelectorAll('.sea-name')) t.style.display = zin > 2.4 ? '' : 'none';
    scheduleChips();
  }
  let chipTimer = null, lastChipK = 0;
  function scheduleChips() {
    clearTimeout(chipTimer);
    chipTimer = setTimeout(() => { if (Math.abs(view.k - lastChipK) / view.k > 0.05) { drawUnits(); drawMarks(); } }, 90);
  }
  MV.fit = function () {
    computeFit();
    const w = svg.clientWidth, h = svg.clientHeight;
    view.k = fitK; view.x = (w - MAP.W * fitK) / 2; view.y = (h - MAP.H * fitK) / 2;
    apply();
  };
  MV.focus = function (id, zoom) {
    const r = GW.REG[id];
    const w = svg.clientWidth, h = svg.clientHeight;
    view.k = Math.max(fitK, fitK * (zoom || 3.2));
    view.x = w / 2 - r.lx * view.k; view.y = h / 2 - r.ly * view.k;
    clamp(); apply();
  };
  MV.zoomBy = function (f, cx, cy) {
    const w = svg.clientWidth, h = svg.clientHeight;
    if (cx == null) { cx = w / 2; cy = h / 2; }
    const nk = Math.min(fitK * 14, Math.max(fitK * 0.9, view.k * f));
    view.x = cx - (cx - view.x) * nk / view.k;
    view.y = cy - (cy - view.y) * nk / view.k;
    view.k = nk; clamp(); apply();
  };
  function clamp() {
    const w = svg.clientWidth, h = svg.clientHeight;
    const mw = MAP.W * view.k, mh = MAP.H * view.k;
    const padX = w * 0.4, padY = h * 0.4;
    view.x = Math.min(padX, Math.max(w - mw - padX, view.x));
    view.y = Math.min(padY, Math.max(h - mh - padY, view.y));
  }

  // ---------- 입력 ----------
  function bindInput() {
    const pts = new Map();
    let down = null, dragged = false, pinch = null;
    const local = e => { const b = svg.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    svg.addEventListener('wheel', e => {
      e.preventDefault();
      const [x, y] = local(e);
      MV.zoomBy(Math.exp(-e.deltaY * 0.0016), x, y);
    }, { passive: false });
    svg.addEventListener('pointerdown', e => {
      svg.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, local(e));
      if (pts.size === 1) { down = { p: local(e), x: view.x, y: view.y, target: e.target }; dragged = false; }
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: view.k, cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 };
        dragged = true;
      }
    });
    svg.addEventListener('pointermove', e => {
      const p = local(e);
      if (pts.has(e.pointerId)) pts.set(e.pointerId, p);
      if (pinch && pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        MV.zoomBy((pinch.k * d / pinch.d) / view.k, pinch.cx, pinch.cy);
        return;
      }
      if (down && pts.size === 1) {
        const dx = p[0] - down.p[0], dy = p[1] - down.p[1];
        if (!dragged && Math.hypot(dx, dy) > 5) { dragged = true; svg.classList.add('dragging'); hideTip(); }
        if (dragged) { view.x = down.x + dx; view.y = down.y + dy; clamp(); apply(); }
        return;
      }
      // 마우스 올리기 → 정보 풍선
      const id = e.target && e.target.getAttribute && e.target.getAttribute('data-id');
      if (id && handlers.tooltip && e.pointerType === 'mouse') showTip(id, p);
      else hideTip();
    });
    const up = e => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 0) {
        svg.classList.remove('dragging');
        if (down && !dragged) {
          const t = document.elementFromPoint(e.clientX, e.clientY);
          const id = t && t.getAttribute && t.getAttribute('data-id');
          if (id && handlers.click) handlers.click(id);
          else if (handlers.click) handlers.click(null);
        }
        down = null;
      }
    };
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', e => { pts.delete(e.pointerId); down = null; pinch = null; svg.classList.remove('dragging'); });
    svg.addEventListener('pointerleave', hideTip);
  }
  const tip = () => document.getElementById('tooltip');
  function showTip(id, [x, y]) {
    const t = tip();
    t.innerHTML = handlers.tooltip(id);
    t.hidden = false;
    const w = svg.clientWidth;
    t.style.left = Math.min(x + 16, w - 270) + 'px';
    t.style.top = (y + 16) + 'px';
  }
  function hideTip() { const t = tip(); if (t) t.hidden = true; }

  // ---------- 그리기 ----------
  MV.render = function (state) {
    st = state;
    for (const r of MAP.regions) {
      if (r.k !== 'L') continue;
      const o = st.owner[r.id];
      const p = pathEl[r.id];
      if (o === 'NEU') { p.setAttribute('fill', 'url(#hatch)'); p.classList.add('neu'); continue; }
      p.setAttribute('fill', GW.POWERS[o].color);
    }
    drawMarks();
    drawUnits();
  };
  function drawMarks() {
    if (!st) return;
    const L = layers.marks;
    L.innerHTML = '';
    const s = Math.max(5, 13 / view.k * fitK * 0.55) ;
    const z = Math.min(1.4, Math.max(.55, 1 / (view.k / fitK) * 2.2));
    let h = '';
    for (const r of MAP.regions) {
      if (r.k !== 'L') continue;
      const x = r.lx - 14, y = r.ly - 12;
      if (st.fac[r.id]) h += `<use href="#sym-fac" x="${x - 6 * z}" y="${y - 6 * z}" width="${12 * z}" height="${12 * z}" style="color:${GW.POWERS[st.owner[r.id]] ? GW.POWERS[st.owner[r.id]].light : '#ccc'}" pointer-events="none"/>`;
      const capOf = GW.ORDER.find(q => GW.POWERS[q].cap === r.id);
      if (capOf) h += star(r.lx, r.ly - 21 * Math.max(.7, z), 7 * z, '#f5c84a', '#3a2a08');
      else if (GW.CITIES[r.id]) h += star(r.lx, r.ly - 20 * Math.max(.7, z), 4.6 * z, '#f3ead2', '#3a3428');
    }
    void s;
    L.innerHTML = h;
  }
  function star(cx, cy, r, fill, stroke) {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r;
      d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1);
    }
    return `<path d="${d}Z" fill="${fill}" stroke="${stroke}" stroke-width=".7" pointer-events="none"/>`;
  }
  function drawUnits() {
    if (!st) return;
    lastChipK = view.k;
    const s = Math.min(14, Math.max(4, 16 / view.k)); // 지도 단위 칩 크기 (확대하면 화면에서 약 16px)
    let h = '';
    for (const r of MAP.regions) {
      const us = st.units[r.id];
      if (!us.length) continue;
      const groups = new Map();
      for (const u of us) {
        const k = u.o + ':' + u.t;
        if (!groups.has(k)) groups.set(k, { o: u.o, t: u.t, n: 0, dmg: 0 });
        const g = groups.get(k); g.n++; if (u.t === 'bb' && u.hp === 1) g.dmg++;
      }
      const list = [...groups.values()].sort((a, b) => (a.o === b.o ? GW.UNITS[a.t].order - GW.UNITS[b.t].order : GW.ORDER.indexOf(a.o) - GW.ORDER.indexOf(b.o)));
      const per = list.length > 6 ? 4 : 3;
      const cw = s * 2.05, ch = s * 1.05;
      const rows = Math.ceil(list.length / per);
      const y0 = r.ly - ch * 0.15 + (r.k === 'S' ? 2 : 0);
      list.forEach((g, i) => {
        const row = Math.floor(i / per), col = i % per;
        const inRow = Math.min(per, list.length - row * per);
        const x = r.lx - inRow * cw / 2 + col * cw;
        const y = y0 + row * ch;
        const P = GW.POWERS[g.o];
        h += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" pointer-events="none">
          <rect class="chip-bg" x=".2" y="0" width="${(cw - .6).toFixed(1)}" height="${(ch - .5).toFixed(1)}" rx="${(s * .22).toFixed(1)}" fill="${P.light}" stroke="${P.dark}"/>
          <use href="#sym-${g.t}" x="${(s * .05).toFixed(1)}" y="${(s * .02).toFixed(1)}" width="${(s * .98).toFixed(1)}" height="${(s * .98).toFixed(1)}" style="color:${P.color}"/>
          <text class="chip-n" x="${(s * 1.08).toFixed(1)}" y="${(ch * .52).toFixed(1)}" font-size="${(s * .62).toFixed(1)}">${g.n}${g.dmg ? '<tspan fill="#b3261e">*</tspan>' : ''}</text>
        </g>`;
      });
      void rows;
    }
    layers.units.innerHTML = h;
  }
  MV.redrawUnits = () => { drawUnits(); drawMarks(); };

  // 강조: {sel, move:[], atk:[], place:[]}
  MV.highlight = function (hl) {
    const L = layers.hl;
    L.innerHTML = '';
    const add = (id, cls) => { const r = GW.REG[id]; if (!r) return; el('path', { d: r.d, class: cls, 'fill-rule': 'evenodd' }, L); };
    (hl.move || []).forEach(id => add(id, 'hl-move'));
    (hl.atk || []).forEach(id => add(id, 'hl-atk'));
    (hl.place || []).forEach(id => add(id, 'hl-place'));
    if (hl.sel) add(hl.sel, 'hl-sel');
  };
  // 이동 화살표
  MV.arrow = function (A, B, color, ms) {
    const a = GW.REG[A], b = GW.REG[B];
    let bx = b.lx;
    if (Math.abs(bx - a.lx) > MAP.W / 2) bx += bx > a.lx ? -MAP.W : MAP.W; // 태평양 건너기
    const mx = (a.lx + bx) / 2, my = (a.ly + b.ly) / 2 - Math.hypot(bx - a.lx, b.ly - a.ly) * 0.22;
    const zin = view.k / fitK;
    const w = Math.max(1.4, 4.5 / zin);
    const g = el('g', {}, layers.fx);
    el('path', { d: `M${a.lx} ${a.ly}Q${mx} ${my} ${bx} ${b.ly}`, class: 'arrow-path', stroke: '#000', 'stroke-opacity': .45, 'stroke-width': w + 2 }, g);
    const p = el('path', { d: `M${a.lx} ${a.ly}Q${mx} ${my} ${bx} ${b.ly}`, class: 'arrow-path', stroke: color, 'stroke-width': w, 'marker-end': 'url(#arrowhead)' }, g);
    const len = p.getTotalLength();
    p.style.strokeDasharray = len; p.style.strokeDashoffset = len;
    p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: Math.min(500, ms || 400), fill: 'forwards' });
    setTimeout(() => { g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, fill: 'forwards' }); setTimeout(() => g.remove(), 720); }, Math.max(900, (ms || 400) * 3));
  };
  // 폭발 표시
  MV.boom = function (id) {
    const r = GW.REG[id];
    const zin = view.k / fitK;
    const s = Math.max(10, 30 / zin);
    const g = el('g', { class: 'boom', transform: `translate(${r.lx} ${r.ly})` }, layers.fx);
    let d = '';
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rr = i % 2 ? s * .45 : s; d += (i ? 'L' : 'M') + (Math.cos(a) * rr).toFixed(1) + ' ' + (Math.sin(a) * rr).toFixed(1); }
    el('path', { d: d + 'Z', fill: '#ffcf5a', stroke: '#a8322a', 'stroke-width': s * .08 }, g);
    el('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': s * .8 }, g).textContent = '⚔️';
    g.animate([{ transform: `translate(${r.lx}px, ${r.ly}px) scale(.3)`, opacity: 0 }, { transform: `translate(${r.lx}px, ${r.ly}px) scale(1.1)`, opacity: 1, offset: .25 }, { transform: `translate(${r.lx}px, ${r.ly}px) scale(1)`, opacity: 1, offset: .8 }, { opacity: 0 }], { duration: 1500, fill: 'forwards' });
    setTimeout(() => g.remove(), 1550);
  };
})();
