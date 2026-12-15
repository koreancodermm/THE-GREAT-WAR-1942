// THE GREAT WAR:WW2 — 지도 빌드 스크립트
// 입력: Natural Earth 1:110m Admin 0 Countries (퍼블릭 도메인)
//   https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson
// 하는 일: 나라 도형을 WW2 시기 게임 영토로 통폐합/분할하고, 해역을 만들고, 인접 관계를 계산해
//          js/map-data.js 와 tools/map-preview.svg 를 만든다.
// 실행: node tools/build-map.js <countries.geojson 경로>
// (빌드할 때만 polygon-clipping 패키지가 필요하다: npm i polygon-clipping)

const fs = require('fs');
const path = require('path');
const pc = require('polygon-clipping');

const SRC = process.argv[2];
if (!SRC) { console.error('사용법: node tools/build-map.js ne_110m_admin_0_countries.geojson'); process.exit(1); }
const OUT_DIR = path.join(__dirname, '..');

// ---------- 좌표계 ----------
// 경도 -170 ~ 190 (태평양 한가운데에서 자름), 위도 -58 ~ 80, 밀러 투영
const LON0 = -170, LON1 = 190, LAT_TOP = 80, LAT_BOT = -58;
const W = 2400;
const millerY = lat => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * Math.PI / 180));
const K = W / (2 * Math.PI);
const Y_TOP = millerY(LAT_TOP);
const H = Math.round((Y_TOP - millerY(LAT_BOT)) * K);
const proj = ([lon, lat]) => [(lon - LON0) / 360 * W, (Y_TOP - millerY(lat)) * K];

