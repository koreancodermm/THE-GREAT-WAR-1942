// THE GREAT WAR:WW2 — 3D 부대 모델과 WebGL 그리기
// 외부 라이브러리나 모델 파일 없이, 상자·원통·구·선체를 조립해 만든 독자 모델이에요.
// 모델 좌표: +x 앞, +y 위, +z 옆. 크기 1 = 보병 한 명 키쯤.
(function () {
  const GW = window.GW;
  const M3 = GW.M3 = { ok: false };

  // ---------- 모델 조립 도구 ----------
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const T = 'team', TD = 'teamDark', TL = 'teamLight'; // 나라 색 (진하게 / 밝게)
  const STEEL = '#8b9196', DARK = '#33363a', WOOD = '#7a5532', SKIN = '#e3bd94', RUBBER = '#26241f', DECK = '#a98a5c', GLASS = '#a9d3e6', RED = '#8a2f26';

  function builder() {
    const out = [];
    let spin = null; // 프로펠러: 회전 중심 [y, z]
    function tri(a, b, c, col, mid) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n);
      if (l < 1e-9) return;
      n = n.map(x => x / l);
      const g = [0, 1, 2].map(i => (a[i] + b[i] + c[i]) / 3 - mid[i]);
      if (n[0] * g[0] + n[1] * g[1] + n[2] * g[2] < 0) n = n.map(x => -x); // 바깥을 보게
      const team = col === T ? 1 : col === TD ? 0.6 : col === TL ? 1.4 : 0;
      const rgb = team ? [1, 1, 1] : hex(col);
      for (const p of [a, b, c]) out.push(p[0], p[1], p[2], n[0], n[1], n[2], rgb[0], rgb[1], rgb[2], team, spin ? 1 : 0, spin ? spin[0] : 0, spin ? spin[1] : 0);
    }
    const quad = (a, b, c, d, col, mid) => { tri(a, b, c, col, mid); tri(a, c, d, col, mid); };
    const B = {
      data: out,
      spin(y, z, fn) { spin = [y, z]; fn(); spin = null; },
      // 상자. taper: 윗면 크기 비율 [x, z], rz: 위아래 기울기(라디안), ry: 좌우 회전
      box(cx, cy, cz, w, h, d, col, { taper = [1, 1], rz = 0, ry = 0 } = {}) {
        const pt = (sx, sy, sz) => {
          const t = sy > 0 ? taper : [1, 1];
          let x = sx * w / 2 * t[0], y = sy * h / 2, z = sz * d / 2 * t[1];
          [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
          [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
          return [cx + x, cy + y, cz + z];
        };
        const m = [cx, cy, cz], p = {};
        for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) p[`${x}${y}${z}`] = pt(x, y, z);
        const f = (a, b, c, e) => quad(p[a], p[b], p[c], p[e], col, m);
        f('-11-1', '11-1', '111', '-111'); f('-1-1-1', '1-1-1', '1-11', '-1-11');
        f('-1-11', '1-11', '111', '-111'); f('-1-1-1', '1-1-1', '11-1', '-11-1');
        f('1-1-1', '1-11', '111', '11-1'); f('-1-1-1', '-1-11', '-111', '-11-1');
      },
      // 원통·원뿔: a에서 b까지, 반지름 r1 → r2. sq: 납작한 정도(y방향)
      cyl(a, b, r1, r2, col, n = 8, sq = 1) {
        const ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...ax), d = ax.map(x => x / L);
        const up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
        let u = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]];
        const ul = Math.hypot(...u); u = u.map(x => x / ul);
        const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
        const ring = (c, r) => Array.from({ length: n }, (_, i) => {
          const t = (i + 0.5) / n * Math.PI * 2, cs = Math.cos(t) * r, sn = Math.sin(t) * r;
          const o = [0, 1, 2].map(k => u[k] * cs + v[k] * sn);
          return [c[0] + o[0], c[1] + o[1] * sq, c[2] + o[2]];
        });
        const A = ring(a, r1), C = ring(b, r2), m = [0, 1, 2].map(k => (a[k] + b[k]) / 2);
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          quad(A[i], A[j], C[j], C[i], col, m);
          if (r1 > 0) tri(a, A[i], A[j], col, m);
          if (r2 > 0) tri(b, C[i], C[j], col, m);
        }
      },
      // 구 (half: 위쪽 절반만)
      ball(cx, cy, cz, rx, ry, rz, col, half, n = 8) {
        const rows = half ? 3 : 6, m = [cx, cy - (half ? 0.01 : 0), cz];
        const p = (i, j) => {
          const ph = i / rows * (half ? Math.PI / 2 : Math.PI), th = j / n * Math.PI * 2;
          return [cx + Math.sin(ph) * Math.cos(th) * rx, cy + Math.cos(ph) * ry, cz + Math.sin(ph) * Math.sin(th) * rz];
        };
        for (let i = 0; i < rows; i++) for (let j = 0; j < n; j++) quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), col, m);
      },
      // 선체: 앞이 뾰족한 배 모양
      hull(L, W, H, col, deckCol, blunt = 0.25) {
        const o = [[L / 2, 0], [L * 0.3, W * 0.36], [L * 0.08, W / 2], [-L * 0.34, W / 2], [-L / 2, W * blunt]];
        const ring = [...o, ...o.slice(1).reverse().map(([x, z]) => [x, -z])];
        const top = ring.map(([x, z]) => [x, H + (x > L * 0.25 ? H * 0.35 : 0), z]), bot = ring.map(([x, z]) => [x * 0.9, 0, z * 0.72]);
        const m = [0, H / 2, 0];
        ring.forEach((_, i) => {
          const j = (i + 1) % ring.length;
          const a = top[i].map((t, k) => bot[i][k] + (t - bot[i][k]) * 0.22), b = top[j].map((t, k) => bot[j][k] + (t - bot[j][k]) * 0.22);
          quad(bot[i], bot[j], b, a, RED, m);       // 물에 잠기는 붉은 띠
          quad(a, b, top[j], top[i], col, m);
          tri([0, H, 0], top[i], top[j], deckCol, [0, 0, 0]);
        });
      },
    };
    return B;
  }

  const MODELS = {
    inf(b) {
      b.cyl([0, 0, 0], [0, 0.07, 0], 0.3, 0.27, TD, 12);                          // 받침
      for (const s of [-1, 1]) {
        b.box(s * 0.05, 0.12, s * 0.085, 0.17, 0.09, 0.1, RUBBER);                // 군화
        b.box(s * 0.03, 0.27, s * 0.08, 0.12, 0.26, 0.11, TD);                    // 다리
      }
      b.box(0, 0.53, 0, 0.19, 0.32, 0.29, T, { taper: [1, 1.12] });               // 몸
      b.box(0, 0.4, 0, 0.21, 0.05, 0.31, WOOD);                                   // 허리띠
      b.box(-0.15, 0.56, 0, 0.12, 0.22, 0.22, '#6b5a3a');                         // 배낭
      b.box(0.1, 0.55, 0.19, 0.25, 0.09, 0.09, T, { rz: -0.35 });                 // 팔
      b.box(0.1, 0.52, -0.18, 0.25, 0.09, 0.09, T, { rz: 0.25 });
      b.ball(0.01, 0.8, 0, 0.11, 0.12, 0.1, SKIN);
      b.ball(0.0, 0.81, 0, 0.165, 0.15, 0.165, T, true, 10);                      // 철모
      b.cyl([0, 0.8, 0], [0, 0.825, 0], 0.19, 0.17, TD, 10);
      b.box(0.2, 0.55, 0.06, 0.62, 0.055, 0.045, WOOD, { rz: 0.5, ry: 0.5 });     // 소총
      b.box(0.42, 0.69, -0.06, 0.28, 0.03, 0.03, DARK, { rz: 0.5, ry: 0.5 });
    },
    art(b) {
      for (const s of [-1, 1]) {
        b.cyl([0, 0.24, s * 0.27], [0, 0.24, s * 0.35], 0.24, 0.24, RUBBER, 12);
        b.cyl([0, 0.24, s * 0.345], [0, 0.24, s * 0.37], 0.12, 0.12, T, 8);
        b.box(-0.48, 0.12, s * 0.17, 0.85, 0.08, 0.08, TD, { rz: 0.16, ry: s * 0.2 }); // 다리
      }
      b.cyl([0, 0.24, -0.28], [0, 0.24, 0.28], 0.05, 0.05, DARK, 6);
      b.box(0.1, 0.45, 0, 0.05, 0.42, 0.56, T, { rz: 0.2 });                      // 방패
      b.box(-0.08, 0.42, 0, 0.42, 0.14, 0.16, TD, { rz: 0.25 });
      b.cyl([-0.2, 0.43, 0], [0.82, 0.71, 0], 0.07, 0.05, STEEL, 8);              // 포신
      b.cyl([0.78, 0.7, 0], [0.9, 0.73, 0], 0.075, 0.075, DARK, 8);
    },
    arm(b) {
      for (const s of [-1, 1]) {
        b.box(0, 0.17, s * 0.31, 0.92, 0.24, 0.17, RUBBER);                       // 궤도
        for (const e of [-1, 1]) b.cyl([e * 0.46, 0.17, s * 0.31 - 0.085], [e * 0.46, 0.17, s * 0.31 + 0.085], 0.12, 0.12, RUBBER, 8);
        for (let i = -2; i <= 2; i++) b.cyl([i * 0.21, 0.14, s * 0.39], [i * 0.21, 0.14, s * 0.42], 0.085, 0.085, TD, 8);
        b.box(0, 0.31, s * 0.31, 1.06, 0.04, 0.2, TD);                            // 흙받이
      }
      b.box(0, 0.33, 0, 1.02, 0.2, 0.46, T, { taper: [0.82, 1] });
      b.cyl([-0.06, 0.43, 0], [-0.06, 0.61, 0], 0.28, 0.22, T, 10);               // 포탑
      b.cyl([-0.14, 0.61, 0.05], [-0.14, 0.66, 0.05], 0.09, 0.09, TD, 8);
      b.box(0.2, 0.52, 0, 0.14, 0.13, 0.2, TD);
      b.cyl([0.2, 0.52, 0], [0.86, 0.55, 0], 0.045, 0.035, STEEL, 8);
      b.cyl([0.8, 0.547, 0], [0.92, 0.553, 0], 0.06, 0.06, DARK, 8);
      b.box(-0.42, 0.42, 0, 0.16, 0.08, 0.36, '#6b5a3a');
    },
    ftr(b) {
      b.cyl([-0.62, 0.3, 0], [0.12, 0.28, 0], 0.045, 0.145, T, 8);
      b.cyl([0.12, 0.28, 0], [0.5, 0.28, 0], 0.145, 0.125, T, 8);
      b.cyl([0.5, 0.28, 0], [0.64, 0.28, 0], 0.11, 0.02, RED, 8);
      b.box(0.1, 0.23, 0, 0.36, 0.045, 1.5, T);                                   // 날개
      for (const s of [-1, 1]) {
        b.box(0.08, 0.232, s * 0.82, 0.26, 0.04, 0.16, TL);
        b.cyl([0.08, 0.254, s * 0.5], [0.08, 0.268, s * 0.5], 0.11, 0.11, '#f2ecd8', 10);
        b.cyl([0.08, 0.268, s * 0.5], [0.08, 0.275, s * 0.5], 0.055, 0.055, TD, 8);
        b.box(0.2, 0.1, s * 0.22, 0.04, 0.2, 0.03, DARK);
        b.cyl([0.21, 0.06, s * 0.24], [0.21, 0.06, s * 0.2], 0.06, 0.06, RUBBER, 8);
      }
      b.box(-0.54, 0.32, 0, 0.18, 0.035, 0.52, TD);
      b.box(-0.56, 0.45, 0, 0.18, 0.24, 0.04, TL, { taper: [0.6, 1] });
      b.ball(0.02, 0.38, 0, 0.17, 0.1, 0.085, GLASS, true);
      b.spin(0.28, 0, () => { b.box(0.6, 0.28, 0, 0.02, 0.56, 0.055, DARK); b.box(0.6, 0.28, 0, 0.02, 0.055, 0.56, DARK); });
    },
    bmb(b) {
      b.cyl([-0.95, 0.4, 0], [-0.1, 0.34, 0], 0.06, 0.17, T, 10);
      b.cyl([-0.1, 0.34, 0], [0.62, 0.34, 0], 0.17, 0.16, T, 10);
      b.ball(0.62, 0.34, 0, 0.17, 0.155, 0.155, GLASS);
      b.box(0.5, 0.5, 0, 0.22, 0.09, 0.16, GLASS, { taper: [0.6, 0.8] });
      b.box(0.12, 0.38, 0, 0.42, 0.055, 2.1, T);
      for (const s of [-1, 1]) {
        b.box(0.1, 0.38, s * 1.12, 0.28, 0.05, 0.18, TL);
        b.cyl([0.08, 0.41, s * 0.86], [0.08, 0.42, s * 0.86], 0.12, 0.12, '#f2ecd8', 10);
        b.box(-0.86, 0.6, s * 0.34, 0.2, 0.28, 0.04, TL);                         // 쌍꼬리
        for (const z of [0.36, 0.72]) {
          b.cyl([0.08, 0.35, s * z], [0.46, 0.35, s * z], 0.07, 0.085, TD, 8);
          b.spin(0.35, s * z, () => { b.box(0.48, 0.35, s * z, 0.02, 0.36, 0.045, DARK); b.box(0.48, 0.35, s * z, 0.02, 0.045, 0.36, DARK); });
        }
        b.cyl([0.2, 0.09, s * 0.36 - 0.03], [0.2, 0.09, s * 0.36 + 0.03], 0.09, 0.09, RUBBER, 8);
        b.box(0.2, 0.2, s * 0.36, 0.04, 0.22, 0.04, DARK);
      }
      b.box(-0.86, 0.45, 0, 0.22, 0.04, 0.72, TD);
      b.ball(-0.2, 0.5, 0, 0.1, 0.08, 0.1, GLASS, true);
    },
    sub(b) {
      b.cyl([-0.2, 0.1, 0], [0.5, 0.1, 0], 0.16, 0.14, T, 10);
      b.cyl([0.5, 0.1, 0], [0.95, 0.13, 0], 0.14, 0.02, T, 10);
      b.cyl([-0.9, 0.12, 0], [-0.2, 0.1, 0], 0.02, 0.16, T, 10);
      b.box(0.02, 0.255, 0, 1.2, 0.03, 0.13, TD);
      b.box(0.02, 0.38, 0, 0.34, 0.24, 0.15, T, { taper: [0.85, 0.9] });          // 사령탑
      b.box(0.02, 0.5, 0, 0.3, 0.02, 0.16, TL);
      b.cyl([0.06, 0.5, 0], [0.06, 0.74, 0], 0.016, 0.016, STEEL, 6);
      b.box(0.09, 0.74, 0, 0.07, 0.03, 0.03, DARK);
      b.cyl([0.35, 0.31, 0], [0.62, 0.35, 0], 0.025, 0.02, STEEL, 6);             // 갑판포
      b.box(0.36, 0.29, 0, 0.1, 0.07, 0.1, DARK);
    },
    dd(b) {
      b.hull(1.9, 0.36, 0.2, T, TL);
      b.box(0.3, 0.32, 0, 0.36, 0.22, 0.24, TL);
      b.box(0.34, 0.49, 0, 0.2, 0.13, 0.2, T);
      b.box(0.45, 0.5, 0, 0.01, 0.05, 0.17, GLASS);
      b.cyl([0.22, 0.5, 0], [0.22, 0.95, 0], 0.016, 0.01, DARK, 6);
      b.box(0.22, 0.8, 0, 0.02, 0.02, 0.24, DARK);
      for (const x of [0, -0.26]) { b.cyl([x, 0.22, 0], [x - 0.04, 0.54, 0], 0.075, 0.065, T, 8); b.cyl([x - 0.04, 0.52, 0], [x - 0.045, 0.57, 0], 0.07, 0.07, DARK, 8); }
      for (const [x, d] of [[0.62, 1], [-0.52, -1], [-0.74, -1]]) { b.box(x, 0.28, 0, 0.16, 0.13, 0.15, TD); b.cyl([x, 0.31, 0], [x + d * 0.25, 0.34, 0], 0.02, 0.018, DARK, 6); }
    },
    tp(b) {
      b.hull(1.8, 0.52, 0.3, T, DECK, 0.38);
      b.box(-0.5, 0.45, 0, 0.36, 0.3, 0.4, '#e4dcc4');                            // 선교
      b.box(-0.48, 0.65, 0, 0.26, 0.1, 0.34, TL);
      b.cyl([-0.58, 0.6, 0], [-0.6, 0.92, 0], 0.09, 0.08, TD, 8);
      b.cyl([-0.6, 0.9, 0], [-0.6, 0.95, 0], 0.085, 0.085, DARK, 8);
      b.cyl([0.62, 0.3, 0], [0.62, 0.9, 0], 0.02, 0.014, WOOD, 6);                // 기중기
      b.cyl([0.62, 0.45, 0], [0.32, 0.8, 0], 0.014, 0.012, WOOD, 6);
      for (const s of [-1, 1]) b.box(-0.5, 0.58, s * 0.25, 0.26, 0.07, 0.07, '#f2ecd8');
    },
    cv(b) {
      b.hull(2.3, 0.5, 0.26, T, TD);
      b.box(-0.02, 0.35, 0, 2.2, 0.06, 0.64, DECK);                               // 비행 갑판
      for (let i = -4; i <= 4; i++) b.box(i * 0.23, 0.384, 0, 0.12, 0.008, 0.025, '#f5efdc');
      b.box(1.02, 0.384, 0, 0.03, 0.008, 0.5, '#f5efdc');
      b.box(0.1, 0.5, 0.3, 0.42, 0.26, 0.13, T);                                  // 함교
      b.box(0.16, 0.67, 0.3, 0.2, 0.1, 0.12, TL);
      b.cyl([-0.04, 0.6, 0.3], [-0.07, 0.82, 0.3], 0.06, 0.055, TD, 8);
      b.cyl([0.16, 0.7, 0.3], [0.16, 1.02, 0.3], 0.014, 0.01, DARK, 6);
    },
    bb(b) {
      b.hull(2.4, 0.56, 0.26, T, DECK, 0.3);
      const gun = (x, y, d) => {
        b.box(x, y, 0, 0.27, 0.13, 0.3, T, { taper: [0.8, 0.85] });
        for (const z of [-0.085, 0, 0.085]) b.cyl([x + d * 0.1, y + 0.01, z], [x + d * 0.46, y + 0.06, z], 0.024, 0.02, DARK, 6);
      };
      gun(0.72, 0.36, 1); gun(0.43, 0.47, 1); gun(-0.74, 0.35, -1);
      b.box(0.43, 0.33, 0, 0.24, 0.14, 0.24, TD);
      b.box(-0.02, 0.38, 0, 0.62, 0.22, 0.36, TL);
      b.box(0.14, 0.62, 0, 0.22, 0.34, 0.2, T, { taper: [0.8, 0.8] });            // 탑
      b.box(0.15, 0.82, 0, 0.2, 0.07, 0.28, TL);
      b.cyl([0.12, 0.85, 0], [0.12, 1.15, 0], 0.018, 0.01, DARK, 6);
      b.cyl([-0.18, 0.48, 0], [-0.22, 0.82, 0], 0.11, 0.1, T, 10);
      b.cyl([-0.22, 0.8, 0], [-0.225, 0.86, 0], 0.105, 0.105, DARK, 10);
      for (const s of [-1, 1]) for (const x of [-0.16, 0.06, 0.24]) b.box(x, 0.32, s * 0.22, 0.1, 0.09, 0.09, TD);
    },
  };

  // ---------- WebGL ----------
  const SIN = 0.72, COS = 0.694; // 카메라 기울기
  M3.SIN = SIN;
  const VS = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 c; layout(location=3) in vec4 f;
  layout(location=4) in vec4 a; layout(location=5) in vec4 b; layout(location=6) in vec3 tc;
  uniform vec2 uRes; uniform float uT; uniform float uPass; uniform vec2 uOff;
  out vec3 vCol;
  void main() {
    vec3 q = p, m = n;
    if (f.y > .5) { float r = uT * 34. * step(1.5, b.y) + b.z; float cs = cos(r), sn = sin(r); vec2 d = q.yz - f.zw; q.yz = f.zw + vec2(d.x*cs - d.y*sn, d.x*sn + d.y*cs); }
    float roll = 0., pitch = 0., bob = 0.;
    if (b.y > 1.5) { roll = sin(uT*1.3 + b.z) * .09; bob = sin(uT*1.9 + b.z) * .05; }
    else if (b.y > .5) { roll = sin(uT*1.1 + b.z) * .05 + b.w * .2; pitch = sin(uT*.8 + b.z*2.) * .025; bob = sin(uT*1.4 + b.z) * .02 - b.w*.05; }
    float cr = cos(roll), sr = sin(roll), cp = cos(pitch), sp = sin(pitch);
    q.yz = vec2(q.y*cr - q.z*sr, q.y*sr + q.z*cr); m.yz = vec2(m.y*cr - m.z*sr, m.y*sr + m.z*cr);
    q.xy = vec2(q.x*cp - q.y*sp, q.x*sp + q.y*cp);
    q.y += bob;
    float cy = cos(b.x), sy = sin(b.x);
    q.xz = vec2(q.x*cy + q.z*sy, -q.x*sy + q.z*cy); m.xz = vec2(m.x*cy + m.z*sy, -m.x*sy + m.z*cy);
    vec3 w = q * a.w; w.y += a.z;
    float depth;
    if (uPass < .5) { w.x += w.y * .5; w.z += w.y * .18; w.y = 0.; depth = 0.; }       // 바닥 그림자
    else { depth = (a.y / ${SIN} + w.z) * ${COS} + w.y * ${SIN}; if (uPass < 1.5) depth -= a.w * .5; }
    vec2 s = vec2(a.x + w.x, a.y + w.z * ${SIN} - w.y * ${COS}) + uOff;
    gl_Position = vec4(s.x / uRes.x * 2. - 1., 1. - s.y / uRes.y * 2., -depth / 9000., 1.);
    vec3 base = f.x > .1 ? (f.x < .8 ? tc * .62 : f.x > 1.2 ? mix(tc, vec3(1.), .45) : tc) : c;
    float l = max(dot(m, normalize(vec3(-.5, .85, .5))), 0.);
    vCol = base * (.5 + .68 * l) * (1. - b.w * .3);
    if (uPass < 1.5) vCol = tc * .16;
  }`;
  const FS = `#version 300 es
  precision highp float; in vec3 vCol; uniform float uPass; out vec4 o;
  void main() { o = uPass < .5 ? vec4(0., 0., 0., .34) : vec4(min(vCol, vec3(1.)), 1.); }`;

  let canvas, gl, prog, loc = {}, meshes = {}, instBuf, W = 0, H = 0, dpr = 1;
  let units = [], movers = new Set(), view = { x: 0, y: 0, k: 1 }, raf = 0, last = 0, slow = 0, still = false;
  const STRIDE = 11; // a4 + b4 + color3
  const teamCol = {};

  M3.init = function (cv, onLost) {
    canvas = cv;
    try { gl = cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true }); } catch (e) { gl = null; }
    if (!gl) return false;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    } catch (e) { console.warn('3D 부대를 쓸 수 없어서 기본 칩으로 보여 줘요:', e.message); return false; }
    for (const k of ['uRes', 'uT', 'uPass', 'uOff']) loc[k] = gl.getUniformLocation(prog, k);
    instBuf = gl.createBuffer();
    for (const t in MODELS) {
      const b = builder(); MODELS[t](b);
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b.data), gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 4, 9]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 52, o * 4); });
      gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
      [4, 5, 6].forEach(i => { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); });
      meshes[t] = { vao, n: b.data.length / 13 };
    }
    gl.bindVertexArray(null);
    for (const p in GW.POWERS) {
      // 같은 색 땅 위에서도 잘 보이게 조금 밝고 진하게
      const c = hex(GW.POWERS[p].color), l = hex(GW.POWERS[p].light), avg = (c[0] + c[1] + c[2]) / 3;
      teamCol[p] = c.map((x, i) => Math.min(1, (x + (x - avg) * 0.6) * 0.6 + l[i] * 0.58));
    }
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); M3.ok = false; cancelAnimationFrame(raf); raf = 0; if (onLost) onLost(); });
    still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    M3.ok = true;
    return true;
  };
  M3.resize = function (w, h) {
    if (!gl) return;
    W = w; H = h; dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
    M3.draw();
  };
  M3.setView = v => { view = v; M3.draw(); };
  // 부대 목록. 각 항목: {t, o, x, y(지도 좌표), s(화면 크기 px), yaw, alt, kind(0 땅 · 1 바다 · 2 비행), ph, dmg}
  M3.setUnits = list => { units = list; M3.draw(); };
  M3.addMover = m => { movers.add(m); M3.draw(); };
  M3.removeMover = m => { movers.delete(m); M3.draw(); };
  M3.draw = () => { if (M3.ok && !raf) raf = requestAnimationFrame(frame); };
  M3.clear = () => { units = []; movers.clear(); M3.draw(); };

  function frame(tm) {
    raf = 0;
    if (!M3.ok || !W) return;
    const anim = (units.length || movers.size) && !still && canvas.offsetParent !== null;
    if (anim) raf = requestAnimationFrame(frame);
    // 평소엔 초당 약 30번, 지도를 움직이거나 부대가 이동 중이면 매번
    const moved = frame.vx !== view.x || frame.vy !== view.y || frame.vk !== view.k || movers.size || frame.u !== units;
    if (anim && !moved && tm - last < 30) return;
    frame.vx = view.x; frame.vy = view.y; frame.vk = view.k; frame.u = units; last = tm;
    const t0 = performance.now();
    render(still ? 0 : tm / 1000);
    // 너무 느린 기기에서는 가만히 있을 때의 움직임을 끔
    slow = slow * 0.9 + (performance.now() - t0) * 0.1;
    if (slow > 35) still = true;
  }
  function render(time) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const by = {};
    for (const src of [units, movers]) for (const u of src) {
      const x = u.x * view.k + view.x, y = u.y * view.k + view.y;
      if (x < -80 || y < -80 || x > W + 80 || y > H + 80 || !teamCol[u.o]) continue;
      const c = teamCol[u.o];
      (by[u.t] = by[u.t] || []).push(x, y, (u.alt || 0) * u.s, u.s, u.yaw || 0, u.kind || 0, u.ph || 0, u.dmg ? 1 : 0, c[0], c[1], c[2]);
    }
    const all = [], groups = [];
    for (const t in by) { if (!meshes[t]) continue; groups.push([t, all.length * 4, by[t].length / STRIDE]); for (const v of by[t]) all.push(v); }
    if (!all.length) return;
    gl.useProgram(prog);
    gl.uniform2f(loc.uRes, W, H); gl.uniform1f(loc.uT, time % 1000);
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(all), gl.DYNAMIC_DRAW);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
    const pass = (n, ox, oy) => {
      gl.uniform1f(loc.uPass, n); gl.uniform2f(loc.uOff, ox, oy);
      for (const [t, off, cnt] of groups) {
        gl.bindVertexArray(meshes[t].vao); gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
        gl.vertexAttribPointer(4, 4, gl.FLOAT, false, STRIDE * 4, off);
        gl.vertexAttribPointer(5, 4, gl.FLOAT, false, STRIDE * 4, off + 16);
        gl.vertexAttribPointer(6, 3, gl.FLOAT, false, STRIDE * 4, off + 32);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, meshes[t].n, cnt);
      }
    };
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    pass(0, 0, 0);
    gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pass(1, x * 0.9, y * 0.9); // 또렷한 윤곽선
    pass(2, 0, 0);
    gl.bindVertexArray(null);
  }
})();
