// THE GREAT WAR:WW2 — 나라와 병종 정의, 직접 그린 SVG 아트
(function () {
  const GW = window.GW = window.GW || {};

  // ---------- 나라 ----------
  GW.POWERS = {
    GER: { name: '독일', full: '독일 제국군', team: 'axis', cap: 'ger', color: '#7d7b68', dark: '#4a4a3c', light: '#b4b29c' },
    SOV: { name: '소련', full: '소비에트 연방', team: 'allies', cap: 'mos', color: '#a9452f', dark: '#6b2516', light: '#d98a72' },
    JPN: { name: '일본', full: '일본 제국', team: 'axis', cap: 'jpn', color: '#d69a3c', dark: '#8c5d17', light: '#efc98a' },
    UK: { name: '영국', full: '영국 연방', team: 'allies', cap: 'gbr', color: '#b98f62', dark: '#74532f', light: '#ddc3a1' },
    USA: { name: '미국', full: '미합중국', team: 'allies', cap: 'use', color: '#5f7f45', dark: '#38501f', light: '#a6c28a' },
  };
  GW.ORDER = ['GER', 'SOV', 'JPN', 'UK', 'USA'];
  GW.TEAMS = { axis: '추축국', allies: '연합국' };
  GW.NEU_COLOR = '#cfc6ad';

  // ---------- 병종 ----------
  // cls: L 지상 · A 항공 · S 해상 · B 건물. a 공격, d 방어, m 이동력, c 가격
  GW.UNITS = {
    inf: { name: '보병', cls: 'L', c: 3, a: 1, d: 2, m: 1, order: 1, desc: '전선을 지키는 소총수. 값이 싸고 방어에 강해요. 포병과 짝을 지으면 공격력이 2가 돼요.' },
    art: { name: '포병', cls: 'L', c: 4, a: 2, d: 2, m: 1, order: 2, desc: '견인포 부대. 함께 공격하는 보병 1명마다 그 보병의 공격력을 2로 올려 줘요.' },
    arm: { name: '전차', cls: 'L', c: 6, a: 3, d: 3, m: 2, order: 3, desc: '기갑 부대. 우리 땅을 지나 2칸까지 달려가 공격할 수 있어요.' },
    ftr: { name: '전투기', cls: 'A', c: 10, a: 3, d: 4, m: 4, order: 4, desc: '하늘의 방패. 방어할 때 특히 강하고, 항공모함에 2대까지 실을 수 있어요.' },
    bmb: { name: '폭격기', cls: 'A', c: 12, a: 4, d: 1, m: 6, order: 5, desc: '장거리 중폭격기. 멀리 날아가 강하게 때리지만 방어에는 약해요.' },
    sub: { name: '잠수함', cls: 'S', c: 6, a: 2, d: 1, m: 2, order: 6, desc: '적에게 구축함이 없으면 먼저 기습 사격해요. 항공기를 맞히지 못하고, 구축함 없는 항공기에겐 맞지 않아요.' },
    dd: { name: '구축함', cls: 'S', c: 8, a: 2, d: 2, m: 2, order: 7, desc: '호위함. 있으면 적 잠수함의 기습을 막고, 우리 항공기가 잠수함을 공격할 수 있게 해 줘요.' },
    tp: { name: '수송선', cls: 'S', c: 7, a: 0, d: 0, m: 2, order: 8, desc: '지상 부대를 2개까지 실어 나르는 배. 싸우지 못해서 전투에서는 맨 나중에 잃어요.' },
    cv: { name: '항공모함', cls: 'S', c: 14, a: 1, d: 2, m: 2, order: 9, desc: '바다 위의 비행장. 전투기 2대가 내려앉을 수 있어요.' },
    bb: { name: '전함', cls: 'S', c: 20, a: 4, d: 4, m: 2, order: 10, hp: 2, desc: '바다의 요새. 두 번 맞아야 가라앉고, 턴이 끝나면 수리돼요.' },
    fac: { name: '공업 지대', cls: 'B', c: 15, a: 0, d: 0, m: 0, order: 11, desc: '이 영토에서 새 부대를 만들 수 있게 해요. 생산력 2 이상인 우리 영토에만 지을 수 있어요.' },
  };
  GW.BUYABLE = ['inf', 'art', 'arm', 'ftr', 'bmb', 'sub', 'dd', 'tp', 'cv', 'bb', 'fac'];
  GW.TP_CAP = 2;
  GW.CV_CAP = 2;

  // ---------- 아트 (모두 이 프로젝트를 위해 직접 그린 실루엣) ----------
  // 각 심볼은 viewBox 0 0 64 64, 채움색은 currentColor, 윤곽은 진한 색
  const S = {};
  S.inf = `<g stroke="#1a1712" stroke-width="1.6" stroke-linejoin="round">
    <path d="M30 6c6-1 11 3 11 8l2 2H21l2-2c0-4 3-7 7-8z" fill="currentColor"/>
    <path d="M24 17h16c0 6-3 10-8 10s-8-4-8-10z" fill="#e8d2b0"/>
    <path d="M20 30c2-3 6-4 12-4s10 1 12 4l3 14h-6l-1 14h-6l-2-12-2 12h-6l-1-14h-6z" fill="currentColor"/>
    <path d="M44 6l4 1-10 44-3-1z" fill="#5a4630"/>
    <path d="M45 3l2 1-1 4-2-1z" fill="#9aa0a6"/>
    <path d="M22 36h20" stroke-width="1.2"/>
  </g>`;
  S.art = `<g stroke="#1a1712" stroke-width="1.6" stroke-linejoin="round">
    <path d="M8 26l34-10 2 5-34 10z" fill="currentColor"/>
    <path d="M40 15l14-4 1 3-14 4z" fill="currentColor"/>
    <path d="M22 26h20l6 12H16z" fill="currentColor"/>
    <path d="M16 38l-12 14 3 2 13-14z" fill="#5a4630"/>
    <circle cx="34" cy="44" r="11" fill="#3b3428"/>
    <circle cx="34" cy="44" r="7" fill="currentColor"/>
    <circle cx="34" cy="44" r="2" fill="#1a1712"/>
    <path d="M34 33v22M23 44h22M26 36l16 16M42 36L26 52" stroke-width="1"/>
  </g>`;
  S.arm = `<g stroke="#1a1712" stroke-width="1.6" stroke-linejoin="round">
    <path d="M6 40h52l-4 12H10z" fill="#3b3428"/>
    <circle cx="14" cy="46" r="3.5" fill="currentColor"/><circle cx="23" cy="47" r="3.5" fill="currentColor"/>
    <circle cx="32" cy="47" r="3.5" fill="currentColor"/><circle cx="41" cy="47" r="3.5" fill="currentColor"/><circle cx="50" cy="46" r="3.5" fill="currentColor"/>
    <path d="M8 40l4-8h40l4 8z" fill="currentColor"/>
    <path d="M20 32l4-9h18l4 9z" fill="currentColor"/>
    <path d="M40 26h21v4H40z" fill="currentColor"/>
    <path d="M28 23v-3h8v3" fill="currentColor"/>
  </g>`;
  S.ftr = `<g stroke="#1a1712" stroke-width="1.6" stroke-linejoin="round">
    <path d="M32 4c3 0 4 4 4 9v10l22 8v6l-22-3v14l8 6v4l-12-3-12 3v-4l8-6V34L6 37v-6l22-8V13c0-5 1-9 4-9z" fill="currentColor"/>
    <ellipse cx="32" cy="16" rx="2.5" ry="5" fill="#9fc4d8"/>
    <path d="M26 4h12" stroke-width="2.4"/>
  </g>`;
  S.bmb = `<g stroke="#1a1712" stroke-width="1.6" stroke-linejoin="round">
    <path d="M32 3c3 0 5 4 5 10v8l25 10v5l-25-4v16l9 6v4l-14-3-14 3v-4l9-6V32L2 36v-5l25-10v-8c0-6 2-10 5-10z" fill="currentColor"/>
    <rect x="12" y="25" width="5" height="9" rx="2" fill="#3b3428"/><rect x="20" y="22" width="5" height="9" rx="2" fill="#3b3428"/>
    <rect x="39" y="22" width="5" height="9" rx="2" fill="#3b3428"/><rect x="47" y="25" width="5" height="9" rx="2" fill="#3b3428"/>
    <ellipse cx="32" cy="9" rx="3" ry="4" fill="#9fc4d8"/>
  </g>`;
  S.sub = `<g stroke="#1a1712" stroke-width="1.6" stroke-linejoin="round">
    <path d="M4 38c6-6 18-7 30-7s22 2 26 6c-4 5-14 8-26 8S9 43 4 38z" fill="currentColor"/>
    <path d="M28 31l2-10h10l3 10z" fill="currentColor"/>
    <path d="M34 21v-9M38 21v-6" stroke-width="2"/>
    <path d="M2 46c8 3 16 3 24 0s16-3 24 0 10 2 12 1" fill="none" stroke="#9fc4d8" stroke-width="1.4"/>
  </g>`;
  S.dd = `<g stroke="#1a1712" stroke-width="1.6" stroke-linejoin="round">
    <path d="M2 36h60l-8 10H10z" fill="currentColor"/>
    <path d="M14 36v-6h10v-6h8v6h12v6z" fill="currentColor"/>
    <path d="M28 24v-8M27 18h3" stroke-width="1.6"/>
    <path d="M36 30l6-3v3M8 34l8-2" fill="none"/>
    <rect x="47" y="31" width="7" height="5" fill="currentColor"/><path d="M54 33h6" stroke-width="2"/>
    <path d="M2 50c10 3 20 3 30 0s20-3 30 0" fill="none" stroke="#9fc4d8" stroke-width="1.4"/>
  </g>`;
  S.tp = `<g stroke="#1a1712" stroke-width="1.6" stroke-linejoin="round">
    <path d="M3 34h58l-6 13H9z" fill="currentColor"/>
    <rect x="10" y="26" width="10" height="8" fill="#a08a63"/><rect x="21" y="26" width="10" height="8" fill="#8a7550"/>
    <path d="M38 34V20h12v14z" fill="currentColor"/>
    <rect x="42" y="12" width="5" height="8" fill="#3b3428"/>
    <path d="M24 26V12M16 26l8-14" fill="none"/>
    <path d="M2 51c10 3 20 3 30 0s20-3 30 0" fill="none" stroke="#9fc4d8" stroke-width="1.4"/>
  </g>`;
  S.cv = `<g stroke="#1a1712" stroke-width="1.6" stroke-linejoin="round">
    <path d="M4 38h56l-6 9H10z" fill="currentColor"/>
    <path d="M2 32h60v6H2z" fill="#6b6455"/>
    <path d="M8 35h48" stroke="#e8e0c8" stroke-width="1" stroke-dasharray="4 3"/>
    <path d="M42 32V22h8v10z" fill="currentColor"/>
    <path d="M46 22v-6" stroke-width="2"/>
    <path d="M14 28l6-2 6 2-6 1z" fill="currentColor" stroke-width="1"/>
    <path d="M2 51c10 3 20 3 30 0s20-3 30 0" fill="none" stroke="#9fc4d8" stroke-width="1.4"/>
  </g>`;
  S.bb = `<g stroke="#1a1712" stroke-width="1.6" stroke-linejoin="round">
    <path d="M2 36h60l-7 11H9z" fill="currentColor"/>
    <path d="M18 36v-7h6v-8h10v-6h5v14h8v7z" fill="currentColor"/>
    <path d="M34 15v-6M32 11h5" stroke-width="1.6"/>
    <rect x="8" y="31" width="8" height="5" fill="currentColor"/><path d="M8 33h-6" stroke-width="2.2"/>
    <rect x="48" y="31" width="8" height="5" fill="currentColor"/><path d="M56 33h6" stroke-width="2.2"/>
    <path d="M2 51c10 3 20 3 30 0s20-3 30 0" fill="none" stroke="#9fc4d8" stroke-width="1.4"/>
  </g>`;
  S.fac = `<g stroke="#1a1712" stroke-width="1.6" stroke-linejoin="round">
    <path d="M6 56V30l12-8v8l12-8v8l12-8v34z" fill="currentColor"/>
    <rect x="44" y="10" width="7" height="46" fill="currentColor"/>
    <rect x="53" y="18" width="6" height="38" fill="currentColor"/>
    <path d="M44 10c-2-6 4-8 8-6s8-2 10 2" fill="none" stroke="#8a8a8a" stroke-width="2"/>
    <rect x="11" y="40" width="6" height="6" fill="#f2c867"/><rect x="23" y="40" width="6" height="6" fill="#f2c867"/><rect x="35" y="40" width="6" height="6" fill="#f2c867"/>
  </g>`;
  GW.UNIT_ART = S;

  // 국가 휘장 (모두 단순화한 오리지널 도안)
  GW.EMBLEM = {
    GER: `<circle cx="32" cy="32" r="30" fill="#6e6c5a" stroke="#2b2a22" stroke-width="3"/><path d="M26 10h12v16h16v12H38v16H26V38H10V26h16z" fill="#f4f1e6"/><path d="M29 13h6v16h16v6H35v16h-6V35H13v-6h16z" fill="#1c1c1c"/>`,
    SOV: `<circle cx="32" cy="32" r="30" fill="#7e2414" stroke="#3d0f06" stroke-width="3"/><path d="M32 9l6.2 15.6 16.8.9-13 10.7 4.3 16.3L32 43.4l-14.3 9.1 4.3-16.3-13-10.7 16.8-.9z" fill="#d8322a" stroke="#f2c867" stroke-width="2.5"/>`,
    JPN: `<circle cx="32" cy="32" r="30" fill="#f4efe0" stroke="#7a5a26" stroke-width="3"/><circle cx="32" cy="32" r="14" fill="#c8202f"/>`,
    UK: `<circle cx="32" cy="32" r="30" fill="#25407a" stroke="#122147" stroke-width="3"/><circle cx="32" cy="32" r="19" fill="#f4f1e6"/><circle cx="32" cy="32" r="10" fill="#c22a2a"/>`,
    USA: `<circle cx="32" cy="32" r="30" fill="#24386e" stroke="#101b3c" stroke-width="3"/><path d="M32 12l5 14.5h15.2l-12.3 9 4.7 14.5L32 41l-12.6 9 4.7-14.5-12.3-9H27z" fill="#f4f1e6"/>`,
    NEU: `<circle cx="32" cy="32" r="30" fill="#b9b19a" stroke="#6b6553" stroke-width="3"/><path d="M18 32h28" stroke="#6b6553" stroke-width="5"/>`,
  };

  GW.unitSvg = (t, color, size = 28) => `<svg class="u-ico" viewBox="0 0 64 64" width="${size}" height="${size}" style="color:${color}">${S[t]}</svg>`;
  GW.emblemSvg = (p, size = 28) => `<svg class="emb" viewBox="0 0 64 64" width="${size}" height="${size}">${GW.EMBLEM[p] || GW.EMBLEM.NEU}</svg>`;
})();
