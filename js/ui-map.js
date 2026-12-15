// THE GREAT WAR:WW2 — 지도 그리기 (확대·이동, 영토 색, 부대 칩, 강조, 화살표)
(function () {
  const GW = window.GW;
  const MAP = window.GW_MAP;
  const NS = 'http://www.w3.org/2000/svg';
  const MV = GW.MapView = {};
  MV.hideIds = new Set(); // 이동 모션 중인 부대는 잠시 숨김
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
      <radialGradient id="flashGrad"><stop offset="0" stop-color="#fffbe6"/><stop offset=".35" stop-color="#ffd76a" stop-opacity=".9"/><stop offset="1" stop-color="#ff7a2a" stop-opacity="0"/></radialGradient>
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
  let prevOwner = null, prevState = null;
  MV.render = function (state) {
    st = state;
    const changed = [];
    if (prevOwner && prevState === state) for (const id in st.owner) if (prevOwner[id] !== st.owner[id] && st.owner[id] !== 'NEU') changed.push([id, prevOwner[id], st.owner[id]]);
    prevOwner = Object.assign({}, st.owner); prevState = state;
    for (const [id, from, to] of changed) { MV.flag(id, to); if (MV.onCapture) MV.onCapture(id, from, to); }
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
      const us = MV.hideIds.size ? st.units[r.id].filter(u => !MV.hideIds.has(u.id)) : st.units[r.id];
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
  // 폭발 표시: 섬광 · 충격파 · 불꽃 · 연기
  MV.boom = function (id, big) {
    const r = GW.REG[id];
    const zin = view.k / fitK;
    const s = Math.max(8, 26 / zin) * (big ? 1.4 : 1);
    const g = el('g', { class: 'boom', transform: `translate(${r.lx} ${r.ly})` }, layers.fx);
    const flash = el('circle', { r: s * 1.3, fill: 'url(#flashGrad)' }, g);
    flash.animate([{ opacity: 1, transform: 'scale(.2)' }, { opacity: .9, transform: 'scale(1)', offset: .15 }, { opacity: 0, transform: 'scale(1.3)' }], { duration: 700, fill: 'forwards' });
    const ring = el('circle', { r: s, fill: 'none', stroke: '#fff3c8', 'stroke-width': s * .08 }, g);
    ring.animate([{ transform: 'scale(.1)', opacity: .9 }, { transform: 'scale(1.8)', opacity: 0 }], { duration: 650, easing: 'ease-out', fill: 'forwards' });
    let d = '';
    for (let i = 0; i < 18; i++) { const a = i * Math.PI / 9, rr = (i % 2 ? .38 : .75 + Math.random() * .35) * s; d += (i ? 'L' : 'M') + (Math.cos(a) * rr).toFixed(1) + ' ' + (Math.sin(a) * rr).toFixed(1); }
    const fire = el('path', { d: d + 'Z', fill: '#ffb43a', stroke: '#c2401c', 'stroke-width': s * .06 }, g);
    fire.animate([{ transform: 'scale(.2) rotate(0deg)', opacity: 1 }, { transform: 'scale(1.05) rotate(20deg)', opacity: 1, offset: .3 }, { transform: 'scale(.7) rotate(35deg)', opacity: 0 }], { duration: 900, fill: 'forwards' });
    for (let i = 0; i < 7; i++) {
      const sm = el('circle', { r: s * (.28 + Math.random() * .25), fill: i % 2 ? '#3b352c' : '#5a5246', opacity: 0 }, g);
      const dx = (Math.random() - .5) * s * 1.6, dy = -s * (.6 + Math.random() * 1.2);
      sm.animate([{ transform: 'translate(0,0) scale(.4)', opacity: 0 }, { opacity: .75, offset: .2 }, { transform: `translate(${dx}px,${dy}px) scale(1.6)`, opacity: 0 }], { duration: 1500 + Math.random() * 700, delay: 120 + i * 60, easing: 'ease-out', fill: 'forwards' });
    }
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2, L = s * (1 + Math.random());
      const sp = el('circle', { r: s * .06, fill: '#ffe38a' }, g);
      sp.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * L}px,${Math.sin(a) * L}px)`, opacity: 0 }], { duration: 500 + Math.random() * 300, easing: 'ease-out', fill: 'forwards' });
    }
    setTimeout(() => g.remove(), 2400);
  };

  // 부대 이동 모션: 칩이 경로를 따라 행군·비행·항해
  function curve(A, B, lift) {
    const a = GW.REG[A], b = GW.REG[B];
    let bx = b.lx;
    if (Math.abs(bx - a.lx) > MAP.W / 2) bx += bx > a.lx ? -MAP.W : MAP.W;
    const mx = (a.lx + bx) / 2, my = (a.ly + b.ly) / 2 - Math.hypot(bx - a.lx, b.ly - a.ly) * lift;
    return { d: `M${a.lx} ${a.ly}Q${mx} ${my} ${bx} ${b.ly}`, dir: bx >= a.lx ? 1 : -1 };
  }
  MV.travel = function (A, B, units, owner, ms) {
    return new Promise(res => {
      if (!svg || !GW.REG[A] || !GW.REG[B] || !units.length) return res();
      const U = GW.UNITS;
      const types = units.map(u => typeof u === 'string' ? u : u.t);
      const cnt = {};
      types.forEach(t => { cnt[t] = (cnt[t] || 0) + 1; });
      const kinds = Object.keys(cnt).sort((a, b) => U[b].c * cnt[b] - U[a].c * cnt[a]).slice(0, 3);
      const air = types.every(t => U[t].cls === 'A');
      const sea = !air && GW.isSea(B) && GW.isSea(A);
      const { d, dir } = curve(A, B, air ? .32 : .16);
      const P = GW.POWERS[owner];
      const path = el('path', { d, fill: 'none', stroke: 'none' }, layers.fx);
      const len = path.getTotalLength();
      const s = Math.min(22, Math.max(5, 24 / view.k));
      const g = el('g', { class: 'travel' }, layers.fx);
      const trail = el('g', {}, layers.fx);
      const items = kinds.map((t, i) => {
        const it = el('g', {}, g);
        if (air) el('ellipse', { class: 'tr-shadow', cx: 0, cy: s * .9, rx: s * .45, ry: s * .14, fill: '#000', opacity: .3 }, it);
        const body = el('g', {}, it);
        el('rect', { x: -s * .62, y: -s * .55, width: s * 1.24, height: s * 1.1, rx: s * .22, fill: P.light, stroke: P.dark, 'stroke-width': s * .06 }, body);
        el('use', { href: `#sym-${t}`, x: -s * .5, y: -s * .5, width: s, height: s, style: `color:${P.color}`, transform: dir < 0 ? 'scale(-1 1)' : '' }, body);
        if (cnt[t] > 1) { const tx = el('text', { x: s * .62, y: -s * .45, class: 'tr-n', 'font-size': s * .55 }, body); tx.textContent = cnt[t]; }
        return { it, body, lag: i * s * 1.25 };
      });
      const dur = Math.max(260, ms || 700);
      const t0 = performance.now();
      let lastPuff = 0;
      const ease = x => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
      function frame(tm) {
        const k = Math.min(1, (tm - t0) / dur);
        const e = ease(k);
        items.forEach(({ it, body, lag }, i) => {
          const L = Math.max(0, Math.min(len, e * (len + lag * 1) - lag));
          const p = path.getPointAtLength(L);
          let bob = 0, rot = 0;
          if (air) bob = -s * .35 * Math.sin(Math.PI * Math.min(1, L / len));
          else if (sea) { bob = Math.sin(tm / 160 + i) * s * .06; rot = Math.sin(tm / 220 + i) * 5; }
          else bob = -Math.abs(Math.sin(tm / 95 + i)) * s * .14;
          it.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
          body.setAttribute('transform', `translate(0 ${bob.toFixed(1)}) rotate(${rot.toFixed(1)})`);
          if (i === 0 && tm - lastPuff > 70 && k < .97) {
            lastPuff = tm;
            const c = el('circle', { cx: p.x, cy: p.y + (air ? 0 : s * .45), r: s * (sea ? .22 : .18), fill: sea ? '#e8f6ff' : air ? '#ffffff' : '#bfae86', opacity: air ? .35 : .6 }, trail);
            c.animate([{ opacity: air ? .35 : .6, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(2.2)' }], { duration: 700, fill: 'forwards' });
            setTimeout(() => c.remove(), 720);
          }
        });
        if (k < 1) requestAnimationFrame(frame);
        else {
          g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
          setTimeout(() => { g.remove(); path.remove(); setTimeout(() => trail.remove(), 700); }, 230);
          res();
        }
      }
      requestAnimationFrame(frame);
    });
  };

  // 점령 깃발
  MV.flag = function (id, owner) {
    const r = GW.REG[id], P = GW.POWERS[owner];
    if (!r || !P || !layers.fx) return;
    const s = Math.max(7, 20 / (view.k / fitK));
    const g = el('g', { class: 'flag', transform: `translate(${r.lx} ${r.ly})` }, layers.fx);
    const glow = el('path', { d: r.d, fill: '#fff6c8', transform: `translate(${-r.lx} ${-r.ly})`, 'fill-rule': 'evenodd' }, g);
    glow.animate([{ opacity: .75 }, { opacity: 0 }], { duration: 1300, fill: 'forwards' });
    el('line', { x1: 0, y1: 0, x2: 0, y2: -s * 1.9, stroke: '#2b2416', 'stroke-width': s * .1, 'stroke-linecap': 'round' }, g);
    const fl = el('g', {}, g);
    el('path', { d: `M0 ${-s * 1.9}h${s * 1.3}l${-s * .25} ${s * .38}l${s * .25} ${s * .38}h${-s * 1.3}z`, fill: P.color, stroke: P.dark, 'stroke-width': s * .06 }, fl);
    el('circle', { cx: s * .5, cy: -s * 1.52, r: s * .2, fill: P.light }, fl);
    fl.animate([{ transform: `translateY(${s * 1.3}px) scaleY(.2)` }, { transform: 'translateY(0) scaleY(1)' }], { duration: 650, easing: 'cubic-bezier(.2,1.4,.5,1)', fill: 'forwards' });
    fl.animate([{ transform: 'skewY(0deg)' }, { transform: 'skewY(-6deg)' }, { transform: 'skewY(3deg)' }, { transform: 'skewY(0deg)' }], { duration: 900, delay: 650, iterations: 2, composite: 'add' });
    g.animate([{ opacity: 1 }, { opacity: 1, offset: .8 }, { opacity: 0 }], { duration: 3200, fill: 'forwards' });
    setTimeout(() => g.remove(), 3250);
  };
})();
