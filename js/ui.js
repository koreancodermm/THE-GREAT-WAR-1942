// THE GREAT WAR:WW2 — 화면과 게임 진행
(function () {
  const GW = window.GW;
  const U = GW.UNITS;
  const P = GW.POWERS;
  const $ = s => document.querySelector(s);
  const MV = GW.MapView;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // ---------- 설정 ----------
  const SET = Object.assign({ speed: 'normal', manualCas: false }, (() => { try { return JSON.parse(localStorage.getItem('gw-settings') || '{}'); } catch (e) { return {}; } })());
  const saveSet = () => { try { localStorage.setItem('gw-settings', JSON.stringify(SET)); } catch (e) { /* 무시 */ } };
  const DELAY = () => ({ slow: 650, normal: 300, fast: 60 }[SET.speed] || 300);

  let st = null;
  let mapReady = false;
  let sel = null;          // { id, picks: {groupKey: n} }
  let undo = [];
  let placeType = null;
  let aiRunning = false;
  const battleDone = new Proxy({}, { get: (_, k) => st && st.bdone ? st.bdone[k] : undefined, set: (_, k, v) => { st.bdone = st.bdone || {}; st.bdone[k] = v; return true; } });

  // ---------- 화면 전환 ----------
  function show(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  }
  function toast(msg, ms) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { t.hidden = true; }, ms || 2600);
  }
  function modal(html, actions) {
    return new Promise(res => {
      const box = $('#modal-box');
      box.innerHTML = html + (actions && actions.length ? `<div class="modal-actions">${actions.map((a, i) => `<button class="btn ${a.cls || ''}" data-i="${i}">${a.label}</button>`).join('')}</div>` : '');
      $('#modal').hidden = false;
      box.scrollTop = 0;
      box.querySelectorAll('.modal-actions button').forEach(b => b.onclick = () => { $('#modal').hidden = true; res(actions[+b.dataset.i].value); });
    });
  }
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && $('#modal-box').dataset.closable === '1') $('#modal').hidden = true; });

  // ---------- 타이틀 ----------
  GW.drawTitleArt($('#title-art'));
  const saved = GW.load();
  if (saved && !saved.winner && saved.v === 1) $('#btn-continue').hidden = false;
  $('#btn-new').onclick = () => { show('setup-screen'); buildSetup(); };
  $('#btn-continue').onclick = () => { st = GW.load(); if (st) startGame(); };
  $('#btn-rules').onclick = openRules;
  $('#btn-rules2').onclick = openRules;
  $('#btn-setup-back').onclick = () => show('title-screen');
  function openRules() {
    $('#modal-box').dataset.closable = '1';
    modal(GW.rulesHtml(), [{ label: '닫기', value: 1, cls: 'primary' }]);
  }

  // ---------- 나라 고르기 ----------
  const BLURB = {
    GER: '유럽 대부분을 손에 넣은 강력한 육군. 동쪽의 소련과 바다 건너 영국·미국을 동시에 상대해야 해요. 빠르게 승부를 내야 해요.',
    SOV: '넓은 땅과 많은 보병. 독일의 첫 공세를 버티고, 반격으로 베를린까지 밀고 가야 해요.',
    JPN: '태평양을 장악한 해군 강국. 섬과 해안을 잇는 수송이 승부를 가려요. 인도와 호주, 하와이를 노려요.',
    UK: '세계 곳곳에 흩어진 연방. 대서양을 지키고, 지중해와 인도양에서 추축국을 막아요.',
    USA: '가장 큰 공업력. 두 바다를 건너 유럽과 태평양 양쪽에 힘을 보내야 해요. 중국도 지원해요.',
  };
  let chosen = null;
  function buildSetup() {
    const box = $('#power-cards');
    box.innerHTML = GW.ORDER.map(p => {
      const terr = Object.values(GW.TERR).filter(([o]) => o === p).length;
      const inc = Object.entries(GW.TERR).filter(([, [o]]) => o === p).reduce((s, [, [, v]]) => s + v, 0);
      return `<div class="pcard" data-p="${p}">${GW.emblemSvg(p, 64)}<h3>${P[p].name}</h3>
        <span class="team team-${P[p].team}">${GW.TEAMS[P[p].team]}</span>
        <p>${BLURB[p]}</p><div class="stat">영토 ${terr} · 생산력 ${inc} · 수도 ${GW.CITIES[P[p].cap]}</div></div>`;
    }).join('');
    box.querySelectorAll('.pcard').forEach(c => c.onclick = () => {
      chosen = c.dataset.p;
      box.querySelectorAll('.pcard').forEach(x => x.classList.toggle('sel', x === c));
      $('#btn-start').disabled = false;
    });
  }
  $('#btn-start').onclick = () => {
    if (!chosen) return;
    st = GW.newGame({ human: chosen, diff: $('#sel-diff').value });
    GW.log(st, `🎖️ 1942년 봄, 전쟁이 시작됐어요. 당신은 ${P[chosen].full}의 총사령관이에요.`, 'big');
    startGame();
  };

  // ---------- 게임 시작 ----------
  function startGame() {
    show('game-screen');
    if (!mapReady) {
      MV.init($('#map'), { click: onMapClick, tooltip });
      mapReady = true;
      document.querySelectorAll('#zoom-ctl button').forEach(b => b.onclick = () => {
        const z = b.dataset.z;
        if (z === 'in') MV.zoomBy(1.4); else if (z === 'out') MV.zoomBy(1 / 1.4); else if (z === 'fit') MV.fit();
        else MV.focus(P[st.human].cap, 3);
      });
    }
    GW.onLog = addLog;
    $('#log-list').innerHTML = '';
    st.log.slice(-60).forEach(addLog);
    sel = null; undo = []; placeType = null;
    MV.render(st);
    MV.focus(P[st.human].cap, 3);
    renderAll();
    loop();
  }
  $('#btn-menu').onclick = openMenu;
  $('#btn-overview').onclick = openOverview;

  // ---------- 진행 ----------
  async function loop() {
    if (aiRunning) return;
    while (!st.winner) {
      const p = GW.cur(st);
      if (p === st.human) {
        if (st.phase === 'purchase' && !st._bannerShown) { st._bannerShown = true; await banner(p); }
        GW.save(st);
        renderAll();
        return; // 사람 차례: 버튼을 기다림
      }
      aiRunning = true;
      renderAll();
      await banner(p);
      try {
        await GW.AI.playTurn(st, aiHooks());
      } catch (e) {
        console.error(e);
        toast('컴퓨터 지휘관 오류: ' + e.message, 5000);
        GW.endTurn(st);
      }
      st._bannerShown = false;
      aiRunning = false;
      MV.render(st);
      GW.save(st);
    }
    renderAll();
    gameOver();
  }
  function aiHooks() {
    return {
      onMove: async (p, A, B, units, kind) => {
        MV.arrow(A, B, kind === 'attack' ? '#ff5a46' : P[p].light, DELAY());
        MV.redrawUnits();
        if (SET.speed !== 'fast') await wait(DELAY());
      },
      phase: async (ph) => { st.phase = ph; renderTop(); await wait(DELAY() / 2); },
      runBattle: async (b) => {
        const humanInvolved = st.units[b.id].some(u => u.o === st.human) || st.owner[b.id] === st.human;
        MV.boom(b.id);
        if (humanInvolved) { await openBattle(b, 'defend'); }
        else { await GW.AI.autoBattle(st, b); MV.render(st); await wait(DELAY()); }
      },
      pause: async () => { MV.render(st); await wait(DELAY() / 2); },
    };
  }
  function banner(p) {
    const el = $('#turn-banner');
    el.innerHTML = `<div class="tb-inner">${GW.emblemSvg(p, 56)}<div><div class="t2">${GW.dateLabel(st.round)} · ${st.round}라운드</div><div class="t1">${P[p].full}${p === st.human ? ' — 당신의 차례' : '의 차례'}</div></div></div>`;
    el.hidden = false;
    return wait(SET.speed === 'fast' ? 700 : 1500).then(() => { el.hidden = true; });
  }

  // ---------- 상단 ----------
  function renderTop() {
    if (!st) return;
    const p = GW.cur(st);
    $('#tb-date').textContent = `${GW.dateLabel(st.round)} · ${st.round}R`;
    $('#tb-power').innerHTML = `${GW.emblemSvg(p, 26)}<span>${P[p].name}${p === st.human ? ' (나)' : ''}</span>`;
    const order = ['purchase', 'combat', 'battle', 'noncombat', 'place'];
    const idx = order.indexOf(st.phase);
    document.querySelectorAll('#tb-phases li').forEach((li, i) => { li.classList.toggle('on', i === idx); li.classList.toggle('done', i < idx); });
    const h = st.human;
    $('#tb-pp').innerHTML = `${GW.emblemSvg(h, 16)} 국고 ${st.pp[h]} <small>(수입 +${GW.income(st, h)})</small>`;
    const c = GW.cityCount(st);
    $('#tb-cities').innerHTML = `★ 추축 ${c.axis} : 연합 ${c.allies} <small>(추축 ${GW.AXIS_WIN}곳이면 승리)</small>`;
    const ab = $('#ai-banner');
    if (aiRunning) {
      ab.hidden = false;
      ab.innerHTML = `${GW.emblemSvg(p, 22)} ${P[p].name} 지휘관 작전 중… <button class="btn small" id="btn-speed">속도: ${{ slow: '느리게', normal: '보통', fast: '빠르게' }[SET.speed]}</button>`;
      $('#btn-speed').onclick = () => { SET.speed = { slow: 'normal', normal: 'fast', fast: 'slow' }[SET.speed]; saveSet(); renderTop(); };
    } else ab.hidden = true;
  }
  function renderAll() { renderTop(); renderPhase(); renderRegion(); updateHighlights(); }

  // ---------- 단계 패널 ----------
  function renderPhase() {
    const box = $('#panel-phase');
    if (!st) return;
    const p = GW.cur(st);
    if (st.winner) { box.innerHTML = `<h3>🏁 전쟁 종료</h3><p class="phase-help">${GW.TEAMS[st.winner]}의 승리로 전쟁이 끝났어요.</p><button class="btn primary wide" id="btn-again">새 전쟁</button>`; $('#btn-again').onclick = () => location.reload(); return; }
    if (p !== st.human || aiRunning) {
      box.innerHTML = `<h3>${GW.emblemSvg(p, 22)} ${P[p].full}의 차례</h3><p class="phase-help">컴퓨터 지휘관이 작전을 펼치고 있어요. 지도에서 화살표로 움직임을 볼 수 있고, 아래 전황 보고에 결과가 쌓여요.</p>`;
      return;
    }
    const ph = st.phase;
    if (ph === 'purchase') return renderShop(box);
    if (ph === 'combat' || ph === 'noncombat') {
      const combat = ph === 'combat';
      box.innerHTML = `<h3>${combat ? '⚔️ 전투 이동' : '🚚 비전투 이동'}</h3>
        <p class="phase-help">${combat
          ? '공격할 부대가 있는 영토를 누르고 부대 수를 고른 뒤, <b style="color:#c0392b">빨갛게</b> 빛나는 적 영토나 적 바다를 누르세요. 배에 태우려면 옆 바다의 수송선을 누르고, 상륙하려면 바다 위 부대를 골라 적 해안을 누르세요.'
          : '공격하지 않은 부대를 <b style="color:#2f7d3a">초록</b>으로 빛나는 우리 편 땅·바다로 옮기세요. <b>하늘에 떠 있는 항공기는 꼭 내려앉혀야 해요.</b>'}</p>
        <div class="phase-actions">
          <button class="btn small" id="btn-undo" ${undo.length ? '' : 'disabled'}>↶ 되돌리기</button>
          <button class="btn primary" id="btn-next">${combat ? '전투 개시 ▶' : '이동 끝 → 배치 ▶'}</button>
        </div>`;
      $('#btn-undo').onclick = doUndo;
      $('#btn-next').onclick = combat ? endCombatMove : endNoncombat;
      return;
    }
    if (ph === 'battle') {
      const list = st.battles || [];
      const left = list.filter(id => !battleDone[id]);
      box.innerHTML = `<h3>💥 전투</h3>
        <p class="phase-help">${list.length ? '전투를 하나씩 눌러 주사위를 굴리세요.' : '벌어질 전투가 없어요.'}</p>
        <div class="blist">${list.map(id => `<div class="brow ${battleDone[id] ? 'done' : ''}"><span>${GW.isSea(id) ? '🌊' : '🏞️'} ${GW.REG[id].n}</span>${battleDone[id] ? `<span>${battleDone[id]}</span>` : `<button class="btn small primary" data-b="${id}">전투!</button>`}</div>`).join('')}</div>
        <div class="phase-actions"><button class="btn primary" id="btn-next" ${left.length ? 'disabled' : ''}>비전투 이동 ▶</button></div>`;
      box.querySelectorAll('[data-b]').forEach(b => b.onclick = () => startHumanBattle(b.dataset.b));
      $('#btn-next').onclick = () => { GW.toNoncombat(st); undo = []; sel = null; GW.save(st); renderAll(); };
      return;
    }
    if (ph === 'place') return renderPlace(box);
  }

  function renderShop(box) {
    const h = st.human;
    const facs = Object.keys(st.fac).filter(id => st.owner[id] === h);
    const cap = facs.filter(id => st.startOwner[id] === h).reduce((s, id) => s + GW.value(id), 0);
    const nBought = Object.entries(st.bought).filter(([t]) => t !== 'fac').reduce((s, [, n]) => s + n, 0);
    box.innerHTML = `<h3>🏭 생산</h3>
      <p class="phase-help">국고 <b>${st.pp[h]}</b> · 이번 턴 생산 한도 <b>${nBought}/${cap}</b> (공업 지대 ${facs.length}곳). 주문한 부대는 턴 마지막 배치 단계에 공업 지대에 놓여요.</p>
      <div class="shop">${GW.BUYABLE.map(t => `<div class="shop-row">
        ${GW.unitSvg(t, P[h].color, 32)}
        <div><div class="nm">${U[t].name} <small>${U[t].c}</small></div><div class="st">${t === 'fac' ? '생산력 2 이상 영토에 건설' : `공격 ${U[t].a} · 방어 ${U[t].d} · 이동 ${U[t].m}`}</div></div>
        <div class="qty"><button data-t="${t}" data-n="-1" ${(st.bought[t] || 0) ? '' : 'disabled'}>−</button><b>${st.bought[t] || 0}</b><button data-t="${t}" data-n="1" ${st.pp[h] >= U[t].c ? '' : 'disabled'}>＋</button></div>
      </div>`).join('')}</div>
      <div class="phase-actions"><button class="btn small" id="btn-clear">모두 취소</button><button class="btn primary" id="btn-next">주문 완료 → 전투 이동 ▶</button></div>`;
    box.querySelectorAll('.qty button').forEach(b => b.onclick = () => {
      const t = b.dataset.t, n = +b.dataset.n;
      if (n > 0 && t !== 'fac' && nBought >= cap) toast('공업 지대 생산 한도를 넘었어요. 남는 부대는 다음 턴으로 미뤄져요.');
      GW.buy(st, h, t, n);
      renderShop(box); renderTop();
    });
    $('#btn-clear').onclick = () => { for (const [t, n] of Object.entries(st.bought)) GW.buy(st, h, t, -n); renderShop(box); renderTop(); };
    $('#btn-next').onclick = () => {
      const txt = Object.entries(st.bought).map(([t, n]) => `${U[t].name} ${n}`).join(', ');
      GW.log(st, `🛠️ ${P[h].name} 생산: ${txt || '없음'} (남은 국고 ${st.pp[h]})`);
      GW.toCombat(st); undo = []; sel = null; GW.save(st); renderAll();
    };
  }

  function renderPlace(box) {
    const h = st.human;
    const items = Object.entries(st.bought);
    if (placeType && !st.bought[placeType]) placeType = null;
    if (!placeType && items.length) placeType = items[0][0];
    box.innerHTML = `<h3>📦 배치</h3>
      <p class="phase-help">${items.length ? '놓을 부대를 고른 뒤 <b style="color:#b8860b">노랗게</b> 빛나는 곳을 누르세요. 배는 공업 지대 옆 바다에 놓여요.' : '모든 부대를 배치했어요.'}</p>
      <div class="plist">${items.map(([t, n]) => `<div class="pchip ${t === placeType ? 'sel' : ''}" data-t="${t}">${GW.unitSvg(t, P[h].color, 26)}${U[t].name} ×${n}</div>`).join('')}</div>
      <div class="phase-actions"><button class="btn small" id="btn-auto">자동 배치</button><button class="btn primary" id="btn-next">턴 종료 ▶</button></div>`;
    box.querySelectorAll('.pchip').forEach(c => c.onclick = () => { placeType = c.dataset.t; renderPlace(box); updateHighlights(); });
    $('#btn-auto').onclick = () => { GW.AI.place(st, h); MV.render(st); renderAll(); };
    $('#btn-next').onclick = endHumanTurn;
    updateHighlights();
  }

  // ---------- 영토 정보 + 부대 고르기 ----------
  const groupKey = u => [u.t, u.mv, u.hp || '', GW.isSea(sel ? sel.id : '') && U[u.t].cls === 'L' ? 'c' : ''].join('|');
  function myMovable(id) {
    const h = st.human;
    return st.units[id].filter(u => u.o === h && !u.fresh);
  }
  function renderRegion() {
    const box = $('#panel-region');
    if (!st) return;
    if (!sel) { box.innerHTML = `<p class="phase-help muted">지도에서 영토나 바다를 누르면 여기에 정보가 나와요.</p>`; return; }
    const id = sel.id, R = GW.REG[id];
    const o = st.owner[id];
    const land = GW.isLand(id);
    const tags = [];
    if (land) {
      tags.push(`생산력 ${GW.value(id)}`);
      if (st.fac[id]) tags.push('<span class="tag">🏭 공업 지대</span>');
      const capOf = GW.ORDER.find(q => P[q].cap === id);
      if (capOf) tags.push(`<span class="tag gold">★ ${P[capOf].name} 수도</span>`);
      else if (GW.CITIES[id]) tags.push(`<span class="tag gold">★ 승전 거점 ${GW.CITIES[id]}</span>`);
      if (st.orig[id] !== o && st.orig[id] !== 'NEU') tags.push(`<span class="tag red">원래 ${P[st.orig[id]].name} 땅</span>`);
    } else tags.push('바다 구역');
    const canal = window.GW_MAP.canals.filter(c => c.a === id || c.b === id).map(c => `${c.name}(${GW.REG[c.via].n})`);
    if (canal.length) tags.push('운하: ' + canal.join(', '));
    let h = `<div class="reg-head">${land ? GW.emblemSvg(o, 30) : '<span style="font-size:24px">🌊</span>'}<h3>${R.n}</h3></div>
      <div class="reg-meta">${land ? `<span>${o === 'NEU' ? '중립국' : P[o].name + ' 영토'}</span>` : ''}${tags.map(t => `<span>${t}</span>`).join('')}</div>`;
    // 부대 목록 (주인별)
    const byOwner = {};
    for (const u of st.units[id]) (byOwner[u.o] = byOwner[u.o] || []).push(u);
    const movePhase = !aiRunning && GW.cur(st) === st.human && (st.phase === 'combat' || st.phase === 'noncombat');
    if (!Object.keys(byOwner).length) h += '<p class="muted" style="font-size:13px">부대가 없어요.</p>';
    for (const q of GW.ORDER) {
      if (!byOwner[q]) continue;
      h += `<div class="owner-sep">${GW.emblemSvg(q, 18)} ${P[q].name} ${GW.ally(q, st.human) ? (q === st.human ? '(우리)' : '(동맹)') : '(적)'}</div><div class="ulist">`;
      if (q === st.human && movePhase) {
        const groups = new Map();
        for (const u of myMovable(id)) { const k = groupKey(u); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(u); }
        for (const [k, us] of groups) {
          const u = us[0];
          const n = sel.picks[k] || 0;
          const cargo = GW.isSea(id) && U[u.t].cls === 'L';
          const spent = u.mv <= 0 && !cargo;
          h += `<div class="urow ${n ? 'sel' : ''} ${spent ? 'spent' : ''}">${GW.unitSvg(u.t, P[q].color, 28)}
            <div><div class="nm">${U[u.t].name} ×${us.length}${u.t === 'bb' && u.hp === 1 ? ' <span class="tag red">손상</span>' : ''}</div>
            <div class="st">${cargo ? '수송선에 탑승 중' : spent ? '이번 턴 이동 끝' : `남은 이동 ${u.mv}`}${u.amph ? ' · 상륙' : ''}</div></div>
            ${spent ? '' : `<div class="qty"><button data-k="${k}" data-n="-1" ${n ? '' : 'disabled'}>−</button><b>${n}</b><button data-k="${k}" data-n="1" ${n < us.length ? '' : 'disabled'}>＋</button><button data-k="${k}" data-n="all" title="모두">≫</button></div>`}</div>`;
        }
        const fresh = st.units[id].filter(u => u.o === q && u.fresh);
        if (fresh.length) h += `<div class="urow spent"><span></span><div class="st">이번 턴 새로 배치된 부대 ${fresh.length}개</div><span></span></div>`;
      } else {
        const c = {};
        for (const u of byOwner[q]) c[u.t] = (c[u.t] || 0) + 1;
        for (const t of Object.keys(c).sort((a, b) => U[a].order - U[b].order)) {
          h += `<div class="urow">${GW.unitSvg(t, P[q].color, 28)}<div><div class="nm">${U[t].name} ×${c[t]}</div><div class="st">공격 ${U[t].a} · 방어 ${U[t].d} · 이동 ${U[t].m}</div></div><span></span></div>`;
        }
      }
      h += '</div>';
    }
    if (movePhase && myMovable(id).length) {
      const any = Object.values(sel.picks).some(n => n > 0);
      h += `<div class="phase-actions"><button class="btn small" id="btn-pick-all">전부 고르기</button><button class="btn small" id="btn-pick-none" ${any ? '' : 'disabled'}>선택 해제</button></div>`;
      if (any) h += `<div class="move-hint">고른 부대를 보낼 곳을 지도에서 누르세요. 빛나는 곳만 갈 수 있어요.</div>`;
    }
    box.innerHTML = h;
    box.querySelectorAll('.qty button').forEach(b => b.onclick = () => {
      const k = b.dataset.k;
      const total = myMovable(id).filter(u => groupKey(u) === k).length;
      if (b.dataset.n === 'all') sel.picks[k] = total;
      else sel.picks[k] = Math.max(0, Math.min(total, (sel.picks[k] || 0) + +b.dataset.n));
      renderRegion(); updateHighlights();
    });
    const pa = $('#btn-pick-all');
    if (pa) pa.onclick = () => { for (const u of myMovable(id)) { const k = groupKey(u); sel.picks[k] = myMovable(id).filter(x => groupKey(x) === k).length; } renderRegion(); updateHighlights(); };
    const pn = $('#btn-pick-none');
    if (pn) pn.onclick = () => { sel.picks = {}; renderRegion(); updateHighlights(); };
  }
  function pickedUnits() {
    if (!sel) return [];
    const out = [];
    const groups = {};
    for (const u of myMovable(sel.id)) (groups[groupKey(u)] = groups[groupKey(u)] || []).push(u);
    for (const [k, n] of Object.entries(sel.picks)) if (groups[k]) out.push(...groups[k].slice(0, n));
    return out;
  }
  let targetCache = { move: [], atk: [] };
  function updateHighlights() {
    if (!st || !mapReady) return;
    const hl = { sel: sel ? sel.id : null };
    targetCache = { move: [], atk: [] };
    const myTurn = !aiRunning && GW.cur(st) === st.human;
    if (myTurn && (st.phase === 'combat' || st.phase === 'noncombat') && sel) {
      const us = pickedUnits();
      if (us.length) {
        const reps = new Map();
        for (const u of us) { const k = groupKey(u); if (!reps.has(k)) reps.set(k, u); }
        for (const r of window.GW_MAP.regions) {
          if (r.id === sel.id) continue;
          let ok = false, atk = false;
          for (const u of reps.values()) {
            const c = GW.checkMove(st, st.human, u, sel.id, r.id, st.phase);
            if (c.ok) { ok = true; if (c.kind === 'attack') atk = true; }
          }
          if (ok) (atk ? targetCache.atk : targetCache.move).push(r.id);
        }
      }
      hl.move = targetCache.move; hl.atk = targetCache.atk;
    }
    if (myTurn && st.phase === 'place' && placeType) hl.place = GW.placeTargets(st, st.human, placeType);
    MV.highlight(hl);
  }

  // ---------- 지도 누르기 ----------
  function onMapClick(id) {
    if (!st) return;
    if (!id) return;
    const myTurn = !aiRunning && GW.cur(st) === st.human;
    if (myTurn && st.phase === 'place' && placeType) {
      const err = GW.place(st, st.human, placeType, id);
      if (!err) { MV.render(st); sel = { id, picks: {} }; renderAll(); return; }
    }
    if (myTurn && (st.phase === 'combat' || st.phase === 'noncombat') && sel && id !== sel.id) {
      const us = pickedUnits();
      if (us.length && (targetCache.move.includes(id) || targetCache.atk.includes(id))) {
        undo.push(JSON.stringify(st));
        const A = sel.id;
        const res = GW.moveUnits(st, st.human, us.map(u => u.id), A, id);
        if (res.failed.length) toast(`${res.failed.length}개는 못 움직였어요: ${res.failed[0].why}`, 4000);
        if (res.moved.length) MV.arrow(A, id, targetCache.atk.includes(id) ? '#ff5a46' : '#ffe27a', 300);
        else undo.pop();
        MV.render(st);
        sel = { id: A, picks: {} };
        if (!myMovable(A).some(u => u.mv > 0 || (GW.isSea(A) && U[u.t].cls === 'L'))) sel = { id, picks: {} };
        renderAll();
        return;
      }
      if (us.length) {
        // 갈 수 없는 곳: 이유 알려 주기
        const c = GW.checkMove(st, st.human, us[0], sel.id, id, st.phase);
        if (!c.ok && st.units[id].every(u => u.o !== st.human)) { toast(c.why); return; }
      }
    }
    sel = { id, picks: {} };
    renderRegion(); updateHighlights();
  }
  function tooltip(id) {
    const R = GW.REG[id];
    const o = st ? st.owner[id] : null;
    let h = `<b>${R.n}</b>`;
    if (GW.isLand(id)) h += `<br>${o === 'NEU' ? '중립국' : (P[o] ? P[o].name : '')} · 생산력 ${GW.value(id)}${st && st.fac[id] ? ' · 🏭' : ''}${GW.CITIES[id] ? ' · ★' + GW.CITIES[id] : ''}`;
    if (st) {
      const c = {};
      for (const u of st.units[id]) { const k = u.o; c[k] = c[k] || {}; c[k][u.t] = (c[k][u.t] || 0) + 1; }
      for (const q of Object.keys(c)) h += `<br><span style="color:${P[q].dark}">■</span> ${P[q].name}: ${Object.entries(c[q]).map(([t, n]) => U[t].name + n).join(' ')}`;
    }
    return h;
  }

  // ---------- 단계 넘기기 ----------
  function doUndo() {
    if (!undo.length) return;
    const prev = JSON.parse(undo.pop());
    Object.assign(st, prev);
    MV.render(st);
    renderAll();
  }
  async function endCombatMove() {
    st.bdone = {};
    const battles = GW.toBattles(st);
    undo = []; sel = null;
    MV.render(st);
    GW.save(st);
    renderAll();
    if (!battles.length) toast('공격한 곳이 없어요. 비전투 이동으로 넘어가요.');
  }
  async function endNoncombat() {
    const lost = GW.landingCheck(st, st.human);
    if (lost.length) {
      const where = [...new Set(lost.map(([id]) => GW.REG[id].n))].join(', ');
      const ok = await modal(`<h2>✈️ 연료 경고</h2><p>내려앉을 곳이 없는 항공기 <b>${lost.length}대</b>가 있어요 (${where}). 이대로 끝내면 추락해요.</p>`,
        [{ label: '돌아가서 옮기기', value: false }, { label: '그래도 진행', value: true, cls: 'danger' }]);
      if (!ok) return;
    }
    GW.toPlace(st);
    undo = []; sel = null; placeType = null;
    MV.render(st); GW.save(st); renderAll();
  }
  async function endHumanTurn() {
    const left = Object.values(st.bought).reduce((s, n) => s + n, 0);
    if (left) {
      const ok = await modal(`<h2>📦 남은 부대</h2><p>아직 배치하지 못한 부대가 <b>${left}개</b> 있어요. 다음 턴으로 미뤄질까요?</p>`, [{ label: '돌아가기', value: false }, { label: '다음 턴으로 미루기', value: true, cls: 'primary' }]);
      if (!ok) return;
    }
    GW.endTurn(st);
    sel = null; undo = []; placeType = null;
    MV.render(st);
    GW.save(st);
    loop();
  }

  // ---------- 전투 창 ----------
  async function startHumanBattle(id) {
    const b = GW.newBattle(st, id);
    await openBattle(b, 'attack');
    battleDone[id] = { win: '✅ 승리', lose: '❌ 패배', retreat: '🏳️ 퇴각', draw: '➖ 교착', held: '➖ 교착' }[b.result] || '끝';
    MV.render(st); GW.save(st); renderAll();
  }
  function dieHtml(n, hit, rolling) {
    const pips = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }[n];
    let h = '';
    for (let i = 1; i <= 9; i++) h += `<i style="visibility:${pips.includes(i) ? 'visible' : 'hidden'}"></i>`;
    return `<span class="die ${hit ? 'hit' : ''} ${rolling ? 'rolling' : ''}">${h}</span>`;
  }
  function openBattle(b, mode) {
    return new Promise(resolve => {
      const box = $('#battle-box');
      $('#battle').hidden = false;
      const human = st.human;
      const attHuman = b.att === human;
      const defP = b.def;
      let lastRolls = null, rolling = false, pickState = null, auto = mode === 'defend' && !SET.manualCas, msg = '';
      const startA = countTypes(b.startAtt), startD = countTypes(b.startDef);
      function countTypes(arr) { const c = {}; arr.forEach(t => { c[t] = (c[t] || 0) + 1; }); return c; }
      function sideHtml(side) {
        const units = GW.combatants(st, b.id, b.att, side);
        const now = countTypes(units.map(u => u.t));
        const start = side === 'att' ? startA : startD;
        const owner = side === 'att' ? b.att : defP;
        const rolls = lastRolls ? (side === 'att' ? lastRolls.ra : lastRolls.rd).rolls : [];
        let h = `<h3>${GW.emblemSvg(owner, 28)} ${P[owner] ? P[owner].name : '적'} <span class="role">${side === 'att' ? '공격' : '방어'}</span></h3><div class="bt-units">`;
        let artBoost = side === 'att' ? (now.art || 0) : 0;
        for (const t of Object.keys(start).sort((a, c) => U[a].order - U[c].order)) {
          const n = now[t] || 0;
          let v = side === 'att' ? U[t].a : U[t].d;
          let vtxt = `${v}이하 명중`;
          if (t === 'inf' && side === 'att' && artBoost) vtxt = `${Math.min(artBoost, n)}명은 2이하 (포병 지원)`;
          const dmg = units.filter(u => u.t === 'bb' && u.hp === 1).length;
          h += `<div class="bt-u ${n ? '' : 'dead'}">${GW.unitSvg(t, P[owner] ? P[owner].color : '#999', 30)}<div><b>${U[t].name}</b> <span class="hitv">${v > 0 ? vtxt : '싸우지 못함'}${dmg ? ` · 손상 ${dmg}` : ''}</span></div><span class="cnt">${n}<small style="color:#999">/${start[t]}</small></span>
            <div class="dice-row">${rolls.filter(r => r.t === t).map(r => dieHtml(r.roll, r.hit, rolling)).join('')}</div></div>`;
        }
        return h + '</div>';
      }
      function draw() {
        const over = b.over;
        const canRet = attHuman && GW.canRetreat(st, b) && !rolling;
        let res = '';
        if (over) {
          const won = (b.result === 'win') === attHuman;
          const txt = { win: attHuman ? '승리! 점령했어요' : '방어 실패…', lose: attHuman ? '공격 실패…' : '방어 성공!', retreat: attHuman ? '퇴각했어요' : '적이 물러갔어요!', draw: '교착 — 양쪽 모두 버텼어요', held: '교착 — 땅을 차지하지 못했어요' }[b.result];
          res = `<div class="bt-result ${b.result === 'draw' || b.result === 'held' ? '' : (won || (!attHuman && b.result === 'retreat') ? 'win' : 'lose')}">${txt}</div>`;
          if (GW.isSea(b.id) && b.result === 'win' && attHuman) res = `<div class="bt-result win">해전 승리! 바다를 장악했어요</div>`;
        }
        box.innerHTML = `<div class="bt-head"><h2>${GW.isSea(b.id) ? '🌊 해전' : '⚔️ 지상전'} — ${GW.REG[b.id].n}</h2><span class="bt-round">${b.round ? b.round + '라운드' : '전투 준비'}</span></div>
          <div class="bt-sides"><div class="bt-side">${sideHtml('att')}</div><div class="bt-vs">VS</div><div class="bt-side">${sideHtml('def')}</div></div>
          <div class="bt-log">${msg || (b.round ? '' : '양쪽 부대가 마주 섰어요. 주사위를 굴려 싸우세요!')}</div>
          ${pickState ? pickHtml() : ''}
          ${res}
          <div class="modal-actions">
            ${over ? '<button class="btn primary" id="bt-close">확인</button>' : `
              ${canRet ? '<button class="btn" id="bt-ret">🏳️ 퇴각</button>' : ''}
              ${pickState ? '' : `<button class="btn" id="bt-auto" ${rolling ? 'disabled' : ''}>${auto ? '⏸ 멈추기' : '⏩ 끝까지 자동'}</button>
              <button class="btn primary" id="bt-roll" ${rolling || auto ? 'disabled' : ''}>🎲 주사위 굴리기</button>`}`}
          </div>`;
        const c = $('#bt-close');
        if (c) c.onclick = () => { $('#battle').hidden = true; GW.reportBattle(st, b); resolve(); };
        const r = $('#bt-roll'); if (r) r.onclick = () => roll();
        const a = $('#bt-auto'); if (a) a.onclick = () => { auto = !auto; draw(); if (auto) roll(); };
        const rt = $('#bt-ret'); if (rt) rt.onclick = () => { GW.retreat(st, b); msg = '부대가 들어왔던 곳으로 물러났어요.'; MV.render(st); draw(); };
        if (pickState) bindPick();
      }
      function pickHtml() {
        const ps = pickState;
        const need = Math.min(ps.hits.sub + ps.hits.air + ps.hits.gen, GW.maxAssignable(ps.units, ps.hits));
        return `<div class="cas-pick"><b>💥 명중 ${need}발!</b> 잃을 부대를 ${need}개 고르세요. (전함은 한 번 맞으면 손상만 돼요)${ps.err ? `<div style="color:#a8322a">${ps.err}</div>` : ''}
          <div class="row">${ps.units.map(u => `<span class="cas-btn ${ps.picked.has(u.id) ? 'on' : ''}" data-u="${u.id}">${GW.unitSvg(u.t, P[u.o].color, 22)}${U[u.t].name}${u.t === 'bb' ? (u.hp === 2 ? '(멀쩡)' : '(손상)') : ''}</span>`).join('')}</div>
          <div class="modal-actions"><button class="btn small" id="cas-auto">자동으로 고르기</button><button class="btn primary small" id="cas-ok">확정</button></div></div>`;
      }
      function bindPick() {
        box.querySelectorAll('.cas-btn').forEach(e => e.onclick = () => {
          const id = +e.dataset.u;
          if (pickState.picked.has(id)) pickState.picked.delete(id); else pickState.picked.add(id);
          pickState.err = ''; draw();
        });
        $('#cas-auto').onclick = () => { const ps = pickState; pickState = null; ps.done(GW.autoCasualties(ps.units, ps.hits, ps.keepLand)); };
        $('#cas-ok').onclick = () => {
          const ps = pickState;
          const list = ps.units.filter(u => ps.picked.has(u.id)).map(u => ({ u, dmg: u.t === 'bb' && u.hp === 2 }));
          const err = GW.validCasualties(ps.units, ps.hits, list);
          if (err) { ps.err = err; draw(); return; }
          pickState = null; ps.done(list);
        };
      }
      const chooser = (side, units, hits, keepLand) => {
        const owner = units[0] ? units[0].o : null;
        const total = hits.sub + hits.air + hits.gen;
        if (!total || owner !== human || !SET.manualCas || auto) {
          return Promise.resolve(GW.autoCasualties(units, hits, side === 'att' && keepLand));
        }
        return new Promise(done => {
          const def = GW.autoCasualties(units, hits, side === 'att' && keepLand);
          pickState = { units, hits, keepLand, picked: new Set(def.map(x => x.u.id)), done, err: '' };
          rolling = false; draw();
        });
      };
      async function roll() {
        if (rolling || b.over) return;
        rolling = true; msg = '주사위를 굴리는 중…';
        const dl = { slow: 900, normal: 650, fast: 250 }[SET.speed] || 650;
        await GW.battleRound(st, b, chooser, async (step, ra, rd) => {
          lastRolls = { ra, rd };
          rolling = true; draw();
          await wait(dl);
          rolling = false;
          const ha = ra.hits.sub + ra.hits.air + ra.hits.gen, hd = rd.hits.sub + rd.hits.air + rd.hits.gen;
          msg = `${step === 'surprise' ? '🔱 잠수함 기습! ' : ''}${P[b.att].name} 명중 <b>${ha}</b> · ${P[defP] ? P[defP].name : '수비'} 명중 <b>${hd}</b>`;
          draw();
          await wait(dl * 0.6);
        });
        rolling = false;
        // 컴퓨터가 공격 중이면 퇴각 판단
        if (!b.over && !attHuman && GW.AI.shouldRetreat(st, b)) { GW.retreat(st, b); msg += '<br>적이 불리하다고 보고 물러났어요!'; }
        MV.render(st);
        draw();
        if (auto && !b.over) { await wait(dl * 0.5); roll(); }
      }
      GW.checkBattleEnd(st, b);
      draw();
      if (auto) roll();
    });
  }

  // ---------- 메뉴·현황·끝 ----------
  async function openMenu() {
    $('#modal-box').dataset.closable = '1';
    const html = `<h2>☰ 메뉴</h2>
      <p><label><input type="checkbox" id="set-man" ${SET.manualCas ? 'checked' : ''}/> 내 부대 피해를 직접 고르기 (끄면 값싼 부대부터 자동으로 잃어요)</label></p>
      <p>컴퓨터 진행 속도: <select id="set-speed"><option value="slow">느리게</option><option value="normal">보통</option><option value="fast">빠르게</option></select></p>
      <p class="muted">난이도: ${{ easy: '쉬움', normal: '보통', hard: '어려움' }[st.diff]} · 당신의 나라: ${P[st.human].full}</p>`;
    const p = modal(html, [{ label: '타이틀로', value: 'title' }, { label: '항복하고 새 게임', value: 'new', cls: 'danger' }, { label: '닫기', value: 'close', cls: 'primary' }]);
    $('#set-speed').value = SET.speed;
    $('#set-man').onchange = e => { SET.manualCas = e.target.checked; saveSet(); };
    $('#set-speed').onchange = e => { SET.speed = e.target.value; saveSet(); renderTop(); };
    const v = await p;
    if (v === 'title') { GW.save(st); location.reload(); }
    if (v === 'new') {
      const ok = await modal('<h2>항복할까요?</h2><p>지금 게임을 버리고 새 전쟁을 시작해요.</p>', [{ label: '아니요', value: false }, { label: '항복', value: true, cls: 'danger' }]);
      if (ok) { GW.clearSave(); location.reload(); }
    }
  }
  function openOverview() {
    $('#modal-box').dataset.closable = '1';
    const rows = GW.ORDER.map(p => {
      const terr = Object.values(st.owner).filter(o => o === p).length;
      let units = 0, power = 0;
      for (const id in st.units) for (const u of st.units[id]) if (u.o === p) { units++; power += U[u.t].c; }
      const cities = Object.keys(GW.CITIES).filter(id => st.owner[id] === p).map(id => GW.CITIES[id]);
      return `<tr><td>${GW.emblemSvg(p, 22)} ${P[p].name}${p === st.human ? ' (나)' : ''}</td><td>${GW.TEAMS[P[p].team]}</td><td>${st.pp[p]}</td><td>+${GW.income(st, p)}</td><td>${terr}</td><td>${units} <small>(${power})</small></td><td style="font-size:12px">${cities.join(', ') || '-'}</td></tr>`;
    }).join('');
    const c = GW.cityCount(st);
    modal(`<h2>📊 세력 현황 — ${GW.dateLabel(st.round)}</h2>
      <table class="ov-table"><tr><th>나라</th><th>편</th><th>국고</th><th>수입</th><th>영토</th><th>부대 (가치)</th><th>승전 거점</th></tr>${rows}</table>
      <p><b>승전 거점</b> 추축국 ${c.axis} · 연합국 ${c.allies} — 추축국은 ${GW.AXIS_WIN}곳 이상이면, 연합국은 베를린과 도쿄를 모두 차지하면 이겨요.</p>`,
    [{ label: '닫기', value: 1, cls: 'primary' }]);
  }
  async function gameOver() {
    GW.clearSave();
    const won = P[st.human].team === st.winner;
    $('#modal-box').dataset.closable = '0';
    await modal(`<div style="text-align:center">${GW.emblemSvg(st.human, 90)}<h2 style="font-size:32px">${won ? '🏆 승리!' : '패배…'}</h2>
      <p style="font-size:17px">${GW.dateLabel(st.round)}, ${GW.TEAMS[st.winner]}이(가) 전쟁에서 이겼어요.</p>
      <p class="muted">${st.round}라운드 · 치른 전투 ${st.stats.battles}번</p></div>`, [{ label: '새 전쟁', value: 1, cls: 'primary' }]);
    location.reload();
  }

  // ---------- 전황 보고 ----------
  function addLog(item) {
    const list = $('#log-list');
    if (!list) return;
    const d = document.createElement('div');
    d.className = 'log-item ' + (item.kind || '');
    d.innerHTML = `<span class="lr">${item.r}R</span>${item.txt}`;
    list.prepend(d);
    while (list.children.length > 120) list.lastChild.remove();
  }
})();
