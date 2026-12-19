// THE GREAT WAR:WW2 — 화면과 게임 진행
(function () {
  const GW = window.GW;
  const U = GW.UNITS;
  const P = GW.POWERS;
  const $ = s => document.querySelector(s);
  const MV = GW.MapView;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // ---------- 설정 ----------
  const SET = Object.assign({ speed: 'normal', manualCas: false, manualDice: true, solid: true }, (() => { try { return JSON.parse(localStorage.getItem('gw-settings') || '{}'); } catch (e) { return {}; } })());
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
      MV.set3d(SET.solid);
      mapReady = true;
      document.querySelectorAll('#zoom-ctl button').forEach(b => b.onclick = () => {
        const z = b.dataset.z;
        if (z === 'in') MV.zoomBy(1.4); else if (z === 'out') MV.zoomBy(1 / 1.4); else if (z === 'fit') MV.fit();
        else MV.focus(P[st.human].cap, 3);
      });
    }
    GW.onLog = (item) => { addLog(item); if (item.kind === 'big' && !/전쟁이 시작/.test(item.txt)) news(item.txt); };
    GW.SFX.ambient(true);
    MV.onCapture = (id, from, to) => {
      if (GW.ally(to, st.human)) GW.SFX.capture();
      else if (from === st.human || (P[from] && GW.ally(from, st.human))) GW.SFX.lose();
    };
    $('#log-list').innerHTML = '';
    st.log.slice(-60).forEach(addLog);
    sel = null; undo = []; placeType = null;
    MV.render(st);
    MV.focus(P[st.human].cap, 3);
    renderAll();
    loop();
  }
  $('#btn-menu').onclick = openMenu;
  const sndBtn = $('#btn-sound');
  const sndIcon = () => { sndBtn.textContent = GW.SFX.icon(); sndBtn.title = '소리: ' + GW.SFX.label(); };
  sndIcon();
  sndBtn.onclick = () => { GW.SFX.cycle(); sndIcon(); toast('소리: ' + GW.SFX.label(), 1400); GW.SFX.click(); };
  // 버튼 누르는 소리
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.btn, .icon-btn, .pchip, .pcard')) GW.SFX.click(); }, true);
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
        GW.SFX.move(units.map(u => u.t));
        const dur = { slow: 950, normal: 650, fast: 260 }[SET.speed] || 650;
        const ids = units.map(u => u.id);
        ids.forEach(i => MV.hideIds.add(i));
        MV.redrawUnits();
        const tr = MV.travel(A, B, units, p, dur).then(() => { ids.forEach(i => MV.hideIds.delete(i)); MV.redrawUnits(); });
        if (SET.speed === 'slow') await tr;
        else if (SET.speed === 'normal') await wait(dur * 0.55); // 다음 이동과 살짝 겹치게
      },
      phase: async (ph) => { st.phase = ph; renderTop(); await wait(DELAY() / 2); },
      runBattle: async (b) => {
        const humanInvolved = st.units[b.id].some(u => u.o === st.human) || st.owner[b.id] === st.human;
        MV.boom(b.id, humanInvolved);
        if (humanInvolved) { GW.SFX.explosion(0.6); await wait(500); await openBattle(b, 'defend'); }
        else { GW.SFX.distant(); await GW.AI.autoBattle(st, b); MV.render(st); await wait(DELAY()); }
      },
      pause: async () => { MV.render(st); await wait(DELAY() / 2); },
    };
  }
  function banner(p) {
    const el = $('#turn-banner');
    el.innerHTML = `<div class="tb-inner">${GW.emblemSvg(p, 56)}<div><div class="t2">${GW.dateLabel(st.round)} · ${st.round}라운드</div><div class="t1">${P[p].full}${p === st.human ? ' — 당신의 차례' : '의 차례'}</div></div></div>`;
    el.hidden = false;
    GW.SFX.turn(p === st.human);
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
        ${ico(t, h, 54, true, 32)}
        <div><div class="nm">${U[t].name} <small>${U[t].c}</small></div><div class="st">${t === 'fac' ? '생산력 2 이상 영토에 건설' : `공격 ${U[t].a} · 방어 ${U[t].d} · 이동 ${U[t].m}`}</div></div>
        <div class="qty"><button data-t="${t}" data-n="-1" ${(st.bought[t] || 0) ? '' : 'disabled'}>−</button><b>${st.bought[t] || 0}</b><button data-t="${t}" data-n="1" ${st.pp[h] >= U[t].c ? '' : 'disabled'}>＋</button></div>
      </div>`).join('')}</div>
      <div class="phase-actions"><button class="btn small" id="btn-clear">모두 취소</button><button class="btn primary" id="btn-next">주문 완료 → 전투 이동 ▶</button></div>`;
    box.querySelectorAll('.qty button').forEach(b => b.onclick = () => {
      const t = b.dataset.t, n = +b.dataset.n;
      if (n > 0 && t !== 'fac' && nBought >= cap) toast('공업 지대 생산 한도를 넘었어요. 남는 부대는 다음 턴으로 미뤄져요.');
      const before = st.pp[h];
      GW.buy(st, h, t, n);
      if (st.pp[h] !== before) (n > 0 ? GW.SFX.coin : GW.SFX.unbuy)();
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
      <div class="plist">${items.map(([t, n]) => `<div class="pchip ${t === placeType ? 'sel' : ''}" data-t="${t}">${ico(t, h, 40, true, 26)}${U[t].name} ×${n}</div>`).join('')}</div>
      <div class="phase-actions"><button class="btn small" id="btn-auto">자동 배치</button><button class="btn primary" id="btn-next">턴 종료 ▶</button></div>`;
    box.querySelectorAll('.pchip').forEach(c => c.onclick = () => { placeType = c.dataset.t; renderPlace(box); updateHighlights(); });
    $('#btn-auto').onclick = () => { GW.AI.place(st, h); GW.SFX.stamp(); MV.render(st); renderAll(); };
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
          h += `<div class="urow ${n ? 'sel' : ''} ${spent ? 'spent' : ''}">${ico(u.t, q, 40, false, 28)}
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
          h += `<div class="urow">${ico(t, q, 40, false, 28)}<div><div class="nm">${U[t].name} ×${c[t]}</div><div class="st">공격 ${U[t].a} · 방어 ${U[t].d} · 이동 ${U[t].m}</div></div><span></span></div>`;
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
      if (!err) { GW.SFX.stamp(); MV.render(st); sel = { id, picks: {} }; renderAll(); return; }
    }
    if (myTurn && (st.phase === 'combat' || st.phase === 'noncombat') && sel && id !== sel.id) {
      const us = pickedUnits();
      if (us.length && (targetCache.move.includes(id) || targetCache.atk.includes(id))) {
        undo.push(JSON.stringify(st));
        const A = sel.id;
        const res = GW.moveUnits(st, st.human, us.map(u => u.id), A, id);
        if (res.failed.length) toast(`${res.failed.length}개는 못 움직였어요: ${res.failed[0].why}`, 4000);
        if (res.moved.length) {
          MV.arrow(A, id, targetCache.atk.includes(id) ? '#ff5a46' : '#ffe27a', 300);
          GW.SFX.move(res.moved.map(u => u.t));
          const ids = res.moved.map(u => u.id);
          ids.forEach(i => MV.hideIds.add(i));
          MV.travel(A, id, res.moved, st.human, 600).then(() => { ids.forEach(i => MV.hideIds.delete(i)); MV.redrawUnits(); });
        } else undo.pop();
        MV.render(st);
        sel = { id: A, picks: {} };
        if (!myMovable(A).some(u => u.mv > 0 || (GW.isSea(A) && U[u.t].cls === 'L'))) sel = { id, picks: {} };
        renderAll();
        return;
      }
      if (us.length) {
        // 갈 수 없는 곳: 이유 알려 주기
        const c = GW.checkMove(st, st.human, us[0], sel.id, id, st.phase);
        if (!c.ok && st.units[id].every(u => u.o !== st.human)) { GW.SFX.error(); toast(c.why); return; }
      }
    }
    sel = { id, picks: {} };
    GW.SFX.select();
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
    MV.focus(id, 4); MV.boom(id, true); GW.SFX.explosion(0.7);
    await wait(450);
    const b = GW.newBattle(st, id);
    await openBattle(b, 'attack');
    battleDone[id] = { win: '✅ 승리', lose: '❌ 패배', retreat: '🏳️ 퇴각', draw: '➖ 교착', held: '➖ 교착' }[b.result] || '끝';
    MV.render(st); GW.save(st); renderAll();
  }
  function dieHtml(n, hit) {
    const pips = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }[n];
    let h = '';
    for (let i = 1; i <= 9; i++) h += `<i style="visibility:${pips.includes(i) ? 'visible' : 'hidden'}"></i>`;
    return `<span class="die ${hit ? 'hit' : ''}">${h}</span>`;
  }
  const PIPS = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const faceHtml = n => `<div class="f f${n}">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<i${PIPS[n].includes(i) ? ' class="on"' : ''}></i>`).join('')}</div>`;
  const CUBE = `<div class="cube">${[1, 2, 3, 4, 5, 6].map(faceHtml).join('')}</div>`;
  // 각 숫자가 위(화면 쪽)를 보게 하는 회전
  const FACE_ROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 5: [-90, 0], 2: [90, 0] };
  const SPD = () => ({ slow: 1.35, normal: 1, fast: 0.55 }[SET.speed] || 1);

  // ---------- 주사위 판 ----------
  function makeTray(el) {
    el.innerHTML = `<div class="tray-felt"><div class="tray-line"></div><span class="tray-tag enemy"></span><span class="tray-tag mine"></span>
      <div class="tray-dice"></div><div class="cup" tabindex="0" hidden><div class="cup-body"><span class="cup-n"></span></div><div class="cup-rim"></div></div><div class="tray-hint" hidden></div></div>`;
    const felt = el.querySelector('.tray-felt'), diceL = el.querySelector('.tray-dice'), cup = el.querySelector('.cup'), hint = el.querySelector('.tray-hint');
    const T = { el, felt };
    T.tags = (enemyTxt, mineTxt) => { el.querySelector('.tray-tag.enemy').textContent = enemyTxt; el.querySelector('.tray-tag.mine').textContent = mineTxt; };
    T.clear = () => {
      for (const d of diceL.children) d.animate([{ opacity: 1 }, { opacity: 0, transform: d.style.transform + ' translateY(6px)' }], { duration: 220, fill: 'forwards' });
      const old = [...diceL.children];
      setTimeout(() => old.forEach(d => d.remove()), 230);
    };
    // 컵: 꾹 눌러 흔들고 놓으면 던짐. onThrow({x,y,vx,vy,power})
    let shake = null;
    T.showCup = (n, text, onThrow) => {
      T.cancelCup();
      cup.hidden = false; hint.hidden = false;
      hint.innerHTML = text || '🎲 <b>컵을 꾹 눌러 흔들고, 놓으면 던져요</b> <small>(스페이스 바도 돼요)</small>';
      cup.querySelector('.cup-n').textContent = '×' + n;
      const W = felt.clientWidth, H = felt.clientHeight;
      const home = { x: W - 70, y: H - 58 };
      cup.style.transform = `translate(${home.x}px, ${home.y}px)`;
      let pos = { ...home }, hist = [], power = 0, held = false;
      const start = (e) => {
        if (held) return;
        held = true; power = 0; hist = [];
        cup.classList.add('shaking');
        if (e && e.pointerId != null) { try { cup.setPointerCapture(e.pointerId); } catch (x) { /* 무시 */ } }
        shake = setInterval(() => { power = Math.min(1, power + 0.06); GW.SFX.rattle(0.5 + power); cup.style.setProperty('--amp', (3 + power * 7) + 'deg'); }, 75);
      };
      const move = (e) => {
        if (!held || e.pointerId == null) return;
        const b = felt.getBoundingClientRect();
        pos = { x: Math.max(0, Math.min(W - 60, e.clientX - b.left - 30)), y: Math.max(0, Math.min(H - 56, e.clientY - b.top - 30)) };
        cup.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
        hist.push({ x: pos.x, y: pos.y, t: performance.now() }); if (hist.length > 6) hist.shift();
      };
      const release = () => {
        if (!held) return;
        held = false; clearInterval(shake);
        cup.classList.remove('shaking');
        let vx = -1, vy = -0.6;
        if (hist.length > 1) { const a = hist[0], b = hist[hist.length - 1]; const dt = Math.max(16, b.t - a.t); vx = (b.x - a.x) / dt; vy = (b.y - a.y) / dt; }
        cup.classList.add('tip');
        setTimeout(() => { cup.classList.remove('tip'); cup.hidden = true; hint.hidden = true; }, 260);
        cleanup();
        onThrow({ x: pos.x + 28, y: pos.y + 20, vx, vy, power: Math.max(0.3, power) });
      };
      const key = (e) => {
        if (e.code !== 'Space' && e.code !== 'Enter') return;
        e.preventDefault();
        if (e.type === 'keydown' && !e.repeat) start(); else if (e.type === 'keyup') release();
      };
      function cleanup() {
        cup.onpointerdown = cup.onpointermove = cup.onpointerup = cup.onpointercancel = null;
        window.removeEventListener('keydown', key); window.removeEventListener('keyup', key);
      }
      cup.onpointerdown = e => { e.preventDefault(); start(e); };
      cup.onpointermove = move;
      cup.onpointerup = release; cup.onpointercancel = release;
      window.addEventListener('keydown', key); window.addEventListener('keyup', key);
      T.cancelCup = () => { cleanup(); clearInterval(shake); cup.hidden = true; hint.hidden = true; held = false; };
    };
    T.cancelCup = () => { cup.hidden = true; hint.hidden = true; };
    // 주사위 던지기 애니메이션. rolls: [{roll, hit}], zone: 'mine'|'enemy'
    T.throwDice = (rolls, zone, from) => {
      if (!rolls.length) return Promise.resolve();
      const W = felt.clientWidth, H = felt.clientHeight;
      const size = rolls.length > 18 ? 18 : rolls.length > 10 ? 22 : 26;
      const top = zone === 'enemy' ? 8 : H / 2 + 6, h = H / 2 - 14 - size;
      const cols = Math.max(1, Math.floor((W - 30) / (size + 10)));
      const slots = [];
      for (let i = 0; i < cols * Math.max(1, Math.floor(h / (size + 8)) + 1); i++) slots.push(i);
      for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
      const rowsN = Math.max(1, Math.floor(h / (size + 8)) + 1);
      const src = from || (zone === 'enemy' ? { x: 10, y: -30, vx: 1, vy: 0.5, power: 0.7 } : { x: W - 60, y: H - 40, vx: -1, vy: -0.5, power: 0.7 });
      const k = SPD();
      const proms = rolls.map((r, i) => {
        const slot = slots[i % slots.length];
        const cx = 15 + (slot % cols) * ((W - 30 - size) / Math.max(1, cols - 1 || 1)) + (Math.random() - .5) * 8;
        const cy = top + (Math.floor(slot / cols) % rowsN) * (h / Math.max(1, rowsN - 1 || 1)) + (Math.random() - .5) * 6;
        const d = document.createElement('div');
        d.className = 'd3';
        d.style.setProperty('--s', size + 'px');
        d.innerHTML = CUBE;
        diceL.appendChild(d);
        const cube = d.firstChild;
        const [fx, fy] = FACE_ROT[r.roll];
        const spin = 2 + Math.floor(src.power * 3 + Math.random() * 2);
        const z = (Math.random() - .5) * 40;
        const rx0 = Math.random() * 360, ry0 = Math.random() * 360;
        const dur = (850 + Math.random() * 350) * k;
        const sx = src.x + (Math.random() - .5) * 20, sy = src.y + (Math.random() - .5) * 20;
        const mx = (sx + cx) / 2 + src.vx * 30, my = Math.min(sy, cy) - 30 - src.power * 30;
        d.animate([
          { transform: `translate(${sx}px, ${sy}px) scale(1.5)`, opacity: 0 },
          { transform: `translate(${mx}px, ${my}px) scale(1.35)`, opacity: 1, offset: .35 },
          { transform: `translate(${cx}px, ${cy}px) scale(1)`, opacity: 1, offset: .68 },
          { transform: `translate(${cx + src.vx * 6}px, ${cy - 7}px) scale(1.06)`, opacity: 1, offset: .82 },
          { transform: `translate(${cx}px, ${cy}px) scale(1)`, opacity: 1 },
        ], { duration: dur, delay: i * 18 * k, easing: 'cubic-bezier(.25,.6,.35,1)', fill: 'forwards' });
        cube.animate([
          { transform: `rotateZ(0deg) rotateX(${rx0}deg) rotateY(${ry0}deg)` },
          { transform: `rotateZ(${z}deg) rotateX(${fx + 360 * spin}deg) rotateY(${fy + 360 * (spin - 1)}deg)` },
        ], { duration: dur * .9, delay: i * 18 * k, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
        d._r = r;
        return wait(dur + i * 18 * k);
      });
      setTimeout(() => GW.SFX.diceLand(rolls.length), 300 * k);
      return Promise.all(proms);
    };
    T.reveal = (zone) => {
      for (const d of diceL.children) {
        if (!d._r || d._zone) continue;
        d._zone = zone;
        d.classList.add(d._r.hit ? 'hit' : 'miss');
      }
    };
    return T;
  }

  // ---------- 전장 장면 ----------
  // 목록 그림: 3D 모델 (못 쓰면 예전 그림)
  const ico = (t, p, size, spin, flat) => (SET.solid && P[p] && GW.M3 && GW.M3.icon(t, p, size, spin)) || GW.unitSvg(t, P[p] ? P[p].color : '#999', flat || size);
  // 전투 장면용 3D 화면 (한 번 만들어 계속 씀)
  let stage3d = null;
  function getStage3d() {
    if (!SET.solid || !GW.M3) return null;
    if (stage3d === null) {
      const cv = document.createElement('canvas');
      cv.className = 'stg-3d';
      stage3d = GW.M3.create();
      stage3d.cv = cv;
      if (!stage3d.init(cv)) stage3d = false;
    }
    return stage3d && stage3d.ok ? stage3d : null;
  }
  const STG_W = { inf: .7, art: 1.35, arm: 1.2, ftr: 1.4, bmb: 1.9, sub: 1.95, dd: 2, tp: 1.9, cv: 2.4, bb: 2.5 };
  function makeStage(el, b) {
    const v3 = getStage3d();
    return v3 ? makeStage3d(el, b, v3) : makeStage2d(el, b);
  }
  // 3D 전투 장면: 자리 잡기·쓰러짐만 바꾸고, 사격 연출은 공통으로 씀
  function makeStage3d(el, b, v3) {
    const S = makeStage2d(el, b), sea = GW.isSea(b.id);
    el.classList.add('solid');
    el.querySelector('.stg-ground').after(v3.cv);
    const items = new Map(), dying = new Set();
    let size = 0, W = 0, H = 0;
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const visY = m => m.y - (m.alt + .35) * m.s * .694;
    S.sync = (animate) => {
      if (!W || el.clientWidth !== W || el.clientHeight !== H) { W = el.clientWidth || 600; H = el.clientHeight || 170; v3.resize(W, H); v3.setView({ x: 0, y: 0, k: 1 }); }
      const seen = new Set();
      const sides = ['att', 'def'].map(side => ({ side, units: GW.combatants(st, b.id, b.att, side).slice().sort((x, y) => U[x.t].order - U[y.t].order) }));
      const rowsY = sea ? [H * .66, H * .81, H * .96] : [H * .64, H * .79, H * .94];
      const airY = H * .6;
      // 모두 들어갈 때까지 조금씩 작게
      const pack = (units, sz, gap = 1.06) => {
        const ext = [0, 0, 0], out = []; let a = 0;
        for (const u of units) {
          const w = STG_W[u.t] * sz * gap;
          if (U[u.t].cls === 'A') { out.push({ u, d: a + w / 2, y: airY + (out.length % 2) * H * .06, alt: H * .33 / (sz * .694) }); a += w; continue; }
          const r = [2, 1, 0].reduce((m, i) => (ext[i] < ext[m] ? i : m), 2);
          out.push({ u, d: ext[r] + w / 2 + (r % 2) * sz * .3, y: rowsY[r], alt: 0 });
          ext[r] += w;
        }
        return { out, w: Math.max(a, ...ext) + sz * .3 };
      };
      let sz = sea ? H * .27 : H * .3;
      const front = Math.min(60, W * .06), room = W / 2 - front - 10;
      while (sz > 11 && sides.some(x => pack(x.units, sz).w > room)) sz *= .93;
      size = sz;
      let gap = 1.06; // 자리가 남으면 넓게 벌려 섬
      while (gap < 1.7 && !sides.some(x => pack(x.units, sz, gap + .05).w > room)) gap += .05;
      for (const { side, units } of sides) {
        const box = el.querySelector('.stg-units.' + side);
        for (const { u, d, y, alt } of pack(units, sz, gap).out) {
          seen.add(u.id);
          const x = side === 'att' ? W / 2 - front - d : W / 2 + front + d;
          let m = items.get(u.id);
          if (!m) {
            const s = document.createElement('div'); // 섬광·연기를 붙일 자리
            s.className = 'spr ghost ' + side;
            box.appendChild(s);
            m = { id: u.id, t: u.t, o: u.o, s: sz, x: calm ? x : x + (side === 'att' ? -70 : 70), y, alt, ph: (u.id * 1.7) % 6.28, yaw: side === 'att' ? -.12 : Math.PI + .12, kind: U[u.t].cls === 'A' ? 2 : U[u.t].cls === 'S' ? 1 : 0, dir: side === 'att' ? 1 : -1, el: s };
            s._side = side; s._t = u.t; s._m = m;
            items.set(u.id, m); S.sprites.set(u.id, s);
          }
          m.tx = x; m.y = y; m.alt = alt; m.s = sz; m.dmg = u.t === 'bb' && u.hp === 1;
          const s = m.el, w = STG_W[u.t] * sz;
          s.style.width = w + 'px';
          s._w = w; s._x = x - w / 2 - (side === 'def' ? W / 2 : 0); s._y = visY(m) - 19;
          s.style.transform = `translate(${s._x}px, ${s._y}px)`;
          s.classList.toggle('dmg', m.dmg);
        }
      }
      let deaths = 0;
      for (const [id, m] of items) {
        if (seen.has(id)) continue;
        items.delete(id); S.sprites.delete(id);
        if (!animate) { m.el.remove(); continue; }
        deaths++;
        S.explode(m.el); m.el.remove();
        m.dead = performance.now(); m.alt0 = m.alt; m.kindDead = m.kind; dying.add(m);
        if (m.kind === 2) m.kind = 0; // 프로펠러 멈춤
      }
      v3.setUnits([...items.values(), ...dying]);
      return deaths;
    };
    v3.onFrame = (tm) => {
      for (const m of items.values()) {
        const fired = m.el._fired ? (tm - m.el._fired) / 260 : 2, hurt = m.el._hurt ? (tm - m.el._hurt) / 420 : 2;
        const kick = fired < 1 ? Math.sin(Math.PI * Math.max(0, fired)) * m.s * .14 : 0;
        m.hx = calm ? m.tx : (m.hx === undefined ? m.x : m.hx) + (m.tx - (m.hx === undefined ? m.x : m.hx)) * .12;
        const walk = m.kind === 0 && Math.abs(m.tx - m.hx) > 2;
        m.x = m.hx - m.dir * kick + (hurt < 1 ? Math.sin(tm / 18) * 3 * (1 - hurt) : 0);
        m.flash = hurt < 1 ? Math.max(0, 1 - hurt) * .85 : 0;
        if (m.kind === 0) m.alt = walk ? Math.abs(Math.sin(tm / 80 + m.ph)) * .1 : 0;
      }
      for (const m of dying) {
        const q = (tm - m.dead) / 1300;
        if (q >= 1) { dying.delete(m); v3.setUnits([...items.values(), ...dying]); continue; }
        const e = Math.min(1, Math.max(0, q) * 1.5);
        m.flash = Math.max(0, .9 - q * 5); m.dmg = true;
        if (m.kindDead === 2) { m.tip = -e * .9; m.alt = m.alt0 * (1 - e * e); m.x += m.dir * 1.6; }   // 추락
        else if (m.kindDead === 1) { m.tip = .04 + q * .75; m.alt = -q * q * 1.5; }                     // 침몰
        else if (m.t === 'inf') { m.tip = Math.min(1.45, e * 1.7); }                                   // 쓰러짐
        else { m.tip = .12 * e; m.alt = 0; }                                                           // 파괴
        if (q > .75 && m.kindDead !== 1) m.s = size * (1 - (q - .75) * 4);
      }
    };
    const onResize = () => { if (el.isConnected && el.clientWidth && (el.clientWidth !== W || el.clientHeight !== H)) { S.sync(false); for (const m of items.values()) m.x = m.hx = m.tx; } };
    window.addEventListener('resize', onResize);
    S.close = () => { window.removeEventListener('resize', onResize); v3.onFrame = null; v3.clear(); };
    return S;
  }
  function makeStage2d(el, b) {
    const sea = GW.isSea(b.id);
    el.className = 'bt-stage ' + (sea ? 'sea' : 'land');
    el.innerHTML = `<div class="stg-sky"></div><div class="stg-ground"></div><div class="stg-units att"></div><div class="stg-units def"></div><div class="stg-fx"></div>`;
    const S = { el, sprites: new Map() };
    const fxL = el.querySelector('.stg-fx');
    S.sync = (animate) => {
      const seen = new Set();
      let deaths = 0;
      for (const side of ['att', 'def']) {
        const box = el.querySelector('.stg-units.' + side);
        const units = GW.combatants(st, b.id, b.att, side).slice().sort((a, c) => U[a.t].order - U[c.t].order);
        const W = box.clientWidth || 300, H = el.clientHeight || 120;
        const shown = units.slice(0, 16);
        const air = shown.filter(u => U[u.t].cls === 'A'), grd = shown.filter(u => U[u.t].cls !== 'A');
        const place = (list, yBase, rowH) => list.forEach((u, i) => {
          seen.add(u.id);
          const per = Math.max(1, Math.ceil(list.length / 2));
          const row = Math.floor(i / per), col = i % per;
          const sp = per > 1 ? (W - 50) / (per - 1) : 0;
          let x = 8 + col * Math.min(sp, 46) + row * 18;
          if (side === 'def') x = W - 44 - (x - 8);
          const y = yBase + row * rowH;
          let s = S.sprites.get(u.id);
          if (!s) {
            s = document.createElement('div');
            s.className = 'spr ' + side + ' c-' + U[u.t].cls;
            s.innerHTML = `<div class="spr-in">${GW.unitSvg(u.t, P[u.o].color, 38)}</div>`;
            box.appendChild(s);
            S.sprites.set(u.id, s);
            s.animate([{ opacity: 0, transform: `translate(${x + (side === 'att' ? -40 : 40)}px, ${y}px)` }, { opacity: 1, transform: `translate(${x}px, ${y}px)` }], { duration: 450 + Math.random() * 200, easing: 'ease-out' });
          }
          s.style.transform = `translate(${x}px, ${y}px)`;
          s._x = x; s._y = y; s._side = side; s._t = u.t;
          s.classList.toggle('dmg', u.t === 'bb' && u.hp === 1);
        });
        place(air, 4, 20);
        place(grd, sea ? H - 64 : H - 70, 22);
        const more = units.length - shown.length;
        let m = box.querySelector('.spr-more');
        if (more > 0) { if (!m) { m = document.createElement('span'); m.className = 'spr-more'; box.appendChild(m); } m.textContent = '+' + more; } else if (m) m.remove();
      }
      for (const [id, s] of S.sprites) {
        if (seen.has(id)) continue;
        S.sprites.delete(id);
        if (!animate) { s.remove(); continue; }
        deaths++;
        S.explode(s);
        s.classList.add('dying');
        setTimeout(() => s.remove(), 1100);
      }
      return deaths;
    };
    const center = s => {
      const box = s.parentElement.getBoundingClientRect(), st0 = el.getBoundingClientRect();
      return { x: box.left - st0.left + s._x + (s._w || 38) / 2, y: box.top - st0.top + s._y + 19 };
    };
    S.explode = (s) => {
      const c = center(s);
      const e = document.createElement('div');
      e.className = 'stg-boom';
      e.style.left = c.x + 'px'; e.style.top = c.y + 'px';
      fxL.appendChild(e);
      setTimeout(() => e.remove(), 1000);
    };
    // 한쪽이 쏘기: shooters 굴린 기록, hits 명중 기록
    S.fire = async (side, rolls) => {
      if (!rolls.length) return;
      const k = SPD();
      const shooters = rolls.map(r => S.sprites.get(r.id)).filter(Boolean);
      const targets = [...S.sprites.values()].filter(s => s._side !== side);
      GW.SFX.fire(rolls.map(r => r.t), 1);
      rolls.forEach((r, i) => {
        const s = S.sprites.get(r.id);
        if (!s) return;
        setTimeout(() => {
          s.classList.remove('shoot'); void s.offsetWidth; s.classList.add('shoot'); s._fired = performance.now();
          if (!targets.length) return;
          const tg = targets[Math.floor(Math.random() * targets.length)];
          const a = center(s), z = center(tg);
          const tr = document.createElement('div');
          const air = U[r.t].cls === 'A', bomb = r.t === 'bmb', big = ['art', 'bb', 'arm', 'cv', 'dd'].includes(r.t);
          tr.className = 'tracer ' + (bomb ? 'bomb' : big ? 'shell' : 'bullet');
          const dx = z.x - a.x + (Math.random() - .5) * 14, dy = z.y - a.y + (Math.random() - .5) * 10;
          const ang = Math.atan2(dy, dx) * 180 / Math.PI;
          tr.style.left = a.x + 'px'; tr.style.top = a.y + 'px';
          fxL.appendChild(tr);
          const dur = (big ? 420 : 260) * k;
          const mid = big && !air ? -40 : 0;
          tr.animate([
            { transform: `translate(0,0) rotate(${ang}deg)`, opacity: 1 },
            { transform: `translate(${dx / 2}px, ${dy / 2 + mid}px) rotate(${ang}deg)`, opacity: 1, offset: .5 },
            { transform: `translate(${dx}px, ${dy}px) rotate(${ang}deg)`, opacity: .9 },
          ], { duration: dur, easing: 'linear', fill: 'forwards' });
          setTimeout(() => {
            tr.remove();
            if (r.hit) {
              tg.classList.remove('hurt'); void tg.offsetWidth; tg.classList.add('hurt'); tg._hurt = performance.now();
              const e = document.createElement('div'); e.className = 'stg-hit'; e.style.left = z.x + 'px'; e.style.top = z.y + 'px'; fxL.appendChild(e); setTimeout(() => e.remove(), 600);
            } else {
              const e = document.createElement('div'); e.className = sea ? 'stg-splash' : 'stg-dust'; e.style.left = (z.x + (Math.random() - .5) * 30) + 'px'; e.style.top = (z.y + 14) + 'px'; fxL.appendChild(e); setTimeout(() => e.remove(), 700);
            }
          }, dur);
        }, i * 55 * k + Math.random() * 60);
      });
      void shooters;
      await wait((rolls.length * 55 + 520) * k);
      if (rolls.some(r => r.hit)) { GW.SFX.hit(); shakeEl(el.closest('.battle-box')); }
      else if (sea) GW.SFX.splash();
    };
    return S;
  }
  function shakeEl(e) { if (!e) return; e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); }

  function openBattle(b, mode) {
    return new Promise(resolve => {
      const box = $('#battle-box');
      $('#battle').hidden = false;
      const human = st.human;
      const attHuman = b.att === human;
      const defP = b.def;
      let lastRolls = null, rolling = false, pickState = null, msg = '';
      let auto = mode === 'defend' && !SET.manualCas && !SET.manualDice;
      const startA = countTypes(b.startAtt), startD = countTypes(b.startDef);
      function countTypes(arr) { const c = {}; arr.forEach(t => { c[t] = (c[t] || 0) + 1; }); return c; }
      box.innerHTML = `<div class="bt-head"></div><div class="bt-stage"></div><div class="bt-tray"></div><div class="bt-body"></div>`;
      const stage = makeStage(box.querySelector('.bt-stage'), b);
      const tray = makeTray(box.querySelector('.bt-tray'));
      const enemyP = attHuman ? defP : b.att;
      tray.tags(`${P[enemyP] ? P[enemyP].name : '적'}의 주사위`, '나의 주사위');
      const body = box.querySelector('.bt-body');
      let throwWaiter = null, preThrown = null;
      const myRollers = () => {
        const att = GW.combatants(st, b.id, b.att, 'att'), def = GW.combatants(st, b.id, b.att, 'def');
        if (!att.length || !def.length) return 0;
        const plan = attHuman ? GW.rollPlan(att, 'att', def, 'main') : GW.rollPlan(def, 'def', att, 'main');
        return plan.length;
      };
      const manual = () => SET.manualDice && !auto;

      function sideHtml(side) {
        const units = GW.combatants(st, b.id, b.att, side);
        const now = countTypes(units.map(u => u.t));
        const start = side === 'att' ? startA : startD;
        const owner = side === 'att' ? b.att : defP;
        const rolls = lastRolls ? (side === 'att' ? lastRolls.ra : lastRolls.rd).rolls : [];
        let h = `<h3>${GW.emblemSvg(owner, 28)} ${P[owner] ? P[owner].name : '적'} <span class="role">${side === 'att' ? '공격' : '방어'}${owner === human ? ' · 나' : ''}</span></h3><div class="bt-units">`;
        const artBoost = side === 'att' ? (now.art || 0) : 0;
        for (const t of Object.keys(start).sort((a, c) => U[a].order - U[c].order)) {
          const n = now[t] || 0;
          const v = side === 'att' ? U[t].a : U[t].d;
          let vtxt = `${v}이하 명중`;
          if (t === 'inf' && side === 'att' && artBoost) vtxt = `${Math.min(artBoost, n)}명은 2이하 (포병 지원)`;
          const dmg = units.filter(u => u.t === t && u.t === 'bb' && u.hp === 1).length;
          h += `<div class="bt-u ${n ? '' : 'dead'}">${ico(t, owner, 40, false, 26)}<div><b>${U[t].name}</b> <span class="hitv">${v > 0 ? vtxt : '싸우지 못함'}${dmg ? ` · 손상 ${dmg}` : ''}</span></div><span class="cnt">${n}<small style="color:#999">/${start[t]}</small></span>
            <div class="dice-row">${rolls.filter(r => r.t === t).map(r => dieHtml(r.roll, r.hit)).join('')}</div></div>`;
        }
        return h + '</div>';
      }
      function draw() {
        const over = b.over;
        const canRet = attHuman && GW.canRetreat(st, b) && !rolling;
        box.querySelector('.bt-head').innerHTML = `<h2>${GW.isSea(b.id) ? '🌊 해전' : '⚔️ 지상전'} — ${GW.REG[b.id].n}</h2><span class="bt-round">${b.round ? b.round + '라운드' : '전투 준비'}</span>`;
        let res = '';
        if (over) {
          const won = (b.result === 'win') === attHuman;
          const txt = { win: attHuman ? '승리! 점령했어요' : '방어 실패…', lose: attHuman ? '공격 실패…' : '방어 성공!', retreat: attHuman ? '퇴각했어요' : '적이 물러갔어요!', draw: '교착 — 양쪽 모두 버텼어요', held: '교착 — 땅을 차지하지 못했어요' }[b.result];
          res = `<div class="bt-result ${b.result === 'draw' || b.result === 'held' ? '' : (won || (!attHuman && b.result === 'retreat') ? 'win' : 'lose')}">${txt}</div>`;
          if (GW.isSea(b.id) && b.result === 'win' && attHuman) res = `<div class="bt-result win">해전 승리! 바다를 장악했어요</div>`;
        }
        const idleManual = !over && !rolling && !pickState && manual();
        body.innerHTML = `<div class="bt-sides"><div class="bt-side">${sideHtml('att')}</div><div class="bt-vs">VS</div><div class="bt-side">${sideHtml('def')}</div></div>
          <div class="bt-log">${msg || (b.round ? '' : '양쪽 부대가 마주 섰어요. 주사위를 던져 싸우세요!')}</div>
          ${pickState ? pickHtml() : ''}
          ${res}
          <div class="modal-actions">
            ${over ? '<button class="btn primary" id="bt-close">확인</button>' : `
              ${canRet ? '<button class="btn" id="bt-ret">🏳️ 퇴각</button>' : ''}
              ${pickState ? '' : `<button class="btn" id="bt-auto" ${rolling && !auto && !awaitingThrow ? 'disabled' : ''}>${auto ? '⏸ 멈추기' : '⏩ 끝까지 자동'}</button>
              <button class="btn primary" id="bt-roll" ${(rolling && !awaitingThrow) || auto ? 'disabled' : ''}>${manual() ? '⚡ 바로 굴리기' : '🎲 주사위 굴리기'}</button>`}`}
          </div>`;
        const c = $('#bt-close');
        if (c) c.onclick = () => { tray.cancelCup(); if (stage.close) stage.close(); $('#battle').hidden = true; GW.reportBattle(st, b); resolve(); };
        const r = $('#bt-roll'); if (r) r.onclick = () => { GW.SFX.click(); if (throwWaiter) { tray.cancelCup(); const w = throwWaiter; throwWaiter = null; w(null); } else { tray.cancelCup(); preThrown = 'quick'; roll(); } };
        const a = $('#bt-auto'); if (a) a.onclick = () => { auto = !auto; GW.SFX.click(); if (auto && throwWaiter) { tray.cancelCup(); const w = throwWaiter; throwWaiter = null; w(null); } else if (auto) { tray.cancelCup(); roll(); } draw(); };
        const rt = $('#bt-ret'); if (rt) rt.onclick = () => { tray.cancelCup(); GW.retreat(st, b); msg = '부대가 들어왔던 곳으로 물러났어요.'; MV.render(st); stage.sync(false); draw(); };
        if (pickState) bindPick();
        if (idleManual && !throwWaiter) {
          const n = myRollers();
          if (n) tray.showCup(n, null, (v) => { preThrown = v; roll(); });
        }
      }
      function pickHtml() {
        const ps = pickState;
        const need = Math.min(ps.hits.sub + ps.hits.air + ps.hits.gen, GW.maxAssignable(ps.units, ps.hits));
        return `<div class="cas-pick"><b>💥 명중 ${need}발!</b> 잃을 부대를 ${need}개 고르세요. (전함은 한 번 맞으면 손상만 돼요)${ps.err ? `<div style="color:#a8322a">${ps.err}</div>` : ''}
          <div class="row">${ps.units.map(u => `<span class="cas-btn ${ps.picked.has(u.id) ? 'on' : ''}" data-u="${u.id}">${ico(u.t, u.o, 34, false, 22)}${U[u.t].name}${u.t === 'bb' ? (u.hp === 2 ? '(멀쩡)' : '(손상)') : ''}</span>`).join('')}</div>
          <div class="modal-actions"><button class="btn small" id="cas-auto">자동으로 고르기</button><button class="btn primary small" id="cas-ok">확정</button></div></div>`;
      }
      function bindPick() {
        body.querySelectorAll('.cas-btn').forEach(e => e.onclick = () => {
          const id = +e.dataset.u;
          GW.SFX.click();
          if (pickState.picked.has(id)) pickState.picked.delete(id); else pickState.picked.add(id);
          pickState.err = ''; draw();
        });
        $('#cas-auto').onclick = () => { const ps = pickState; pickState = null; ps.done(GW.autoCasualties(ps.units, ps.hits, ps.keepLand)); };
        $('#cas-ok').onclick = () => {
          const ps = pickState;
          const list = ps.units.filter(u => ps.picked.has(u.id)).map(u => ({ u, dmg: u.t === 'bb' && u.hp === 2 }));
          const err = GW.validCasualties(ps.units, ps.hits, list);
          if (err) { ps.err = err; GW.SFX.error(); draw(); return; }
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
          draw();
        });
      };
      // 주사위 던지기 직전: 내 주사위가 있으면 컵을 흔들어 던지길 기다림
      const beforeStep = async (step, pa, pd) => {
        tray.clear();
        const mine = attHuman ? pa : pd;
        if (!manual()) { lastThrow = null; preThrown = null; await wait(120); return; }
        if (!mine.length) { lastThrow = null; await wait(120); return; }
        if (preThrown) { lastThrow = preThrown === 'quick' ? null : preThrown; preThrown = null; return; }
        msg = step === 'surprise' ? '🔱 잠수함 기습 사격! 내 잠수함 주사위를 던지세요.' : '다음 사격! 주사위를 던지세요.';
        awaitingThrow = true; draw();
        lastThrow = await new Promise(res => {
          throwWaiter = res;
          tray.showCup(mine.length, step === 'surprise' ? '🔱 <b>잠수함 기습!</b> 컵을 흔들어 던지세요' : null, v => { if (throwWaiter) { const w = throwWaiter; throwWaiter = null; w(v); } });
        });
        awaitingThrow = false;
      };
      let lastThrow = null, awaitingThrow = false;
      async function roll() {
        if (rolling || b.over) return;
        rolling = true; msg = manual() ? '주사위를 던졌어요!' : '주사위를 굴리는 중…'; draw();
        const k = SPD();
        await GW.battleRound(st, b, chooser, async (step, ra, rd) => {
          stage.sync(true);
          const mineR = attHuman ? ra : rd, enemyR = attHuman ? rd : ra;
          // 주사위가 판 위로
          await Promise.all([
            tray.throwDice(mineR.rolls, 'mine', lastThrow),
            wait(150 * k).then(() => tray.throwDice(enemyR.rolls, 'enemy')),
          ]);
          lastThrow = null;
          tray.reveal('x');
          const ha = ra.hits.sub + ra.hits.air + ra.hits.gen, hd = rd.hits.sub + rd.hits.air + rd.hits.gen;
          GW.SFX.hitDing(attHuman ? ha : hd);
          lastRolls = { ra, rd };
          msg = `${step === 'surprise' ? '🔱 잠수함 기습! ' : ''}${P[b.att].name} 명중 <b>${ha}</b> · ${P[defP] ? P[defP].name : '수비'} 명중 <b>${hd}</b>`;
          draw();
          await wait(250 * k);
          // 사격 모션: 공격 → 방어 (실제로는 동시에 쏜 결과예요)
          await stage.fire('att', ra.rolls);
          await stage.fire('def', rd.rolls);
        }, beforeStep);
        stage.sync(true);
        rolling = false;
        if (!b.over && !attHuman && GW.AI.shouldRetreat(st, b)) { GW.retreat(st, b); msg += '<br>적이 불리하다고 보고 물러났어요!'; stage.sync(false); }
        MV.render(st);
        if (b.over) {
          const good = (b.result === 'win') === attHuman || (!attHuman && b.result === 'retreat');
          if (b.result === 'win' || b.result === 'lose' || b.result === 'retreat') setTimeout(() => (good ? GW.SFX.capture() : GW.SFX.lose()), 300);
        }
        draw();
        if (auto && !b.over) { await wait(400 * k); roll(); }
      }
      GW.checkBattleEnd(st, b);
      draw();
      requestAnimationFrame(() => { stage.sync(false); if (!b.over) GW.SFX.distant(); });
      if (auto) roll();
    });
  }

  // ---------- 메뉴·현황·끝 ----------
  async function openMenu() {
    $('#modal-box').dataset.closable = '1';
    const html = `<h2>☰ 메뉴</h2>
      <p><label><input type="checkbox" id="set-dice" ${SET.manualDice ? 'checked' : ''}/> 🎲 주사위를 직접 던지기 (컵을 흔들어 던져요. 끄면 버튼으로 굴려요)</label></p>
      <p><label><input type="checkbox" id="set-man" ${SET.manualCas ? 'checked' : ''}/> 내 부대 피해를 직접 고르기 (끄면 값싼 부대부터 자동으로 잃어요)</label></p>
      <p><label><input type="checkbox" id="set-3d" ${SET.solid && MV.has3d() ? 'checked' : ''} ${MV.has3d() ? '' : 'disabled'}/> 🪖 부대를 3D 모델로 보기 (끄면 숫자 칩으로 보여요)</label></p>
      <p>소리: <select id="set-snd"><option value="all">효과음 + 배경 소리</option><option value="sfx">효과음만</option><option value="off">끄기</option></select>
        &nbsp; 크기 <input type="range" id="set-vol" min="0" max="1" step="0.05" style="vertical-align:middle"/></p>
      <p>컴퓨터 진행 속도: <select id="set-speed"><option value="slow">느리게</option><option value="normal">보통</option><option value="fast">빠르게</option></select></p>
      <p class="muted">난이도: ${{ easy: '쉬움', normal: '보통', hard: '어려움' }[st.diff]} · 당신의 나라: ${P[st.human].full}</p>`;
    const p = modal(html, [{ label: '타이틀로', value: 'title' }, { label: '항복하고 새 게임', value: 'new', cls: 'danger' }, { label: '닫기', value: 'close', cls: 'primary' }]);
    $('#set-speed').value = SET.speed;
    $('#set-snd').value = GW.SFX.cfg.mode;
    $('#set-vol').value = GW.SFX.cfg.vol;
    $('#set-snd').onchange = e => { GW.SFX.setMode(e.target.value); sndIcon(); };
    $('#set-vol').oninput = e => { GW.SFX.setVol(+e.target.value); GW.SFX.coin(); };
    $('#set-3d').onchange = e => { SET.solid = e.target.checked; saveSet(); MV.set3d(SET.solid); renderPhase(); renderRegion(); };
    $('#set-dice').onchange = e => { SET.manualDice = e.target.checked; saveSet(); };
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
    (won ? GW.SFX.victory : GW.SFX.defeat)();
    $('#modal-box').dataset.closable = '0';
    await modal(`<div style="text-align:center">${GW.emblemSvg(st.human, 90)}<h2 style="font-size:32px">${won ? '🏆 승리!' : '패배…'}</h2>
      <p style="font-size:17px">${GW.dateLabel(st.round)}, ${GW.TEAMS[st.winner]}이(가) 전쟁에서 이겼어요.</p>
      <p class="muted">${st.round}라운드 · 치른 전투 ${st.stats.battles}번</p></div>`, [{ label: '새 전쟁', value: 1, cls: 'primary' }]);
    location.reload();
  }

  // ---------- 호외 (큰 소식) ----------
  let newsQ = Promise.resolve();
  function news(txt) {
    newsQ = newsQ.then(() => new Promise(res => {
      const el = $('#news');
      const clean = txt.replace(/^[^\p{L}\p{N}]+/u, '');
      const head = clean.split(/[!.]/)[0];
      const rest = clean.slice(head.length).replace(/^[!.\s]+/, '');
      el.innerHTML = `<div class="news-paper"><div class="np-top"><span>전선 일보</span><span>號外</span><span>${GW.dateLabel(st.round)}</span></div>
        <div class="np-head">${head}${clean[head.length] === '!' ? '!' : ''}</div>${rest ? `<div class="np-sub">${rest}</div>` : ''}<div class="np-foot">— 전선 특파원 보도 · 눌러서 닫기</div></div>`;
      el.hidden = false;
      GW.SFX.teletype(700);
      let done = false;
      const close = () => { if (done) return; done = true; el.hidden = true; res(); };
      el.onclick = close;
      setTimeout(close, 4200);
    }));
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
