// THE GREAT WAR:WW2 — 1942년 봄 시작 시나리오 (이 게임만의 배치)
(function () {
  const GW = window.GW = window.GW || {};

  // 영토: [주인, 생산력]
  GW.TERR = {
    // 독일 (점령지 포함)
    ger: ['GER', 10], aut: ['GER', 3], pol: ['GER', 2], hun: ['GER', 1], rom: ['GER', 2], yug: ['GER', 1], gre: ['GER', 1],
    ita: ['GER', 4], fra: ['GER', 3], bnl: ['GER', 2], nor: ['GER', 1], fin: ['GER', 1], lby: ['GER', 1], naf: ['GER', 1],
    ukr: ['GER', 3], blr: ['GER', 1], blt: ['GER', 1],
    // 소련
    len: ['SOV', 2], smo: ['SOV', 1], kur: ['SOV', 2], mos: ['SOV', 6], cau: ['SOV', 3], vol: ['SOV', 3], ark: ['SOV', 1], ura: ['SOV', 3], kaz: ['SOV', 1],
    tks: ['SOV', 1], nsb: ['SOV', 1], yak: ['SOV', 1], bai: ['SOV', 1], mng: ['SOV', 1], vla: ['SOV', 1], kam: ['SOV', 0],
    // 일본
    jpn: ['JPN', 8], kor: ['JPN', 2], man: ['JPN', 3], nch: ['JPN', 2], cch: ['JPN', 2], twn: ['JPN', 1], ich: ['JPN', 2],
    mal: ['JPN', 1], bor: ['JPN', 2], dei: ['JPN', 3], phl: ['JPN', 2], slb: ['JPN', 1], oki: ['JPN', 0], iwo: ['JPN', 0],
    mrn: ['JPN', 1], trk: ['JPN', 1], msh: ['JPN', 1], wak: ['JPN', 0],
    // 영국 연방
    gbr: ['UK', 8], isl: ['UK', 0], egy: ['UK', 2], sdn: ['UK', 1], waf: ['UK', 1], caf: ['UK', 1], eaf: ['UK', 1], rho: ['UK', 1],
    saf: ['UK', 2], mdg: ['UK', 0], lev: ['UK', 1], irn: ['UK', 2], pak: ['UK', 1], ind: ['UK', 3], bur: ['UK', 1], wau: ['UK', 1],
    eau: ['UK', 2], nzl: ['UK', 1], png: ['UK', 1], fij: ['UK', 0], cnw: ['UK', 1], cne: ['UK', 2], mlt: ['UK', 0],
    // 미국 (중국 국민정부 지원 지역 포함)
    use: ['USA', 10], usc: ['USA', 6], usw: ['USA', 8], ala: ['USA', 1], haw: ['USA', 1], mid: ['USA', 0], grl: ['USA', 0],
    mex: ['USA', 1], cam: ['USA', 1], bra: ['USA', 2], sch: ['USA', 1], szc: ['USA', 2], nwc: ['USA', 1], sin: ['USA', 1],
    // 중립
    ibe: ['NEU', 0], swe: ['NEU', 0], swi: ['NEU', 0], tur: ['NEU', 0], irl: ['NEU', 0], ara: ['NEU', 0], afg: ['NEU', 0],
    tib: ['NEU', 0], and: ['NEU', 0], lpl: ['NEU', 0], azo: ['NEU', 0],
  };
  GW.FACTORIES = ['ger', 'ita', 'mos', 'vol', 'ura', 'jpn', 'man', 'gbr', 'ind', 'eau', 'saf', 'use', 'usw'];

  // 승전 거점 (도시 이름, 영토)
  GW.CITIES = {
    use: '워싱턴', usw: '샌프란시스코', haw: '호놀룰루', gbr: '런던', ind: '캘커타', eau: '시드니', mos: '모스크바', len: '레닌그라드',
    vol: '스탈린그라드', ger: '베를린', ita: '로마', fra: '파리', jpn: '도쿄', cch: '상하이', phl: '마닐라',
  };
  GW.AXIS_WIN = 11; // 추축국: 라운드가 끝날 때 승전 거점 11곳 이상

  // 시작 부대 [영토, 주인, {병종: 수}]
  GW.START = [
    // 독일
    ['ger', 'GER', { inf: 5, art: 2, arm: 2, ftr: 2, bmb: 1 }],
    ['pol', 'GER', { inf: 3, arm: 1 }], ['blt', 'GER', { inf: 2, art: 1 }], ['blr', 'GER', { inf: 3, art: 1, arm: 1, ftr: 1 }],
    ['ukr', 'GER', { inf: 3, art: 1, arm: 2, ftr: 1 }], ['rom', 'GER', { inf: 2, arm: 1 }], ['hun', 'GER', { inf: 1 }],
    ['aut', 'GER', { inf: 2, arm: 1 }], ['yug', 'GER', { inf: 1 }], ['gre', 'GER', { inf: 1 }],
    ['ita', 'GER', { inf: 3, art: 1, arm: 1, ftr: 1 }], ['fra', 'GER', { inf: 3, art: 1, arm: 1, ftr: 1 }], ['bnl', 'GER', { inf: 1 }],
    ['nor', 'GER', { inf: 2, ftr: 1 }], ['fin', 'GER', { inf: 3 }], ['lby', 'GER', { inf: 2, art: 1, arm: 2 }], ['naf', 'GER', { inf: 1 }],
    ['s_bal', 'GER', { dd: 1, tp: 1 }], ['s_cme', 'GER', { bb: 1, dd: 1, tp: 1 }], ['s_nat', 'GER', { sub: 2 }], ['s_azo', 'GER', { sub: 1 }],
    // 소련
    ['len', 'SOV', { inf: 5, art: 1, ftr: 1 }], ['smo', 'SOV', { inf: 4, art: 1 }], ['kur', 'SOV', { inf: 4, arm: 1 }], ['mos', 'SOV', { inf: 8, art: 2, arm: 2, ftr: 2 }], ['vol', 'SOV', { inf: 4, art: 1, arm: 1 }],
    ['cau', 'SOV', { inf: 4, art: 1, arm: 1, ftr: 1 }], ['ark', 'SOV', { inf: 2 }], ['ura', 'SOV', { inf: 1 }], ['kaz', 'SOV', { inf: 1 }],
    ['tks', 'SOV', { inf: 1 }], ['nsb', 'SOV', { inf: 1 }], ['bai', 'SOV', { inf: 2 }], ['vla', 'SOV', { inf: 2 }], ['yak', 'SOV', { inf: 1 }],
    ['mng', 'SOV', { inf: 1 }],
    // 일본
    ['jpn', 'JPN', { inf: 4, art: 1, arm: 1, ftr: 2, bmb: 1 }], ['kor', 'JPN', { inf: 1 }], ['man', 'JPN', { inf: 4, art: 1, arm: 1, ftr: 1 }],
    ['nch', 'JPN', { inf: 3, art: 1 }], ['cch', 'JPN', { inf: 3, arm: 1, ftr: 1 }], ['ich', 'JPN', { inf: 2, ftr: 1 }], ['mal', 'JPN', { inf: 1 }],
    ['bor', 'JPN', { inf: 1 }], ['dei', 'JPN', { inf: 2 }], ['phl', 'JPN', { inf: 2 }], ['twn', 'JPN', { inf: 1 }], ['mrn', 'JPN', { inf: 1 }],
    ['trk', 'JPN', { inf: 1 }], ['msh', 'JPN', { inf: 1 }], ['wak', 'JPN', { inf: 1 }], ['slb', 'JPN', { inf: 1 }], ['oki', 'JPN', { inf: 1 }],
    ['iwo', 'JPN', { inf: 1 }],
    ['s_jps', 'JPN', { cv: 1, ftr: 2, bb: 1, dd: 1 }], ['s_crl', 'JPN', { cv: 1, ftr: 2, dd: 1, sub: 1 }], ['s_ecs', 'JPN', { tp: 2, dd: 1 }],
    ['s_scs', 'JPN', { bb: 1, tp: 1 }], ['s_mar', 'JPN', { sub: 1 }],
    // 영국 연방
    ['gbr', 'UK', { inf: 2, art: 1, arm: 1, ftr: 2, bmb: 1 }], ['egy', 'UK', { inf: 2, art: 1, arm: 1, ftr: 1 }], ['ind', 'UK', { inf: 6, art: 1, ftr: 1 }],
    ['bur', 'UK', { inf: 1 }], ['eau', 'UK', { inf: 2 }], ['wau', 'UK', { inf: 1 }], ['nzl', 'UK', { inf: 1 }], ['png', 'UK', { inf: 1 }],
    ['saf', 'UK', { inf: 1 }], ['eaf', 'UK', { inf: 1 }], ['lev', 'UK', { inf: 1 }], ['irn', 'UK', { inf: 1 }], ['pak', 'UK', { inf: 1 }],
    ['cne', 'UK', { inf: 1 }], ['waf', 'UK', { inf: 1 }], ['mlt', 'UK', { inf: 1 }],
    ['s_nse', 'UK', { bb: 1, dd: 1, tp: 1 }], ['s_wap', 'UK', { cv: 1, ftr: 1, dd: 1 }], ['s_eme', 'UK', { dd: 1, tp: 1 }],
    ['s_ind', 'UK', { bb: 1, dd: 1 }], ['s_lab', 'UK', { dd: 1 }], ['s_cor', 'UK', { dd: 1 }],
    // 미국
    ['use', 'USA', { inf: 3, art: 1, arm: 1, ftr: 1, bmb: 1 }], ['usc', 'USA', { inf: 2, arm: 1 }], ['usw', 'USA', { inf: 2, art: 1, ftr: 1 }],
    ['haw', 'USA', { inf: 2, ftr: 1 }], ['ala', 'USA', { inf: 1 }], ['mid', 'USA', { inf: 1 }],
    ['szc', 'USA', { inf: 4, art: 1, ftr: 1 }], ['sch', 'USA', { inf: 2 }], ['nwc', 'USA', { inf: 2 }], ['sin', 'USA', { inf: 1 }],
    ['s_haw', 'USA', { cv: 1, ftr: 2, dd: 1, sub: 1 }], ['s_usw', 'USA', { bb: 1, tp: 1 }], ['s_use', 'USA', { dd: 1, tp: 2 }],
  ];

  GW.SEASONS = ['봄', '여름', '가을', '겨울'];
  GW.dateLabel = round => `${1942 + Math.floor((round - 1) / 4)}년 ${GW.SEASONS[(round - 1) % 4]}`;
})();