// ---------- 원본 읽기 ----------
const geo = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const countries = {};
for (const f of geo.features) {
  const code = f.properties.ADM0_A3;
  let polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  polys = polys.map(poly => {
    const maxLon = Math.max(...poly[0].map(p => p[0]));
    const shift = maxLon <= LON0 + 0.0001 ? 360 : 0; // 추코트카 끝, 피지 서쪽 조각 등
    return poly.map(ring => ring.map(([x, y]) => [x + shift, y]));
  });
  countries[code] = polys;
}
const WORLD = [[[LON0, LAT_BOT], [LON1, LAT_BOT], [LON1, LAT_TOP], [LON0, LAT_TOP], [LON0, LAT_BOT]]];
const rect = ([x0, y0, x1, y1]) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
const ringCentroid = ring => {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[i + 1];
    const c = x0 * y1 - x1 * y0; a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c;
  }
  if (Math.abs(a) < 1e-12) return ring[0];
  return [cx / (3 * a), cy / (3 * a)];
};
const ringArea = ring => {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return Math.abs(a / 2);
};
const mpArea = mp => mp.reduce((s, poly) => s + ringArea(poly[0]) - poly.slice(1).reduce((t, h) => t + ringArea(h), 0), 0);
const inRect = ([x, y], [x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

// ---------- 영토 정의 ----------
// owner: GER 독일 · SOV 소련 · JPN 일본 · UK 영국 · USA 미국 · NEU 중립
// parts: 'ABC' (나라 전체) | {c, r:[사각형...]} (사각형과 겹치는 부분만) | {c, pc:[사각형...]} (중심이 사각형 안인 섬/조각만)
const T = [];
const t = (id, name, parts) => T.push({ id, name, parts });
// 유럽
t('ger', '독일', ['DEU', 'DNK']);
t('aut', '오스트리아·체코', ['AUT', 'CZE', 'SVK']);
t('pol', '폴란드·동프로이센', ['POL', { c: 'RUS', r: [[10, 50, 23, 60]] }]);
t('hun', '헝가리', ['HUN']);
t('rom', '루마니아', ['ROU']);
t('yug', '유고·불가리아', ['SRB', 'MNE', 'BIH', 'HRV', 'SVN', 'MKD', 'KOS', 'BGR']);
t('gre', '그리스', ['GRC', 'ALB']);
t('ita', '이탈리아', ['ITA']);
t('fra', '프랑스', [{ c: 'FRA', r: [[-10, 40, 12, 52]] }]);
t('bnl', '베네룩스', ['NLD', 'BEL', 'LUX']);
t('nor', '노르웨이', [{ c: 'NOR', r: [[0, 55, 35, 72]] }]);
t('fin', '핀란드', ['FIN']);
t('gbr', '영국', ['GBR']);
t('isl', '아이슬란드', ['ISL']);
t('irl', '아일랜드', ['IRL']);
t('ibe', '이베리아', ['ESP', 'PRT']);
t('swe', '스웨덴', ['SWE']);
t('swi', '스위스', ['CHE']);
t('tur', '튀르키예', ['TUR', 'CYP', 'CYN']);
// 소련
t('blt', '발트 3국', ['EST', 'LVA', 'LTU']);
t('blr', '벨라루스', ['BLR']);
t('ukr', '우크라이나', ['UKR', 'MDA']);
t('len', '레닌그라드', [{ c: 'RUS', r: [[23, 58, 42, 82]] }]);
t('smo', '스몰렌스크', [{ c: 'RUS', r: [[23, 48, 33, 58]] }]);
t('kur', '쿠르스크', [{ c: 'RUS', r: [[33, 48, 42, 53]] }]);
t('mos', '모스크바', [{ c: 'RUS', r: [[33, 53, 42, 58]] }]);
t('cau', '카프카스', [{ c: 'RUS', r: [[23, 0, 55, 48]] }, 'GEO', 'ARM', 'AZE']);
t('vol', '스탈린그라드', [{ c: 'RUS', r: [[42, 48, 55, 58]] }]);
t('ark', '아르한겔스크', [{ c: 'RUS', r: [[42, 58, 62, 82]] }]);
t('ura', '우랄', [{ c: 'RUS', r: [[55, 0, 75, 58], [62, 58, 75, 82]] }]);
t('kaz', '카자흐', ['KAZ']);
t('tks', '투르키스탄', ['UZB', 'TKM', 'TJK', 'KGZ']);
t('nsb', '노보시비르스크', [{ c: 'RUS', r: [[75, 0, 100, 82]] }]);
t('yak', '야쿠티아', [{ c: 'RUS', r: [[100, 55, 140, 82]] }]);
t('bai', '바이칼', [{ c: 'RUS', r: [[100, 0, 125, 55]] }]);
t('mng', '몽골', ['MNG']);
t('vla', '연해주', [{ c: 'RUS', r: [[125, 0, 145, 55]] }]);
t('kam', '캄차카', [{ c: 'RUS', r: [[140, 55, 191, 82], [145, 0, 191, 55]] }]);
// 아프리카·중동
t('egy', '이집트', ['EGY']);
t('lby', '리비아', ['LBY']);
t('naf', '프랑스령 북아프리카', ['MAR', 'DZA', 'TUN', 'SAH']);
t('waf', '서아프리카', ['MRT', 'MLI', 'NER', 'SEN', 'GMB', 'GIN', 'GNB', 'SLE', 'LBR', 'CIV', 'BFA', 'GHA', 'TGO', 'BEN', 'NGA']);
t('sdn', '수단', ['SDN', 'SDS']);
t('caf', '적도 아프리카', ['TCD', 'CMR', 'CAF', 'GAB', 'COG', 'COD', 'GNQ']);
t('eaf', '동아프리카', ['ETH', 'ERI', 'DJI', 'SOM', 'SOL', 'KEN', 'UGA', 'TZA', 'RWA', 'BDI']);
t('rho', '로디지아·앙골라', ['AGO', 'ZMB', 'ZWE', 'MWI', 'MOZ']);
t('saf', '남아프리카', ['ZAF', 'NAM', 'BWA', 'LSO', 'SWZ']);
t('mdg', '마다가스카르', ['MDG']);
t('lev', '레반트·이라크', ['IRQ', 'SYR', 'JOR', 'ISR', 'PSX', 'LBN', 'KWT']);
t('irn', '페르시아', ['IRN']);
t('ara', '아라비아', ['SAU', 'YEM', 'OMN', 'ARE', 'QAT']);
t('afg', '아프가니스탄', ['AFG']);
// 아시아
t('pak', '서인도', ['PAK']);
t('ind', '인도', ['IND', 'NPL', 'BGD', 'BTN', 'LKA']);
t('bur', '버마', ['MMR']);
t('ich', '인도차이나·태국', ['VNM', 'LAO', 'KHM', 'THA']);
t('mal', '말레이', [{ c: 'MYS', pc: [[98, 0, 106, 8]] }]);
t('bor', '보르네오', [{ c: 'MYS', pc: [[108, 0, 120, 8]] }, 'BRN', { c: 'IDN', pc: [[108, -4.5, 118, 8]] }]);
t('dei', '자바·수마트라', [{ c: 'IDN', pc: [[94, -6, 106, 6], [105, -12, 128, -6], [118, -6, 128, 3]] }, 'TLS']);
t('png', '뉴기니', ['PNG', { c: 'IDN', pc: [[128, -11, 142, 1]] }]);
t('slb', '솔로몬 제도', ['SLB']);
t('phl', '필리핀', ['PHL']);
t('jpn', '일본', ['JPN']);
t('kor', '한반도', ['KOR', 'PRK']);
t('man', '만주', [{ c: 'CHN', r: [[118, 41, 136, 54]] }]);
t('nch', '화북', [{ c: 'CHN', r: [[110, 34, 118, 54], [118, 34, 136, 41]] }]);
t('cch', '화중(상하이)', [{ c: 'CHN', r: [[110, 27, 136, 34]] }]);
t('sch', '화남', [{ c: 'CHN', r: [[110, 0, 136, 27]] }]);
t('szc', '쓰촨·윈난(충칭)', [{ c: 'CHN', r: [[97, 0, 110, 34]] }]);
t('nwc', '중국 서북', [{ c: 'CHN', r: [[97, 34, 110, 54]] }]);
t('sin', '신장', [{ c: 'CHN', r: [[70, 36, 97, 54]] }]);
t('tib', '티베트', [{ c: 'CHN', r: [[70, 0, 97, 36]] }]);
t('twn', '대만', ['TWN']);
// 오세아니아
t('wau', '서호주', [{ c: 'AUS', r: [[110, -45, 133, -9]] }]);
t('eau', '동호주', [{ c: 'AUS', r: [[133, -45, 155, -9]] }]);
t('nzl', '뉴질랜드', ['NZL']);
t('fij', '피지·뉴칼레도니아', ['FJI', 'VUT', 'NCL']);
// 아메리카
t('usw', '미국 서부', [{ c: 'USA', r: [[-130, 24, -104, 50]] }]);
t('usc', '미국 중부', [{ c: 'USA', r: [[-104, 24, -90, 50]] }]);
t('use', '미국 동부', [{ c: 'USA', r: [[-90, 24, -60, 50]] }]);
t('ala', '알래스카', [{ c: 'USA', r: [[-170, 50, -129, 75]] }]);
t('haw', '하와이', [{ c: 'USA', r: [[-170, 15, -150, 25]] }]);
t('cnw', '서캐나다', [{ c: 'CAN', r: [[-142, 40, -95, 84]] }]);
t('cne', '동캐나다', [{ c: 'CAN', r: [[-95, 40, -50, 84]] }]);
t('grl', '그린란드', ['GRL']);
t('mex', '멕시코', ['MEX']);
t('cam', '중앙아메리카·카리브', ['GTM', 'BLZ', 'SLV', 'HND', 'NIC', 'CRI', 'PAN', 'CUB', 'HTI', 'DOM', 'JAM', 'PRI', 'BHS', 'TTO']);
t('bra', '브라질', ['BRA']);
t('and', '안데스·기아나', ['COL', 'VEN', 'GUY', 'SUR', 'ECU', 'PER', 'BOL', { c: 'FRA', pc: [[-56, 0, -50, 8]] }]);
t('lpl', '라플라타', ['ARG', 'CHL', 'URY', 'PRY', 'FLK']);

// 원래 지도에 안 나오는 작은 섬들 (점 영토, 원으로 그림)
const ISLANDS = [
  { id: 'mid', name: '미드웨이', lon: 182.6, lat: 28.2 },
  { id: 'wak', name: '웨이크', lon: 166.6, lat: 19.3 },
  { id: 'mrn', name: '괌·마리아나', lon: 145.2, lat: 14.5 },
  { id: 'trk', name: '캐롤라인(트루크)', lon: 151.8, lat: 7.4 },
  { id: 'msh', name: '마셜 제도', lon: 171.2, lat: 7.1 },
  { id: 'iwo', name: '이오지마', lon: 141.3, lat: 24.8 },
  { id: 'oki', name: '오키나와', lon: 127.8, lat: 26.3 },
  { id: 'mlt', name: '몰타', lon: 14.4, lat: 35.9 },
  { id: 'azo', name: '아조레스', lon: -27.5, lat: 38.6 },
];

// ---------- 해역 정의 (앞에 있을수록 우선) ----------
const S = [];
const s = (id, name, parts) => S.push({ id, name, parts });
const LAKES = [[46, 36, 55.5, 47.5]]; // 카스피해 (해역 아님)
s('s_bal', '발트해', [{ p: [[9.5, 53], [9.5, 57.6], [12.5, 59.5], [15, 62], [17, 66], [25, 67.5], [31, 66], [31, 53]] }]);
s('s_bla', '흑해', [[27, 40.5, 42, 47.5]]);
s('s_nse', '북해', [{ p: [[-5.5, 48.3], [-5.5, 50.2], [-2.5, 51], [-2, 53], [-3.5, 56.5], [-4, 58.6], [-4, 61], [12, 61], [12.5, 59.5], [9.5, 57.6], [9.5, 48.3]] }]);
s('s_wme', '서지중해', [[-6, 30, 12, 44.5]]);
s('s_cme', '중앙지중해', [[12, 30, 23, 46.5]]);
s('s_eme', '동지중해', [[23, 30, 37, 41]]);
s('s_red', '홍해', [[32, 12, 44, 30]]);
s('s_per', '페르시아만', [[47, 23, 57, 31]]);
s('s_nws', '노르웨이해', [[-15, 61, 15, 80]]);
s('s_brn', '바렌츠해', [[15, 64, 62, 80]]);
s('s_ice', '아이슬란드 해역', [[-45, 55, -15, 80]]);
s('s_wap', '서부 접근로', [[-25, 43, -5, 61]]);
s('s_azo', '아조레스 해역', [[-35, 25, -6, 43]]);
s('s_nat', '북대서양 중부', [[-60, 35, -25, 55]]);
s('s_lab', '래브라도해', [[-70, 45, -45, 66]]);
s('s_gom', '멕시코만', [{ p: [[-98, 18], [-90.5, 18], [-87, 21.5], [-84.5, 22.8], [-81, 24], [-81, 25.5], [-82, 31], [-98, 31]] }]);
s('s_car', '카리브해', [{ p: [[-90.5, 18], [-89, 15.5], [-86, 14], [-85, 11.5], [-84, 9.5], [-80.5, 8.2], [-77.5, 7.5], [-72, 7], [-58, 7], [-58, 25], [-79, 25.5], [-81, 25.5], [-81, 24], [-84.5, 22.8], [-87, 21.5]] }]);
s('s_use', '미국 동부 해역', [[-82, 25.5, -60, 45]]);
s('s_sar', '사르가소해', [[-60, 10, -25, 35]]);
s('s_gui', '기니만', [[-25, -5, 12, 25]]);
s('s_bra', '브라질 해역', [[-58, -25, -25, 10]]);
s('s_sat', '남대서양', [[-25, -45, 0, -5]]);
s('s_cap', '케이프 해역', [[0, -50, 35, -5]]);
s('s_arg', '아르헨티나 해역', [[-70, -60, -25, -25]]);
s('s_moz', '모잠비크 해협', [[30, -35, 55, -10]]);
s('s_ade', '아덴만·동아프리카 해역', [[40, -10, 60, 15]]);
s('s_ars', '아라비아해', [[55, 5, 78, 26]]);
s('s_scs', '남중국해', [{ p: [[101.3, 5], [98.8, 9.5], [99, 13], [99, 23], [121, 23], [121, 5]] }]);
s('s_ben', '벵골만', [[78, 5, 100, 23]]);
s('s_ind', '인도양 중부', [[55, -45, 95, 5]]);
s('s_wau', '서호주 해역', [[95, -45, 125, -10]]);
s('s_jav', '자바해·말라카', [[95, -9, 118, 7]]);
s('s_sjp', '동해', [{ p: [[127.5, 34.0], [127.8, 36], [128, 38.5], [127.5, 40.5], [129, 42.5], [131, 43.5], [135, 48], [138, 52], [142.5, 52], [142.5, 46], [142.3, 44], [141, 41], [140.5, 39], [138.8, 36.8], [136.8, 35.8], [133.5, 35], [131.5, 34], [130.5, 33.3], [130.2, 32.8], [128.5, 33.8]] }]);
s('s_ecs', '동중국해', [[119, 23, 131, 34]]);
s('s_yel', '황해', [[117, 34, 127, 41]]);
s('s_okh', '오호츠크해', [[135, 45, 165, 62]]);
s('s_ber', '베링해', [[162, 51, 190, 66], [-170, 51, -157, 66]]);
s('s_jps', '일본 남방 해역', [[129, 24, 150, 45]]);
s('s_phs', '필리핀해', [[121, 5, 130, 24]]);
s('s_cel', '셀레베스·반다해', [[118, -11, 141, 5]]);
s('s_nau', '아라푸라해', [[118, -20, 141, -11]]);
s('s_cor', '산호해', [[141, -30, 165, -5]]);
s('s_tas', '태즈먼해', [[141, -48, 180, -30]]);
s('s_spc', '남태평양', [[165, -30, 190, -5]]);
s('s_mar', '마리아나 해역', [[130, 10, 170, 24]]);
s('s_crl', '캐롤라인 해역', [[130, -5, 165, 10]]);
s('s_msh', '마셜 해역', [[165, -5, 190, 20]]);
s('s_mid', '북태평양 중부', [[150, 20, 190, 51]]);
s('s_aks', '알래스카만', [[-170, 45, -125, 61]]);
s('s_haw', '하와이 해역', [[-170, 5, -140, 45]]);
s('s_usw', '미국 서부 해역', [[-140, 15, -105, 50]]);
s('s_pan', '동태평양(파나마)', [[-120, -20, -75, 20]]);
s('s_pol', '폴리네시아 해역', [[-170, -40, -120, 5]]);
s('s_chi', '남동태평양', [[-100, -60, -70, -20]]);

// 수동 인접 보정
const ADD_ADJ = [];
const STRAITS = [ // 땅끼리 바다를 건너 바로 이동 가능 (해협)
  ['ita', 'mlt'], ['mal', 'dei'],
];
const CANALS = [ // 이 영토를 가진 편만 지나갈 수 있는 운하
  { a: 's_eme', b: 's_red', via: 'egy', name: '수에즈 운하' },
  { a: 's_car', b: 's_pan', via: 'cam', name: '파나마 운하' },
];
const REMOVE_ADJ = [['s_car', 's_pan']];

// ---------- 영토 도형 만들기 ----------
function partGeom(part) {
  if (typeof part === 'string') {
    if (!countries[part]) throw new Error('없는 나라 코드 ' + part);
    return countries[part];
  }
  const src = countries[part.c];
  if (!src) throw new Error('없는 나라 코드 ' + part.c);
  if (part.r) return pc.intersection(src, pc.union(...part.r.map(rect)));
  if (part.pc) return src.filter(poly => part.pc.some(r => inRect(ringCentroid(poly[0]), r)));
  throw new Error('잘못된 part');
}
const used = {}; // 나라별 사용 면적 검사
const regions = [];
for (const ter of T) {
  const geoms = ter.parts.map(partGeom).filter(g => g.length);
  let g = pc.union(...geoms);
  g = pc.intersection(g, WORLD);
  for (const part of ter.parts) {
    const c = typeof part === 'string' ? part : part.c;
    (used[c] = used[c] || []).push(partGeom(part));
  }
  if (!g.length) throw new Error('빈 영토 ' + ter.id);
  regions.push({ id: ter.id, name: ter.name, kind: 'L', geom: g });
}
// 빠진 조각 검사
const DROP = new Set(['ATA', 'ATF']);
for (const code of Object.keys(countries)) {
  if (DROP.has(code)) continue;
  const total = pc.intersection(countries[code], WORLD);
  const covered = used[code] ? pc.union(...used[code].filter(g => g.length)) : [];
  const left = covered.length ? pc.difference(total, covered) : total;
  const a = mpArea(left);
  if (a > 0.3) console.warn('⚠ 빠진 조각', code, a.toFixed(2), left.map(p => ringCentroid(p[0]).map(v => v.toFixed(1)).join(',')).join(' | '));
}
// 겹침 검사
for (let i = 0; i < regions.length; i++) for (let j = i + 1; j < regions.length; j++) {
  const ov = pc.intersection(regions[i].geom, regions[j].geom);
  const a = mpArea(ov);
  if (a > 0.01) console.warn('⚠ 겹침', regions[i].id, regions[j].id, a.toFixed(3));
}

// ---------- 해역 ----------
const landUnion = pc.union(...regions.map(r => r.geom));
let claimed = pc.union(...LAKES.map(rect));
for (const zone of S) {
  const shapes = zone.parts.map(p => Array.isArray(p) ? rect(p) : [[...p.p, p.p[0]]]);
  let g = pc.union(...shapes);
  g = pc.intersection(g, WORLD);
  g = pc.difference(g, claimed);
  claimed = pc.union(claimed, g);
  g = pc.difference(g, landUnion);
  // 아주 작은 조각(만, 호수 틈) 제거
  g = g.filter(poly => ringArea(poly[0]) > 0.05);
  if (!g.length) throw new Error('빈 해역 ' + zone.id);
  regions.push({ id: zone.id, name: zone.name, kind: 'S', geom: g });
}

// ---------- 인접 계산 (경계선 공유 길이) ----------
const segs = []; // [regionIndex, x0,y0,x1,y1]
regions.forEach((r, ri) => {
  for (const poly of r.geom) for (const ring of poly) for (let i = 0; i < ring.length - 1; i++) {
    segs.push([ri, ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]]);
  }
});
const CELL = 1;
const grid = new Map();
const key = (cx, cy) => cx + ',' + cy;
segs.forEach((sg, si) => {
  const [, x0, y0, x1, y1] = sg;
  for (let cx = Math.floor(Math.min(x0, x1) / CELL); cx <= Math.floor(Math.max(x0, x1) / CELL); cx++)
    for (let cy = Math.floor(Math.min(y0, y1) / CELL); cy <= Math.floor(Math.max(y0, y1) / CELL); cy++) {
      const k = key(cx, cy); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(si);
    }
});
const distPtSeg = (px, py, x0, y0, x1, y1) => {
  const dx = x1 - x0, dy = y1 - y0; const L = dx * dx + dy * dy;
  let tt = L ? ((px - x0) * dx + (py - y0) * dy) / L : 0; tt = Math.max(0, Math.min(1, tt));
  return Math.hypot(px - (x0 + tt * dx), py - (y0 + tt * dy));
};
const shared = new Map(); // 'a|b' -> length
const EPS = 0.002;
function testPoint(ri, px, py) {
  const hits = new Set();
  for (const wrap of [0, 360, -360]) {
    const x = px + wrap;
    const k = key(Math.floor(x / CELL), Math.floor(py / CELL));
    const list = grid.get(k); if (!list) continue;
    for (const si of list) {
      const sg = segs[si]; if (sg[0] === ri) continue;
      if (distPtSeg(x, py, sg[1], sg[2], sg[3], sg[4]) < EPS) hits.add(sg[0]);
    }
  }
  return hits;
}
segs.forEach(([ri, x0, y0, x1, y1]) => {
  const len = Math.hypot(x1 - x0, y1 - y0); if (len < 1e-6) return;
  const a = testPoint(ri, (x0 + x1) / 2, (y0 + y1) / 2);
  const b = testPoint(ri, x0 + (x1 - x0) * 0.25, y0 + (y1 - y0) * 0.25);
  for (const rj of a) if (b.has(rj)) {
    const k = ri < rj ? ri + '|' + rj : rj + '|' + ri;
    shared.set(k, (shared.get(k) || 0) + len / 2);
  }
});
const adj = new Map(regions.map(r => [r.id, new Set()]));
const link = (a, b) => { if (!adj.has(a) || !adj.has(b)) throw new Error('인접 오류 ' + a + ' ' + b); adj.get(a).add(b); adj.get(b).add(a); };
for (const [k, len] of shared) {
  const [i, j] = k.split('|').map(Number);
  if (len > 0.25) link(regions[i].id, regions[j].id);
}

// 섬(점 영토): 포함된 해역과 연결
function pointInGeom([x, y], geom) {
  let inside = false;
  for (const poly of geom) for (const ring of poly) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
for (const isl of ISLANDS) {
  const zone = regions.find(r => r.kind === 'S' && pointInGeom([isl.lon, isl.lat], r.geom));
  if (!zone) throw new Error('섬이 해역 밖 ' + isl.id);
  const R = 0.9;
  const circle = [];
  for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI * 2; circle.push([isl.lon + Math.cos(a) * R, isl.lat + Math.sin(a) * R * 0.85]); }
  regions.push({ id: isl.id, name: isl.name, kind: 'L', island: true, geom: [[circle]], center: [isl.lon, isl.lat] });
  adj.set(isl.id, new Set());
  link(isl.id, zone.id);
}
for (const [a, b] of ADD_ADJ) link(a, b);
for (const [a, b] of REMOVE_ADJ) { adj.get(a).delete(b); adj.get(b).delete(a); }

// ---------- 라벨 위치 (도형 안쪽에서 경계와 가장 먼 점) ----------
function labelPoint(geom) {
  // 가장 큰 다각형 기준
  let best = geom[0], ba = 0;
  for (const poly of geom) { const a = ringArea(poly[0]); if (a > ba) { ba = a; best = poly; } }
  const ring = best[0];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of ring) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  let bp = ringCentroid(ring), bd = -1;
  const N = 40;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const p = [x0 + (x1 - x0) * i / N, y0 + (y1 - y0) * j / N];
    if (!pointInGeom(p, [best])) continue;
    let d = Infinity;
    for (const r of best) for (let k = 0; k < r.length - 1; k++) d = Math.min(d, distPtSeg(p[0], p[1], r[k][0], r[k][1], r[k + 1][0], r[k + 1][1]));
    // 위도 차이는 밀러 투영에서 늘어나므로 대충 보정, 중심 가까운 쪽 선호
    if (d > bd) { bd = d; bp = p; }
  }
  return bp;
}
const LABEL_FIX = { // 손으로 고친 라벨 위치 (경도, 위도)
  nor: [10, 61.5], s_bal: [19, 57.5], s_nse: [3, 56], gbr: [-1.8, 52.8], ita: [12.5, 43], s_sjp: [134.5, 40.5],
  jpn: [138.5, 36.4], cam: [-87, 14.5], s_car: [-72, 15], s_ber: [178, 58], usw: [-117, 40], dei: [104, -2.2],
  fij: [178, -17.8], kam: [160, 64], s_mid: [172, 36], tur: [34, 39], s_eme: [28, 34], grl: [-41, 72],
};

