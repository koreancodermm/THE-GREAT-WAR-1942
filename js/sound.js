// THE GREAT WAR:WW2 — 효과음 (Web Audio로 직접 합성: 녹음 파일을 쓰지 않아요)
(function () {
  const GW = window.GW;
  const SFX = GW.SFX = {};
  let ctx = null, master = null, sfxBus = null, ambBus = null, noiseBuf = null, ambNodes = null;
  const KEY = 'gw-sound';
  const cfg = Object.assign({ mode: 'all', vol: 0.8 }, (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } })());
  // mode: all(효과음+배경) | sfx(효과음만) | off
  SFX.cfg = cfg;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* 무시 */ } };

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = cfg.vol;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    ambBus = ctx.createGain(); ambBus.gain.value = 0; ambBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyMode();
  }
  // 첫 클릭·터치 때 소리를 켬 (브라우저 규칙)
  ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, init, { capture: true }));

  function applyMode() {
    if (!ctx) return;
    sfxBus.gain.value = cfg.mode === 'off' ? 0 : 1;
    if (cfg.mode === 'all' && SFX.ambOn) startAmb(); else stopAmb();
  }
  SFX.setMode = m => { cfg.mode = m; save(); applyMode(); };
  SFX.cycle = () => { SFX.setMode({ all: 'sfx', sfx: 'off', off: 'all' }[cfg.mode]); return cfg.mode; };
  SFX.icon = () => ({ all: '🔊', sfx: '🔉', off: '🔇' }[cfg.mode]);
  SFX.label = () => ({ all: '효과음 + 배경 소리', sfx: '효과음만', off: '소리 끔' }[cfg.mode]);
  SFX.setVol = v => { cfg.vol = v; save(); if (master) master.gain.value = v; };
  const on = () => ctx && cfg.mode !== 'off';

  // 같은 소리가 너무 자주 겹치지 않게
  const lastAt = {};
  function gate(name, ms) {
    const t = performance.now();
    if (lastAt[name] && t - lastAt[name] < ms) return false;
    lastAt[name] = t; return true;
  }

  // ---------- 기본 재료 ----------
  function noise(t0, dur, { type = 'lowpass', f = 1000, f2 = null, q = 0.7, g = 0.5, a = 0.002, out = sfxBus } = {}) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    src.loop = true;
    const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(f, t0); flt.Q.value = q;
    if (f2) flt.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.exponentialRampToValueAtTime(g, t0 + a);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt); flt.connect(gn); gn.connect(out);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.05);
    return gn;
  }
  function tone(t0, dur, { type = 'sine', f = 440, f2 = null, g = 0.3, a = 0.01, rel = null, out = sfxBus, lp = null } = {}) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.exponentialRampToValueAtTime(g, t0 + a);
    if (rel) { gn.gain.setValueAtTime(g, t0 + dur - rel); }
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let last = o;
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); last = f; }
    last.connect(gn); gn.connect(out);
    o.start(t0); o.stop(t0 + dur + 0.05);
    return o;
  }
  const now = () => ctx.currentTime + 0.01;

  // ---------- 소리들 ----------
  SFX.click = () => { if (!on() || !gate('click', 40)) return; const t = now(); noise(t, 0.04, { type: 'bandpass', f: 2600, q: 2, g: 0.25 }); };
  SFX.coin = () => { if (!on() || !gate('coin', 60)) return; const t = now(); tone(t, 0.09, { type: 'square', f: 1320, g: 0.06, lp: 3000 }); tone(t + 0.07, 0.18, { type: 'square', f: 1980, g: 0.06, lp: 3500 }); noise(t, 0.05, { type: 'highpass', f: 5000, g: 0.08 }); };
  SFX.unbuy = () => { if (!on()) return; const t = now(); tone(t, 0.12, { type: 'triangle', f: 600, f2: 300, g: 0.12 }); };
  SFX.stamp = () => { if (!on() || !gate('stamp', 60)) return; const t = now(); tone(t, 0.14, { f: 140, f2: 50, g: 0.5 }); noise(t, 0.09, { f: 1800, g: 0.35 }); };
  SFX.select = () => { if (!on() || !gate('sel', 50)) return; const t = now(); tone(t, 0.07, { type: 'triangle', f: 880, g: 0.08 }); };
  SFX.error = () => { if (!on() || !gate('err', 150)) return; const t = now(); tone(t, 0.16, { type: 'square', f: 180, g: 0.06, lp: 900 }); tone(t + 0.12, 0.2, { type: 'square', f: 140, g: 0.06, lp: 900 }); };

  // 총성 한 발
  function shot(t, g = 0.45, f = 1600) {
    noise(t, 0.12, { type: 'bandpass', f, q: 0.9, g, a: 0.001 });
    noise(t, 0.35, { type: 'lowpass', f: 700, f2: 120, g: g * 0.5, a: 0.002 });
  }
  // 포성 한 발
  function cannon(t, g = 0.8) {
    tone(t, 0.5, { f: 90, f2: 32, g: g * 0.9, a: 0.003 });
    noise(t, 1.1, { type: 'lowpass', f: 900, f2: 60, g, a: 0.002 });
    noise(t + 0.02, 0.25, { type: 'bandpass', f: 2200, q: 0.6, g: g * 0.3, a: 0.001 });
  }
  function boom(t, g = 0.9, len = 1.8) {
    tone(t, 0.7, { f: 70, f2: 25, g, a: 0.004 });
    noise(t, len, { type: 'lowpass', f: 1400, f2: 50, g, a: 0.004 });
    for (let i = 0; i < 5; i++) noise(t + 0.08 + Math.random() * 0.5, 0.18, { type: 'bandpass', f: 400 + Math.random() * 900, q: 1, g: g * 0.18 }); // 파편
  }
  SFX.explosion = (g = 0.9) => { if (!on() || !gate('boom', 120)) return; boom(now(), g); };
  SFX.distant = () => { if (!on()) return; boom(now(), 0.18, 2.6); };
  // 부대 종류에 맞는 사격 소리
  SFX.fire = (types, intensity = 1) => {
    if (!on() || !gate('fire', 90)) return;
    const t = now();
    const has = k => types.includes(k);
    const nInf = types.filter(x => x === 'inf').length;
    for (let i = 0; i < Math.min(9, nInf + 2); i++) shot(t + Math.random() * 0.55, 0.22 * intensity, 1300 + Math.random() * 900);
    if (has('inf') && nInf > 2) for (let i = 0; i < 10; i++) shot(t + 0.25 + i * 0.055, 0.12 * intensity, 2100); // 기관총
    if (has('art') || has('bb') || has('arm')) { cannon(t + 0.05, 0.75 * intensity); if (has('bb')) cannon(t + 0.32, 0.8 * intensity); }
    if (has('dd') || has('cv')) cannon(t + 0.18, 0.5 * intensity);
    if (has('ftr') || has('bmb')) SFX.plane(0.5);
    if (has('bmb')) setTimeout(() => { if (on()) { const t2 = now(); for (let i = 0; i < 3; i++) boom(t2 + i * 0.22, 0.5, 1.2); } }, 500);
    if (has('sub')) { tone(t, 0.9, { type: 'sine', f: 1400, f2: 1300, g: 0.08 }); setTimeout(() => on() && boom(now(), 0.6, 1.4), 650); }
  };
  SFX.hit = () => { if (!on() || !gate('hit', 70)) return; const t = now(); boom(t, 0.55, 1.1); };
  SFX.splash = () => { if (!on() || !gate('splash', 90)) return; const t = now(); noise(t, 0.9, { type: 'highpass', f: 900, f2: 400, g: 0.25, a: 0.02 }); };
  SFX.plane = (g = 0.35) => {
    if (!on() || !gate('plane', 350)) return;
    const t = now(), dur = 1.6;
    const o1 = tone(t, dur, { type: 'sawtooth', f: 85, g: g * 0.35, a: 0.5, lp: 600 });
    const o2 = tone(t, dur, { type: 'sawtooth', f: 88, g: g * 0.3, a: 0.5, lp: 600 });
    o1.frequency.setValueAtTime(85, t); o1.frequency.linearRampToValueAtTime(105, t + dur * 0.45); o1.frequency.linearRampToValueAtTime(70, t + dur);
    o2.frequency.setValueAtTime(88, t); o2.frequency.linearRampToValueAtTime(108, t + dur * 0.45); o2.frequency.linearRampToValueAtTime(72, t + dur);
    noise(t, dur, { type: 'bandpass', f: 500, q: 0.6, g: g * 0.25, a: 0.6 });
  };
  SFX.tank = () => {
    if (!on() || !gate('tank', 300)) return;
    const t = now(), dur = 1.1;
    tone(t, dur, { type: 'sawtooth', f: 46, g: 0.22, a: 0.15, lp: 260 });
    for (let i = 0; i < 9; i++) noise(t + i * 0.11, 0.07, { type: 'bandpass', f: 1600, q: 3, g: 0.07 }); // 무한궤도
    noise(t, dur, { type: 'lowpass', f: 220, g: 0.25, a: 0.15 });
  };
  SFX.march = () => {
    if (!on() || !gate('march', 300)) return;
    const t = now();
    for (let i = 0; i < 6; i++) { noise(t + i * 0.19, 0.09, { type: 'lowpass', f: 380, g: 0.28 }); noise(t + i * 0.19 + 0.02, 0.05, { type: 'bandpass', f: 2600, q: 2, g: 0.04 }); }
  };
  SFX.ship = () => {
    if (!on() || !gate('ship', 500)) return;
    const t = now();
    tone(t, 1.1, { type: 'sawtooth', f: 98, g: 0.14, a: 0.08, rel: 0.4, lp: 520 });
    tone(t, 1.1, { type: 'sawtooth', f: 147, g: 0.08, a: 0.08, rel: 0.4, lp: 520 });
    noise(t, 1.3, { type: 'lowpass', f: 500, g: 0.16, a: 0.3 });
  };
  // 이동하는 부대 종류로 고르기
  SFX.move = (types) => {
    if (!types || !types.length) return;
    const U = GW.UNITS;
    if (types.some(t => U[t].cls === 'A')) return SFX.plane();
    if (types.some(t => U[t].cls === 'S')) return SFX.ship();
    if (types.includes('arm')) return SFX.tank();
    SFX.march();
  };

  // 주사위: 컵 안에서 흔들리는 소리 (흔드는 동안 반복)
  SFX.rattle = (strength = 1) => {
    if (!on()) return;
    const t = now();
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) noise(t + Math.random() * 0.08, 0.035, { type: 'bandpass', f: 2400 + Math.random() * 2200, q: 4, g: 0.12 * strength });
    noise(t, 0.06, { type: 'lowpass', f: 600, g: 0.05 * strength });
  };
  // 주사위가 판 위로 떨어져 튀는 소리
  SFX.diceLand = (count) => {
    if (!on()) return;
    const t = now();
    const n = Math.min(14, 3 + count);
    for (let i = 0; i < n; i++) {
      const tt = t + Math.pow(Math.random(), 1.6) * 0.75;
      noise(tt, 0.04, { type: 'bandpass', f: 1800 + Math.random() * 2500, q: 5, g: 0.16 * (1 - (tt - t)) });
      noise(tt, 0.06, { type: 'lowpass', f: 500, g: 0.08 });
    }
  };
  SFX.hitDing = (n) => { if (!on()) return; const t = now(); for (let i = 0; i < Math.min(n, 6); i++) tone(t + i * 0.06, 0.12, { type: 'triangle', f: 520 + i * 60, g: 0.07 }); };

  // 나팔 (직접 지은 짧은 신호 — 나팔은 배음 C·G·C·E·G만 낼 수 있어요)
  const NOTE = { G3: 196, C4: 261.6, E4: 329.6, G4: 392, C5: 523.3, E5: 659.3, G5: 784 };
  function bugle(seq, g = 0.12) {
    let t = now();
    for (const [n, d] of seq) {
      if (n) {
        const f = NOTE[n];
        tone(t, d * 0.95, { type: 'sawtooth', f, g, a: 0.03, rel: 0.06, lp: 2200 });
        tone(t, d * 0.95, { type: 'square', f: f * 2, g: g * 0.15, a: 0.03, rel: 0.06, lp: 2600 });
      }
      t += d;
    }
  }
  SFX.turn = (mine) => {
    if (!on()) return;
    if (mine) bugle([['G4', .16], ['C5', .16], ['E5', .16], ['G5', .42], ['E5', .16], ['G5', .6]]);
    else { const t = now(); for (let i = 0; i < 6; i++) noise(t + i * 0.12 + (i > 3 ? 0.12 : 0), 0.12, { type: 'lowpass', f: 260, g: 0.35 }); } // 북
  };
  SFX.victory = () => { if (!on()) return; bugle([['C4', .2], ['E4', .2], ['G4', .2], ['C5', .5], ['G4', .2], ['C5', .3], ['E5', .3], ['G5', 1.1]], 0.14); };
  SFX.defeat = () => { if (!on()) return; bugle([['G4', .5], ['E4', .5], ['C4', .5], ['G3', 1.3]], 0.1); };
  SFX.capture = () => { if (!on() || !gate('cap', 400)) return; bugle([['C5', .12], ['E5', .12], ['G5', .4]], 0.09); };
  SFX.lose = () => { if (!on() || !gate('lostterr', 400)) return; bugle([['G4', .25], ['E4', .45]], 0.07); };
  SFX.teletype = (ms = 900) => {
    if (!on()) return;
    const t = now();
    for (let i = 0; i < ms / 45; i++) noise(t + i * 0.045 + Math.random() * 0.02, 0.025, { type: 'bandpass', f: 3200, q: 3, g: 0.1 });
    tone(t + ms / 1000, 0.15, { type: 'sine', f: 1760, g: 0.06 });
  };

  // ---------- 배경 소리: 바람 + 먼 포성 ----------
  SFX.ambOn = false;
  SFX.ambient = (onOff) => { SFX.ambOn = onOff; applyMode(); };
  function startAmb() {
    if (!ctx || ambNodes) return;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380;
    const g = ctx.createGain(); g.gain.value = 0.07;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lg = ctx.createGain(); lg.gain.value = 0.04;
    lfo.connect(lg); lg.connect(g.gain);
    src.connect(f); f.connect(g); g.connect(ambBus);
    src.start(); lfo.start();
    ambBus.gain.setTargetAtTime(1, ctx.currentTime, 1.5);
    const timer = setInterval(() => {
      if (Math.random() < 0.55 && ctx) {
        const t = now();
        const k = Math.random();
        if (k < 0.6) { tone(t, 2.2, { f: 55, f2: 28, g: 0.12, a: 0.02, out: ambBus }); noise(t, 3, { type: 'lowpass', f: 300, f2: 60, g: 0.14, a: 0.05, out: ambBus }); }
        else for (let i = 0; i < 6; i++) noise(t + i * 0.09 + Math.random() * 0.05, 0.08, { type: 'bandpass', f: 900, q: 1, g: 0.025, out: ambBus });
      }
    }, 5200);
    ambNodes = { src, lfo, timer };
  }
  function stopAmb() {
    if (!ambNodes) return;
    clearInterval(ambNodes.timer);
    const { src, lfo } = ambNodes;
    ambBus.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
    setTimeout(() => { try { src.stop(); lfo.stop(); } catch (e) { /* 무시 */ } }, 1500);
    ambNodes = null;
  }
})();
