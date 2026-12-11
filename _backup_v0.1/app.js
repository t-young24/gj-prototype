/* ==========================================================
   GJ Insight 프로토타입 스크립트
   - 해시 라우팅: #/ (메인)  #/home  #/search?q=  #/briefing  #/my  #/trend
   - 모든 공고는 예시 데이터입니다.
   ========================================================== */

// ---------------- 유틸 ----------------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);
const addDays = (n) => { const d = new Date(TODAY); d.setDate(d.getDate() + n); return d; };
const fmt = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일`;
const fmtFull = (d) => `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${"일월화수목금토"[d.getDay()]})`;
const catClass = (c) => "tag-" + c.replace("·", "");
const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));

const store = {
  get(k, def) { try { const v = localStorage.getItem("gj_" + k); return v ? JSON.parse(v) : def; } catch { return def; } },
  set(k, v) { try { localStorage.setItem("gj_" + k, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } },
};

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2200);
}

// ---------------- 예시 데이터 ----------------
const NOTICES = [
  { id: 1, title: "2027 예비창업자 사업화 지원 참여자 모집", org: "광주광역시", cat: "창업", target: "광주 거주 만 39세 이하 예비창업자", support: "최대 2,000만 원 사업화 자금 + 1:1 멘토링", end: 9, posted: 3, tags: ["청년", "예비창업", "졸업"], views: 1820,
    summary: ["지역 청년의 아이디어 사업화를 돕기 위한 지원사업입니다.", "광주에 사는 만 39세 이하 예비창업자에게 최대 2,000만 원과 멘토링을 지원합니다.", "온라인 접수이며 사업계획서 등 3종 서류가 필요합니다."],
    docs: ["사업계획서(지정 양식)", "주민등록초본", "개인정보 수집·이용 동의서"],
    evidence: "신청자격: 공고일 기준 광주광역시에 주민등록이 되어 있는 만 39세 이하 예비창업자 (예시 문구)",
    change: { field: "마감일", shift: 5 } },
  { id: 2, title: "청년 창업공간 입주기업 모집", org: "광주테크노파크", cat: "창업", target: "업력 3년 이내 창업기업", support: "사무공간 1년 무상 + 시제품 제작 지원", end: 4, posted: 6, tags: ["사업자", "청년"], views: 960,
    summary: ["초기 창업기업에 업무 공간을 제공하는 사업입니다.", "업력 3년 이내 기업에 사무공간을 1년간 무상으로 제공합니다.", "발표 평가가 있으며 입주 후 시제품 제작도 지원합니다."],
    docs: ["입주신청서", "사업자등록증명", "사업계획서"], evidence: "지원대상: 공고일 기준 업력 3년 이내 창업기업 (예시 문구)" },
  { id: 3, title: "중소기업 수출 바우처 지원", org: "광주테크노파크", cat: "기업지원", target: "광주 소재 수출 희망 중소기업", support: "해외 마케팅 비용 최대 70% 지원", end: 16, posted: 2, tags: ["사업자", "제조"], views: 640,
    summary: ["지역 중소기업의 해외 진출을 돕는 바우처 사업입니다.", "광주 소재 중소기업에 해외 마케팅 비용의 최대 70%를 지원합니다.", "서류 평가 후 선정되며 자부담금이 있습니다."],
    docs: ["신청서", "사업자등록증명", "재무제표(최근 1년)", "수출실적 증빙(해당 시)"], evidence: "지원내용: 해외 마케팅 비용의 70% 이내 지원, 자부담 30% (예시 문구)" },
  { id: 4, title: "소상공인 온라인 판로 지원 (라이브커머스)", org: "광주 북구", cat: "기업지원", target: "북구 소재 소상공인", support: "라이브커머스 교육 + 방송 촬영 지원", end: 2, posted: 8, tags: ["소상공인", "사업자"], views: 1210,
    summary: ["가게의 온라인 판매를 돕는 교육·촬영 지원 사업입니다.", "북구 소상공인에게 라이브커머스 교육과 방송 촬영을 지원합니다.", "선착순 30곳이며 마감이 임박했습니다."],
    docs: ["참가신청서", "사업자등록증 사본"], evidence: "모집인원: 30개 업체 (선착순) (예시 문구)" },
  { id: 5, title: "청년 일자리 연계 인턴십 참여자 모집", org: "광주광역시", cat: "일자리", target: "미취업 청년 (만 18~39세)", support: "3개월 인턴십 · 월 230만 원", end: 12, posted: 1, tags: ["청년", "졸업", "구직"], views: 2410,
    summary: ["지역 기업과 청년을 연결하는 인턴십 사업입니다.", "미취업 청년에게 3개월간 월 230만 원 수준의 인턴 근무를 지원합니다.", "참여 후 정규직 전환 기회가 있습니다."],
    docs: ["참여신청서", "주민등록초본", "최종학력 증명서", "고용보험 미가입 확인서"], evidence: "참여기간: 3개월, 급여: 월 230만 원 내외 (예시 문구)" },
  { id: 6, title: "전입 청년 정착 지원금", org: "광주 광산구", cat: "생활·복지", target: "최근 1년 내 광산구로 전입한 청년", support: "1회 50만 원 지역화폐 지급", end: 20, posted: 4, tags: ["이사", "청년"], views: 1530,
    summary: ["새로 이사 온 청년의 정착을 돕는 지원금입니다.", "최근 1년 내 전입한 청년에게 지역화폐 50만 원을 1회 지급합니다.", "행정복지센터 방문 또는 온라인으로 신청합니다."],
    docs: ["신청서", "주민등록등본", "신분증 사본"], evidence: "지원대상: 신청일 기준 1년 이내 전입한 만 19~39세 (예시 문구)" },
  { id: 7, title: "시민 AI 기초 무료 교육 (야간반)", org: "광주 동구", cat: "교육·문화", target: "광주 시민 누구나", support: "8주 무료 교육 + 수료증", end: 6, posted: 5, tags: ["교육", "구직", "졸업"], views: 870,
    summary: ["시민 대상 인공지능 기초 교육 프로그램입니다.", "광주 시민 누구나 8주 과정을 무료로 들을 수 있습니다.", "선착순 40명이며 노트북 대여가 가능합니다."],
    docs: ["온라인 신청서"], evidence: "교육대상: 광주광역시 거주 또는 재직 시민 (예시 문구)" },
  { id: 8, title: "소공인 작업환경 개선 지원", org: "광주 서구", cat: "기업지원", target: "서구 소재 제조 소공인", support: "작업환경 개선비 최대 500만 원", end: -3, posted: 20, tags: ["사업자", "제조", "소상공인"], views: 410,
    summary: ["제조 소공인의 작업장 환경을 개선하는 사업입니다.", "서구 소공인에게 개선비를 최대 500만 원 지원합니다.", "접수가 마감되었습니다."],
    docs: ["신청서", "사업자등록증명", "견적서"], evidence: "지원한도: 업체당 500만 원 이내 (예시 문구)" },
  { id: 9, title: "외국인 주민 한국어·생활 안내 교실", org: "광주 광산구", cat: "교육·문화", target: "광산구 거주 외국인 주민", support: "무료 한국어 수업 + 생활 정보 통역 안내", end: 25, posted: 2, tags: ["이주", "교육"], views: 380,
    summary: ["외국인 주민의 정착을 돕는 교육 프로그램입니다.", "광산구 외국인 주민에게 한국어와 생활 정보를 무료로 안내합니다.", "러시아어·베트남어 통역이 지원됩니다(예시)."],
    docs: ["신청서", "외국인등록증 사본"], evidence: "대상: 광산구 거주 외국인 주민 및 그 가족 (예시 문구)" },
  { id: 10, title: "여성 1인 창업자 마케팅 컨설팅", org: "광주 남구", cat: "창업", target: "남구 소재 여성 1인 사업자", support: "1:1 마케팅 컨설팅 4회", end: 1, posted: 10, tags: ["사업자", "소상공인"], views: 520,
    summary: ["여성 1인 창업자의 홍보·판로를 돕는 컨설팅입니다.", "남구 여성 1인 사업자에게 1:1 마케팅 컨설팅을 4회 제공합니다.", "내일 마감되니 서둘러 신청하세요."],
    docs: ["신청서", "사업자등록증 사본"], evidence: "지원대상: 대표자가 여성인 1인 사업자 (예시 문구)" },
];
NOTICES.forEach((n) => { n.endDate = addDays(n.end); n.postedDate = addDays(-n.posted); });

const CATS = [
  { name: "창업", em: "🚀", desc: "예비·초기 창업" },
  { name: "기업지원", em: "🏢", desc: "자금·수출·판로" },
  { name: "일자리", em: "💼", desc: "인턴·취업 연계" },
  { name: "생활·복지", em: "🏠", desc: "주거·정착 지원" },
  { name: "교육·문화", em: "📚", desc: "무료 강좌·행사" },
];
const EVENTS = [
  { tag: "이사", em: "📦", title: "이사 왔어요", desc: "전입 지원" },
  { tag: "졸업", em: "🎓", title: "졸업했어요", desc: "취업·교육" },
  { tag: "예비창업", em: "💡", title: "창업 준비 중", desc: "사업화 자금" },
  { tag: "사업자", em: "🧾", title: "사업자 냈어요", desc: "초기기업 지원" },
  { tag: "소상공인", em: "🏪", title: "가게 운영 중", desc: "판로·환경개선" },
  { tag: "이주", em: "🌏", title: "외국인 주민", desc: "언어·생활 안내" },
];

// ---------------- 상태 ----------------
const state = {
  user: store.get("user", null),
  saved: store.get("saved", {}), // { id: "관심" | "준비 중" | "신청 완료" | "결과 대기" }
  profile: store.get("profile", null), // 진단 결과
  checks: store.get("checks", {}), // { "id-idx": true }
  alert: store.get("alert", "조용히"),
};
const persist = () => { store.set("saved", state.saved); store.set("checks", state.checks); store.set("profile", state.profile); store.set("alert", state.alert); store.set("user", state.user); };

// ---------------- 공고 헬퍼 ----------------
function dday(n) {
  const d = Math.round((n.endDate - TODAY) / 86400000);
  if (d < 0) return { text: "마감", cls: "closed", d };
  if (d === 0) return { text: "D-DAY", cls: "urgent", d };
  return { text: "D-" + d, cls: d <= 3 ? "urgent" : "", d };
}
function matchLevel(n) {
  if (!state.profile) return null;
  const p = state.profile;
  let s = 0;
  if (p.tags.some((t) => n.tags.includes(t))) s += 2;
  if (p.interest === n.cat) s += 1;
  if (n.target.includes("누구나")) s += 1;
  if (s >= 2) return { cls: "ok", text: "● 해당 가능성 높음" };
  if (s === 1) return { cls: "check", text: "◐ 조건 확인 필요" };
  return null;
}

function cardHTML(n) {
  const dd = dday(n);
  const saved = state.saved[n.id];
  const m = matchLevel(n);
  return `
  <article class="ncard">
    <div class="ncard-top">
      <span class="tag ${catClass(n.cat)}">${n.cat}</span>
      <span class="dday ${dd.cls}">${dd.text}</span>
    </div>
    <div>
      <h3>${esc(n.title)}</h3>
      <div class="org">${esc(n.org)} · 게시 ${fmt(n.postedDate)}${n.change ? ' · <span class="badge-change">📌 마감 연장</span>' : ""}</div>
    </div>
    <dl class="three">
      <div><dt>누가</dt><dd>${esc(n.target)}</dd></div>
      <div><dt>뭘 받나</dt><dd>${esc(n.support)}</dd></div>
      <div><dt>언제까지</dt><dd>${fmt(n.endDate)} 마감</dd></div>
    </dl>
    ${m ? `<span class="match ${m.cls}">${m.text}</span>` : ""}
    <div class="ncard-act">
      <button class="star ${saved ? "on" : ""}" data-save="${n.id}" aria-label="관심 공고 저장">${saved ? "★" : "☆"}</button>
      <button class="btn btn-soft btn-sm" data-detail="${n.id}">자세히 보기</button>
    </div>
  </article>`;
}

// ---------------- 라우팅 ----------------
function parseHash() {
  const h = location.hash.replace(/^#/, "") || "/";
  const [path, qs] = h.split("?");
  return { path, params: new URLSearchParams(qs || "") };
}

function route() {
  closeDrawer(); closeProfile();
  const { path, params } = parseHash();
  const isLanding = path === "/" || path === "";
  $("#landing").classList.toggle("hidden", !isLanding);
  $("#app").classList.toggle("hidden", isLanding);
  document.body.classList.toggle("in-app", !isLanding);
  renderAvatar();
  if (isLanding) return;

  const page = path.replace("/", "") || "home";
  $$(".page").forEach((p) => p.classList.remove("active"));
  $$(".tabs a").forEach((a) => a.classList.toggle("active", a.dataset.tab === page));
  const el = $("#page-" + page) || $("#page-home");
  el.classList.add("active");
  ({ home: renderHome, search: () => renderSearch(params), briefing: renderBriefing, my: renderMy, trend: renderTrend }[page] || renderHome)();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

// ---------------- 홈 ----------------
function renderHome() {
  const open = NOTICES.filter((n) => dday(n).d >= 0);
  const urgent = open.filter((n) => dday(n).d <= 7).sort((a, b) => a.end - b.end);
  const newCount = NOTICES.filter((n) => n.posted <= 7).length;
  const name = state.user ? state.user.name + "님" : "반가워요";
  $("#page-home").innerHTML = `
    <section class="hero">
      <div class="pill-badge"><span class="dot"></span>${fmtFull(TODAY)}</div>
      <h1>${name}, 이번 주 광주에 새 공고 ${newCount}건이 올라왔어요</h1>
      <p>지금 상황을 고르거나 3분 진단을 하면, 나에게 맞는 공고만 골라 드려요.</p>
      <div class="btns">
        <button class="btn btn-primary js-diag">🧭 3분 진단 시작</button>
        <a class="btn btn-ghost" href="#/briefing">📰 오늘의 브리핑</a>
      </div>
    </section>
    <div class="stats">
      <div class="stat"><b>${newCount}건</b><span>이번 주 신규 공고</span></div>
      <div class="stat"><b>${urgent.length}건</b><span>7일 안에 마감</span></div>
      <div class="stat"><b>${Object.keys(state.saved).length}건</b><span>내가 저장한 공고</span></div>
    </div>

    <div class="section-title"><h2>지금 내 상황은?</h2><span class="muted">상황을 누르면 관련 공고만 보여요</span></div>
    <div class="events">
      ${EVENTS.map((e) => `<button class="event" data-event="${e.tag}"><span class="em">${e.em}</span><b>${e.title}</b><small>${e.desc}</small></button>`).join("")}
    </div>

    <div class="section-title"><h2>⏰ 마감 임박</h2><a href="#/search?sort=end">전체 보기 →</a></div>
    <div class="grid">${urgent.slice(0, 3).map(cardHTML).join("")}</div>

    <div class="section-title"><h2>분야별로 찾기</h2></div>
    <div class="cats">
      ${CATS.map((c) => `<button class="cat" data-cat="${c.name}"><span class="tag ${catClass(c.name)}">${c.em} ${c.name}</span><b>${NOTICES.filter((n) => n.cat === c.name && dday(n).d >= 0).length}건 모집 중</b><small>${c.desc}</small></button>`).join("")}
    </div>`;
}

// ---------------- 공고 찾기 ----------------
function renderSearch(params) {
  const q = params.get("q") || "";
  const tag = params.get("tag") || "";
  const catParam = params.get("cat") || "";
  const sort = params.get("sort") || "new";
  const el = $("#page-search");
  el.innerHTML = `
    <div class="page-head">
      <h1>공고 찾기</h1>
      <p>광주광역시·구청·유관기관 공고를 AI가 정리했어요. ${tag ? `<b>‘${EVENTS.find((e) => e.tag === tag)?.title || tag}’</b> 상황에 맞는 공고를 보여 드려요.` : ""}</p>
    </div>
    <div class="search-big">
      <form class="searchbar js-search-form" autocomplete="off">
        <svg class="sb-icon" width="20" height="20" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" fill="none"/><path d="M20 20l-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        <input type="search" name="q" value="${esc(q)}" placeholder="공고명, 기관, 대상으로 검색" />
        <button class="btn btn-primary btn-sm">검색</button>
      </form>
    </div>
    <div class="search-layout">
      <aside class="filters">
        <h4>분야</h4>
        ${CATS.map((c) => `<label><input type="checkbox" class="f-cat" value="${c.name}" ${!catParam || catParam === c.name ? "checked" : ""}/> ${c.em} ${c.name}</label>`).join("")}
        <h4>모집 상태</h4>
        <label><input type="radio" name="f-status" value="open" checked /> 모집 중</label>
        <label><input type="radio" name="f-status" value="urgent" /> 7일 내 마감</label>
        <label><input type="radio" name="f-status" value="all" /> 마감 포함 전체</label>
        <h4>기관</h4>
        <select class="f-org">
          <option value="">전체 기관</option>
          ${[...new Set(NOTICES.map((n) => n.org))].map((o) => `<option>${o}</option>`).join("")}
        </select>
        <h4>내 조건</h4>
        <label><input type="checkbox" class="f-match" ${state.profile ? "" : "disabled"} /> 해당 가능성 있는 공고만</label>
        ${state.profile ? "" : `<button class="btn btn-soft btn-sm js-diag" style="margin-top:8px;width:100%">3분 진단 하기</button>`}
      </aside>
      <section>
        <div class="result-bar">
          <span><b class="js-count">0</b>건의 공고</span>
          <select class="f-sort">
            <option value="new" ${sort === "new" ? "selected" : ""}>최신순</option>
            <option value="end" ${sort === "end" ? "selected" : ""}>마감 임박순</option>
            <option value="views" ${sort === "views" ? "selected" : ""}>인기순</option>
          </select>
        </div>
        <div class="grid js-results"></div>
      </section>
    </div>`;

  const apply = () => {
    const cats = $$(".f-cat:checked", el).map((i) => i.value);
    const status = $("input[name=f-status]:checked", el).value;
    const org = $(".f-org", el).value;
    const onlyMatch = $(".f-match", el).checked;
    const srt = $(".f-sort", el).value;
    let list = NOTICES.filter((n) => {
      const d = dday(n).d;
      if (!cats.includes(n.cat)) return false;
      if (status === "open" && d < 0) return false;
      if (status === "urgent" && (d < 0 || d > 7)) return false;
      if (org && n.org !== org) return false;
      if (tag && !n.tags.includes(tag)) return false;
      if (onlyMatch && !matchLevel(n)) return false;
      if (q) {
        const hay = [n.title, n.org, n.cat, n.target, n.support, ...n.tags].join(" ");
        if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
      }
      return true;
    });
    list.sort((a, b) => (srt === "end" ? a.end - b.end : srt === "views" ? b.views - a.views : a.posted - b.posted));
    $(".js-count", el).textContent = list.length;
    $(".js-results", el).innerHTML = list.length
      ? list.map(cardHTML).join("")
      : `<div class="empty">🔍 조건에 맞는 공고가 없어요.<br/>검색어를 바꾸거나 필터를 넓혀 보세요.<br/><small>이 검색어는 ‘정책 사각지대’ 분석에 익명으로 반영돼요.</small></div>`;
  };
  el.onchange = apply;
  apply();
}

// ---------------- 상세 모달 ----------------
function openDetail(id) {
  const n = NOTICES.find((x) => x.id === +id);
  if (!n) return;
  const dd = dday(n);
  openModal(`
    <div class="ncard-top" style="justify-content:flex-start;gap:8px">
      <span class="tag ${catClass(n.cat)}">${n.cat}</span><span class="dday ${dd.cls}">${dd.text}</span>
    </div>
    <h2>${esc(n.title)}</h2>
    <div class="org">${esc(n.org)} · 게시 ${fmt(n.postedDate)} · 조회 ${n.views.toLocaleString()}</div>
    ${n.change ? `<div class="change">📌 <b>변경 알림</b> · ${n.change.field}이 <s>${fmt(addDays(n.end - n.change.shift))}</s> → <b>${fmt(n.endDate)}</b>로 연장되었어요.</div>` : ""}
    <div class="ai-box">
      <div class="label">✨ AI 3줄 요약 · 참고용</div>
      <ol>${n.summary.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
    </div>
    <table class="kv">
      <tr><th>지원 대상</th><td>${esc(n.target)}</td></tr>
      <tr><th>지원 내용</th><td>${esc(n.support)}</td></tr>
      <tr><th>신청 기간</th><td>${fmt(n.postedDate)} ~ ${fmt(n.endDate)}</td></tr>
      <tr><th>키워드</th><td>${n.tags.map((t) => "#" + t).join(" ")}</td></tr>
    </table>
    <h4>📄 원문 근거</h4>
    <p class="quote">${esc(n.evidence)}</p>
    <h4>✅ 준비서류 체크리스트</h4>
    <div class="checklist">
      ${n.docs.map((d, i) => `<label><input type="checkbox" data-check="${n.id}-${i}" ${state.checks[n.id + "-" + i] ? "checked" : ""}/> ${esc(d)}</label>`).join("")}
    </div>
    <div class="modal-actions">
      <button class="btn btn-primary btn-sm" data-save="${n.id}">${state.saved[n.id] ? "★ 저장됨" : "☆ 관심 공고 저장"}</button>
      <button class="btn btn-ghost btn-sm" data-ics="${n.id}">📅 캘린더에 추가</button>
      <button class="btn btn-ghost btn-sm" data-card="${n.id}">🖼 카드 이미지 저장</button>
      <button class="btn btn-ghost btn-sm" data-share="${n.id}">🔗 공유 링크 복사</button>
      <button class="btn btn-ghost btn-sm" onclick="toast('원문 페이지로 이동합니다 (프로토타입)')">원문 보기 ↗</button>
    </div>`);
}

// ---------------- 브리핑(신문) ----------------
function renderBriefing() {
  const open = NOTICES.filter((n) => dday(n).d >= 0);
  const top = [...open].sort((a, b) => b.views - a.views);
  const head = top[0];
  const rest = top.slice(1, 5);
  const urgent = [...open].sort((a, b) => a.end - b.end).slice(0, 4);
  $("#page-briefing").innerHTML = `
    <div class="page-head">
      <h1>오늘의 브리핑</h1>
      <p>매일 아침, 광주 공고를 신문처럼 한 장으로 정리해요. 카드 이미지로 저장하거나 인스타에 올릴 수 있어요.</p>
    </div>
    <div class="paper-actions">
      <button class="btn btn-ghost btn-sm js-brief-card">🖼 오늘의 카드 이미지 만들기</button>
      <button class="btn btn-primary btn-sm js-brief-insta">📷 인스타 게시 미리보기</button>
    </div>
    <article class="paper">
      <div class="masthead">
        <div class="kicker">GWANGJU PUBLIC NOTICE DAILY</div>
        <h1>GJ 데일리 브리핑</h1>
        <div class="meta"><span>${fmtFull(TODAY)}</span><span>오늘의 공고 ${open.length}건</span><span>AI 정리 · 예시 데이터</span></div>
      </div>
      <div class="paper-grid">
        <div>
          <div class="headline">
            <span class="tag ${catClass(head.cat)}">오늘의 주목 공고 · ${head.cat}</span>
            <h2 data-detail="${head.id}" style="cursor:pointer">${esc(head.title)}</h2>
            <p><b>${esc(head.org)}</b> — ${esc(head.summary[0])} ${esc(head.summary[1])}</p>
            <p>${esc(head.summary[2])} 마감은 <b>${fmt(head.endDate)}</b>입니다.</p>
          </div>
          <div class="cols">
            ${rest.map((n) => `<div class="article"><span class="tag ${catClass(n.cat)}">${n.cat}</span><h3 data-detail="${n.id}">${esc(n.title)}</h3><p>${esc(n.summary[1])} <span class="muted">· ${fmt(n.endDate)} 마감</span></p></div>`).join("")}
          </div>
        </div>
        <aside>
          <div class="sidebox"><h4>⏰ 마감 임박</h4><ul>${urgent.map((n) => `<li data-detail="${n.id}">${esc(n.title)} <b>(${dday(n).text})</b></li>`).join("")}</ul></div>
          <div class="sidebox"><h4>📊 오늘의 숫자</h4><div class="bignum">${open.length}건</div><p class="muted" style="margin:4px 0 0">지금 신청할 수 있는 광주 공고</p></div>
          <div class="sidebox"><h4>💡 이런 분께 추천</h4><ul><li data-event="졸업">막 졸업한 청년</li><li data-event="이사">광주로 이사 온 분</li><li data-event="소상공인">가게를 운영하는 사장님</li></ul></div>
        </aside>
      </div>
    </article>`;
}

// ---------------- 내 공고함 ----------------
const COLS = ["관심", "준비 중", "신청 완료", "결과 대기"];
function renderMy() {
  const el = $("#page-my");
  if (!state.user) {
    el.innerHTML = `
      <div class="lock">
        <div class="em">⭐</div>
        <h2>로그인하면 내 공고함을 쓸 수 있어요</h2>
        <p class="muted">공고 보기와 검색은 로그인 없이도 가능해요.</p>
        <ul><li>✔ 관심 공고 저장 + 단계별 관리</li><li>✔ 마감 D-3 · D-1 카톡 알림</li><li>✔ 내 조건 한 번 입력 → 모든 공고에 자동 표시</li></ul>
        <button class="btn btn-primary js-login">카카오로 3초 만에 시작하기</button>
      </div>`;
    return;
  }
  const items = Object.entries(state.saved).map(([id, st]) => ({ n: NOTICES.find((x) => x.id === +id), st })).filter((x) => x.n);
  const p = state.profile;
  el.innerHTML = `
    <div class="my-head">
      <div class="page-head"><h1>${esc(state.user.name)}님의 공고함</h1><p>저장한 공고를 단계별로 관리하세요.</p></div>
      <div><span class="muted" style="font-size:14px">알림 강도</span>
        ${["조용히", "보통", "적극적"].map((a) => `<button class="chip ${state.alert === a ? "active" : ""}" data-alert="${a}">${a === "조용히" ? "🔕" : a === "보통" ? "🔔" : "📢"} ${a}</button>`).join(" ")}
      </div>
    </div>
    <div class="profile-card">
      <b style="color:var(--ink)">내 조건</b>
      ${p ? Object.entries(p.labels).map(([k, v]) => `<span class="chip">${k}: ${v}</span>`).join("") : `<span class="muted">아직 입력하지 않았어요</span>`}
      <button class="btn btn-soft btn-sm js-diag" style="margin-left:auto">${p ? "조건 수정" : "3분 진단으로 입력"}</button>
    </div>
    ${items.length ? "" : `<div class="empty" style="margin-top:18px">아직 저장한 공고가 없어요. 공고 카드의 ☆ 버튼을 눌러 보세요.<br/><a class="btn btn-soft btn-sm" style="margin-top:12px" href="#/search">공고 찾으러 가기</a></div>`}
    <div class="kanban">
      ${COLS.map((c, ci) => {
        const list = items.filter((x) => x.st === c);
        return `<div class="col"><h4>${c}<span>${list.length}</span></h4>
          ${list.map(({ n }) => {
            const done = n.docs.filter((_, i) => state.checks[n.id + "-" + i]).length;
            return `<div class="kitem">
              <span class="dday ${dday(n).cls}">${dday(n).text}</span>
              <b data-detail="${n.id}" style="cursor:pointer">${esc(n.title)}</b>
              <span class="muted" style="font-size:12px">서류 ${done}/${n.docs.length} 준비</span>
              <div class="row">
                ${ci > 0 ? `<button data-move="${n.id}" data-to="${COLS[ci - 1]}">← 이전</button>` : ""}
                ${ci < 3 ? `<button data-move="${n.id}" data-to="${COLS[ci + 1]}">다음 →</button>` : ""}
                <button data-save="${n.id}">삭제</button>
              </div></div>`;
          }).join("")}
        </div>`;
      }).join("")}
    </div>`;
}

// ---------------- 동향 분석 ----------------
function renderTrend() {
  const months = ["7월", "8월", "9월", "10월", "11월", "12월"];
  const vals = [38, 52, 47, 61, 74, 58];
  const max = Math.max(...vals);
  const counts = CATS.map((c) => ({ ...c, v: NOTICES.filter((n) => n.cat === c.name).length }));
  const colors = ["#8b80ff", "#5ec8d1", "#ffb366", "#f58fb6", "#7bc47f"];
  const total = counts.reduce((s, c) => s + c.v, 0);
  let acc = 0;
  const conic = counts.map((c, i) => { const a = acc; acc += (c.v / total) * 360; return `${colors[i]} ${a}deg ${acc}deg`; }).join(",");
  const gaps = [["1인 가구 반려동물", 128], ["프리랜서 지원금", 96], ["야간 돌봄", 74], ["중장년 재취업 교육", 61], ["청년 마음건강", 55]];
  $("#page-trend").innerHTML = `
    <div class="page-head"><h1>동향 분석</h1><p>광주 공고의 흐름과, 시민이 찾았지만 공고가 없었던 ‘정책 사각지대’를 보여 줘요. (예시 수치)</p></div>
    <div class="trend-grid">
      <div class="panel">
        <h3>월별 신규 공고 수</h3><div class="sub">막대를 누르면 해당 월 공고로 이동 (프로토타입)</div>
        <div class="bars">${vals.map((v, i) => `<div class="bar" data-month="${months[i]}"><em>${v}</em><i style="height:${(v / max) * 100}%"></i><small>${months[i]}</small></div>`).join("")}</div>
      </div>
      <div class="panel">
        <h3>분야별 비중</h3><div class="sub">현재 수집된 공고 기준</div>
        <div class="donut-wrap">
          <div class="donut" style="background:conic-gradient(${conic})"></div>
          <ul class="legend">${counts.map((c, i) => `<li><i style="background:${colors[i]}"></i>${c.name} <b>${c.v}</b></li>`).join("")}</ul>
        </div>
      </div>
      <div class="panel">
        <h3>🔍 정책 사각지대 TOP 5</h3><div class="sub">최근 30일, 많이 검색됐지만 광주 공고가 0건인 키워드</div>
        <ul class="gap-list">${gaps.map(([k, v], i) => `<li><span><b>${i + 1}.</b> ${k}</span><span>${v}회 검색 · <span class="zero">공고 0건</span></span></li>`).join("")}</ul>
      </div>
      <div class="panel">
        <h3>🔁 매년 이맘때 나오는 공고</h3><div class="sub">작년 같은 시기 공고 기준 예고</div>
        <ul class="gap-list">
          <li><span>1월 · 청년 월세 지원</span><span class="muted">작년 1/8 공고</span></li>
          <li><span>2월 · 예비창업패키지</span><span class="muted">작년 2/14 공고</span></li>
          <li><span>3월 · 소상공인 경영개선</span><span class="muted">작년 3/3 공고</span></li>
        </ul>
        <button class="btn btn-soft btn-sm" style="margin-top:12px" onclick="toast('예고 알림을 신청했어요 (프로토타입)')">🔔 예고 알림 받기</button>
      </div>
    </div>`;
}

// ---------------- 3분 진단 ----------------
const DIAG = [
  { key: "신분", q: "지금 어떤 상황이세요?", opts: [["학생", ["교육"]], ["구직 중", ["구직", "졸업"]], ["예비창업자", ["예비창업", "청년"]], ["사업자", ["사업자"]], ["가게 사장님", ["소상공인", "사업자"]], ["기타", []]] },
  { key: "나이", q: "나이대를 골라 주세요", opts: [["10대", []], ["20대", ["청년"]], ["30대", ["청년"]], ["40대 이상", []]] },
  { key: "지역", q: "어디에 사세요?", opts: [["동구", []], ["서구", []], ["남구", []], ["북구", []], ["광산구", []], ["광주 외", []]] },
  { key: "관심", q: "가장 관심 있는 분야는?", opts: CATS.map((c) => [c.name, []]) },
  { key: "최근", q: "최근에 이런 일이 있었나요?", opts: [["이사 왔어요", ["이사"]], ["졸업했어요", ["졸업"]], ["외국인 주민이에요", ["이주"]], ["해당 없음", []]] },
];
function openDiag(step = 0, acc = { tags: [], labels: {} }) {
  if (step >= DIAG.length) {
    const interest = acc.labels["관심"];
    state.profile = { tags: [...new Set(acc.tags)], labels: acc.labels, interest };
    persist();
    const res = NOTICES.filter((n) => dday(n).d >= 0).map((n) => ({ n, m: matchLevel(n) })).filter((x) => x.m);
    openModal(`
      <div class="steps">${DIAG.map(() => `<i class="on"></i>`).join("")}</div>
      <h2>🎉 해당 가능성이 있는 공고 ${res.length}건을 찾았어요</h2>
      <p class="muted">확정 판정이 아니라 가능성 안내예요. 신청 전 원문을 꼭 확인하세요.</p>
      <div style="display:grid;gap:10px;margin-top:16px">
        ${res.map(({ n, m }) => `<button class="kitem" style="text-align:left" data-detail="${n.id}"><span class="match ${m.cls}">${m.text}</span><b>${esc(n.title)}</b><span class="muted" style="font-size:13px">${esc(n.org)} · ${dday(n).text}</span></button>`).join("") || `<div class="empty">지금 열린 공고 중에는 없어요. 알림을 켜 두면 새 공고가 뜰 때 알려 드려요.</div>`}
      </div>
      <div class="modal-actions">
        <a class="btn btn-primary btn-sm" href="#/search" onclick="closeModal()">전체 결과 보기</a>
        ${state.user ? "" : `<button class="btn btn-ghost btn-sm js-login">로그인하고 조건 저장하기</button>`}
      </div>`);
    route();
    return;
  }
  const s = DIAG[step];
  openModal(`
    <div class="steps">${DIAG.map((_, i) => `<i class="${i <= step ? "on" : ""}"></i>`).join("")}</div>
    <span class="muted" style="font-size:13px">3분 진단 · ${step + 1}/${DIAG.length}</span>
    <h2>${s.q}</h2>
    <div class="opts" style="margin-top:16px">
      ${s.opts.map(([label], i) => `<button class="opt" data-diag-opt="${i}">${label}</button>`).join("")}
    </div>
    <p class="muted" style="font-size:12px;margin-top:16px">🔒 입력한 내용은 이 기기에만 저장돼요.</p>`);
  $$("[data-diag-opt]").forEach((b) => b.addEventListener("click", () => {
    const [label, tags] = s.opts[+b.dataset.diagOpt];
    acc.labels[s.key] = label;
    acc.tags.push(...tags);
    openDiag(step + 1, acc);
  }));
}

// ---------------- 로그인 / 프로필 ----------------
function renderAvatar() {
  $$(".js-profile").forEach((a) => {
    a.textContent = state.user ? state.user.name.slice(-2) : "?";
    a.classList.toggle("guest", !state.user);
  });
}
function openLogin() {
  closeProfile();
  openModal(`
    <h2>GJ Insight 시작하기</h2>
    <p class="muted">공고 보기는 로그인 없이도 돼요. 로그인하면 저장·알림·조건 기억 기능이 열려요.</p>
    <div class="login-btns">
      <button class="btn btn-kakao" data-login="카카오">💬 카카오로 로그인</button>
      <button class="btn btn-naver" data-login="네이버">N 네이버로 로그인</button>
    </div>
    <p class="muted" style="font-size:12px;margin-top:14px">닉네임과 고유 ID만 받아요. 전화번호·이메일은 받지 않아요. (프로토타입: 실제 로그인되지 않음)</p>`);
}
function doLogin(provider) {
  state.user = { name: "광주시민", provider };
  persist();
  closeModal();
  toast(`${provider}로 로그인했어요 (프로토타입)`);
  route();
}
function openProfile(btn) {
  const m = $("#profileMenu");
  const r = btn.getBoundingClientRect();
  m.style.top = r.bottom + 10 + "px";
  m.style.right = Math.max(12, window.innerWidth - r.right) + "px";
  m.innerHTML = state.user
    ? `<div class="who"><span class="avatar">${state.user.name.slice(-2)}</span><div><b>${esc(state.user.name)}</b><span class="muted" style="font-size:13px">${state.user.provider} 계정</span></div></div>
       <a href="#/my">⭐ 내 공고함</a>
       <button class="item js-diag">🧭 내 조건 수정</button>
       <button class="item js-alert-setting">🔔 알림 설정</button>
       <button class="item js-logout">로그아웃</button>`
    : `<div class="who"><span class="avatar guest">?</span><div><b>로그인하지 않았어요</b><span class="muted" style="font-size:13px">둘러보기 모드</span></div></div>
       <button class="btn btn-primary btn-sm js-login" style="width:100%;margin-bottom:6px">로그인</button>
       <a href="#/search">📋 공고 둘러보기</a>
       <button class="item js-diag">🧭 3분 진단</button>`;
  m.classList.remove("hidden");
}
function closeProfile() { $("#profileMenu").classList.add("hidden"); }

// ---------------- 드로어 / 모달 ----------------
function openDrawer() { $("#drawer").classList.add("open"); $("#drawerDim").classList.remove("hidden"); }
function closeDrawer() { $("#drawer").classList.remove("open"); $("#drawerDim").classList.add("hidden"); }
function openModal(html) { $("#modalBody").innerHTML = html; $("#modal").classList.remove("hidden"); }
function closeModal() { $("#modal").classList.add("hidden"); }

function openAlertSetting() {
  closeDrawer(); closeProfile();
  openModal(`
    <h2>🔔 알림 설정</h2>
    <p class="muted">기본값은 가장 조용한 단계예요.</p>
    <div style="display:grid;gap:10px;margin-top:16px">
      ${[["조용히", "🔕", "주간 브리핑만 (월요일 아침 1회)"], ["보통", "🔔", "+ 저장한 공고의 마감·변경 알림"], ["적극적", "📢", "+ 내 조건에 맞는 새 공고 즉시 알림"]]
        .map(([k, e, d]) => `<button class="opt" style="text-align:left;${state.alert === k ? "border-color:var(--primary);background:var(--primary-50)" : ""}" data-alert="${k}">${e} <b>${k}</b><br/><span class="muted" style="font-size:13px;font-weight:500">${d}</span></button>`).join("")}
    </div>`);
}

// ---------------- 저장 / 캘린더 / 카드 이미지 / 공유 ----------------
function toggleSave(id) {
  if (!state.user) { toast("로그인하면 저장되고, 마감 전에 알려 드려요"); openLogin(); return; }
  if (state.saved[id]) { delete state.saved[id]; toast("관심 공고에서 뺐어요"); }
  else { state.saved[id] = "관심"; toast("관심 공고에 저장했어요 ⭐"); }
  persist();
  if (!$("#modal").classList.contains("hidden") && $("#modalBody [data-ics]")) openDetail(id);
  route();
}

function downloadICS(id) {
  const n = NOTICES.find((x) => x.id === +id);
  const d = n.endDate;
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GJ Insight//KO", "BEGIN:VEVENT", `UID:gj-${n.id}@gjinsight`, `DTSTART;VALUE=DATE:${ymd}`, `SUMMARY:[마감] ${n.title}`, `DESCRIPTION:${n.org} · ${n.support}`, "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:내일 마감", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = `GJ_${n.id}_마감일.ics`;
  a.click();
  toast("캘린더 파일을 받았어요. 열면 일정에 추가돼요 📅");
}

function wrapText(ctx, text, maxW) {
  const lines = []; let line = "";
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; } else line += ch;
  }
  if (line) lines.push(line);
  return lines;
}
function drawCard(n, size = 1080) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, "#f3f0ff"); g.addColorStop(0.5, "#fdf0f6"); g.addColorStop(1, "#fff3e8");
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const F = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  x.fillStyle = "#5b4ff5"; x.font = `800 40px ${F}`; x.fillText("GJ.INSIGHT", 80, 120);
  x.fillStyle = "#8b8ba3"; x.font = `600 30px ${F}`; x.fillText(fmtFull(TODAY), 80, 170);
  x.fillStyle = "#5b4ff5"; roundRect(x, 80, 230, 220, 60, 30); x.fill();
  x.fillStyle = "#fff"; x.font = `700 30px ${F}`; x.fillText(n.cat, 110, 271);
  x.fillStyle = "#15142b"; x.font = `800 68px ${F}`;
  const lines = wrapText(x, n.title, size - 160).slice(0, 3);
  lines.forEach((l, i) => x.fillText(l, 80, 390 + i * 88));
  let y = 390 + lines.length * 88 + 50;
  x.fillStyle = "#ffffff"; roundRect(x, 60, y - 10, size - 120, 300, 28); x.fill();
  [["누가", n.target], ["뭘 받나", n.support], ["언제까지", fmt(n.endDate) + " 마감 (" + dday(n).text + ")"]].forEach(([k, v], i) => {
    x.fillStyle = "#8b8ba3"; x.font = `700 32px ${F}`; x.fillText(k, 100, y + 60 + i * 90);
    x.fillStyle = "#15142b"; x.font = `600 34px ${F}`;
    x.fillText(wrapText(x, v, size - 420)[0], 290, y + 60 + i * 90);
  });
  x.fillStyle = "#8b8ba3"; x.font = `500 26px ${F}`;
  x.fillText("AI 요약은 참고용입니다 · 신청 전 원문 확인 · 예시 데이터", 80, size - 70);
  return c;
}
function roundRect(x, l, t, w, h, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }

async function cardModal(id, insta = false) {
  const n = NOTICES.find((x) => x.id === +id);
  try { await document.fonts.ready; } catch { /* 폰트 대기 실패 무시 */ }
  const url = drawCard(n).toDataURL("image/png");
  const caption = `📌 ${n.title}\n👤 ${n.target}\n💰 ${n.support}\n⏰ ${fmt(n.endDate)} 마감\n\n자세한 내용은 프로필 링크에서!\n#광주 #지원사업 #${n.cat.replace("·", "")} ${n.tags.map((t) => "#" + t).join(" ")}`;
  openModal(insta
    ? `<h2>📷 인스타 게시 미리보기</h2><p class="muted">공고 DB → 카드 이미지 자동 생성 → 담당자 확인 → 게시</p>
       <div class="phone"><div class="ig-head"><span class="avatar">GJ</span>gj.insight</div><img src="${url}" alt="카드 이미지"/><div class="ig-cap">${esc(caption).replace(/\n/g, "<br/>")}</div></div>
       <div class="modal-actions" style="justify-content:center">
         <button class="btn btn-primary btn-sm" onclick="toast('게시를 예약했어요 (프로토타입: 실제 게시 안 됨)');closeModal()">✅ 확인하고 게시 예약</button>
         <a class="btn btn-ghost btn-sm" href="${url}" download="GJ_card_${n.id}.png">이미지 저장</a>
       </div>`
    : `<h2>🖼 카드 이미지</h2><p class="muted">글자는 템플릿으로 넣어 날짜·금액이 정확해요.</p>
       <img class="canvas-preview" src="${url}" alt="카드 이미지 미리보기"/>
       <div class="modal-actions"><a class="btn btn-primary btn-sm" href="${url}" download="GJ_card_${n.id}.png">⬇ PNG 다운로드</a><button class="btn btn-ghost btn-sm" data-insta="${n.id}">📷 인스타 미리보기</button></div>`);
}