// ---------- 출력 ----------
const r1 = v => Math.round(v * 10) / 10;
function toPath(geom) {
  let d = '';
  for (const poly of geom) for (const ring of poly) {
    let prev = null;
    ring.forEach((pt, i) => {
      const [x, y] = proj(pt).map(r1);
      if (i === ring.length - 1) return;
      if (prev && prev[0] === x && prev[1] === y) return;
      d += (i === 0 ? 'M' : 'L') + x + ' ' + y;
      prev = [x, y];
    });
    d += 'Z';
  }
  return d;
}
const out = regions.map(r => {
  const lp = LABEL_FIX[r.id] || r.center || labelPoint(r.geom);
  const [lx, ly] = proj(lp).map(r1);
  const o = { id: r.id, n: r.name, k: r.kind, d: toPath(r.geom), lx, ly, adj: [...adj.get(r.id)].sort() };
  if (r.island) o.isl = 1;
  return o;
});
const data = { W, H, LON0, credit: 'Natural Earth 1:110m (public domain)', regions: out, straits: STRAITS, canals: CANALS };
fs.writeFileSync(path.join(OUT_DIR, 'js', 'map-data.js'),
  '// 자동 생성 파일 (tools/build-map.js). 손으로 고치지 마세요.\n// 지도 원본: Natural Earth 1:110m Admin 0 Countries — 퍼블릭 도메인\nwindow.GW_MAP = ' + JSON.stringify(data) + ';\n');

