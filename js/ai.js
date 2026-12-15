// THE GREAT WAR:WW2 — 컴퓨터 지휘관
(function () {
  const GW = window.GW;
  const U = GW.UNITS;
  const MAP = window.GW_MAP;
  const isLand = GW.isLand, isSea = GW.isSea;
  const AI = GW.AI = {};

  const THR = { easy: 0.85, normal: 0.7, hard: 0.6 };
  const NAVAL = { JPN: 4, UK: 3, USA: 5, GER: 0, SOV: 0 }; // 바라는 수송선 수
  const MIX = {
    GER: { inf: 4, art: 2, arm: 3, ftr: 1, sub: 0.4 },
    SOV: { inf: 6, art: 2, arm: 2, ftr: 0.6 },
    JPN: { inf: 3, art: 1, arm: 1.5, ftr: 1, dd: 1, cv: 0.4, tp: 0 },
    UK: { inf: 3, art: 1, arm: 1.5, ftr: 1, dd: 0.8, tp: 0 },
    USA: { inf: 3, art: 1, arm: 2, ftr: 0.8, bmb: 0.8, dd: 1, cv: 0.4, tp: 0 },
  };
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // ---------- 상황 판단 ----------
  function frontDist(st, p) {
    const dist = {};
    const q = [];
    for (const r of MAP.regions) {
      if (isLand(r.id) && GW.hostileLand(st, p, r.id)) { dist[r.id] = 0; q.push(r.id); }
    }
    while (q.length) {
      const id = q.shift();
      for (const n of GW.LAND_ADJ[id]) {
        if (dist[n] != null || st.owner[n] === 'NEU') continue;
        if (!GW.friendlyLand(st, p, n)) continue;
        dist[n] = dist[id] + 1;
        q.push(n);
      }
    }
    return dist;
  }
  AI.frontDist = frontDist;
  // 바다 하나 건너 적 해안이 보이는 우리 편 땅의 중요도 (영국 본토처럼)
  function coastFront(st, p) {
    const imp = {};
    for (const r of MAP.regions) {
      const L = r.id;
      if (!GW.friendlyLand(st, p, L)) continue;
      let v = 0;
      for (const Y of GW.ADJ[L]) if (isSea(Y)) for (const H of GW.ADJ[Y]) {
        if (isLand(H) && GW.hostileLand(st, p, H)) v += GW.value(H) + (GW.CITIES[H] ? 3 : 0);
      }
      if (v) imp[L] = v;
    }
    return imp;
  }
  AI.coastFront = coastFront;
  const attackVal = u => U[u.t].a;
  const defVal = u => U[u.t].d * (u.t === 'bb' ? 1.5 : 1);
  function threatTo(st, p, id) {
    let t = 0;
    const seen = new Set([id]);
    let ring = [id];
    for (let d = 1; d <= 2; d++) {
      const next = [];
      for (const x of ring) for (const n of GW.LAND_ADJ[x] || []) {
        if (seen.has(n)) continue; seen.add(n); next.push(n);
        for (const u of GW.enemyUnits(st, p, n)) {
          if (U[u.t].cls !== 'L') continue;
          if (d === 1 || u.t === 'arm') t += attackVal(u);
        }
      }
      ring = next;
    }
    // 바다 건너 상륙 위협 (인접 바다의 적 수송선 화물)
    for (const n of GW.ADJ[id]) if (isSea(n)) for (const u of GW.enemyUnits(st, p, n)) if (U[u.t].cls === 'L') t += attackVal(u) * 0.8;
    // 항공
    const air = GW.airDist(st, id, 6);
    for (const [n, d] of air) for (const u of GW.enemyUnits(st, p, n)) {
      if (u.t === 'ftr' && d <= 3) t += 3 * 0.5;
      if (u.t === 'bmb' && d <= 5) t += 4 * 0.5;
    }
    return t;
  }
  AI.threatTo = threatTo;
  const defenseAt = (st, p, id) => st.units[id].filter(u => GW.ally(p, u.o) && U[u.t].cls !== 'S').reduce((s, u) => s + defVal(u), 0);

  // ---------- 생산 ----------
  AI.purchase = function (st, p) {
    const facs = Object.keys(st.fac).filter(id => st.owner[id] === p && st.startOwner[id] === p);
    if (!facs.length) return;
    let cap = facs.reduce((s, id) => s + GW.value(id), 0);
    const seaFacs = facs.filter(id => GW.ADJ[id] && [...GW.ADJ[id]].some(isSea));
    const capId = GW.POWERS[p].cap;
    const counts = {};
    const buy = (t) => { if (GW.buy(st, p, t, 1)) { counts[t] = (counts[t] || 0) + 1; cap--; return true; } return false; };
    // 1) 수도가 위험하면 보병부터
    if (st.owner[capId] === p && st.fac[capId]) {
      const th = threatTo(st, p, capId), df = defenseAt(st, p, capId);
      let need = th * 1.1 - df;
      let n = 0;
      while (need > 0 && cap > 0 && n < GW.value(capId) && st.pp[p] >= 3) { buy('inf'); need -= 2; n++; }
    }
    // 2) 해양 국가: 수송선과 호위
    const wantTp = NAVAL[p] || 0;
    if (wantTp && seaFacs.length) {
      // 가장 안전한 우리 앞바다를 기준으로 위험도 계산
      const homeSea = new Set(); seaFacs.forEach(f => GW.ADJ[f].forEach(s => isSea(s) && homeSea.add(s)));
      let danger = Infinity;
      for (const z of homeSea) danger = Math.min(danger, dangerAt(st, p, z));
      let navalBudget = st.pp[p] * 0.55;
      while (danger > 0 && navalBudget >= 8 && cap > 0) {
        const t = st.pp[p] >= 30 && danger > 8 && Math.random() < 0.5 ? 'bb' : (st.pp[p] >= 16 && Math.random() < 0.3 ? 'cv' : 'dd');
        if (!buy(t)) break;
        navalBudget -= U[t].c; danger -= U[t].d * (t === 'bb' ? 1.6 : 1) + (t === 'cv' ? 4 : 0);
      }
      const tps = countUnits(st, p, 'tp');
      let k = 0;
      if (danger <= 2) while (tps + k < wantTp && k < 2 && st.pp[p] >= 7 + 6 && cap > 0) { buy('tp'); k++; }
    }
    // 3) 나머지는 섞어서
    const mix = { ...MIX[p] };
    if (!seaFacs.length) { delete mix.dd; delete mix.cv; delete mix.sub; delete mix.tp; }
    let guard = 0;
    while (st.pp[p] >= 3 && cap > 0 && guard++ < 60) {
      let best = null, bestDef = -Infinity;
      const spent = {};
      let sum = 0;
      for (const t of Object.keys(mix)) { spent[t] = (counts[t] || 0) * U[t].c; sum += spent[t]; }
      const wsum = Object.values(mix).reduce((s, v) => s + v, 0);
      for (const [t, w] of Object.entries(mix)) {
        if (!w || U[t].c > st.pp[p]) continue;
        const want = (sum + U[t].c) * w / wsum;
        const deficit = want - spent[t];
        if (deficit > bestDef) { bestDef = deficit; best = t; }
      }
      if (!best) best = 'inf';
      if (!buy(best)) break;
    }
  };
  function countUnits(st, p, t) {
    let n = 0;
    for (const r of MAP.regions) for (const u of st.units[r.id]) if (u.o === p && u.t === t) n++;
    return n + (st.bought[t] || 0);
  }

  // ---------- 배치 ----------
  AI.place = function (st, p) {
    const fd = frontDist(st, p);
    const capId = GW.POWERS[p].cap;
    const order = Object.keys(st.bought).sort((a, b) => U[a].order - U[b].order);
    for (const t of order) {
      while (st.bought[t]) {
        const targets = GW.placeTargets(st, p, t);
        if (!targets.length) break;
        let best = targets[0], bs = -Infinity;
        for (const id of targets) {
          let s = 0;
          if (U[t].cls === 'S') {
            s += st.units[id].filter(u => u.o === p && U[u.t].cls === 'S').length * 2;
            s -= Math.max(0, dangerAt(st, p, id)) * 1.5;
            // 수송선은 짐을 실을 부대가 많은 공업 지대 옆으로
            if (t === 'tp') s += [...GW.ADJ[id]].filter(isLand).reduce((a, n) => a + GW.unitsOf(st, n, p).length, 0) * 0.3;
          } else if (t === 'fac') {
            s = GW.value(id) - (fd[id] || 5) * 0.5;
          } else {
            const d = fd[id] == null ? 8 : fd[id];
            s = -d * 2 + GW.facCap(st, p, id) * 0.2;
            if (id === capId) { const th = threatTo(st, p, id) - defenseAt(st, p, id); if (th > 0) s += 20; }
          }
          if (s > bs) { bs = s; best = id; }
        }
        if (GW.place(st, p, t, best)) break;
      }
    }
  };

  // ---------- 전투 이동 ----------
  function reserveAtCapital(st, p) {
    const capId = GW.POWERS[p].cap;
    const keep = new Set();
    if (st.owner[capId] !== p) return keep;
    let need = threatTo(st, p, capId) * (st.diff === 'easy' ? 0.8 : 1.05);
    const mine = GW.unitsOf(st, capId, p).filter(u => U[u.t].cls !== 'S').sort((a, b) => U[b.t].d / U[b.t].c - U[a.t].d / U[a.t].c);
    for (const u of mine) { if (need <= 0) break; keep.add(u.id); need -= defVal(u); }
    return keep;
  }
  // 목표 T를 칠 수 있는 우리 부대 모으기
  function gatherAttackers(st, p, T, used, keep) {
    const out = []; // {u, from}
    const sea = isSea(T);
    for (const r of MAP.regions) {
      const A = r.id;
      if (A === T) continue;
      for (const u of st.units[A]) {
        if (u.o !== p || used.has(u.id) || keep.has(u.id) || u.mv <= 0 && !(isSea(A) && U[u.t].cls === 'L')) continue;
        const cls = U[u.t].cls;
        if (sea && (cls === 'L' || u.t === 'tp')) continue;
        if (!sea && cls === 'S') continue;
        if (cls === 'L' && isSea(A) && !GW.ADJ[A].has(T)) continue;
        if (cls === 'L' && isLand(A) && !GW.LAND_ADJ[A].includes(T) && !(u.t === 'arm')) continue;
        if (cls === 'A') { const d = GW.airDist(st, A, u.mv).get(T); if (d == null) continue; }
        const chk = GW.checkMove(st, p, u, A, T, 'combat');
        if (chk.ok) out.push({ u, from: A });
      }
    }
    return out;
  }
  function targetScore(st, p, T) {
    let s = GW.value(T) * 3;
    if (GW.CITIES[T]) s += 6;
    for (const q of GW.ORDER) if (GW.POWERS[q].cap === T && GW.enemy(p, q)) s += 15;
    if (st.fac[T]) s += 4;
    s += GW.enemyUnits(st, p, T).reduce((a, u) => a + U[u.t].c, 0) * 0.15;
    return s;
  }
  AI.combatMoves = async function (st, p, hooks) {
    const thr = THR[st.diff] || 0.7;
    const keep = reserveAtCapital(st, p);
    const used = new Set();
    // 후보 목표
    const cands = [];
    for (const r of MAP.regions) {
      const T = r.id;
      if (st.owner[T] === 'NEU') continue;
      const en = GW.enemyUnits(st, p, T);
      if (isLand(T)) { if (!GW.hostileLand(st, p, T) && !en.length) continue; }
      else if (!en.filter(u => U[u.t].cls !== 'L').length) continue;
      cands.push(T);
    }
    const evals = [];
    for (const T of cands) {
      const att = gatherAttackers(st, p, T, used, keep);
      if (!att.length) continue;
      const def = GW.combatants(st, T, p, 'def').map(u => u.t);
      const sea = isSea(T);
      if (!sea && !att.some(a => U[a.u.t].cls === 'L')) continue;
      const sim = def.length ? GW.simulate(att.map(a => a.u.t), def, sea, 40) : { win: 1, attLeft: 0 };
      if (sim.win < thr - 0.15) continue;
      evals.push({ T, score: targetScore(st, p, T) * sim.win });
    }
    evals.sort((a, b) => b.score - a.score);
    let n = 0;
    for (const ev of evals) {
      if (n++ > 24) break;
      const T = ev.T;
      const sea = isSea(T);
      let att = gatherAttackers(st, p, T, used, keep);
      if (!sea && !att.some(a => U[a.u.t].cls === 'L')) continue;
      const def = GW.combatants(st, T, p, 'def').map(u => u.t);
      let chosen;
      if (!def.length) {
        // 빈 땅: 가장 싼 지상 부대 하나 (수도 근처는 피함)
        const lands = att.filter(a => U[a.u.t].cls === 'L').sort((a, b) => U[a.u.t].c - U[b.u.t].c);
        if (!lands.length) continue;
        chosen = [lands[0]];
      } else {
        let sim = GW.simulate(att.map(a => a.u.t), def, sea, 50);
        if (sim.win < thr) continue;
        // 너무 많으면 비싼 것부터 빼 봄
        att.sort((a, b) => (U[b.u.t].cls === 'A') - (U[a.u.t].cls === 'A') || U[b.u.t].c - U[a.u.t].c);
        chosen = att.slice();
        for (let i = 0; i < att.length && chosen.length > 1; i++) {
          const trial = chosen.filter(x => x !== att[i]);
          if (!sea && !trial.some(a => U[a.u.t].cls === 'L')) continue;
          const s2 = GW.simulate(trial.map(a => a.u.t), def, sea, 40);
          if (s2.win >= Math.min(0.95, thr + 0.15)) chosen = trial;
        }
      }
      // 실행: 출발지별로 묶어 이동
      const byFrom = {};
      for (const a of chosen) (byFrom[a.from] = byFrom[a.from] || []).push(a.u.id);
      let movedAny = false;
      for (const [from, ids] of Object.entries(byFrom)) {
        const res = GW.moveUnits(st, p, ids, from, T);
        res.moved.forEach(u => used.add(u.id));
        if (res.moved.length) { movedAny = true; if (hooks.onMove) await hooks.onMove(p, from, T, res.moved, 'attack'); }
      }
      if (movedAny) used.add('T:' + T);
    }
  };

  // 전투 중 퇴각 판단
  AI.shouldRetreat = function (st, b) {
    if (!GW.canRetreat(st, b)) return false;
    const att = GW.combatants(st, b.id, b.att, 'att').map(u => u.t);
    const def = GW.combatants(st, b.id, b.att, 'def').map(u => u.t);
    if (!att.length || !def.length) return false;
    const sim = GW.simulate(att, def, isSea(b.id), 40);
    return sim.win < 0.25;
  };

  // ---------- 비전투 이동 ----------
  AI.noncombatMoves = async function (st, p, hooks) {
    const fd = frontDist(st, p);
    const capId = GW.POWERS[p].cap;
    const keep = reserveAtCapital(st, p);
    const mv = async (ids, A, B) => {
      if (!ids.length) return [];
      const res = GW.moveUnits(st, p, ids, A, B);
      if (res.moved.length && hooks.onMove) await hooks.onMove(p, A, B, res.moved, 'move');
      return res.moved;
    };
    const naval = (NAVAL[p] || 0) > 0;

    // 1) 수송선: 싣기 → 이동 → (우리 전선이면) 내리기
    if (naval) await transportLogistics(st, p, fd, keep, mv);

    // 2) 지상 부대를 전선 쪽으로
    const regionsWithMine = MAP.regions.filter(r => isLand(r.id) && st.units[r.id].some(u => u.o === p && U[u.t].cls === 'L' && u.mv > 0 && !keep.has(u.id)));
    for (const r of regionsWithMine) {
      const A = r.id;
      const dA = fd[A];
      if (dA == null || dA <= 1) continue;
      const movers = st.units[A].filter(u => u.o === p && U[u.t].cls === 'L' && u.mv > 0 && !keep.has(u.id));
      // 공업 지대가 있는 후방 땅이고 해양 국가면 일부는 남겨서 배에 태움
      for (const m of [1, 2]) {
        const group = movers.filter(u => u.mv === m && st.units[A].includes(u));
        if (!group.length) continue;
        const reach = GW.landReach(st, p, A, m, false);
        let best = null, bs = Infinity;
        for (const [B] of reach) {
          const d = fd[B]; if (d == null) continue;
          const s = d * 10 - (threatTo(st, p, B) - defenseAt(st, p, B)) * 0.3;
          if (s < bs) { bs = s; best = B; }
        }
        if (best && fd[best] < dA) await mv(group.map(u => u.id), A, best);
      }
    }
    // 3) 위협받는 전선 땅에 이웃 전선 땅의 여유 병력 보내기
    for (const r of MAP.regions) {
      const B = r.id;
      if (!isLand(B) || st.owner[B] !== p || fd[B] !== 1) continue;
      const gap = threatTo(st, p, B) - defenseAt(st, p, B);
      if (gap <= 2) continue;
      for (const A of GW.LAND_ADJ[B]) {
        if (st.owner[A] !== p || fd[A] == null || A === capId) continue;
        const spare = st.units[A].filter(u => u.o === p && U[u.t].cls === 'L' && u.mv > 0 && !keep.has(u.id));
        const gapA = threatTo(st, p, A) - defenseAt(st, p, A);
        if (!spare.length || gapA > -2) continue;
        const take = spare.slice(0, Math.ceil(spare.length / 2));
        await mv(take.map(u => u.id), A, B);
      }
    }
    // 4) 항공기 착륙
    await landAir(st, p, fd, mv);
  };

  async function landAir(st, p, fd, mv) {
    for (const r of MAP.regions) {
      const A = r.id;
      const air = st.units[A].filter(u => u.o === p && U[u.t].cls === 'A');
      for (const u of air) {
        if (!st.units[A].includes(u)) continue;
        const here = GW.landable(st, p, A, u.t) && (isLand(A) || GW.cvSpace(st, p, A) >= 0);
        if (u.mv <= 0) continue;
        if (isSea(A) && here && st.units[A].some(x => x.o === p && x.t === 'cv')) continue; // 항공모함 위에 그대로
        const dist = GW.airDist(st, A, u.mv);
        let best = null, bs = -Infinity;
        for (const [B, d] of dist) {
          if (B === A && !here) continue;
          if (!GW.landable(st, p, B, u.t)) continue;
          if (isSea(B)) continue;
          const f = fd[B] == null ? 6 : fd[B];
          const mine = st.units[B].filter(x => x.o === p && U[x.t].cls === 'L').length;
          let s = -Math.abs(f - (u.t === 'bmb' ? 2 : 1)) * 2 + Math.min(mine, 8) * 0.6 + (threatTo(st, p, B) - defenseAt(st, p, B)) * 0.25 - d * 0.8;
          if (st.owner[B] !== p) s -= 2;
          if (B === A) s += 1.5;
          if (s > bs) { bs = s; best = B; }
        }
        if (!best) { // 항공모함이라도
          for (const [B] of dist) if (isSea(B) && GW.landable(st, p, B, u.t)) { best = B; break; }
        }
        if (best && best !== A) await mv([u.id], A, best);
      }
    }
  }

  async function transportLogistics(st, p, fd, keep, mv) {
    const zones = MAP.regions.filter(r => isSea(r.id) && st.units[r.id].some(u => u.o === p && u.t === 'tp' && !u.unl && u.mv > 0)).map(r => r.id);
    const capId = GW.POWERS[p].cap;
    const cf = coastFront(st, p);
    for (const Z of zones) {
      if (GW.enemyUnits(st, p, Z).length) continue;
      const fromLand = {};
      // 싣기: 이웃한 후방 땅(동맹 땅 포함)의 여유 지상 부대
      for (const L of GW.ADJ[Z]) {
        if (!isLand(L) || !GW.friendlyLand(st, p, L)) continue;
        let space = GW.tpSpace(st, p, Z);
        if (space <= 0) break;
        const f = fd[L];
        if (f != null && f <= 1) continue; // 전선은 비우지 않음
        fromLand[L] = true;
        const spare = st.units[L].filter(u => u.o === p && U[u.t].cls === 'L' && u.mv > 0 && !keep.has(u.id));
        if (L === capId) spare.splice(0, Math.min(2, spare.length)); // 수도는 2개 남김
        spare.sort((a, b) => (b.t === 'arm') - (a.t === 'arm'));
        const ids = spare.slice(0, space).map(u => u.id);
        if (ids.length) await mv(ids, L, Z);
      }
      const tps = st.units[Z].filter(u => u.o === p && u.t === 'tp' && !u.unl && u.mv > 0);
      if (!tps.length) continue;
      const cargo = st.units[Z].filter(u => u.o === p && U[u.t].cls === 'L');
      const range = Math.min(...tps.map(u => u.mv));
      const reach = GW.seaReach(st, p, Z, range, false);
      reach.set(Z, 0);
      const far = seaPathDist(st, p, Z);
      let best = null, bs = -Infinity, unloadTo = null;
      if (cargo.length) {
        for (const [Y, d] of far) {
          for (const L of GW.ADJ[Y]) {
            if (!isLand(L) || st.owner[L] === 'NEU') continue;
            let s = -Infinity, ul = null;
            const landFront = fd[L] != null && fd[L] <= 1;
            if (GW.friendlyLand(st, p, L) && (landFront || cf[L]) && !GW.enemyUnits(st, p, L).length && !(fromLand[L])) {
              s = 8 + (cf[L] || 0) * 0.8 + (landFront ? 4 + GW.value(L) : 0) - d * 4 + (threatTo(st, p, L) - defenseAt(st, p, L)) * 0.4;
              ul = L;
            } else if (GW.hostileLand(st, p, L)) {
              const def = GW.combatants(st, L, p, 'def').map(u => u.t);
              const sim = def.length ? GW.simulate(cargo.map(u => u.t), def, false, 30) : { win: 1 };
              if (sim.win < 0.5) continue;
              s = targetScore(st, p, L) * sim.win - d * 4 + 10;
            }
            if (s > bs && dangerAt(st, p, Y) < 10) { bs = s; best = Y; unloadTo = ul; }
          }
        }
      } else {
        // 빈 배: 실을 부대가 있는 우리 해안으로
        for (const [Y, d] of far) {
          let s = -d * 3;
          for (const L of GW.ADJ[Y]) if (isLand(L) && st.owner[L] === p && !(fd[L] <= 1)) s += st.units[L].filter(u => u.o === p && U[u.t].cls === 'L').length * 2 + (st.fac[L] ? 6 : 0);
          if (s > bs && dangerAt(st, p, Y) < 4) { bs = s; best = Y; }
        }
      }
      if (!best) continue;
      // 목표 방향으로 한 걸음씩 (이번 턴 갈 수 있는 곳 가운데 목표와 가장 가까운 곳)
      let step = best;
      if (!reach.has(best)) {
        const toBest = seaPathDist(st, p, best);
        let bd = Infinity;
        for (const [Y] of reach) { const d = toBest.get(Y); if (d != null && d < bd && dangerAt(st, p, Y) < 10) { bd = d; step = Y; } }
        if (!reach.has(step)) continue;
      }
      if (step !== Z) {
        const escorts = st.units[Z].filter(u => u.o === p && ['dd', 'cv', 'bb', 'sub'].includes(u.t) && u.mv >= (reach.get(step) || 0));
        const escDef = escorts.reduce((a, u) => a + U[u.t].d * (u.t === 'bb' ? 1.6 : 1), 0) + st.units[Z].filter(u => u.o === p && u.t === 'ftr').length * 4;
        if (dangerAt(st, p, step, escDef) > 3) continue; // 너무 위험하면 대기
        await mv([...tps.map(u => u.id), ...escorts.map(u => u.id)], Z, step);
      }
      if (unloadTo && step === best && GW.ADJ[best].has(unloadTo)) {
        const cg = st.units[best].filter(u => u.o === p && U[u.t].cls === 'L');
        await mv(cg.map(u => u.id), best, unloadTo);
      }
    }
  }
  function seaPathDist(st, p, from) {
    const dist = new Map([[from, 0]]);
    const q = [from];
    while (q.length) {
      const id = q.shift();
      for (const n of GW.seaNeighbors(st, p, id)) {
        if (dist.has(n)) continue;
        if (GW.enemyUnits(st, p, n).some(u => u.t !== 'sub' && u.t !== 'tp')) continue;
        dist.set(n, dist.get(id) + 1);
        q.push(n);
      }
    }
    return dist;
  }
  // 바다 Y가 다음 적 턴에 받을 공격력 - 우리 방어력 (양수면 위험)
  function dangerAt(st, p, Y, extraDef = 0) {
    let d = 0;
    const near = new Map([[Y, 0]]);
    for (const n of GW.SEA_ADJ[Y]) { near.set(n, 1); for (const m of GW.SEA_ADJ[n]) if (!near.has(m)) near.set(m, 2); }
    for (const [n] of near) for (const u of GW.enemyUnits(st, p, n)) if (U[u.t].cls === 'S') d += U[u.t].a;
    const air = GW.airDist(st, Y, 6);
    for (const [n, k] of air) for (const u of GW.enemyUnits(st, p, n)) {
      if (u.t === 'ftr' && k <= 4 && isLand(n)) d += 3 * 0.7;
      if (u.t === 'bmb' && k <= 6) d += 4 * 0.7;
    }
    let own = extraDef;
    for (const u of st.units[Y]) if (GW.ally(p, u.o) && U[u.t].cls !== 'L') own += U[u.t].d * (u.t === 'bb' ? 1.6 : 1);
    return d - own;
  }
  AI.dangerAt = dangerAt;

  // ---------- 한 턴 전체 ----------
  AI.playTurn = async function (st, hooks) {
    const p = GW.cur(st);
    hooks = hooks || {};
    const pause = hooks.pause || (() => wait(0));
    AI.purchase(st, p);
    const boughtTxt = Object.entries(st.bought).map(([t, n]) => `${U[t].name} ${n}`).join(', ');
    GW.log(st, `🛠️ ${GW.POWERS[p].name} 생산: ${boughtTxt || '없음'} (남은 국고 ${st.pp[p]})`);
    if (hooks.phase) await hooks.phase('combat');
    GW.toCombat(st);
    await AI.combatMoves(st, p, hooks);
    await pause();
    if (hooks.phase) await hooks.phase('battle');
    const battles = GW.toBattles(st);
    for (const id of battles) {
      const b = GW.newBattle(st, id);
      if (hooks.runBattle) await hooks.runBattle(b);
      else await AI.autoBattle(st, b);
    }
    if (hooks.phase) await hooks.phase('noncombat');
    GW.toNoncombat(st);
    await AI.noncombatMoves(st, p, hooks);
    await pause();
    GW.toPlace(st);
    AI.place(st, p);
    if (hooks.phase) await hooks.phase('place');
    GW.endTurn(st);
  };
  AI.autoBattle = async function (st, b) {
    GW.checkBattleEnd(st, b);
    while (!b.over) {
      await GW.battleRound(st, b, async (side, units, hits, keepLand) => GW.autoCasualties(units, hits, side === 'att' && keepLand));
      if (!b.over && AI.shouldRetreat(st, b)) GW.retreat(st, b);
    }
    GW.reportBattle(st, b);
  };
  GW.reportBattle = function (st, b) {
    const R = GW.REG[b.id];
    const an = GW.POWERS[b.att].name, dn = GW.POWERS[b.def] ? GW.POWERS[b.def].name : '적';
    const txt = { win: '승리', lose: '패배', draw: '교착', retreat: '퇴각', held: '교착' }[b.result] || b.result;
    const lostA = countLost(b, 'A'), lostD = countLost(b, 'D');
    GW.log(st, `⚔️ ${R.n}: ${an}의 공격 ${txt} (${b.rounds.length}라운드) — 잃은 부대 ${an} ${lostA || '없음'} / ${dn} ${lostD || '없음'}`, b.result === 'win' ? 'win' : 'battle');
  };
  function countLost(b, side) {
    const c = {};
    for (const r of b.rounds) for (const s of r.steps) for (const u of (side === 'A' ? s.deadA : s.deadD)) c[u.t] = (c[u.t] || 0) + 1;
    return Object.entries(c).map(([t, n]) => `${U[t].name}${n}`).join(' ');
  }
})();