function copyShare(id) {
  const link = `${location.origin}${location.pathname}#/search?q=${encodeURIComponent(NOTICES.find((x) => x.id === +id).title)}`;
  (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject())
    .then(() => toast("공유 링크를 복사했어요. 단톡방에 붙여 넣어 보세요 🔗"))
    .catch(() => toast("링크: " + link));
}

// ---------------- 이벤트 위임 ----------------
document.addEventListener("submit", (e) => {
  const f = e.target.closest(".js-search-form");
  if (!f) return;
  e.preventDefault();
  const q = f.q.value.trim();
  location.hash = "#/search" + (q ? "?q=" + encodeURIComponent(q) : "");
});

document.addEventListener("click", (e) => {
  const t = e.target;
  const on = (sel) => t.closest(sel);
  let el;

  if (on(".js-menu")) return openDrawer();
  if (on(".js-drawer-close") || t.id === "drawerDim") return closeDrawer();
  if ((el = on(".js-profile"))) { e.stopPropagation(); return $("#profileMenu").classList.contains("hidden") ? openProfile(el) : closeProfile(); }
  if (on(".js-modal-close") || t.id === "modal") return closeModal();
  if (on(".js-diag")) { closeDrawer(); closeProfile(); return openDiag(); }
  if (on(".js-login")) return openLogin();
  if ((el = on("[data-login]"))) return doLogin(el.dataset.login);
  if (on(".js-logout")) { state.user = null; persist(); closeProfile(); toast("로그아웃했어요"); return route(); }
  if (on(".js-alert-setting")) return openAlertSetting();
  if ((el = on("[data-alert]"))) { state.alert = el.dataset.alert; persist(); toast(`알림 강도: ${state.alert}`); if (!$("#modal").classList.contains("hidden")) openAlertSetting(); return route(); }
  if ((el = on(".js-quick"))) { location.hash = "#/search?q=" + encodeURIComponent(el.dataset.q); return; }
  if ((el = on("[data-event]"))) { closeModal(); location.hash = "#/search?tag=" + encodeURIComponent(el.dataset.event); return; }
  if ((el = on("[data-cat]"))) { location.hash = "#/search?cat=" + encodeURIComponent(el.dataset.cat); return; }
  if ((el = on("[data-save]"))) return toggleSave(+el.dataset.save);
  if ((el = on("[data-detail]"))) return openDetail(el.dataset.detail);
  if ((el = on("[data-ics]"))) return downloadICS(el.dataset.ics);
  if ((el = on("[data-card]"))) return cardModal(el.dataset.card);
  if ((el = on("[data-insta]"))) return cardModal(el.dataset.insta, true);
  if ((el = on("[data-share]"))) return copyShare(el.dataset.share);
  if ((el = on("[data-move]"))) { state.saved[el.dataset.move] = el.dataset.to; persist(); toast(`‘${el.dataset.to}’ 단계로 옮겼어요`); return renderMy(); }
  if ((el = on("[data-month]"))) return toast(`${el.dataset.month} 공고 목록으로 이동 (프로토타입)`);
  if (on(".js-brief-card") || on(".js-brief-insta")) {
    const top = NOTICES.filter((n) => dday(n).d >= 0).sort((a, b) => b.views - a.views)[0];
    return cardModal(top.id, !!on(".js-brief-insta"));
  }
  if (!on("#profileMenu")) closeProfile();
});

document.addEventListener("change", (e) => {
  const c = e.target.closest("[data-check]");
  if (!c) return;
  state.checks[c.dataset.check] = c.checked;
  persist();
});

document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeModal(); closeDrawer(); closeProfile(); } });

route();