// 미리보기 SVG (Inkscape 등에서 열어 확인용)
const hue = id => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="sans-serif">\n<rect width="${W}" height="${H}" fill="#1d3550"/>\n`;
for (const r of out) {
  const fill = r.k === 'S' ? `hsl(${hue(r.id)},40%,35%)` : `hsl(${hue(r.id)},45%,62%)`;
  svg += `<path id="${r.id}" d="${r.d}" fill="${fill}" stroke="${r.k === 'S' ? '#9cc' : '#222'}" stroke-width="${r.k === 'S' ? 0.6 : 0.8}" fill-rule="evenodd"><title>${r.n}</title></path>\n`;
}
for (const r of out) svg += `<text x="${r.lx}" y="${r.ly}" font-size="${r.k === 'S' ? 7 : 8}" text-anchor="middle" fill="${r.k === 'S' ? '#cff' : '#000'}">${r.n}</text>\n`;
svg += '</svg>\n';
fs.writeFileSync(path.join(__dirname, 'map-preview.svg'), svg);

// 요약
const lands = out.filter(r => r.k === 'L'), seas = out.filter(r => r.k === 'S');
console.log(`영토 ${lands.length}개, 해역 ${seas.length}개, ${W}x${H}, 데이터 ${(fs.statSync(path.join(OUT_DIR, 'js', 'map-data.js')).size / 1024).toFixed(0)}KB`);
for (const r of out) if (!r.adj.length) console.warn('⚠ 이웃 없음', r.id);
if (process.env.ADJ) for (const r of out) console.log(r.id, r.n, '→', r.adj.join(' '));
