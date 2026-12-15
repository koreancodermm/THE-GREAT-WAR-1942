// THE GREAT WAR:WW2 — 규칙 엔진 (화면과 상관없는 순수 게임 규칙)
(function () {
  const GW = window.GW;
  const MAP = window.GW_MAP;
  const U = GW.UNITS;
  const REG = {};
  MAP.regions.forEach(r => { REG[r.id] = r; });
  GW.REG = REG;
  const isLand = id => REG[id].k === 'L';
  const isSea = id => REG[id].k === 'S';
  GW.isLand = isLand; GW.isSea = isSea;

  // ---------- 인접 ----------
  const ADJ = {};
  MAP.regions.forEach(r => { ADJ[r.id] = new Set(r.adj); });
  const LAND_ADJ = {}, SEA_ADJ = {};
  MAP.regions.forEach(r => {
    if (isLand(r.id)) LAND_ADJ[r.id] = r.adj.filter(isLand);
    else SEA_ADJ[r.id] = r.adj.filter(isSea);
  });
  for (const [a, b] of MAP.straits) { LAND_ADJ[a].push(b); LAND_ADJ[b].push(a); }
  GW.ADJ = ADJ; GW.LAND_ADJ = LAND_ADJ; GW.SEA_ADJ = SEA_ADJ;
  GW.areAdjacent = (a, b) => ADJ[a].has(b) || LAND_ADJ[a]?.includes(b);

  // ---------- 편 ----------
  const team = p => GW.POWERS[p] ? GW.POWERS[p].team : null;
  const ally = (p, q) => !!team(p) && team(p) === team(q);
  const enemy = (p, q) => !!team(p) && !!team(q) && team(p) !== team(q);
  GW.team = team; GW.ally = ally; GW.enemy = enemy;

  const rnd = () => Math.random();
  const d6 = () => 1 + Math.floor(rnd() * 6);
  GW.d6 = d6;

  // ---------- 새 게임 ----------
  GW.newGame = function (opts) {
    const st = {
      v: 1, round: 1, ti: 0, phase: 'purchase', human: opts.human, diff: opts.diff || 'normal',
      pp: {}, owner: {}, orig: {}, fac: {}, units: {}, nextId: 1, bought: {}, placedAt: {}, carry: {},
      startOwner: {}, captured: {}, log: [], winner: null, stats: { battles: 0 },
    };
    for (const r of MAP.regions) st.units[r.id] = [];
    for (const [id, [o]] of Object.entries(GW.TERR)) { st.owner[id] = o; st.orig[id] = o; }
    for (const r of MAP.regions) if (isLand(r.id) && !st.owner[r.id]) throw new Error('주인 없는 영토 ' + r.id);
    for (const id of GW.FACTORIES) st.fac[id] = true;
    for (const [id, o, list] of GW.START) {
      for (const [t, n] of Object.entries(list)) for (let i = 0; i < n; i++) addUnit(st, id, t, o);
    }
    for (const p of GW.ORDER) { st.pp[p] = GW.income(st, p); st.carry[p] = {}; }
    beginTurn(st);
    return st;
  };
  function addUnit(st, id, t, o) {
    const u = { id: st.nextId++, t, o, mv: U[t].m };
    if (t === 'bb') u.hp = 2;
    st.units[id].push(u);
    return u;
  }
  GW.addUnit = addUnit;
  GW.value = id => (GW.TERR[id] ? GW.TERR[id][1] : 0);
  GW.cur = st => GW.ORDER[st.ti];
  GW.isHuman = (st, p) => st.human === p;

  GW.income = function (st, p) {
    const cap = GW.POWERS[p].cap;
    if (enemy(p, st.owner[cap])) return 0;
    let s = 0;
    for (const [id, o] of Object.entries(st.owner)) if (o === p) s += GW.value(id);
    return s;
  };
  GW.log = function (st, txt, kind) {
    st.log.push({ r: st.round, p: GW.cur(st), txt, kind: kind || '' });
    if (st.log.length > 400) st.log.splice(0, st.log.length - 400);
    if (GW.onLog) GW.onLog(st.log[st.log.length - 1]);
  };

  function beginTurn(st) {
    const p = GW.cur(st);
    st.phase = 'purchase';
    st.startOwner = { ...st.owner };
    st.captured = {};
    st.placedAt = {};
    st.bought = { ...(st.carry[p] || {}) };
    st.carry[p] = {};
    st.battles = [];
  }

  // ---------- 조회 도우미 ----------
  GW.unitsOf = (st, id, p) => st.units[id].filter(u => u.o === p);
  const enemyUnits = (st, p, id) => st.units[id].filter(u => enemy(p, u.o));
  GW.enemyUnits = enemyUnits;
  const friendlyLand = (st, p, id) => isLand(id) && ally(p, st.owner[id]);
  GW.friendlyLand = friendlyLand;
  const hostileLand = (st, p, id) => isLand(id) && enemy(p, st.owner[id]);
  GW.hostileLand = hostileLand;
  // 바다를 막는 적: 잠수함·수송선이 아닌 적 함선/항공기
  const seaBlocked = (st, p, id) => enemyUnits(st, p, id).some(u => u.t !== 'sub' && u.t !== 'tp');
  const canalOpen = (st, p, a, b) => MAP.canals.some(c => ((c.a === a && c.b === b) || (c.a === b && c.b === a)) && ally(p, st.owner[c.via]));
  function seaNeighbors(st, p, id) {
    const list = SEA_ADJ[id].slice();
    for (const c of MAP.canals) {
      if (c.a === id && canalOpen(st, p, c.a, c.b)) list.push(c.b);
      if (c.b === id && canalOpen(st, p, c.a, c.b)) list.push(c.a);
    }
    return list;
  }
  GW.seaNeighbors = seaNeighbors;

  // 지상 이동 가능 범위: 우리 편 땅만 지나가고, 전투 이동이면 적 땅에서 멈춤
  GW.landReach = function (st, p, from, maxD, combat) {
    const dist = new Map([[from, 0]]);
    const q = [from];
    while (q.length) {
      const id = q.shift();
      const d = dist.get(id);
      if (d >= maxD) continue;
      if (id !== from && (!friendlyLand(st, p, id) || enemyUnits(st, p, id).length)) continue;
      for (const n of LAND_ADJ[id]) {
        if (dist.has(n)) continue;
        const o = st.owner[n];
        if (o === 'NEU') continue;
        dist.set(n, d + 1);
        q.push(n);
      }
    }
    dist.delete(from);
    for (const [id] of dist) {
      const hostile = hostileLand(st, p, id) || enemyUnits(st, p, id).length > 0;
      if (hostile !== !!combat) dist.delete(id);
    }
    return dist;
  };
  // 바다 이동 가능 범위
  GW.seaReach = function (st, p, from, maxD, combat) {
    const dist = new Map([[from, 0]]);
    const ok = new Map();
    const q = [from];
    while (q.length) {
      const id = q.shift();
      const d = dist.get(id);
      if (id !== from) {
        const en = enemyUnits(st, p, id).length > 0;
        if (combat ? en : !en) ok.set(id, d);
        if (seaBlocked(st, p, id)) continue;
      }
      if (d >= maxD) continue;
      for (const n of seaNeighbors(st, p, id)) {
        if (dist.has(n)) continue;
        dist.set(n, d + 1);
        q.push(n);
      }
    }
    return ok;
  };
  // 비행 거리 (중립국 하늘은 못 지나감)
  GW.airDist = function (st, from, maxD) {
    const dist = new Map([[from, 0]]);
    const q = [from];
    while (q.length) {
      const id = q.shift();
      const d = dist.get(id);
      if (d >= maxD) continue;
      for (const n of ADJ[id]) {
        if (dist.has(n) || st.owner[n] === 'NEU') continue;
        dist.set(n, d + 1);
        q.push(n);
      }
      for (const n of LAND_ADJ[id] || []) {
        if (dist.has(n) || st.owner[n] === 'NEU') continue;
        dist.set(n, d + 1);
        q.push(n);
      }
    }
    return dist;
  };
  const cvSpace = (st, p, id, exclude) => {
    const us = st.units[id].filter(u => u.o === p && !(exclude && exclude.has(u.id)));
    return us.filter(u => u.t === 'cv').length * GW.CV_CAP - us.filter(u => u.t === 'ftr').length;
  };
  const tpSpace = (st, p, id, exclude) => {
    const us = st.units[id].filter(u => u.o === p && !(exclude && exclude.has(u.id)));
    return us.filter(u => u.t === 'tp' && !u.unl).length * GW.TP_CAP - us.filter(u => U[u.t].cls === 'L').length;
  };
  GW.cvSpace = cvSpace; GW.tpSpace = tpSpace;
  // 항공기가 내려앉을 수 있는 곳: 턴 시작 때부터 우리 편이던 땅, 또는 (전투기) 우리 항공모함
  const landable = (st, p, id, t) => {
    if (isLand(id)) return ally(p, st.owner[id]) && ally(p, st.startOwner[id]) && !st.captured[id] && enemyUnits(st, p, id).length === 0;
    return t === 'ftr' && cvSpace(st, p, id) > 0 && enemyUnits(st, p, id).length === 0;
  };
  GW.landable = landable;
  GW.minLandDist = function (st, p, from, t, maxD) {
    const dist = GW.airDist(st, from, maxD);
    let best = Infinity;
    for (const [id, d] of dist) if (d < best && landable(st, p, id, t)) best = d;
    return best;
  };

  // ---------- 이동 검사 ----------
  // 반환: { ok, cost, why, kind }  kind: move | load | unload | attack
  GW.checkMove = function (st, p, u, A, B, phase, movingIds) {
    const combat = phase === 'combat';
    const cls = U[u.t].cls;
    if (u.o !== p) return { why: '우리 부대가 아니에요' };
    if (A === B) return { why: '같은 곳이에요' };
    if (st.owner[B] === 'NEU') return { why: '중립국에는 들어갈 수 없어요' };
    if (cls === 'L') {
      if (isLand(A) && isLand(B)) {
        if (u.mv <= 0) return { why: '이번 턴에는 더 못 움직여요' };
        const d = GW.landReach(st, p, A, u.mv, combat).get(B);
        if (d == null) {
          const hostile = hostileLand(st, p, B) || enemyUnits(st, p, B).length;
          if (combat && !hostile) return { why: '전투 이동 단계에서는 적 영토로만 가요. 우리 땅으로 옮기는 건 비전투 이동 때 해요' };
          if (!combat && hostile) return { why: '적 영토 공격은 전투 이동 단계에서만 할 수 있어요' };
          return { why: '이동력이 모자라거나 길이 막혔어요' };
        }
        return { ok: true, cost: d, kind: combat ? 'attack' : 'move' };
      }
      if (isLand(A) && isSea(B)) {
        if (u.mv <= 0) return { why: '이번 턴에는 더 못 움직여요' };
        if (!ADJ[A].has(B)) return { why: '바로 옆 바다에서만 배에 탈 수 있어요' };
        if (enemyUnits(st, p, B).length) return { why: '적 함대가 있는 바다에서는 배에 탈 수 없어요' };
        if (tpSpace(st, p, B, movingIds) <= 0) return { why: '빈 자리가 있는 우리 수송선이 없어요' };
        return { ok: true, cost: u.mv, kind: 'load' };
      }
      if (isSea(A) && isLand(B)) {
        if (!ADJ[A].has(B)) return { why: '바로 옆 해안으로만 내릴 수 있어요' };
        const hostile = hostileLand(st, p, B) || enemyUnits(st, p, B).length;
        if (hostile && !combat) return { why: '적 해안 상륙은 전투 이동 단계에서만 해요' };
        if (!hostile && combat) return { why: '우리 땅에 내리는 건 비전투 이동 때 해요' };
        if (hostile && enemyUnits(st, p, A).length) return { why: '적 함대가 있는 바다에서는 상륙할 수 없어요 — 먼저 해전에서 이겨야 해요' };
        return { ok: true, cost: 0, kind: hostile ? 'attack' : 'unload' };
      }
      return { why: '지상 부대는 수송선과 함께 움직여요 (수송선을 고르세요)' };
    }
    if (cls === 'S') {
      if (!isSea(B)) return { why: '배는 바다로만 가요' };
      if (u.mv <= 0) return { why: '이번 턴에는 더 못 움직여요' };
      if (u.unl) return { why: '짐을 내린 수송선은 더 못 움직여요' };
      const d = GW.seaReach(st, p, A, u.mv, combat).get(B);
      if (d == null) {
        if (combat && !enemyUnits(st, p, B).length) return { why: '전투 이동 단계에서는 적이 있는 바다로만 가요' };
        if (!combat && enemyUnits(st, p, B).length) return { why: '적 함대 공격은 전투 이동 단계에서 해요' };
        const canal = MAP.canals.find(c => (c.a === A && c.b === B) || (c.a === B && c.b === A));
        if (canal && !canalOpen(st, p, A, B)) return { why: `${canal.name}는 ${REG[canal.via].n}을(를) 가진 편만 지나갈 수 있어요` };
        return { why: '이동력이 모자라거나 적 함대가 길을 막았어요' };
      }
      return { ok: true, cost: d, kind: combat ? 'attack' : 'move' };
    }
    if (cls === 'A') {
      if (u.mv <= 0) return { why: '연료가 바닥났어요' };
      const d = GW.airDist(st, A, u.mv).get(B);
      if (d == null) return { why: '항속 거리가 모자라요' };
      if (combat) {
        if (!enemyUnits(st, p, B).length) return { why: '항공기는 적 부대가 있는 곳만 공격해요' };
        const back = GW.minLandDist(st, p, B, u.t, u.mv - d);
        if (back > u.mv - d) return { why: '공격 뒤 돌아와 내려앉을 연료가 없어요' };
        return { ok: true, cost: d, kind: 'attack' };
      }
      if (!landable(st, p, B, u.t)) return { why: u.t === 'ftr' ? '우리 땅이나 자리가 있는 우리 항공모함에만 내려요' : '폭격기는 턴 시작 때부터 우리 땅이던 곳에만 내려요' };
      return { ok: true, cost: d, kind: 'move' };
    }
    return { why: '움직일 수 없어요' };
  };

  // 여러 부대 한꺼번에 옮기기. 반환: { moved:[], failed:[{u,why}] }
  GW.moveUnits = function (st, p, ids, A, B) {
    const phase = st.phase === 'combat' ? 'combat' : 'noncombat';
    const moving = new Set(ids);
    const res = { moved: [], failed: [] };
    const list = st.units[A].filter(u => moving.has(u.id));
    // 배 먼저 (수송선이 움직이면 실린 부대가 따라감)
    list.sort((a, b) => (U[b.t].cls === 'S') - (U[a.t].cls === 'S'));
    const loadExcl = new Set();
    for (const u of list) {
      if (!st.units[A].includes(u)) continue; // 이미 수송선과 같이 감
      const chk = GW.checkMove(st, p, u, A, B, phase, loadExcl);
      if (!chk.ok) { res.failed.push({ u, why: chk.why }); continue; }
      if (chk.kind === 'load') {
        if (tpSpace(st, p, B) <= 0) { res.failed.push({ u, why: '수송선 자리가 다 찼어요' }); continue; }
      }
      transfer(st, u, A, B);
      u.mv = Math.max(0, u.mv - chk.cost);
      if (phase === 'combat' && u.from == null) u.from = A;
      if (chk.kind === 'load') { u.mv = 0; u.from = undefined; }
      if (isSea(A) && isLand(B)) { // 내림
        u.mv = 0;
        if (chk.kind === 'attack') u.amph = true;
        const tp = st.units[A].find(x => x.o === p && x.t === 'tp' && !x.unl);
        if (tp) { tp.unl = true; tp.mv = 0; }
      }
      if (U[u.t].cls === 'S' && (u.t === 'tp' || u.t === 'cv')) {
        // 수송선: 화물 / 항공모함: 전투기를 함께 옮김
        const capT = u.t === 'tp' ? 'L' : 'A';
        const capN = u.t === 'tp' ? GW.TP_CAP : GW.CV_CAP;
        const riders = st.units[A].filter(x => x.o === p && U[x.t].cls === capT && (capT === 'L' || x.t === 'ftr'));
        riders.sort((a, b) => moving.has(b.id) - moving.has(a.id)); // 고른 부대 먼저 태움
        const picked = riders.filter(x => moving.has(x.id)).length;
        // 같은 바다에 남는 배가 실을 수 있는 만큼은 남김
        const stayCap = st.units[A].filter(x => x.o === p && x.t === u.t && x !== u && !moving.has(x.id)).length * capN;
        const extra = Math.max(0, riders.length - stayCap);
        const take = Math.min(capN, Math.max(extra, Math.min(picked, capN)), riders.length);
        for (let i = 0; i < take; i++) {
          const r = riders[i];
          transfer(st, r, A, B);
          if (phase === 'combat' && r.from == null && capT === 'A') r.from = A;
        }
      }
      res.moved.push(u);
    }
    return res;
  };
  function transfer(st, u, A, B) {
    const i = st.units[A].indexOf(u);
    if (i >= 0) st.units[A].splice(i, 1);
    st.units[B].push(u);
  }

  // ---------- 전투 ----------
  GW.findBattles = function (st, p) {
    const out = [];
    for (const r of MAP.regions) {
      const id = r.id;
      const mine = st.units[id].filter(u => u.o === p);
      if (!mine.length) continue;
      const en = enemyUnits(st, p, id);
      if (isSea(id)) {
        if (en.length && mine.some(u => U[u.t].cls !== 'L')) out.push(id);
      } else if (en.length || (hostileLand(st, p, id) && mine.some(u => U[u.t].cls === 'L'))) {
        out.push(id);
      }
    }
    // 해전 먼저
    out.sort((a, b) => isSea(b) - isSea(a));
    return out;
  };

  // 전투에 실제로 참여하는 부대
  GW.combatants = function (st, id, p, side) {
    const sea = isSea(id);
    const list = side === 'att' ? st.units[id].filter(u => u.o === p) : enemyUnits(st, p, id);
    return list.filter(u => sea ? U[u.t].cls !== 'L' : U[u.t].cls !== 'S');
  };

  // 이번 단계에 주사위를 굴릴 부대 (굴리기 전 계획). surprise: 잠수함 기습 사격만
  function rollPlan(units, side, opp, step) {
    const oppDD = opp.some(u => u.t === 'dd');
    let artBoost = side === 'att' ? units.filter(u => u.t === 'art').length : 0;
    const plan = [];
    for (const u of units) {
      const surprise = u.t === 'sub' && !oppDD;
      if (step === 'surprise' ? !surprise : surprise) continue;
      let v = side === 'att' ? U[u.t].a : U[u.t].d;
      if (u.t === 'inf' && side === 'att' && artBoost > 0) { v = 2; artBoost--; }
      if (v <= 0) continue;
      plan.push({ u, v });
    }
    return plan;
  }
  GW.rollPlan = rollPlan;
  // 주사위 굴리기 (한 편)
  function rollSide(units, side, opp, step) {
    const hasDD = units.some(u => u.t === 'dd');
    const rolls = [];
    const hits = { sub: 0, air: 0, gen: 0 };
    for (const { u, v } of rollPlan(units, side, opp, step)) {
      const roll = d6();
      const hit = roll <= v;
      rolls.push({ id: u.id, t: u.t, o: u.o, v, roll, hit });
      if (hit) {
        if (u.t === 'sub') hits.sub++;
        else if (U[u.t].cls === 'A') hits[hasDD ? 'gen' : 'air']++;
        else hits.gen++;
      }
    }
    return { rolls, hits };
  }
  GW.rollSide = rollSide;

  // 피해 순서 (작을수록 먼저 잃음)
  const PRIO = { inf: 1, art: 2, sub: 3, arm: 4, dd: 5, ftr: 6, bmb: 7, cv: 8, bb: 9, tp: 10 };
  // 자동 피해 고르기. 반환 [{u, dmg}]  dmg=true면 전함이 다치기만 함
  GW.autoCasualties = function (units, hits, keepLand) {
    const pool = units.slice();
    const out = [];
    const total = hits.sub + hits.air + hits.gen;
    if (!total) return out;
    const takeOne = (ok) => {
      // 다치지 않은 전함은 공짜로 한 번 맞음
      const bb = pool.find(u => u.t === 'bb' && u.hp === 2 && ok(u) && !out.some(o => o.u === u));
      if (bb) { out.push({ u: bb, dmg: true }); return true; }
      let cand = pool.filter(u => ok(u) && !out.some(o => o.u === u && !o.dmg));
      if (!cand.length) return false;
      cand.sort((a, b) => PRIO[a.t] - PRIO[b.t]);
      if (keepLand) {
        const lands = cand.filter(u => U[u.t].cls === 'L');
        if (lands.length === 1 && cand.length > 1) cand = cand.filter(u => u !== lands[0]).concat(lands);
      }
      const u = cand[0];
      const prev = out.findIndex(o => o.u === u && o.dmg);
      if (prev >= 0) out.splice(prev, 1);
      out.push({ u, dmg: false });
      return true;
    };
    for (let i = 0; i < hits.sub; i++) takeOne(u => U[u.t].cls !== 'A');
    for (let i = 0; i < hits.air; i++) takeOne(u => u.t !== 'sub');
    for (let i = 0; i < hits.gen; i++) takeOne(() => true);
    return out;
  };
  // 사람 플레이어가 고른 피해가 맞는지 검사
  GW.validCasualties = function (units, hits, picks) {
    // picks: [{u, dmg}]  — 전체 수가 맞고, 잠수함/항공 제약을 만족하는지
    const need = Math.min(hits.sub + hits.air + hits.gen, GW.maxAssignable(units, hits));
    if (picks.length !== need) return '맞은 수만큼 골라 주세요 (' + need + '개)';
    const nonAir = picks.filter(x => U[x.u.t].cls !== 'A').length;
    const nonSub = picks.filter(x => x.u.t !== 'sub').length;
    if (hits.sub && nonAir < Math.min(hits.sub, units.filter(u => U[u.t].cls !== 'A').length)) return '잠수함 명중은 항공기에 줄 수 없어요';
    if (hits.air && nonSub < Math.min(hits.air, units.filter(u => u.t !== 'sub').length)) return '구축함 없는 항공기의 명중은 잠수함에 줄 수 없어요';
    return null;
  };
  GW.maxAssignable = function (units, hits) {
    return GW.autoCasualties(units, hits, false).length;
  };
  function applyCasualties(st, id, list) {
    const dead = [];
    for (const { u, dmg } of list) {
      if (dmg && u.t === 'bb' && u.hp === 2) { u.hp = 1; continue; }
      const i = st.units[id].indexOf(u);
      if (i >= 0) { st.units[id].splice(i, 1); dead.push(u); }
    }
    return dead;
  }
  GW.applyCasualties = applyCasualties;

  // 한 라운드. chooser(side, owner, units, hits) => Promise<[{u,dmg}]>
  // beforeStep(step, planAtt, planDef): 주사위를 굴리기 직전 (사람이 직접 던질 때 기다림)
  GW.battleRound = async function (st, b, chooser, onRolls, beforeStep) {
    const id = b.id, p = b.att;
    b.round++;
    const rec = { round: b.round, steps: [] };
    for (const step of ['surprise', 'main']) {
      const att = GW.combatants(st, id, p, 'att');
      const def = GW.combatants(st, id, p, 'def');
      if (!att.length || !def.length) break;
      const pa = rollPlan(att, 'att', def, step), pd = rollPlan(def, 'def', att, step);
      if (!pa.length && !pd.length) continue;
      if (beforeStep) await beforeStep(step, pa, pd);
      const ra = rollSide(att, 'att', def, step);
      const rd = rollSide(def, 'def', att, step);
      if (!ra.rolls.length && !rd.rolls.length) continue;
      if (onRolls) await onRolls(step, ra, rd);
      const keepLand = !isSea(id);
      const ca = await chooser('def', def, ra.hits, keepLand); // 공격자가 맞힌 → 수비 피해
      const cd = await chooser('att', att, rd.hits, keepLand);
      const deadD = applyCasualties(st, id, ca);
      const deadA = applyCasualties(st, id, cd);
      rec.steps.push({ step, ra, rd, deadA, deadD, dmgA: cd.filter(x => x.dmg).length, dmgD: ca.filter(x => x.dmg).length });
    }
    // 화물: 수송선을 잃어 자리가 없으면 함께 가라앉음
    if (isSea(id)) sinkCargo(st, id);
    b.rounds.push(rec);
    GW.checkBattleEnd(st, b);
    return rec;
  };
  function sinkCargo(st, id) {
    const owners = new Set(st.units[id].map(u => u.o));
    for (const o of owners) {
      const cap = st.units[id].filter(u => u.o === o && u.t === 'tp').length * GW.TP_CAP;
      const cargo = st.units[id].filter(u => u.o === o && U[u.t].cls === 'L');
      for (let i = cap; i < cargo.length; i++) applyCasualties(st, id, [{ u: cargo[i], dmg: false }]);
      const air = st.units[id].filter(u => u.o === o && u.t === 'ftr');
      const cvCap = st.units[id].filter(u => u.o === o && u.t === 'cv').length * GW.CV_CAP;
      // (전투기는 다른 곳으로 날아갈 수 있으니 여기선 지우지 않음)
      void air; void cvCap;
    }
  }
  const canHit = (shooters, targets, side) => shooters.some(s => {
    const v = side === 'att' ? U[s.t].a : U[s.t].d;
    if (v <= 0) return false;
    const hasDD = shooters.some(u => u.t === 'dd');
    return targets.some(t => {
      if (s.t === 'sub' && U[t.t].cls === 'A') return false;
      if (U[s.t].cls === 'A' && t.t === 'sub' && !hasDD) return false;
      return true;
    });
  });
  GW.checkBattleEnd = function (st, b) {
    const att = GW.combatants(st, b.id, b.att, 'att');
    const def = GW.combatants(st, b.id, b.att, 'def');
    if (!att.length || !def.length) { b.over = true; }
    else if (!canHit(att, def, 'att') && !canHit(def, att, 'def')) { b.over = true; b.stalemate = true; }
    if (b.over) finishBattle(st, b);
  };
  GW.newBattle = function (st, id) {
    const p = GW.cur(st);
    const def = enemyUnits(st, p, id);
    const defOwner = def.length ? def[0].o : st.owner[id];
    return { id, att: p, def: defOwner, round: 0, rounds: [], over: false, result: null,
      startAtt: GW.combatants(st, id, p, 'att').map(u => u.t), startDef: GW.combatants(st, id, p, 'def').map(u => u.t) };
  };
  function finishBattle(st, b) {
    const id = b.id, p = b.att;
    const att = GW.combatants(st, id, p, 'att');
    const def = GW.combatants(st, id, p, 'def');
    st.stats.battles++;
    if (isSea(id)) {
      b.result = !def.length && att.length ? 'win' : (!att.length ? 'lose' : 'draw');
      if (b.result === 'win') { // 남은 적 화물도 함께 침몰
        applyCasualties(st, id, enemyUnits(st, p, id).map(u => ({ u, dmg: false })));
      }
    } else {
      const landLeft = att.filter(u => U[u.t].cls === 'L');
      if (!def.length && landLeft.length) { b.result = 'win'; capture(st, p, id); }
      else if (!def.length) b.result = att.length ? 'held' : 'lose';
      else b.result = att.length ? 'draw' : 'lose';
    }
    for (const u of st.units[id]) if (u.o === p && U[u.t].cls === 'L') u.mv = 0;
  }
  // 퇴각 (공격 측)
  GW.canRetreat = function (st, b) {
    if (b.over) return false;
    const mine = st.units[b.id].filter(u => u.o === b.att);
    if (mine.some(u => u.amph)) return false;
    return mine.some(u => u.from && u.from !== b.id);
  };
  GW.retreat = function (st, b) {
    const mine = st.units[b.id].filter(u => u.o === b.att);
    const sea = isSea(b.id);
    const cnt = {};
    for (const u of mine) if (u.from && U[u.t].cls !== 'A') cnt[u.from] = (cnt[u.from] || 0) + 1;
    let dest = Object.keys(cnt).sort((a, c) => cnt[c] - cnt[a])[0];
    for (const u of mine) {
      if (U[u.t].cls === 'A') { if (u.from) transfer(st, u, b.id, u.from); continue; }
      if (sea && U[u.t].cls === 'L') continue; // 화물은 배와 함께
      const to = dest || u.from;
      if (to) { transfer(st, u, b.id, to); u.mv = 0; }
    }
    if (sea && dest) for (const u of st.units[b.id].filter(x => x.o === b.att && U[x.t].cls === 'L')) transfer(st, u, b.id, dest);
    b.over = true; b.result = 'retreat';
  };

  // 점령
  function capture(st, p, id) {
    const prev = st.owner[id];
    let newOwner = p;
    const orig = st.orig[id];
    if (orig !== p && ally(p, orig) && GW.POWERS[orig] && st.owner[GW.POWERS[orig].cap] === orig) newOwner = orig; // 해방
    st.owner[id] = newOwner;
    st.captured[id] = true;
    // 수도 함락: 국고를 빼앗음
    for (const q of GW.ORDER) {
      if (GW.POWERS[q].cap === id && q === prev && enemy(p, q)) {
        const loot = st.pp[q];
        st.pp[p] += loot; st.pp[q] = 0;
        GW.log(st, `🏴 ${GW.POWERS[q].name}의 수도 ${GW.CITIES[id] || REG[id].n} 함락! 국고 ${loot}을(를) 빼앗았어요`, 'big');
      }
    }
    if (newOwner !== p) GW.log(st, `🕊️ ${REG[id].n}이(가) 해방되어 ${GW.POWERS[newOwner].name}에게 돌아갔어요`);
    // 수도를 되찾으면 그 나라의 다른 원래 땅 가운데 우리 편이 가진 곳을 돌려줌
    for (const q of GW.ORDER) {
      if (GW.POWERS[q].cap === id && newOwner === q) {
        for (const [tid, o] of Object.entries(st.orig)) if (o === q && st.owner[tid] !== q && ally(q, st.owner[tid])) st.owner[tid] = q;
      }
    }
  }
  GW.capture = capture;
  // 적 부대가 없는 적 땅 점령 처리 (전투 단계 시작 때)
  GW.resolveEmptyCaptures = function (st) {
    const p = GW.cur(st);
    const caps = [];
    for (const r of MAP.regions) {
      const id = r.id;
      if (!isLand(id) || !hostileLand(st, p, id) || enemyUnits(st, p, id).length) continue;
      if (st.units[id].some(u => u.o === p && U[u.t].cls === 'L')) {
        capture(st, p, id);
        for (const u of st.units[id]) if (u.o === p && U[u.t].cls === 'L') u.mv = 0;
        caps.push(id);
      }
    }
    return caps;
  };

  // ---------- 생산·배치 ----------
  GW.buy = function (st, p, t, n) {
    const cost = U[t].c * n;
    if (n > 0 && st.pp[p] < cost) return false;
    if (n < 0 && (st.bought[t] || 0) < -n) return false;
    st.pp[p] -= cost;
    st.bought[t] = (st.bought[t] || 0) + n;
    if (!st.bought[t]) delete st.bought[t];
    return true;
  };
  const facCap = (st, p, id) => (st.fac[id] && st.owner[id] === p && st.startOwner[id] === p && !st.captured[id])
    ? Math.max(0, GW.value(id) - (st.placedAt[id] || 0)) : 0;
  GW.facCap = facCap;
  GW.placeTargets = function (st, p, t) {
    const out = [];
    if (t === 'fac') {
      for (const [id, o] of Object.entries(st.owner)) {
        if (o === p && st.startOwner[id] === p && !st.fac[id] && GW.value(id) >= 2 && !st.captured[id]) out.push(id);
      }
      return out;
    }
    const facs = Object.keys(st.fac).filter(id => facCap(st, p, id) > 0);
    if (U[t].cls === 'S') {
      const set = new Set();
      for (const f of facs) for (const s of ADJ[f]) if (isSea(s) && !enemyUnits(st, p, s).length) set.add(s);
      return [...set];
    }
    return facs;
  };
  GW.place = function (st, p, t, id) {
    if (!st.bought[t]) return '남은 부대가 없어요';
    if (!GW.placeTargets(st, p, t).includes(id)) return '여기에는 놓을 수 없어요';
    if (t === 'fac') {
      st.fac[id] = true;
    } else {
      let f = id;
      if (isSea(id)) f = Object.keys(st.fac).find(x => facCap(st, p, x) > 0 && ADJ[x].has(id));
      st.placedAt[f] = (st.placedAt[f] || 0) + 1;
      const u = addUnit(st, id, t, p);
      u.mv = 0; u.fresh = true;
    }
    st.bought[t]--;
    if (!st.bought[t]) delete st.bought[t];
    return null;
  };

  // ---------- 단계 진행 ----------
  GW.toCombat = st => { st.phase = 'combat'; };
  GW.toBattles = function (st) {
    st.phase = 'battle';
    const caps = GW.resolveEmptyCaptures(st);
    for (const id of caps) GW.log(st, `🚩 ${GW.POWERS[GW.cur(st)].name}이(가) 지키는 부대 없는 ${REG[id].n}을(를) 점령했어요`);
    st.battles = GW.findBattles(st, GW.cur(st));
    return st.battles;
  };
  GW.toNoncombat = st => { st.phase = 'noncombat'; };
  // 비전투 이동이 끝날 때: 내려앉지 못한 항공기 추락, 자리 없는 화물 정리
  GW.landingCheck = function (st, p) {
    const lost = [];
    for (const r of MAP.regions) {
      const id = r.id;
      const air = st.units[id].filter(u => u.o === p && U[u.t].cls === 'A');
      if (!air.length) continue;
      if (isLand(id)) {
        if (!landable(st, p, id, 'ftr')) air.forEach(u => lost.push([id, u]));
      } else {
        let cap = st.units[id].filter(u => u.o === p && u.t === 'cv').length * GW.CV_CAP;
        if (enemyUnits(st, p, id).length) cap = 0;
        for (const u of air) { if (u.t === 'ftr' && cap > 0) cap--; else lost.push([id, u]); }
      }
    }
    return lost;
  };
  GW.toPlace = function (st) {
    const p = GW.cur(st);
    const lost = GW.landingCheck(st, p);
    for (const [id, u] of lost) applyCasualties(st, id, [{ u, dmg: false }]);
    if (lost.length) GW.log(st, `✈️ 내려앉을 곳이 없던 항공기 ${lost.length}대를 잃었어요`);
    st.phase = 'place';
  };
  GW.endTurn = function (st) {
    const p = GW.cur(st);
    // 못 놓은 부대는 다음 턴으로
    st.carry[p] = { ...st.bought };
    st.bought = {};
    let inc = GW.income(st, p);
    if (st.human !== p) inc = Math.round(inc * ({ easy: 0.85, normal: 1, hard: 1.2 }[st.diff] || 1));
    st.pp[p] += inc;
    GW.log(st, `💰 ${GW.POWERS[p].name} 수입 +${inc} (국고 ${st.pp[p]})`);
    for (const r of MAP.regions) for (const u of st.units[r.id]) {
      if (u.o !== p) continue;
      u.mv = U[u.t].m; delete u.from; delete u.amph; delete u.unl; delete u.fresh; delete u.rideOn;
      if (u.t === 'bb') u.hp = 2;
    }
    st.ti++;
    if (st.ti >= GW.ORDER.length) {
      st.ti = 0;
      GW.checkVictory(st);
      st.round++;
    }
    beginTurn(st);
  };
  GW.cityCount = function (st) {
    let axis = 0, allies = 0;
    for (const id of Object.keys(GW.CITIES)) {
      if (team(st.owner[id]) === 'axis') axis++; else if (team(st.owner[id]) === 'allies') allies++;
    }
    return { axis, allies };
  };
  GW.checkVictory = function (st) {
    if (st.winner) return;
    const c = GW.cityCount(st);
    if (c.axis >= GW.AXIS_WIN) { st.winner = 'axis'; GW.log(st, `🏆 추축국이 승전 거점 ${c.axis}곳을 차지해 전쟁에서 이겼어요`, 'big'); }
    else if (ally('UK', st.owner.ger) && ally('UK', st.owner.jpn)) { st.winner = 'allies'; GW.log(st, '🏆 베를린과 도쿄가 모두 함락되어 연합국이 이겼어요', 'big'); }
  };

  // ---------- 빠른 전투 모의 (AI 판단용) ----------
  // a, d: 병종 문자열 배열. 반환: 공격 측이 이길 확률, 남는 공격 부대 평균 가치
  GW.simulate = function (a, d, sea, trials = 60, needLand = !sea) {
    let wins = 0, survive = 0, defLeft = 0;
    for (let k = 0; k < trials; k++) {
      let A = a.map((t, i) => ({ id: i, t, hp: t === 'bb' ? 2 : 1 }));
      let D = d.map((t, i) => ({ id: 1000 + i, t, hp: t === 'bb' ? 2 : 1 }));
      for (let r = 0; r < 30 && A.length && D.length; r++) {
        for (const step of ['surprise', 'main']) {
          if (!A.length || !D.length) break;
          const ra = rollSide(A, 'att', D, step), rd = rollSide(D, 'def', A, step);
          const ca = GW.autoCasualties(D, ra.hits, false), cd = GW.autoCasualties(A, rd.hits, needLand);
          const kill = (arr, list) => {
            for (const { u, dmg } of list) { if (dmg && u.hp === 2) { u.hp = 1; continue; } }
            const dead = new Set(list.filter(x => !(x.dmg)).map(x => x.u));
            return arr.filter(u => !dead.has(u));
          };
          // 전함 피해 처리 후 제거
          D = kill(D, ca); A = kill(A, cd);
        }
        if (!canHit(A, D, 'att') && !canHit(D, A, 'def')) break;
      }
      const won = !D.length && A.length && (!needLand || A.some(u => U[u.t].cls === 'L'));
      if (won) wins++;
      survive += A.reduce((s, u) => s + U[u.t].c, 0);
      defLeft += D.reduce((s, u) => s + U[u.t].c, 0);
    }
    return { win: wins / trials, attLeft: survive / trials, defLeft: defLeft / trials };
  };

  // 저장
  GW.save = st => { try { localStorage.setItem('gw-ww2-save', JSON.stringify(st)); } catch (e) { /* 저장 공간 없음 */ } };
  GW.load = () => { try { const s = localStorage.getItem('gw-ww2-save'); return s ? JSON.parse(s) : null; } catch (e) { return null; } };
  GW.clearSave = () => { try { localStorage.removeItem('gw-ww2-save'); } catch (e) { /* 무시 */ } };
})();
