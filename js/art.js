// THE GREAT WAR:WW2 — 타이틀 그림과 지도 장식 (모두 이 게임을 위해 새로 그린 SVG)
(function () {
  const GW = window.GW;

  // 결정적인 난수 (매번 같은 그림)
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  GW.drawTitleArt = function (svg) {
    const R = rng(1942);
    let h = `<defs>
      <linearGradient id="tsky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#121a2b"/><stop offset=".42" stop-color="#3b2f3a"/><stop offset=".66" stop-color="#a5502e"/><stop offset=".8" stop-color="#e08a3c"/><stop offset="1" stop-color="#f2b25a"/>
      </linearGradient>
      <radialGradient id="tsun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe3a3"/><stop offset=".4" stop-color="#ffb35a" stop-opacity=".8"/><stop offset="1" stop-color="#ff8a3a" stop-opacity="0"/></radialGradient>
      <linearGradient id="tbeam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff4c8" stop-opacity=".55"/><stop offset="1" stop-color="#fff4c8" stop-opacity="0"/></linearGradient>
      <linearGradient id="tsea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4a3a"/><stop offset="1" stop-color="#1c2027"/></linearGradient>
      <radialGradient id="tfire" cx=".5" cy="1" r=".8"><stop offset="0" stop-color="#ffcf6a" stop-opacity=".9"/><stop offset=".5" stop-color="#ff6a2a" stop-opacity=".45"/><stop offset="1" stop-color="#ff3a1a" stop-opacity="0"/></radialGradient>
      <filter id="tblur"><feGaussianBlur stdDeviation="6"/></filter>
      <filter id="tgrain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .18 0"/></filter>
    </defs>
    <rect width="1600" height="900" fill="url(#tsky)"/>
    <circle cx="1060" cy="600" r="260" fill="url(#tsun)"/>`;
    // 별
    for (let i = 0; i < 90; i++) h += `<circle cx="${(R() * 1600).toFixed(0)}" cy="${(R() * 300).toFixed(0)}" r="${(R() * 1.3 + .3).toFixed(1)}" fill="#fff" opacity="${(R() * .6 + .2).toFixed(2)}"/>`;
    // 탐조등
    const beams = [[260, -18], [470, 14], [1320, -10], [1480, 22]];
    for (const [x, a] of beams) h += `<path d="M${x} 690 L${x - 40} 0 L${x + 40} 0 Z" fill="url(#tbeam)" transform="rotate(${a} ${x} 690)" opacity=".7"/>`;
    // 구름 띠
    for (let i = 0; i < 14; i++) {
      const x = R() * 1600, y = 330 + R() * 220, w = 160 + R() * 320;
      h += `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${w.toFixed(0)}" ry="${(14 + R() * 22).toFixed(0)}" fill="#2a2230" opacity="${(.25 + R() * .3).toFixed(2)}" filter="url(#tblur)"/>`;
    }
    // 폭격기 편대
    const bomber = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#16141a"><path d="M0 0c3 0 5 2 5 6v10l42 14v6L5 30v16l12 8v4l-17-3-17 3v-4l12-8V30l-42 6v-6l42-14V6c0-4 2-6 5-6z" transform="rotate(-100)"/></g>`;
    const form = [[300, 170, .9], [360, 140, .8], [380, 205, .8], [440, 112, .7], [455, 178, .7], [470, 240, .7], [560, 120, .55], [600, 165, .5], [640, 210, .5], [900, 90, .4], [940, 120, .38], [980, 80, .35]];
    for (const [x, y, s] of form) h += bomber(x, y, s);
    // 대공포 섬광
    for (let i = 0; i < 16; i++) {
      const x = 150 + R() * 1350, y = 120 + R() * 260;
      h += `<g opacity="${(.5 + R() * .5).toFixed(2)}"><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(6 + R() * 8).toFixed(0)}" fill="#3b3337"/><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(2 + R() * 2).toFixed(1)}" fill="#ffd37a"/></g>`;
    }
    // 바다 (왼쪽)와 전함
    h += `<path d="M0 640 L620 640 L620 900 L0 900Z" fill="url(#tsea)"/>`;
    for (let i = 0; i < 26; i++) { const y = 650 + i * 9; h += `<path d="M0 ${y} Q 150 ${y - 3} 300 ${y} T 620 ${y}" stroke="#f2b25a" stroke-opacity="${(.18 - i * .006).toFixed(3)}" fill="none"/>`; }
    h += `<g fill="#15131a" transform="translate(80 600)"><path d="M0 40h360l-26 20H24z"/><path d="M80 40v-14h30v-18h40v-14h14v32h34v14z"/><rect x="40" y="30" width="26" height="10"/><path d="M40 33h-34" stroke="#15131a" stroke-width="5"/><rect x="250" y="30" width="26" height="10"/><path d="M276 33h40" stroke="#15131a" stroke-width="5"/><path d="M168 -6v-30M160 -28h16" stroke="#15131a" stroke-width="3"/></g>`;
    h += `<path d="M120 600 q-20 -60 30 -110 q40 -40 10 -90" stroke="#2b2328" stroke-width="22" fill="none" opacity=".55" filter="url(#tblur)"/>`;
    // 멀리 불타는 도시
    h += `<rect x="560" y="520" width="1040" height="200" fill="url(#tfire)" opacity=".8"/>`;
    let city = 'M560 690';
    let x = 560;
    while (x < 1600) { const w = 14 + R() * 34, hh = 20 + R() * 90; city += ` L${x.toFixed(0)} ${(690 - hh).toFixed(0)} L${(x + w).toFixed(0)} ${(690 - hh).toFixed(0)}`; x += w; }
    city += ' L1600 690 Z';
    h += `<path d="${city}" fill="#1e1a1d"/>`;
    for (let i = 0; i < 6; i++) { const cx = 650 + R() * 900; h += `<path d="M${cx.toFixed(0)} 640 q${(-30 + R() * 20).toFixed(0)} -120 ${(10 + R() * 40).toFixed(0)} -260" stroke="#2b2328" stroke-width="${(24 + R() * 30).toFixed(0)}" fill="none" opacity=".5" filter="url(#tblur)"/>`; }
    // 앞쪽 언덕
    h += `<path d="M0 760 C 300 700 520 720 760 690 S 1250 660 1600 700 L1600 900 L0 900Z" fill="#141210"/>`;
    // 전차 (언덕 위)
    h += `<g transform="translate(980 596) scale(2.2)" fill="#0d0c0b"><path d="M6 40h52l-4 12H10z"/><path d="M8 40l4-8h40l4 8z"/><path d="M20 32l4-9h18l4 9z"/><path d="M40 26h30v3.5H40z"/><circle cx="14" cy="46" r="3.5" fill="#2a2522"/><circle cx="23" cy="47" r="3.5" fill="#2a2522"/><circle cx="32" cy="47" r="3.5" fill="#2a2522"/><circle cx="41" cy="47" r="3.5" fill="#2a2522"/><circle cx="50" cy="46" r="3.5" fill="#2a2522"/></g>`;
    // 보병 실루엣들
    const soldier = (x, y, s, flip) => `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})" fill="#0d0c0b"><path d="M0 -60c6-1 11 3 11 8l2 2H-10l2-2c0-4 3-7 8-8z"/><path d="M-6 -50h14c0 6-3 9-7 9s-7-3-7-9z"/><path d="M-10 -40c2-3 6-4 11-4s9 1 11 4l6 18-6 2-2-6-1 28h-6l-2-16-3 16h-6l-1-28-3 8-6-2z"/><path d="M12 -64l3 1-8 40-3-1z"/></g>`;
    h += soldier(760, 712, 1.3) + soldier(810, 706, 1.25) + soldier(700, 718, 1.2) + soldier(1380, 690, 1.1, true) + soldier(1430, 694, 1.05, true);
    // 철조망
    h += `<path d="M0 820 ${Array.from({ length: 40 }, (_, i) => `L${i * 42 + 21} ${812 + (i % 2) * 14}`).join(' ')}" stroke="#2c2722" stroke-width="2" fill="none"/>`;
    for (let i = 0; i < 9; i++) h += `<path d="M${60 + i * 190} 840 l0 -46" stroke="#2c2722" stroke-width="5"/>`;
    // 필름 질감과 가장자리 어둡게
    h += `<rect width="1600" height="900" filter="url(#tgrain)"/>
      <radialGradient id="tvig" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".75"/></radialGradient>
      <rect width="1600" height="900" fill="url(#tvig)"/>`;
    svg.innerHTML = h;
  };

  // 지도용 종이 질감 (캔버스로 한 번 만들어 무늬로 씀)
  GW.paperTexture = function () {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const img = g.createImageData(256, 256);
    const R = rng(7);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 200 + R() * 55;
      img.data[i] = v; img.data[i + 1] = v * .96; img.data[i + 2] = v * .86; img.data[i + 3] = 40 + R() * 40;
    }
    g.putImageData(img, 0, 0);
    // 얼룩
    for (let i = 0; i < 30; i++) {
      g.fillStyle = `rgba(120,90,40,${(R() * .05).toFixed(3)})`;
      g.beginPath(); g.arc(R() * 256, R() * 256, 10 + R() * 40, 0, Math.PI * 2); g.fill();
    }
    return c.toDataURL();
  };

  // 나침반과 지도 제목 장식 (지도 왼쪽 아래 빈 바다)
  GW.mapCartouche = function (x, y) {
    return `<g transform="translate(${x} ${y})" pointer-events="none" opacity=".92">
      <g transform="translate(70 0)">
        <circle r="46" fill="none" stroke="#e9dcb4" stroke-opacity=".55" stroke-width="1.2"/>
        <circle r="38" fill="none" stroke="#e9dcb4" stroke-opacity=".35" stroke-width=".8" stroke-dasharray="2 3"/>
        <path d="M0 -58 L8 0 L0 58 L-8 0Z" fill="#e9dcb4" fill-opacity=".8"/>
        <path d="M-58 0 L0 -8 L58 0 L0 8Z" fill="#e9dcb4" fill-opacity=".55"/>
        <path d="M0 -58 L8 0 L0 0Z" fill="#a8322a"/>
        <text y="-63" text-anchor="middle" font-size="13" font-weight="800" fill="#e9dcb4">N</text>
      </g>
      <g transform="translate(160 -24)">
        <rect x="0" y="0" width="300" height="62" rx="6" fill="#efe6cf" fill-opacity=".9" stroke="#3b3428" stroke-width="1.5"/>
        <rect x="5" y="5" width="290" height="52" rx="4" fill="none" stroke="#3b3428" stroke-width=".7"/>
        <text x="150" y="30" text-anchor="middle" font-family="Impact, Arial Black, sans-serif" font-size="22" fill="#2b2418" letter-spacing="1.5">THE GREAT WAR : WW2</text>
        <text x="150" y="48" text-anchor="middle" font-size="10.5" fill="#5a4d33">1942년 세계 전황도 · Natural Earth 1:110m</text>
      </g>
    </g>`;
  };
})();
