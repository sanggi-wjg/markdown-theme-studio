// Markdown Theme Studio — theme switcher.
// 서빙 시 Kotlin ResourceProvider가 IDE LaF 기반 프리루드를 앞에 붙인다:
//   window.__mtsDark = true|false;
// 설정 값의 원천은 IDE 설정이다 — 먼저 로드되는 mts-ide.js(window.__mtsSync)가 IDE와 동기화하고,
// 여기 localStorage는 미러이자 브리지가 없을 때(정적 하네스·IDE 연결 실패)의 강등 경로다.
// 위젯은 <html> 직속 자식으로 붙여 본문 incremental 업데이트에서 살아남는다.
// 아이콘은 유니코드 글리프가 JCEF 폰트에서 깨질 수 있어 인라인 SVG를 쓴다.
// 구조: 우측 상단 Aa 버튼 하나 + 클릭으로 여는 설정 패널(비모달 dialog).
// 독서 앱의 "Aa" 메뉴 패턴 — 상시 노출 면적을 버튼 하나로 줄이고 값·초기화를 패널에 모은다.
(function () {
  'use strict';

  var THEME_KEY = 'mts-theme';
  var APPEARANCE_KEY = 'mts-appearance'; // 'auto' | 'light' | 'dark'
  var DEFAULT_THEME = 'gh';
  // 'off'(Default) = 속성 제거 = 플러그인 비활성(기본 preview). 견본 카드가 아니라 별도 행으로 둔다
  var THEMES = [
    { id: 'gh', label: 'GitHub' },
    { id: 'nt', label: 'Soft' },
    { id: 'dc', label: 'Docs' },
    { id: 'rd', label: 'Reader' }
  ];
  var THEME_IDS = ['off', 'gh', 'nt', 'dc', 'rd'];
  var APPEARANCES = [
    { id: 'auto', label: 'Auto', title: 'Follow the IDE theme' },
    { id: 'light', label: 'Light', title: 'Always light' },
    { id: 'dark', label: 'Dark', title: 'Always dark' }
  ];
  var APPEARANCE_IDS = ['auto', 'light', 'dark'];
  var FS_KEY = 'mts-fs-offset';
  var FS_MIN = -3;
  var FS_MAX = 3;
  var W_KEY = 'mts-width-offset'; // 단계 수 저장(px 아님) — 스텝 크기 변경에 안전
  var W_MIN = -3;
  var W_MAX = 3;
  var W_STEP = 80; // px per step — 테마별 measure(640~860px)에 공통 적용
  // 동기화 상태 필드 → localStorage 키 (필드 이름은 IDE 메시지와 같다: mts-ide.js·PreviewProtocol.kt)
  var STORAGE_KEYS = { theme: THEME_KEY, appearance: APPEARANCE_KEY, fs: FS_KEY, w: W_KEY };
  var DEFAULTS = { theme: DEFAULT_THEME, appearance: 'auto', fs: 0, w: 0 };
  var ICONS = {
    auto: '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">' +
      '<circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
      '<path d="M8 1.8 A6.2 6.2 0 0 1 8 14.2 Z" fill="currentColor"/></svg>',
    light: '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">' +
      '<circle cx="8" cy="8" r="3.4" fill="currentColor"/>' +
      '<g stroke="currentColor" stroke-width="1.4" stroke-linecap="round">' +
      '<line x1="8" y1="0.9" x2="8" y2="2.7"/><line x1="8" y1="13.3" x2="8" y2="15.1"/>' +
      '<line x1="0.9" y1="8" x2="2.7" y2="8"/><line x1="13.3" y1="8" x2="15.1" y2="8"/>' +
      '<line x1="3" y1="3" x2="4.3" y2="4.3"/><line x1="11.7" y1="11.7" x2="13" y2="13"/>' +
      '<line x1="3" y1="13" x2="4.3" y2="11.7"/><line x1="11.7" y1="4.3" x2="13" y2="3"/></g></svg>',
    dark: '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">' +
      '<path d="M13.8 9.6 A6.3 6.3 0 1 1 6.4 2.2 A5.1 5.1 0 0 0 13.8 9.6 Z" fill="currentColor"/></svg>',
    minus: '<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">' +
      '<line x1="2" y1="6" x2="10" y2="6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    plus: '<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">' +
      '<g stroke="currentColor" stroke-width="1.6" stroke-linecap="round">' +
      '<line x1="2" y1="6" x2="10" y2="6"/><line x1="6" y1="2" x2="6" y2="10"/></g></svg>'
  };
  var root = document.documentElement;
  var local = { theme: savedTheme(), appearance: savedAppearance(), fs: savedFsOffset(), w: savedWOffset() };
  // 처음 보여 줄 값은 브리지가 고른다(IDE 값 / 로컬 값 — 우선순위는 mts-ide.js 머리말). 브리지가 없거나 실패하면 로컬
  var sync = window.__mtsSync || null;
  var initial = local;
  if (sync) {
    try {
      initial = sync.connect({ local: local, defaults: DEFAULTS, normalize: normalizeState, apply: applyState }) || local;
    } catch (e) {
      sync = null;
    }
  }
  var appearanceMode = initial.appearance;
  var currentTheme = null; // applyTheme가 설정 — off는 속성이 없어 DOM에서 못 읽는다
  var fsOffset = initial.fs;
  var wOffset = initial.w;

  function savedTheme() {
    try {
      var v = localStorage.getItem(THEME_KEY);
      return THEME_IDS.indexOf(v) >= 0 ? v : DEFAULT_THEME;
    } catch (e) {
      return DEFAULT_THEME;
    }
  }

  function savedAppearance() {
    try {
      var v = localStorage.getItem(APPEARANCE_KEY);
      return v === 'light' || v === 'dark' ? v : 'auto';
    } catch (e) {
      return 'auto';
    }
  }

  function savedFsOffset() {
    try {
      var v = parseInt(localStorage.getItem(FS_KEY), 10);
      return v >= FS_MIN && v <= FS_MAX ? v : 0;
    } catch (e) {
      return 0;
    }
  }

  function savedWOffset() {
    try {
      var v = parseInt(localStorage.getItem(W_KEY), 10);
      return v >= W_MIN && v <= W_MAX ? v : 0;
    } catch (e) {
      return 0;
    }
  }

  function save(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* persistence unavailable */ }
  }

  function writeLocal(state) {
    Object.keys(STORAGE_KEYS).forEach(function (k) {
      if (Object.prototype.hasOwnProperty.call(state, k)) save(STORAGE_KEYS[k], String(state[k]));
    });
  }

  // 위젯에서 바꾼 값 — 로컬 미러에 쓰고 IDE로 보낸다(바꾼 필드만 — 다른 경로에서 바뀐 필드를 덮지 않게)
  function persist(fields) {
    writeLocal(fields);
    if (!sync) return;
    try { sync.push(fields); } catch (e) { /* 로컬에는 남았다 */ }
  }

  function inRange(v, min, max) {
    return typeof v === 'number' && Math.floor(v) === v && v >= min && v <= max;
  }

  // IDE에서 온 값 검증 — 하나라도 허용 밖이면 통째로 버린다
  function normalizeState(s) {
    if (!s || THEME_IDS.indexOf(s.theme) < 0 || APPEARANCE_IDS.indexOf(s.appearance) < 0 ||
        !inRange(s.fs, FS_MIN, FS_MAX) || !inRange(s.w, W_MIN, W_MAX)) return null;
    return { theme: s.theme, appearance: s.appearance, fs: s.fs, w: s.w };
  }

  // IDE가 보낸 상태(다른 preview·Find Action·Settings Sync) 적용 — 로컬 미러만 맞추고 다시 보내지 않는다
  function applyState(s) {
    appearanceMode = s.appearance;
    fsOffset = s.fs;
    wOffset = s.w;
    writeLocal(s);
    applyAppearance();
    applyFsOffset();
    applyWOffset();
    applyTheme(s.theme);
  }

  function applyTheme(id) {
    currentTheme = id;
    if (id === 'off') {
      root.removeAttribute('data-mts-theme');
    } else {
      root.setAttribute('data-mts-theme', id);
    }
    applyLang();
    refreshWidget();
  }

  function pickTheme(id) {
    applyTheme(id);
    persist({ theme: id });
  }

  // ---------- 문서 언어 ----------
  // preview <html>에는 lang이 없다. 판정은 둘이다(본문 순회 한 번):
  // - 본문이 한국어면 data-mts-lang="ko"(+ lang) — 한국어 어절 단위 본문 줄바꿈(mts.css)과 스크린리더 발음
  //   (WCAG 3.1.1)이 이 값을 쓴다
  // - 한국어가 의미 있게 들어 있으면 data-mts-hangul — 표 셀 keep-all만 이 값을 쓴다(#68). 영어 README 안의
  //   한국어 설명 표처럼 문서는 한국어가 아니어도 한국어 열이 글자 단위로 끊겨 세로 띠로 눌리지 않게 한다.
  //   한국어 문서는 늘 함께 단다(ko ⊂ hangul)
  // 영어 등 다른 언어 문서는 아무것도 달지 않아 기본 동작 그대로다(한글 표식이 붙어도 keep-all은 라틴 글자 줄바꿈을
  // 바꾸지 않는다). Default(off)에선 둘 다 달지 않고(플러그인 완전 비활성), 우리가 단 lang만 관리한다.
  // 표식은 다른 스코프 표식(data-mts-theme 등)과 같이 <html>에 단다(테마 off 수명도 같다) — body 자손은 패치가 바꾸거나
  // 새로 만들 수 있어 거기 단 값은 남는다는 보장이 없다
  var LANG_MARK = 'data-mts-lang';
  var HANGUL_MARK = 'data-mts-hangul';
  var LANG_ENOUGH = 1500; // 한글·한자·가나가 이만큼 모이면 판정에 충분하다(두 판정 모두)
  // 어절·단어가 이만큼 모여도(영어 등 알파벳 위주 문서) 한국어 판정에는 충분하다 — 한글 표식은 이 뒤로도 글자를
  // 센다: 영어 문서의 한국어 표는 흔히 단어 1000개 뒤(README 후반 설정 표)에 있다
  var LANG_ENOUGH_WORDS = 1000;
  var LANG_SCAN_MAX = 60000; // 글자가 드문(숫자·기호 위주) 긴 문서에서 판정 비용 상한(문자)
  var HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/; // 음절·자모·호환 자모
  var ALPHA = /[A-Za-zÀ-ÖØ-öø-ɏͰ-ӿ]/; // 라틴·확장 라틴·그리스·키릴
  // 코드·스타일·수식은 문서 언어가 아니다(주석·문자열 언어, mermaid SVG의 <style>, 수식 식별자 — 번들
  // 렌더는 수식을 span.math로 감싸 렌더 전엔 TeX 원문, 후엔 mjx-container와 보조 MathML 텍스트를 둔다).
  // 위젯·감사 주입 DOM도 제외. 요소 단위로 거부해야 하위 트리를 통째로 건너뛴다(텍스트 노드 거부는
  // 형제 순회를 못 줄인다). 정확 일치(부분 문자열이면 P가 PRE에 걸린다), 대소문자 무시(SVG 안 <style>은
  // nodeName이 소문자)
  var LANG_SKIP = /^(pre|code|style|script|mjx-container)$/i;

  // 한글이 20자 미만이면 판정하지 않는다. 한자 병기가 많아도 한글이 절반 이상이면 한국어(한자·가나와는 글자로
  // 견준다 — 두 판정 공통)
  function hangulDominates(hangul, han) {
    return hangul >= 20 && hangul / (hangul + han) >= 0.5;
  }

  // 반환: { lang: 'ko' | null, hangul: 한글 표식 여부 }
  function detectLang() {
    if (!document.body) return { lang: null, hangul: false };
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (n.nodeType === 3) return NodeFilter.FILTER_ACCEPT;
        if (LANG_SKIP.test(n.nodeName) || n.id === 'mts-audit' || (n.classList && n.classList.contains('math'))) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_SKIP;
      }
    });
    // 글자 수: 한글과, 비율 판단용으로 한자·가나. 단어 수: 한글이 든 어절과 알파벳만 든 단어
    var hangul = 0, han = 0, koWords = 0, alphaWords = 0, scanned = 0, n;
    var lang; // 단어 문턱에서 굳은 한국어 판정 — 아직이면 undefined
    while (scanned < LANG_SCAN_MAX && hangul + han < LANG_ENOUGH && (n = walker.nextNode())) {
      var t = n.nodeValue;
      scanned += t.length;
      hangul += (t.match(/[가-힣ᄀ-ᇿ㄰-㆏]/g) || []).length;
      han += (t.match(/[぀-ヿ㐀-䶿一-鿿]/g) || []).length;
      if (lang !== undefined) continue; // 이후는 한글 표식용 글자 수만
      var words = t.split(/\s+/);
      for (var i = 0; i < words.length; i++) {
        if (HANGUL.test(words[i])) koWords++;
        else if (ALPHA.test(words[i])) alphaWords++;
      }
      if (koWords + alphaWords >= LANG_ENOUGH_WORDS) {
        lang = judgeKo(hangul, han, koWords, alphaWords);
        if (lang === 'ko') break; // 한국어 문서는 한글 표식도 확정이다 — 더 셀 것이 없다
      }
    }
    if (lang === undefined) lang = judgeKo(hangul, han, koWords, alphaWords);
    // 한글 표식: 한국어 문서이거나, 한글이 20자 이상이고 한자·가나 이상(한자·가나 위주(띄어쓰기 없는 문자 체계) 문서는
    // 한글이 한자·가나보다 적어 걸리지 않는다 — 그 셀에 keep-all을 걸면 문장이 한 덩어리가 돼 표가 넘친다, #48).
    // 표식은 문서 단위다 — 한 표에 한국어 열과 한자·가나 열이 함께 있으면 한쪽이 진다(그 열까지 keep-all로 표가 가로
    // 스크롤되거나, 한국어 열이 1.2.0처럼 글자 단위로 끊긴다).
    // 알파벳과는 견주지 않는다 — keep-all은 라틴 글자 줄바꿈을 바꾸지 않아 영어 셀엔 영향이 없다.
    // 한국어 문서는 늘 함께 단다(ko ⊂ hangul) — 판정이 ko로 굳으면 그 자리에서 멈춰 계수도 ko 판정 때 값이지만, 셀
    // keep-all이 ko 문서에서 빠지지 않게 명시해 둔다
    return { lang: lang, hangul: lang === 'ko' || hangulDominates(hangul, han) };
  }

  // 알파벳 문자와는 어절로 견준다 — 한국어 기술 문서는 영문 용어에 조사가 붙어("Bean을") 어절로 세면
  // 한국어로 남고(글자로 세면 "Spring Boot의 AutoConfiguration은 …" 한 문장이 0.2 언저리까지 떨어진다),
  // 영어 문서에 섞인 한글 한 줄(번역본 링크 등)은 단어 수에 묻힌다 — lang="ko"를 달면 스크린리더가
  // 영어 본문을 한국어 발음으로 읽는다. 0.2: 어절 하나가 영어 단어 1.5개 남짓이라 내용상 1/4 남짓.
  // 실측 어절 비율 — 한국어 fixtures 0.76~0.87, 영문 용어 위주 한국어 0.55~0.75, 반반 이중언어 0.32,
  // 한글 한 줄 섞인 영어·프랑스어·러시아어 문서 0.02~0.05
  function judgeKo(hangul, han, koWords, alphaWords) {
    return hangulDominates(hangul, han) && koWords / (koWords + alphaWords) >= 0.2 ? 'ko' : null;
  }

  // CSS는 우리 표식(data-mts-lang·data-mts-hangul)을 키로 쓴다 — 플랫폼이 lang을 달게 돼도 판정 결과로 조판한다.
  // lang 속성은 비어 있거나 우리가 단 값일 때만 관리한다(접근성용)
  // 우리가 단 lang 값 — 속성 값만으로는 플랫폼이 같은 값을 단 경우와 구분할 수 없다(페이지 수명 = 속성 수명)
  var langSetByUs = null;

  function applyLang() {
    var found = currentTheme === 'off' ? { lang: null, hangul: false } : detectLang();
    var lang = found.lang;
    if (!found.hangul) root.removeAttribute(HANGUL_MARK);
    else if (!root.hasAttribute(HANGUL_MARK)) root.setAttribute(HANGUL_MARK, '');
    var ownsLang = !root.hasAttribute('lang') ||
      (langSetByUs !== null && root.getAttribute('lang') === langSetByUs);
    if (lang) {
      root.setAttribute(LANG_MARK, lang);
      if (ownsLang) {
        root.setAttribute('lang', lang);
        langSetByUs = lang;
      }
    } else if (root.hasAttribute(LANG_MARK)) {
      if (ownsLang && langSetByUs !== null) {
        root.removeAttribute('lang');
        langSetByUs = null;
      }
      root.removeAttribute(LANG_MARK);
    }
  }

  // 본문은 로드 뒤 첫 IncrementalDOM 패치로 채워지고 편집마다 다시 패치된다. 첫 패치는 즉시 판정해
  // 첫 페인트 전에 lang을 단다(MutationObserver 콜백은 패치 직후 마이크로태스크) — 늦게 달면 줄바꿈이
  // 한 번 더 바뀐다. 이후 변경은 묶어서 재판정
  var langTimer = null;
  var langFirstDone = false;
  function watchLang() {
    if (!window.MutationObserver || !document.body) return;
    new MutationObserver(function () {
      if (!langFirstDone && document.body.firstChild) {
        langFirstDone = true;
        applyLang();
        return;
      }
      clearTimeout(langTimer);
      langTimer = setTimeout(applyLang, 400);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function applyFsOffset() {
    if (fsOffset === 0) {
      root.style.removeProperty('--mts-fs-offset');
    } else {
      root.style.setProperty('--mts-fs-offset', fsOffset + 'px');
    }
  }

  function nudgeFontSize(delta) {
    var next = fsOffset + delta;
    if (next < FS_MIN || next > FS_MAX) return;
    fsOffset = next;
    persist({ fs: fsOffset });
    applyFsOffset();
    refreshWidget();
  }

  function applyWOffset() {
    if (wOffset === 0) {
      root.style.removeProperty('--mts-w-offset');
    } else {
      root.style.setProperty('--mts-w-offset', (wOffset * W_STEP) + 'px');
    }
  }

  function nudgeWidth(delta) {
    var next = wOffset + delta;
    if (next < W_MIN || next > W_MAX) return;
    wOffset = next;
    persist({ w: wOffset });
    applyWOffset();
    refreshWidget();
  }

  function systemDark() {
    if (typeof window.__mtsDark === 'boolean') return window.__mtsDark;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function applyAppearance() {
    var dark = appearanceMode === 'dark' || (appearanceMode === 'auto' && systemDark());
    root.classList.toggle('mts-dark', dark);
    // 코드펜스 스코프(mts.css의 mts-laf-dark): 토큰 색의 출처인 실제 LaF를
    // 따르며 외관 강제의 영향을 받지 않는다
    root.classList.toggle('mts-laf-dark', systemDark());
  }

  function setAppearance(mode) {
    appearanceMode = mode;
    persist({ appearance: mode });
    applyAppearance();
    refreshWidget();
  }

  function resetAll() {
    fsOffset = DEFAULTS.fs;
    wOffset = DEFAULTS.w;
    appearanceMode = DEFAULTS.appearance;
    applyFsOffset();
    applyWOffset();
    applyAppearance();
    applyTheme(DEFAULTS.theme);
    persist({ theme: DEFAULTS.theme, appearance: DEFAULTS.appearance, fs: DEFAULTS.fs, w: DEFAULTS.w });
  }

  // ---------- 위젯 DOM ----------

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text) n.textContent = text;
    return n;
  }

  // WAI-ARIA radio 패턴: 그룹 안에서 방향키가 포커스와 선택을 함께 옮기고(roving tabindex),
  // Tab은 그룹 전체를 한 번에 건너뛴다
  function radioGroupKeys(group, onPick) {
    group.addEventListener('keydown', function (e) {
      var keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      var radios = Array.prototype.slice.call(group.querySelectorAll('[role="radio"]'));
      var i = radios.indexOf(document.activeElement);
      if (i < 0) return;
      var next;
      if (keys[e.key]) next = (i + keys[e.key] + radios.length) % radios.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = radios.length - 1;
      else return;
      e.preventDefault();
      onPick(radios[next].getAttribute('data-mts-id'));
      radios[next].focus();
    });
  }

  function stepper(label, cls, onMinus, onPlus) {
    var row = el('div', { 'class': 'mts-row' });
    row.appendChild(el('span', { 'class': 'mts-row-label', id: 'mts-' + cls + '-label' }, label));
    var minus = el('button', { type: 'button', 'class': 'mts-step mts-' + cls + '-minus' });
    var value = el('output', { 'class': 'mts-value mts-' + cls + '-value', 'aria-live': 'polite' });
    var plus = el('button', { type: 'button', 'class': 'mts-step mts-' + cls + '-plus' });
    minus.innerHTML = ICONS.minus;
    plus.innerHTML = ICONS.plus;
    minus.addEventListener('click', onMinus);
    plus.addEventListener('click', onPlus);
    row.appendChild(minus);
    row.appendChild(value);
    row.appendChild(plus);
    return row;
  }

  function buildPanel() {
    // tabindex=-1: 패널 안 빈 곳(헤딩 등)을 눌러도 포커스가 body로 빠지지 않고 패널에 남는다
    var panel = el('div', { id: 'mts-panel', role: 'dialog', 'aria-label': 'Markdown theme', tabindex: '-1' });
    panel.hidden = true;

    panel.appendChild(el('div', { 'class': 'mts-heading', id: 'mts-theme-heading' }, 'Theme'));
    var themeGroup = el('div', { 'class': 'mts-themes', role: 'radiogroup', 'aria-labelledby': 'mts-theme-heading' });
    var cards = el('div', { 'class': 'mts-cards' });
    THEMES.forEach(function (t) {
      var card = el('button', { type: 'button', role: 'radio', 'class': 'mts-card', 'data-mts-id': t.id });
      // 견본: 그 테마의 배경·글자·포인트 색으로 그린 "Aa" (색은 mts.css 위젯 섹션)
      var swatch = el('span', { 'class': 'mts-swatch', 'aria-hidden': 'true' });
      swatch.appendChild(el('span', { 'class': 'mts-swatch-aa' }, 'Aa'));
      swatch.appendChild(el('span', { 'class': 'mts-swatch-bar' }));
      card.appendChild(swatch);
      card.appendChild(el('span', { 'class': 'mts-card-label' }, t.label));
      card.addEventListener('click', function () { pickTheme(t.id); });
      cards.appendChild(card);
    });
    themeGroup.appendChild(cards);
    var off = el('button', { type: 'button', role: 'radio', 'class': 'mts-off', 'data-mts-id': 'off' });
    off.appendChild(el('span', { 'class': 'mts-off-dot', 'aria-hidden': 'true' }));
    off.appendChild(el('span', null, 'Default'));
    off.appendChild(el('span', { 'class': 'mts-hint' }, 'stock preview'));
    off.addEventListener('click', function () { pickTheme('off'); });
    themeGroup.appendChild(off);
    radioGroupKeys(themeGroup, pickTheme);
    panel.appendChild(themeGroup);

    panel.appendChild(el('div', { 'class': 'mts-divider' }));
    panel.appendChild(stepper('Text size', 'fs',
      function () { nudgeFontSize(-1); }, function () { nudgeFontSize(1); }));
    panel.appendChild(stepper('Max width', 'w',
      function () { nudgeWidth(-1); }, function () { nudgeWidth(1); }));
    panel.appendChild(el('div', { 'class': 'mts-hint mts-off-note' }, 'Pick a theme to adjust size and width'));

    panel.appendChild(el('div', { 'class': 'mts-divider' }));
    var apRow = el('div', { 'class': 'mts-row mts-row-stack' }); // 세그먼트가 라벨 옆에 들어가지 않는다 — 아래 줄 전체 폭
    apRow.appendChild(el('span', { 'class': 'mts-row-label', id: 'mts-ap-label' }, 'Appearance'));
    var segment = el('div', { 'class': 'mts-segment', role: 'radiogroup', 'aria-labelledby': 'mts-ap-label' });
    APPEARANCES.forEach(function (a) {
      var b = el('button', { type: 'button', role: 'radio', 'data-mts-id': a.id, title: a.title });
      b.innerHTML = ICONS[a.id];
      b.appendChild(el('span', null, a.label));
      b.addEventListener('click', function () { setAppearance(a.id); });
      segment.appendChild(b);
    });
    radioGroupKeys(segment, setAppearance);
    apRow.appendChild(segment);
    panel.appendChild(apRow);

    var footer = el('div', { 'class': 'mts-footer' });
    var reset = el('button', { type: 'button', 'class': 'mts-reset',
      title: 'GitHub theme, Auto appearance, default text size and width' }, 'Reset all');
    reset.addEventListener('click', resetAll);
    footer.appendChild(reset);
    panel.appendChild(footer);
    return panel;
  }

  function setRadios(container, selectedId) {
    var radios = container.querySelectorAll('[role="radio"]');
    for (var i = 0; i < radios.length; i++) {
      var on = radios[i].getAttribute('data-mts-id') === selectedId;
      radios[i].setAttribute('aria-checked', on ? 'true' : 'false');
      radios[i].tabIndex = on ? 0 : -1;
    }
  }

  function setStepper(cls, text, minDisabled, maxDisabled, what) {
    var host = document.getElementById('mts-root');
    var minus = host.querySelector('.mts-' + cls + '-minus');
    var plus = host.querySelector('.mts-' + cls + '-plus');
    host.querySelector('.mts-' + cls + '-value').textContent = text;
    // 끝값에 닿아 비활성화되는 버튼에 포커스가 있으면 body로 빠진다(스크린리더 위치 유실, Esc 불능) —
    // 비활성화하기 전에 짝 버튼으로 옮긴다
    if (maxDisabled && document.activeElement === plus && !minDisabled) minus.focus();
    if (minDisabled && document.activeElement === minus && !maxDisabled) plus.focus();
    minus.disabled = minDisabled;
    plus.disabled = maxDisabled;
    minus.setAttribute('aria-label', 'Decrease ' + what);
    plus.setAttribute('aria-label', 'Increase ' + what);
  }

  function refreshWidget() {
    var host = document.getElementById('mts-root');
    if (!host) return;
    setRadios(host.querySelector('.mts-themes'), currentTheme);
    setRadios(host.querySelector('.mts-segment'), appearanceMode);
    var off = currentTheme === 'off';
    host.classList.toggle('mts-theme-off', off);
    if (off) {
      setStepper('fs', '—', true, true, 'text size');
      setStepper('w', '—', true, true, 'maximum content width');
    } else {
      // 실제 적용 값을 보여준다 — 오프셋(±px)보다 사용자가 바로 이해하는 단위.
      // 폭은 본문 단의 최대 폭 = --mts-measure + 오프셋. body는 border-box(mts.css 명시)라 computed
      // max-width에서 좌우 패딩을 뺀다(content-box 분기는 방어용). 패널이 더 좁으면 실제 단은
      // 패널에 맞춰 줄어드므로 라벨이 "Max width"다
      var bs = getComputedStyle(document.body);
      var fs = parseFloat(bs.fontSize);
      var maxWidth = parseFloat(bs.maxWidth) -
        (bs.boxSizing === 'border-box' ? parseFloat(bs.paddingLeft) + parseFloat(bs.paddingRight) : 0);
      setStepper('fs', isNaN(fs) ? '—' : (Math.round(fs * 2) / 2) + 'px',
        fsOffset <= FS_MIN, fsOffset >= FS_MAX, 'text size');
      setStepper('w', isNaN(maxWidth) ? '—' : Math.round(maxWidth) + 'px',
        wOffset <= W_MIN, wOffset >= W_MAX, 'maximum content width');
    }
  }

  // ---------- 열기/닫기 ----------

  function isOpen() {
    var panel = document.getElementById('mts-panel');
    return !!panel && !panel.hidden;
  }

  function setOpen(open, focusTarget) {
    var panel = document.getElementById('mts-panel');
    var button = document.getElementById('mts-aa');
    if (!panel || !button) return;
    panel.hidden = !open;
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.getElementById('mts-root').classList.toggle('mts-open', open);
    if (open) {
      refreshWidget();
      var checked = panel.querySelector('.mts-themes [aria-checked="true"]');
      if (checked) checked.focus();
    } else if (focusTarget) {
      focusTarget.focus();
    }
  }

  function ensureWidget() {
    if (document.getElementById('mts-root')) return;
    // lang=en: 위젯 라벨은 영어 — 문서 lang(ko)을 상속하면 스크린리더가 한국어 음성으로 읽는다
    var host = el('div', { id: 'mts-root', lang: 'en' });
    // 이름은 보이는 글자(Aa)로 시작한다 — 음성 제어는 화면에 보이는 글자로 버튼을 부른다(WCAG 2.5.3)
    var button = el('button', {
      id: 'mts-aa', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false',
      'aria-controls': 'mts-panel', 'aria-label': 'Aa, Markdown theme settings',
      title: 'Markdown theme — theme, text size, width, appearance'
    }, 'Aa');
    button.addEventListener('click', function () { setOpen(!isOpen()); });
    host.appendChild(button);
    host.appendChild(buildPanel());
    // Esc는 문서 수준에서 받는다 — 포커스가 body로 빠진 경우에도 열린 패널을 닫는다
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) {
        e.preventDefault();
        setOpen(false, button);
      }
    }, true);
    // 비모달: 위젯 밖을 누르거나 포커스가 위젯 밖으로 나가면 닫는다
    document.addEventListener('mousedown', function (e) {
      if (isOpen() && !host.contains(e.target)) setOpen(false);
    }, true);
    // relatedTarget이 없으면(문서 끝으로 Tab 등) 다음 틱에 실제 포커스 위치로 판단한다.
    // 창이 포커스를 잃을 때(IDE 다른 패널로 이동)는 activeElement가 위젯 안에 남아 닫히지 않는다
    host.addEventListener('focusout', function (e) {
      if (!isOpen()) return;
      if (e.relatedTarget) {
        if (!host.contains(e.relatedTarget)) setOpen(false);
        return;
      }
      setTimeout(function () {
        if (isOpen() && !host.contains(document.activeElement)) setOpen(false);
      }, 0);
    });
    root.appendChild(host);
    refreshWidget();
  }

  if (initial !== local) writeLocal(initial); // IDE 값으로 시작 — 미러를 맞춘다
  applyAppearance();
  applyFsOffset();
  applyWOffset();
  applyTheme(initial.theme);

  // 위젯은 <html> 직속이라 본문 incremental 패치에 제거되지 않는다 — 1회 부착으로 충분.
  // 본문은 로드 뒤에 패치로 채워지므로 언어는 준비 시점에 다시 판정하고 이후 변경을 감시한다
  function onReady() {
    ensureWidget();
    applyLang();
    watchLang();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady);
  } else {
    onReady();
  }
})();
