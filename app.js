/* ==========================================================================
   Marathon Pace & Ability Lab — app.js
   All calculation happens in the browser. Nothing is uploaded.
   Core math:
   - Pace = time / distance
   - VDOT: Daniels & Gilbert (1979) oxygen-cost model (oxygen cost + %max)
   - Race prediction: Riegel, T2 = T1 * (D2/D1)^1.06
   - Training zones: Daniels standard %vVDOT of VO2max / velocity mapping
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- helpers */

  var $ = function (id) { return document.getElementById(id); };

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function secToClock(total, showHours) {
    if (!isFinite(total) || total < 0) return '—';
    total = Math.round(total);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (h > 0 || showHours) return h + ':' + pad2(m) + ':' + pad2(s);
    return m + ':' + pad2(s);
  }

  function clockToSec(str) {
    if (!str) return NaN;
    var parts = String(str).trim().split(':');
    if (parts.length > 3 || parts.length === 0) return NaN;
    var sec = 0;
    for (var i = 0; i < parts.length; i++) {
      var v = Number(parts[i]);
      if (isNaN(v) || v < 0) return NaN;
      sec = sec * 60 + v;
    }
    return sec;
  }

  function fmtPace(secPerUnit) {
    if (!isFinite(secPerUnit) || secPerUnit <= 0) return '—';
    return secToClock(secPerUnit, false) + ' /' + (state.unit === 'mi' ? 'mi' : 'km');
  }

  function fmtPaceFixed(secPerUnit, unit) {
    if (!isFinite(secPerUnit) || secPerUnit <= 0) return '—';
    return secToClock(secPerUnit, false) + ' /' + unit;
  }

  /* ----------------------------------------------------------- URL & GA4 */

  // Reads a query parameter from the normal search string, or from a query
  // tucked after the hash (e.g. ?lang=ko#pace&utm_source=blog).
  function searchParam(name) {
    var val = '';
    try { val = new URLSearchParams(window.location.search).get(name) || ''; } catch (e) { val = ''; }
    if (val) return val;
    var h = window.location.hash || '';
    var q = '';
    var i = h.indexOf('?');
    if (i >= 0) { q = h.slice(i + 1); }
    else {
      var j = h.indexOf('&');
      if (j >= 0) q = h.slice(j + 1);
    }
    if (!q) return '';
    try { return new URLSearchParams(q).get(name) || ''; } catch (e2) { return ''; }
  }

  // GA4 event helper — analytics must never break a calculation.
  function track(name, params) {
    try {
      if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
    } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------ Daniels/Gilbert VDOT  */

  // v in m/min. Returns aerobic power (VO2) demanded by velocity v.
  function vo2At(v) { return -4.60 + 0.182258 * v + 0.000104 * v * v; }

  // Fraction of VO2max usable for duration t (minutes).
  function pctMax(t) {
    if (t < 1) return 1.0;
    return 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-2.05817 * t);
  }

  // VDOT from a race of distance (km) in total seconds.
  function vdotFrom(km, sec) {
    var t = sec / 60;                    // minutes
    var v = (km * 1000) / t;             // m/min
    var demand = vo2At(v);
    var pct = pctMax(t);
    if (pct <= 0) return NaN;
    return demand / pct;
  }

  // Time (seconds) for distance km at a given VDOT: solve vo2At(v)/pctMax(t)=vdot.
  function timeForVdot(km, vdot) {
    var lo = 30, hi = 60 * 60 * 8;       // seconds, generous bounds
    function err(sec) {
      var t = sec / 60;
      var v = (km * 1000) / t;
      return vo2At(v) / pctMax(t) - vdot;
    }
    if (err(lo) > 0 || err(hi) < 0) return NaN;
    for (var i = 0; i < 80; i++) {
      var mid = (lo + hi) / 2;
      if (err(mid) > 0) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /* --------------------------------------------------------- Ability grade */

  // Grade bands on marathon-equivalent VDOT.
  // Marathon anchors (computed from the model): 5:00≈29 · 4:00≈38 · 3:30≈45
  // 3:15≈48.5 · 3:00≈53.5 · 2:40≈61 · 2:35≈65
  function gradeFor(vdot) {
    if (!isFinite(vdot)) return null;
    if (vdot >= 64) return { en: 'Elite', ko: '엘리트', pct: 99.5, note_en: 'National-class range. You are racing the clock, not the field.', note_ko: '국가대표급 구간입니다. 이제 상대가 아니라 시계와 경쟁합니다.' };
    if (vdot >= 53) return { en: 'Sub-3', ko: '서브-3', pct: 98, note_en: 'Sub-3 marathon shape. Roughly the top 2–3% of marathon finishers.', note_ko: '풀코스 3시간 미만 체력. 풀코스 완주자의 상위 2~3% 수준입니다.' };
    if (vdot >= 47) return { en: 'Advanced', ko: '상급', pct: 92, note_en: 'Advanced club-runner level. Podium hunting in most local races.', note_ko: '동호회 상급 러너 구간입니다. 지역 대회에서는 입상권입니다.' };
    if (vdot >= 41) return { en: 'Intermediate', ko: '중급', pct: 75, note_en: 'Solidly trained recreational runner. Most consistent club runners land here.', note_ko: '꾸준히 훈련한 러너의 중급 구간입니다. 대부분의 동호인이 여기 있습니다.' };
    if (vdot >= 35) return { en: 'Recreational', ko: '초·중급', pct: 50, note_en: 'A trained recreational runner with room to grow fast.', note_ko: '훈련된 취미 러너 구간으로, 성장 여지가 큽니다.' };
    if (vdot >= 28) return { en: 'Beginner', ko: '입문', pct: 25, note_en: 'Race-finisher fitness. The steepest gains come from the next year of training.', note_ko: '완주 체력 구간입니다. 앞으로 1년의 훈련에서 가장 큰 향상을 기대할 수 있습니다.' };
    return { en: 'Starting out', ko: '시작 단계', pct: 10, note_en: 'Finisher fitness under construction — build the base first.', note_ko: '완주 체력을 만드는 중입니다. 기초 체력부터 차곡차곡 쌓으세요.' };
  }

  /* ------------------------------------------------------- Training zones */

  // Daniels-style zones expressed from VDOT using %VO2max velocities:
  // E ~ 62-72%, M ~ 80-90%, T ~ 88-92%(+), I ~ 95-100%, R ~ 105-120% of vVDOT.
  // We derive vVDOT (velocity at VO2max) by solving vo2At(v) = vdot.
  function vAtVo2(vdot) {
    var lo = 50, hi = 500;
    for (var i = 0; i < 80; i++) {
      var mid = (lo + hi) / 2;
      if (vo2At(mid) < vdot) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2; // m/min
  }

  function zoneRow(vdot, unit) {
    var v = vAtVo2(vdot);                      // m/min at VO2max
    var kmPerMin = v / 1000;                   // km/min
    var secPerKm = 60 / kmPerMin;
    var secPerMi = secPerKm * 1.609344;
    function r(p) { return [secPerKm / p, secPerKm / (p * 0.94)]; } // range pair
    var e = r(0.66), m = r(0.85), t = [secPerKm / 0.88, secPerKm / 0.92], i = [secPerKm / 0.97, secPerKm / 1.0], rep = [secPerKm / 1.08, secPerKm / 1.2];
    function fmt(pair, u) {
      var s = pair[0], w = pair[1];
      if (u === 'mi') { s *= 1.609344; w *= 1.609344; }
      return fmtPaceFixed(s, u) + ' – ' + fmtPaceFixed(w, u);
    }
    return [
      { cls: 'zone-e', en: 'E — Easy', ko: 'E — 이지', purpose_en: 'Aerobic base & recovery', purpose_ko: '유산소 기반·회복', pace_en: fmt(e, 'km'), pace_en_mi: fmt(e, 'mi'), pace_ko: fmt(e, 'km'), pace_ko_mi: fmt(e, 'mi') },
      { cls: 'zone-m', en: 'M — Marathon', ko: 'M — 마라톤', purpose_en: 'Marathon-pace practice', purpose_ko: '마라톤 페이스 적응', pace_en: fmt(m, 'km'), pace_en_mi: fmt(m, 'mi'), pace_ko: fmt(m, 'km'), pace_ko_mi: fmt(m, 'mi') },
      { cls: 'zone-t', en: 'T — Threshold', ko: 'T — 스레숄드', purpose_en: 'Lactate threshold (tempo)', purpose_ko: '젖산 역치(템포)', pace_en: fmt(t, 'km'), pace_en_mi: fmt(t, 'mi'), pace_ko: fmt(t, 'km'), pace_ko_mi: fmt(t, 'mi') },
      { cls: 'zone-i', en: 'I — Interval', ko: 'I — 인터벌', purpose_en: 'VO2max, 3–5 min efforts', purpose_ko: '최대산소섭취량, 3~5분 강도', pace_en: fmt(i, 'km'), pace_en_mi: fmt(i, 'mi'), pace_ko: fmt(i, 'km'), pace_ko_mi: fmt(i, 'mi') },
      { cls: 'zone-r', en: 'R — Repetition', ko: 'R — 레피티션', purpose_en: 'Speed & economy, short reps', purpose_ko: '스피드·러닝 이코노미', pace_en: fmt(rep, 'km'), pace_en_mi: fmt(rep, 'mi'), pace_ko: fmt(rep, 'km'), pace_ko_mi: fmt(rep, 'mi') }
    ];
  }

  /* -------------------------------------------------------------- State  */

  var state = {
    lang: 'en',
    unit: 'km',
    lastKm: 42.195,
    lastSec: 12600,
    vdot: NaN
  };

  /* -------------------------------------------------------------- i18n   */

  var I18N = {
    en: {
      brand: 'Marathon Pace & Ability Lab',
      brandTag: 'by Everyday Smart Living',
      heroEyebrow: 'Free · No sign-up · Runs entirely in your browser',
      heroTitle: 'Know your pace. <em>Know your level.</em>',
      heroLede: 'Turn a distance and a finish time into pace, estimated VDOT, a runner ability grade, race predictions, Daniels training zones, and a race-day split table — instantly. Your inputs never leave this page.',
      navPace: 'Pace & Ability', navPredict: 'Race Predictor', navZones: 'Training Zones', navSplits: 'Race Splits', navTarget: 'Target Time',
      paceTitle: 'Distance & Time → Pace & Ability',
      paceSub: 'Enter any distance and finish time. Get pace per km and per mile, average speed, an estimated VDOT (Daniels & Gilbert), and the ability grade that level puts you in.',
      fDistance: 'Distance', fTime: 'Finish time (HH:MM:SS)', fUnit: 'Units',
      rPaceKm: 'Pace per kilometer', rPaceMi: 'Pace per mile', rSpeed: 'Speed', rVdot: 'Estimated VDOT',
      predTitle: 'Race Predictor',
      predSub: "From one known result, Riegel's formula (exponent 1.06) and the VDOT tables estimate what the same fitness is worth at other distances — with the pace each demands.",
      predSource: 'Uses the distance and time from the Pace & Ability calculator above.',
      thDist: 'Distance', thTime: 'Predicted time', thPaceKm: 'Pace / km', thPaceMi: 'Pace / mi',
      predFoot: 'Predictions assume comparable training for the new distance and similar conditions. Marathons predicted from short races tend to be optimistic.',
      zoneTitle: 'Training Pace Zones',
      zoneSub: 'The five Daniels training zones derived from your estimated VDOT — each with its purpose, so easy days stay easy and hard days earn their keep.',
      zoneFoot: 'E easy · M marathon-pace · T threshold · I interval · R repetition. Most runners feel best around 80% easy, 20% hard.',
      thZone: 'Zone', thPurpose: 'Purpose',
      splitTitle: 'Race Split Calculator',
      splitSub: 'A checkpoint table for your race: cumulative time at every 5 km mark, half-way, and the finish — even splits, or a gentle negative split that banks seconds late.',
      fRaceDist: 'Race distance', fStrategy: 'Strategy', fFinish: 'Finish time',
      halfOpt: 'Half Marathon — 21.0975 km', fullOpt: 'Marathon — 42.195 km', tenOpt: '10K',
      evenOpt: 'Even split', negOpt: 'Negative split (−2% second half)',
      copyBtn: 'Copy table',
      thMark: 'Mark', thCum: 'Cumulative time', thSeg: 'Segment pace / km',
      targetTitle: 'Target Time → Required Pace',
      targetSub: 'Pick a goal or type your own. See the pace every kilometre (and every mile) has to carry to get you there.',
      fDistance2: 'Distance (km or mi)', fTargetTime: 'Target time (HH:MM:SS)', fUnit2: 'Units',
      rReqPace: 'Required pace', rReqSpeed: 'Required speed', r400m: 'Every 400 m lap',
      gearTitle: 'Recommended Marathon & Running Gear',
      gearSub: 'What you train in matters. A few running staples our calculators keep sending people back to — all shipped worldwide from AliExpress.',
      gearWatch: 'Built-in GPS and a waterproof sport body — track pace and heart rate on every interval session.',
      gearVest: 'A light, water-resistant vest that carries flasks and a phone without bouncing on long runs.',
      gearBelt: 'Phone, gels and a bottle at the waist — the pack for race-day logistics and long-run fueling.',
      gearSocks: 'Mid-cushion running socks that keep blisters out of the race-day conversation.',
      gearGun: 'A compact fascia gun for the day-after quads — recovery is part of the plan, not a reward.',
      gearCta: 'View on AliExpress ↗',
      disclosure: 'Disclosure: As an AliExpress Affiliate, we earn from qualifying purchases at no extra cost to you.',
      footerText1: 'Running calculators from the',
      footerShop: 'Digital downloads & templates',
      footerShopNote: 'Printable planners, 4K wallpapers and video loops made by the same studio.',
      browseStore: 'Browse the whole store',
      footerAlso: 'Also from Everyday Smart Living',
      footerNote: 'Estimates are for planning only — individual ability, weather and course profile all vary. Your inputs stay in your browser and are never uploaded or saved. The download links above are a small shop from the same studio; they open Gumroad and nothing about your input is shared with it.',
      footerTagline: 'Know your pace. Know your level.',
      // dynamic
      gradePrefix: 'Runner grade: ',
      percentile: 'Roughly the top {p}% of race finishers reach this level.',
      copyOk: 'Table copied!',
      exampleBtn: 'Try 7:00/mi example',
      exampleHint: 'Fills in 1 mile and 7:00 — shows pace per km and estimated VDOT instantly.',
      kitEyebrow: 'Race-day next step',
      kitTitle: 'Printable Race Pace Band & 4-Week Training Log',
      kitDesc: 'Turn the split table above into a wrist-sized pace band you can print and wear on race day — plus a 4-week training log to record every run on the way to the start line.',
      kitCta: 'See the printable pace band & training log ↗',
      kitNote: 'Opens the printable pace band kit on Gumroad in a new tab.'
    },
    ko: {
      brand: '마라톤 페이스 & 능력치 랩',
      brandTag: 'Everyday Smart Living 제공',
      heroEyebrow: '무료 · 가입 없이 · 브라우저에서만 작동',
      heroTitle: '내 페이스를 알자. <em>내 수준도 알자.</em>',
      heroLede: '거리와 완주 시간을 입력하면 페이스, 추정 VDOT, 러너 능력 등급, 대회 기록 예측, Daniels 훈련 구간, 레이스 스플릿 표가 바로 나옵니다. 입력값은 이 페이지를 떠나지 않습니다.',
      navPace: '페이스 & 능력치', navPredict: '기록 예측', navZones: '훈련 구간', navSplits: '레이스 스플릿', navTarget: '목표 기록',
      paceTitle: '거리 & 시간 → 페이스 & 능력치',
      paceSub: '거리와 완주 시간을 입력하세요. km·마일당 페이스, 평균 속도, 추정 VDOT(Daniels & Gilbert), 그 수준의 러너 능력 등급까지 한 번에 계산합니다.',
      fDistance: '거리', fTime: '완주 시간 (HH:MM:SS)', fUnit: '단위',
      rPaceKm: 'km당 페이스', rPaceMi: '마일당 페이스', rSpeed: '평균 속도', rVdot: '추정 VDOT',
      predTitle: '대회 기록 예측',
      predSub: '알고 있는 한 개의 기록에서 Riegel 공식(지수 1.06)과 VDOT 표가 같은 체력이 다른 거리에서 어느 정도인지, 각 거리의 요구 페이스까지 계산해 줍니다.',
      predSource: '위 페이스 & 능력치 계산기의 거리와 시간을 사용합니다.',
      thDist: '거리', thTime: '예상 기록', thPaceKm: '페이스 / km', thPaceMi: '페이스 / mi',
      predFoot: '예측은 새 거리에 맞는 훈련과 비슷한 컨디션을 가정합니다. 짧은 거리에서 예측한 풀코스 기록은 낙관적으로 나오는 경향이 있습니다.',
      zoneTitle: '훈련 페이스 구간',
      zoneSub: '추정 VDOT에서 도출한 Daniels 5대 훈련 구간입니다. 이지 데이는 쉽게, 하드 데이는 제대로 하도록 각 구간의 목적도 함께 보여 줍니다.',
      zoneFoot: 'E 이지 · M 마라톤 페이스 · T 스레숄드 · I 인터벌 · R 레피티션. 대부분의 러너는 이지 80% · 하드 20%가 가장 좋습니다.',
      thZone: '구간', thPurpose: '목적',
      splitTitle: '레이스 스플릿 계산기',
      splitSub: '대회용 체크포인트 표입니다. 5km마다, 중간 지점, 그리고 결승선의 누적 시간 — 균등 스플릿 또는 후반 2% 가속 네거티브 스플릿으로 만들어 드립니다.',
      fRaceDist: '대회 거리', fStrategy: '전략', fFinish: '완주 시간',
      halfOpt: '하프 마라톤 — 21.0975 km', fullOpt: '풀 마라톤 — 42.195 km', tenOpt: '10K',
      evenOpt: '균등 스플릿', negOpt: '네거티브 스플릿 (후반 −2%)',
      copyBtn: '표 복사',
      thMark: '지점', thCum: '누적 시간', thSeg: '구간 페이스 / km',
      targetTitle: '목표 기록 → 필요 페이스',
      targetSub: '목표를 고르거나 직접 입력하세요. 그 기록까지 매 km(그리고 매 마일)가 가져야 할 페이스가 보입니다.',
      fDistance2: '거리 (km 또는 mi)', fTargetTime: '목표 시간 (HH:MM:SS)', fUnit2: '단위',
      rReqPace: '필요 페이스', rReqSpeed: '필요 속도', r400m: '400 m마다',
      gearTitle: '추천 마라톤·러닝 용품',
      gearSub: '무엇을 신고 달리느냐도 기록의 일부입니다. 계산기 사용자들이 계속 찾는 러닝 필수품 — 모두 AliExpress에서 전 세계 배송됩니다.',
      gearWatch: '내장 GPS와 방수 스포츠 바디 — 인터벌 훈련마다 페이스와 심박수를 기록합니다.',
      gearVest: '플라스크와 휴대폰을 장거런에서도 흔들리지 않게 나르는 가벼운 방수 조끼.',
      gearBelt: '휴대폰, 젤, 물통을 허리에 — 대회 당일 물품 관리와 장거런 보급용 팩.',
      gearSocks: '레이스 당일 물집 이야기를 막아 주는 미드 쿠션 러닝 양말.',
      gearGun: '다음 날 허벅지를 위한 컴팩트 마사지건 — 회복도 훈련 계획의 일부입니다.',
      gearCta: 'AliExpress에서 보기 ↗',
      disclosure: '고지: AliExpress 제휴 파트너로서 자격이 되는 구매에서 수수료를 받지만, 구매자님의 추가 비용은 없습니다.',
      footerText1: '러닝 계산기 제공:',
      footerShop: '디지털 다운로드 & 템플릿',
      footerShopNote: '같은 스튜디오가 만든 인쇄용 플래너, 4K 배경화면, 비디오 루프.',
      browseStore: '스토어 전체 보기',
      footerAlso: 'Everyday Smart Living의 다른 서비스',
      footerNote: '수치는 계획 참고용입니다 — 개인 체력, 날씨, 코스 경사에 따라 달라집니다. 입력값은 브라우저에만 있으며 업로드되거나 저장되지 않습니다. 위 다운로드 링크는 같은 스튜디오의 작은 상점으로, Gumroad로 연결되며 입력 정보는 공유되지 않습니다.',
      footerTagline: '내 페이스를 알자. 내 수준도 알자.',
      gradePrefix: '러너 등급: ',
      percentile: '대회 완주자 기준 상위 약 {p}% 수준입니다.',
      copyOk: '표를 복사했습니다!',
      exampleBtn: '1마일 7분 예시',
      exampleHint: '1마일을 7분에 달린 기록으로 페이스와 VDOT를 바로 계산합니다.',
      kitEyebrow: '구간 표를 다 만든 러너를 위한 다음 자료',
      kitTitle: '인쇄용 레이스 페이스표 + 4주 훈련 기록지',
      kitDesc: '위에서 계산한 구간 기록을 대회 당일 손목에 차는 인쇄용 페이스표로 만들고, 출발선까지 이어지는 4주 훈련을 기록지에 남겨 보세요.',
      kitCta: '인쇄용 페이스표·훈련 기록지 보러가기 ↗',
      kitNote: '새 탭에서 Gumroad의 인쇄용 페이스표 키트 페이지가 열립니다.'
    }
  };

  function t(key) { return I18N[state.lang][key]; }

  function applyLang() {
    document.documentElement.lang = state.lang === 'ko' ? 'ko' : 'en';
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-i18n');
      if (I18N[state.lang][key] !== undefined) nodes[i].textContent = I18N[state.lang][key];
    }
    var htmlNodes = document.querySelectorAll('[data-i18n-html]');
    for (var j = 0; j < htmlNodes.length; j++) {
      var key2 = htmlNodes[j].getAttribute('data-i18n-html');
      if (I18N[state.lang][key2] !== undefined) htmlNodes[j].innerHTML = I18N[state.lang][key2];
    }
    $('lang-label').textContent = state.lang === 'en' ? '한국어' : 'English';
    renderAll();
  }

  /* --------------------------------------------------------------- render */

  function kmOf(distVal, unit) {
    return unit === 'mi' ? distVal * 1.609344 : distVal;
  }

  function unitLabel() { return state.unit === 'mi' ? 'mi' : 'km'; }

  function renderPace() {
    var km = kmOf(state.lastKm, state.unit);
    var sec = state.lastSec;
    var secPerKm = sec / km;
    var secPerMi = secPerKm * 1.609344;
    var kmh = 3600 / secPerKm;

    $('r-pace-km').textContent = fmtPaceFixed(secPerKm, 'km');
    $('r-pace-mi').textContent = fmtPaceFixed(secPerMi, 'mi');
    $('r-speed').textContent = kmh.toFixed(2) + ' km/h · ' + (kmh / 1.609344).toFixed(2) + ' mph';

    var vdot = vdotFrom(km, sec);
    state.vdot = vdot;
    $('r-vdot').textContent = isFinite(vdot) ? vdot.toFixed(1) : '—';

    var g = gradeFor(vdot);
    if (g) {
      var isKo = state.lang === 'ko';
      $('r-grade').textContent = t('gradePrefix') + (isKo ? g.ko : g.en) + ' · VDOT ' + vdot.toFixed(1);
      $('r-grade-note').textContent = isKo ? g.note_ko : g.note_en;
      $('ability-fill').style.width = Math.min(100, g.pct) + '%';
      $('r-percentile').textContent = t('percentile').replace('{p}', String(Math.round((100 - g.pct) * 10) / 10));
    }
    renderPredict();
    renderZones();
  }

  function distLabel(km, lang) {
    if (km === 42.195) return lang === 'ko' ? '풀 마라톤 (42.195 km)' : 'Marathon (42.195 km)';
    if (km === 21.0975) return lang === 'ko' ? '하프 (21.0975 km)' : 'Half (21.0975 km)';
    if (km === 10) return '10K';
    if (km === 5) return '5K';
    return lang === 'ko' ? km + ' km' : km + ' km';
  }

  function renderPredict() {
    var body = $('pred-body');
    body.innerHTML = '';
    var distances = [5, 10, 21.0975, 42.195];
    var srcKm = kmOf(state.lastKm, state.unit);
    var srcSec = state.lastSec;
    for (var i = 0; i < distances.length; i++) {
      var d = distances[i];
      var tRiegel = srcSec * Math.pow(d / srcKm, 1.06);
      var tVdot = timeForVdot(d, state.vdot);
      var est = isFinite(tVdot) ? (tVdot + tRiegel) / 2 : tRiegel;
      var secPerKm = est / d;
      var secPerMi = secPerKm * 1.609344;
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td>' + distLabel(d, state.lang) + '</td>' +
        '<td class="strong">' + secToClock(est, true) + '</td>' +
        '<td>' + fmtPaceFixed(secPerKm, 'km') + '</td>' +
        '<td>' + fmtPaceFixed(secPerMi, 'mi') + '</td>';
      body.appendChild(tr);
    }
  }

  function renderZones() {
    var body = $('zone-body');
    body.innerHTML = '';
    if (!isFinite(state.vdot)) return;
    var rows = zoneRow(state.vdot, state.unit);
    for (var i = 0; i < rows.length; i++) {
      var z = rows[i];
      var isKo = state.lang === 'ko';
      var tr = document.createElement('tr');
      tr.className = z.cls;
      tr.innerHTML =
        '<td class="strong">' + (isKo ? z.ko : z.en) + '</td>' +
        '<td>' + (isKo ? z.purpose_ko : z.purpose_en) + '</td>' +
        '<td>' + (isKo ? z.pace_ko : z.pace_en) + '</td>' +
        '<td>' + (isKo ? z.pace_ko_mi : z.pace_en_mi) + '</td>';
      body.appendChild(tr);
    }
  }

  function renderSplits() {
    var body = $('split-body');
    body.innerHTML = '';
    var km = parseFloat($('s-dist').value);
    var finish = clockToSec($('s-finish').value);
    if (!isFinite(finish) || finish <= 0) return;
    var neg = $('s-strategy').value === 'neg2';

    // Build checkpoint marks
    var marks = [];
    for (var d = 5; d < km; d += 5) marks.push(d);
    if (km > 21 && km < 22.5) { /* half preset includes 21.1 below */ }
    if (km >= 21) marks.push(Math.round(km / 2 * 10) / 10);
    marks.push(km);
    if (km === 42.195) { /* ensure 40 present */ if (marks.indexOf(40) === -1) { marks = []; for (var d2 = 5; d2 < 40; d2 += 5) marks.push(d2); marks.push(Math.round(km / 2 * 10) / 10); marks.push(40); marks.push(km); } }
    marks = Array.from(new Set(marks)).sort(function (a, b) { return a - b; });

    // Half time: slight speed-up (neg) or even
    var factor = neg ? 0.98 : 1;
    var secPerKm = finish / km;
    var halfKm = km / 2;

    for (var i = 0; i < marks.length; i++) {
      var mark = marks[i];
      var cum;
      if (!neg) {
        cum = mark * secPerKm;
      } else {
        // first half at pace p1, second half 2% faster => average works out
        // solve: h*p1 + h*p1*0.98 = finish -> p1 = finish / (h*(1+0.98))
        var p1 = finish / (halfKm * (1 + factor));
        var p2 = p1 * factor;
        cum = mark <= halfKm ? mark * p1 : halfKm * p1 + (mark - halfKm) * p2;
      }
      // segment pace for last 1 km-ish segment
      var prevMark = i === 0 ? 0 : marks[i - 1];
      var prevCum = i === 0 ? 0 : cumAt(marks[i - 1]);
      var seg = (cum - prevCum) / (mark - prevMark);
      function cumAt(m) {
        if (!neg) return m * secPerKm;
        var p1b = finish / (halfKm * (1 + factor));
        var p2b = p1b * factor;
        return m <= halfKm ? m * p1b : halfKm * p1b + (m - halfKm) * p2b;
      }
      var isKo = state.lang === 'ko';
      var label;
      if (mark === km) label = isKo ? '결승 (' + km + ' km)' : 'Finish (' + km + ' km)';
      else if (mark === Math.round(km / 2 * 10) / 10) label = (isKo ? '중간 지점 (' : 'Half-way (') + mark + ' km)';
      else label = mark + ' km';
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td class="strong">' + label + '</td>' +
        '<td>' + secToClock(cum, true) + '</td>' +
        '<td>' + fmtPaceFixed(seg, 'km') + '</td>';
      body.appendChild(tr);
    }
  }

  function renderTarget() {
    var distVal = parseFloat($('t-distance').value);
    var unit = $('t-unit').value;
    var sec = clockToSec($('t-time').value);
    if (!isFinite(distVal) || distVal <= 0 || !isFinite(sec) || sec <= 0) {
      $('r-target-pace').textContent = '—';
      $('r-target-speed').textContent = '—';
      $('r-target-400').textContent = '—';
      return;
    }
    var km = unit === 'mi' ? distVal * 1.609344 : distVal;
    var secPerKm = sec / km;
    var kmh = 3600 / secPerKm;
    $('r-target-pace').textContent = unit === 'mi'
      ? fmtPaceFixed(secPerKm * 1.609344, 'mi')
      : fmtPaceFixed(secPerKm, 'km');
    $('r-target-speed').textContent = kmh.toFixed(2) + ' km/h · ' + (kmh / 1.609344).toFixed(2) + ' mph';
    $('r-target-400').textContent = fmtPaceFixed(secPerKm * 0.4, '400m');
  }

  function renderAll() {
    renderPace();
    renderSplits();
    renderTarget();
  }

  /* --------------------------------------------------------------- wiring */

  function readPaceInput() {
    var distVal = parseFloat($('p-distance').value);
    var sec = clockToSec($('p-time').value);
    if (isFinite(distVal) && distVal > 0 && isFinite(sec) && sec > 0) {
      state.lastKm = distVal;
      state.lastSec = sec;
    }
    renderPace();
  }

  function initPresets() {
    var presets = $('p-presets');
    presets.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      var km = btn.getAttribute('data-km');
      $('p-distance').value = km;
      var buttons = presets.querySelectorAll('button');
      for (var i = 0; i < buttons.length; i++) buttons[i].classList.remove('is-active');
      btn.classList.add('is-active');
      // default target times per distance when untouched
      var defaults = { '5': '00:25:00', '10': '00:50:00', '21.0975': '1:45:00', '42.195': '3:30:00' };
      if (!state.timeTouched) $('p-time').value = defaults[km] || $('p-time').value;
      readPaceInput();
    });

    var tPresets = $('t-presets');
    tPresets.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn) return;
      $('t-distance').value = btn.getAttribute('data-km');
      $('t-time').value = btn.getAttribute('data-time');
      var buttons = tPresets.querySelectorAll('button');
      for (var i = 0; i < buttons.length; i++) buttons[i].classList.remove('is-active');
      btn.classList.add('is-active');
      renderTarget();
    });
  }

  function initTheme() {
    var toggle = $('theme-toggle');
    var label = $('theme-label');
    var root = document.documentElement;
    var stored = null;
    try { stored = localStorage.getItem('mpl-theme'); } catch (e) { /* storage blocked */ }
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var theme = (stored === 'light' || stored === 'dark') ? stored : (prefersDark ? 'dark' : 'light');

    function apply(th) {
      root.setAttribute('data-theme', th);
      label.textContent = th === 'dark' ? 'Light' : 'Dark';
      toggle.setAttribute('aria-label', th === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    }
    apply(theme);
    toggle.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      apply(next);
      try { localStorage.setItem('mpl-theme', next); } catch (e) { /* ignore */ }
    });
  }

  function initLang() {
    // ?lang=ko / ?lang=en in the URL wins over the stored preference.
    var urlLang = (searchParam('lang') || '').toLowerCase();
    var stored = null;
    try { stored = localStorage.getItem('mpl-lang'); } catch (e) { /* ignore */ }
    if (urlLang === 'ko' || urlLang === 'en') {
      state.lang = urlLang;
      try { localStorage.setItem('mpl-lang', urlLang); } catch (e) { /* ignore */ }
    } else if (stored === 'ko' || stored === 'en') {
      state.lang = stored;
    }
    $('lang-toggle').addEventListener('click', function () {
      state.lang = state.lang === 'en' ? 'ko' : 'en';
      try { localStorage.setItem('mpl-lang', state.lang); } catch (e) { /* ignore */ }
      applyLang();
    });
  }

  // Links like ?lang=ko#pace&utm_source=blog carry extra text inside the hash,
  // so the browser cannot find the anchor itself — jump there once layout settles.
  function jumpToHashTarget() {
    var raw = window.location.hash ? window.location.hash.slice(1) : '';
    if (!raw) return;
    if (document.getElementById(raw)) return; // plain #section: browser already jumped
    var head = raw.split(/[&?]/)[0] || '';
    var id = head;
    try { id = decodeURIComponent(head); } catch (e) { /* keep raw */ }
    if (!id) return;
    var el = document.getElementById(id);
    if (!el) return;
    var root = document.documentElement;
    var prev = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    el.scrollIntoView();
    root.style.scrollBehavior = prev;
  }

  function initExample() {
    var btn = $('p-example');
    if (!btn) return;
    btn.addEventListener('click', function () {
      track('example_pace_click', { lang: state.lang, distance_mi: 1, time_sec: 420 });
      state.unit = 'mi';
      $('p-unit').value = 'mi';
      state.timeTouched = false;
      $('p-distance').value = '1';
      $('p-time').value = '7:00';
      var presetBtns = $('p-presets').querySelectorAll('button');
      for (var i = 0; i < presetBtns.length; i++) presetBtns[i].classList.remove('is-active');
      readPaceInput();
    });
  }

  function initTracking() {
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('a') : null;
      if (!el) return;

      if (el.hasAttribute('data-affiliate')) {
        var nameEl = el.querySelector('.gear-name');
        // Note: gtag treats a param literally named "tracking_id" as its own
        // measurement ID (tid) field and would overwrite G-DNGVSZ3SN9, so the
        // affiliate tracking ID travels as affiliate_tracking_id.
        track('affiliate_click', {
          item_name: el.getAttribute('data-item-name') || (nameEl ? nameEl.textContent.trim() : ''),
          affiliate_tracking_id: 'utility-marathon-gear',
          link_url: el.href
        });
        return;
      }

      var href = el.getAttribute('href') || '';
      if (href.indexOf('gumroad.com') >= 0) {
        var placement = el.getAttribute('data-gumroad-placement');
        if (!placement) placement = (el.closest && el.closest('#splits')) ? 'splits_card' : 'footer';
        var utmSource = '';
        try { utmSource = new URL(el.href, window.location.href).searchParams.get('utm_source') || ''; } catch (e2) { utmSource = ''; }
        track('gumroad_click', {
          placement: placement,
          utm_source: utmSource || 'marathon_pace_lab',
          link_url: el.href
        });
      }
    });
  }

  // One event per page load when a visitor arrives from a blog / campaign link.
  function trackLanding() {
    var src = searchParam('utm_source');
    if (!src) return;
    if (window.__mplLandingTracked) return;
    window.__mplLandingTracked = true;
    track('blog_referral_landing', {
      utm_source: src,
      utm_medium: searchParam('utm_medium'),
      utm_campaign: searchParam('utm_campaign'),
      lang: state.lang
    });
  }

  function initUnit() {
    $('p-unit').addEventListener('change', function () {
      var unit = this.value;
      if (unit !== state.unit) {
        var km = kmOf(state.lastKm, state.unit);
        state.unit = unit;
        var show = unit === 'mi' ? (km / 1.609344).toFixed(2) : km;
        state.lastKm = parseFloat(show);
        $('p-distance').value = show;
      }
      renderPace();
    });
    $('t-unit').addEventListener('change', function () {
      renderTarget();
    });
  }

  function initSplitsCopy() {
    $('s-copy').addEventListener('click', function () {
      var table = $('split-table');
      var text = [];
      var rows = table.rows;
      for (var i = 0; i < rows.length; i++) {
        var cells = [];
        for (var j = 0; j < rows[i].cells.length; j++) cells.push(rows[i].cells[j].textContent.trim());
        text.push(cells.join('\t'));
      }
      var out = text.join('\n');
      function done() {
        var btn = $('s-copy');
        var old = btn.textContent;
        btn.textContent = t('copyOk');
        setTimeout(function () { btn.textContent = t('copyBtn'); }, 1500);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(out).then(done, done);
      } else {
        var ta = document.createElement('textarea');
        ta.value = out;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) { /* ignore */ }
        document.body.removeChild(ta);
        done();
      }
    });
  }

  function init() {
    initTheme();
    initLang();
    initPresets();
    initUnit();
    initSplitsCopy();
    initExample();
    initTracking();

    $('p-distance').addEventListener('input', function () {
      var v = parseFloat(this.value);
      if (isFinite(v) && v > 0) state.lastKm = v;
      readPaceInput();
    });
    $('p-time').addEventListener('input', function () {
      state.timeTouched = true;
      readPaceInput();
    });
    $('s-dist').addEventListener('change', renderSplits);
    $('s-strategy').addEventListener('change', renderSplits);
    $('s-finish').addEventListener('input', renderSplits);
    $('t-distance').addEventListener('input', renderTarget);
    $('t-time').addEventListener('input', renderTarget);

    var y = $('year');
    if (y) y.textContent = String(new Date().getFullYear());

    applyLang();
    jumpToHashTarget();
    trackLanding();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
