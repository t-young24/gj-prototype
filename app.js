/* ==========================================================
   GJ Insight 고객 사이트 스크립트 (index.html)
   - 해시 라우팅
     #/                 메인
     #/search?...       공고 찾기 (게시판형 목록)
     #/notice/:id       공고 상세 (별도 페이지)
     #/briefing         오늘의 브리핑 (?tab=archive 지난 브리핑)
     #/diag             3분 맞춤 진단 (?tab=situation 상황별, ?result=1 결과)
     #/my               내 공고함 (?tab=profile | alert)
     #/trend            동향 분석 (?tab=gap)
     #/login            로그인 / 회원가입
   - 카드 이미지 · 인스타 게시 · 브리핑 편집은 관리자(admin.html) 기능입니다.
   ========================================================== */

// ---------------- 상태 ----------------
const state = {
  user: store.get("user", null),
  saved: store.get("saved", {}), // { id: "관심" | "준비 중" | "신청 완료" | "결과 대기" }
  profile: store.get("profile", null), // 진단 결과
  checks: store.get("checks", {}), // { "id-idx": true }
  alert: store.get("alert", "조용히"),
};
const persist = () => { ["saved", "checks", "profile", "alert", "user"].forEach((k) => store.set(k, state[k])); };

const PER_PAGE = 10;
const STAGES = ["관심", "준비 중", "신청 완료", "결과 대기"];
const visible = () => NOTICES.filter(isPublic);

function matchLevel(n) {
  if (!state.profile) return null;
  const p = state.profile;
  let s = 0;
  if (p.tags.some((t) => n.tags.includes(t))) s += 2;
  if (p.interest === n.cat) s += 1;
  if (n.target.includes("누구나")) s += 1;
  if (s >= 2) return { cls: "ok", text: "해당 가능성 높음" };
  if (s === 1) return { cls: "check", text: "조건 확인 필요" };
  return null;
}

// ---------------- 서브 페이지 공통 틀 ----------------
function subPage({ title, desc, crumbs, tabs, body }) {
  return `
  <div class="sub-visual"><div class="wrap"><h1>${title}</h1>${desc ? `<p>${desc}</p>` : ""}</div></div>
  <div class="wrap">
    <div class="location">
      <a href="#/home">홈</a>${crumbs.map(([label, href]) => `<span class="sep">›</span>${href ? `<a href="${href}">${label}</a>` : `<b>${label}</b>`}`).join("")}
    </div>
    ${tabs ? `<ul class="tab-menu">${tabs.map(([label, href, on]) => `<li class="${on ? "on" : ""}"><a href="${href}">${label}</a></li>`).join("")}</ul>` : ""}
    <div class="sub-content">${body}</div>
  </div>`;
}

// ---------------- 라우팅 ----------------
function render(keepScroll = false) {
  NOTICES = loadNotices(); // 관리자 수정 내용을 매번 반영
  closeLightbox();
  const { seg, params } = parseHash();
  const sec = seg[0] || "landing";
  document.body.classList.toggle("is-landing", sec === "landing");
  const header = $("#siteHeader");
  header.classList.remove("mega-open", "m-open");
  $$(".gnb > ul > li").forEach((li) => li.classList.toggle("on", li.dataset.sec === (sec === "notice" ? "search" : sec)));
  renderUtil();
  const views = { landing: viewLanding, home: viewHome, search: viewSearch, notice: viewNotice, briefing: viewBriefing, diag: viewDiag, my: viewMy, trend: viewTrend, login: viewLogin };
  const y = window.scrollY;
  $("#main").innerHTML = (views[sec] || viewNotFound)(params, seg);
  window.scrollTo(0, keepScroll ? y : 0);
  hydratePosters();
}
window.addEventListener("hashchange", () => render());

function renderUtil() {
  $("#utilLinks").innerHTML = state.user
    ? `<span><b>${esc(state.user.name)}</b>님</span><span class="bar"></span><a href="#/my">내 공고함</a><span class="bar"></span><button class="js-logout">로그아웃</button>`
    : `<a href="#/login">로그인</a><span class="bar"></span><a href="#/login?join=1">회원가입</a>`;
}

function viewNotFound() {
  return subPage({ title: "페이지를 찾을 수 없어요", crumbs: [["안내"]], body: `<div class="empty-box">요청하신 페이지가 없거나 주소가 바뀌었어요.<br /><a class="btn btn-ghost btn-sm" href="#/">메인으로</a></div>` });
}

// ---------------- 첫 화면 (검색 중심) ----------------
function viewLanding() {
  return `
  <section class="landing">
    <div class="ribbons" aria-hidden="true"><span class="rb rb1"></span><span class="rb rb2"></span><span class="rb rb3"></span><span class="rb rb4"></span></div>
    <header class="landing-top">
      <a href="#/home" class="text-link">홈페이지</a>
      <a href="#/search" class="text-link">공고 찾기</a>
      <a href="#/briefing" class="text-link">오늘의 브리핑</a>
      ${state.user
        ? `<a href="#/my" class="avatar" title="${esc(state.user.name)}님 · 내 공고함">${esc(state.user.name.slice(-2))}</a>`
        : `<a href="#/login" class="btn btn-primary btn-sm">로그인</a>`}
    </header>

    <main class="landing-center">
      <div class="pill-badge"><span class="dot"></span>광주 공공 지원사업, 한 곳에서</div>
      <h1 class="logo logo-xl" aria-label="GJ Insight"><span class="logo-mark"></span><span>GJ</span><span class="logo-accent">.INSIGHT</span></h1>

      <form class="searchbar js-search-form" autocomplete="off" role="search">
        <svg class="sb-icon" width="20" height="20" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" fill="none"/><path d="M20 20l-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        <input type="search" name="q" placeholder="예: 청년 창업, 월세 지원, 무료 교육, 소상공인" aria-label="공고 검색" />
        <button type="submit" class="btn btn-primary btn-sm">검색</button>
      </form>

      <div class="quick-chips">
        ${[["청년창업", "창업"], ["소상공인", "소상공인"], ["무료교육", "교육"], ["일자리", "일자리"]].map(([l, q]) => `<a class="chip" href="#/search?q=${encodeURIComponent(q)}">#${l}</a>`).join("")}
      </div>

      <p class="intro">
        <b>GJ Insight</b>는 광주광역시와 유관기관 게시판에 흩어진 지원사업 공고를 모아<br class="br-pc" />
        AI가 <u class="hl-purple">누가 · 무엇을 · 언제까지</u>로 정리해 주는 서비스예요.<br class="br-pc" />
        긴 공고문을 읽지 않아도, 나에게 맞는 공고를 <u class="hl-peach">놓치지 않게</u> 도와드려요.
      </p>

      <div class="landing-actions">
        <a href="#/diag" class="btn btn-primary">3분 진단으로 내 공고 찾기 →</a>
        <a href="#/briefing" class="btn btn-ghost">오늘의 브리핑 보기</a>
      </div>
    </main>

    <footer class="landing-foot">
      <span>대한민국 · 광주광역시</span>
      <span class="muted">프로토타입 · 모든 공고는 예시 데이터입니다 · <a href="admin.html">관리자</a></span>
    </footer>
  </section>`;
}

// ---------------- 홈페이지 (포털형) ----------------
function viewHome() {
  const list = visible();
  const open = list.filter((n) => dday(n).d >= 0);
  const urgent = open.filter((n) => dday(n).d <= 7).sort((a, b) => a.end - b.end);
  const fresh = [...open].sort((a, b) => a.posted - b.posted);
  const newCount = list.filter((n) => n.posted <= 7).length;
  const b = briefingData(list);
  return `
  <section class="main-visual"><div class="wrap mv-inner">
    <div class="mv-left">
      <p class="mv-kicker">광주 공공 지원사업 통합 안내</p>
      <h1>흩어진 광주 지원사업 공고,<br /><em>한 곳에서</em> 찾고 놓치지 마세요</h1>
      <form class="mv-search js-search-form" autocomplete="off" role="search">
        <input type="search" name="q" placeholder="예: 청년 창업, 소상공인, 무료 교육" aria-label="공고 검색" />
        <button type="submit" class="btn btn-primary">검색</button>
      </form>
      <div class="hot-keywords"><b>인기 검색어</b>${[["청년창업", "창업"], ["소상공인", "소상공인"], ["무료교육", "교육"], ["일자리", "일자리"], ["인턴", "인턴"]].map(([l, q]) => `<a href="#/search?q=${encodeURIComponent(q)}">#${l}</a>`).join("")}</div>
    </div>
    <div class="mv-right">
      <div class="status-box">
        <h2>오늘의 공고 현황 <small>${fmtDot(TODAY)} 기준</small></h2>
        <ul>
          <li><a href="#/search"><span>모집 중</span><b>${open.length}</b>건</a></li>
          <li><a href="#/search"><span>이번 주 신규</span><b>${newCount}</b>건</a></li>
          <li><a href="#/search?status=urgent&sort=end"><span>7일 내 마감</span><b class="red">${urgent.length}</b>건</a></li>
        </ul>
        <a class="diag-banner" href="#/diag"><b>3분 맞춤 진단</b><span>몇 가지만 고르면 나에게 맞는 공고를 찾아 드려요</span><i>→</i></a>
      </div>
    </div>
  </div></section>

  <section class="quick-menu"><div class="wrap">
    <h2 class="blind">상황별 바로가기</h2>
    <ul>${EVENTS.map((e) => `<li><a href="#/search?tag=${encodeURIComponent(e.tag)}"><span class="qm-ic">${e.em}</span><b>${e.title}</b><small>${e.desc}</small></a></li>`).join("")}</ul>
  </div></section>

  <div class="wrap home-body">
    <div class="home-row">
      <section>
        <div class="box-head"><h2>새로 올라온 공고</h2><a href="#/search" class="more">더보기 +</a></div>
        <ul class="board-list">${fresh.slice(0, 6).map((n) => `<li><a href="#/notice/${n.id}"><span class="tag ${catClass(n.cat)}">${n.cat}</span><span class="t">${esc(n.title)}</span>${n.posted <= 3 ? '<i class="new">N</i>' : ""}<span class="d">${fmtDot(n.postedDate)}</span></a></li>`).join("")}</ul>
      </section>
      <section>
        <div class="box-head"><h2>마감 임박 공고</h2><a href="#/search?status=urgent&sort=end" class="more">더보기 +</a></div>
        <ul class="board-list">${urgent.slice(0, 6).map((n) => `<li><a href="#/notice/${n.id}"><span class="dday ${dday(n).cls}">${dday(n).text}</span><span class="t">${esc(n.title)}</span><span class="d">${fmt(n.endDate)} 마감</span></a></li>`).join("") || `<li class="none">7일 안에 마감되는 공고가 없어요.</li>`}</ul>
      </section>
    </div>

    ${b.head ? `<a class="brief-banner" href="#/briefing">
      <div><span class="bb-label">오늘의 브리핑 · ${fmt(TODAY)}</span><b>${esc(b.head.title)}</b><p>${esc(b.head.summary[1])}</p></div>
      <span class="btn btn-ghost btn-sm">브리핑 전체 보기 →</span></a>` : ""}

    <section>
      <div class="box-head"><h2>분야별 공고</h2><a href="#/search" class="more">전체 공고 +</a></div>
      <ul class="cat-list">${CATS.map((c) => `<li><a href="#/search?cat=${encodeURIComponent(c.name)}"><span class="cat-ic">${c.em}</span><b>${c.name}</b><small>${c.desc}</small><em>${open.filter((n) => n.cat === c.name).length}건 모집 중</em></a></li>`).join("")}</ul>
    </section>

    <section class="guide-row">
      <div class="guide-box"><h3>GJ Insight는 이런 서비스예요</h3><p>광주광역시와 구청·유관기관 게시판에 흩어진 공고를 모아 AI가 <b>누가 · 무엇을 · 언제까지</b>로 정리해 드려요.</p></div>
      <div class="guide-box"><h3>AI 요약 이용 안내</h3><p>AI 요약은 이해를 돕기 위한 참고 자료예요. 담당자가 원문과 대조해 검수한 뒤 게시하지만, 신청 전에는 꼭 <b>공고 원문</b>을 확인하세요.</p></div>
      <div class="guide-box"><h3>마감 알림 받기</h3><p>관심 공고를 저장하면 마감 D-3, D-1에 알림을 보내 드려요.</p><a href="${state.user ? "#/my?tab=alert" : "#/login?next=my"}" class="more">알림 설정 →</a></div>
    </section>
  </div>`;
}

// ---------------- 공고 찾기 (게시판형 목록) ----------------
function viewSearch(params) {
  const f = {
    q: params.get("q") || "",
    cat: params.get("cat") || "",
    tag: params.get("tag") || "",
    status: params.get("status") || "open",
    org: params.get("org") || "",
    sort: params.get("sort") || "new",
    match: params.get("match") === "1" && !!state.profile,
  };
  const page = Math.max(1, +params.get("page") || 1);
  const qs = (over = {}) => {
    const o = { q: f.q, cat: f.cat, tag: f.tag, status: f.status === "open" ? "" : f.status, org: f.org, sort: f.sort === "new" ? "" : f.sort, match: f.match ? "1" : "", page: "", ...over };
    const p = new URLSearchParams();
    Object.entries(o).forEach(([k, v]) => { if (v !== "" && v != null) p.set(k, v); });
    const s = p.toString();
    return "#/search" + (s ? "?" + s : "");
  };

  const list = visible().filter((n) => {
    const d = dday(n).d;
    if (f.cat && n.cat !== f.cat) return false;
    if (f.status === "open" && d < 0) return false;
    if (f.status === "urgent" && (d < 0 || d > 7)) return false;
    if (f.org && n.org !== f.org) return false;
    if (f.tag && !n.tags.includes(f.tag)) return false;
    if (f.match && !matchLevel(n)) return false;
    if (f.q && !matchesQuery(n, f.q)) return false;
    return true;
  }).sort((a, b) => (f.sort === "end" ? a.end - b.end : f.sort === "views" ? b.views - a.views : a.posted - b.posted));

  if (f.q) { const log = store.get("searchLog", {}); if (log[f.q]) { log[f.q].results = list.length; store.set("searchLog", log); } }
  sessionStorage.setItem("gj_lastList", location.hash || "#/search");

  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const cur = Math.min(page, pages);
  const rows = list.slice((cur - 1) * PER_PAGE, cur * PER_PAGE);
  const evTitle = EVENTS.find((e) => e.tag === f.tag)?.title;
  const tabs = [["전체", qs({ cat: "" }), !f.cat], ...CATS.map((c) => [c.name, qs({ cat: c.name }), f.cat === c.name])];

  const body = `
    <form class="search-panel js-filter-form" autocomplete="off">
      <input type="hidden" name="cat" value="${esc(f.cat)}" />
      <input type="hidden" name="sort" value="${esc(f.sort === "new" ? "" : f.sort)}" />
      <div class="sp-row">
        <label class="sp-th" for="fq">검색어</label>
        <div class="sp-td"><input id="fq" type="search" name="q" value="${esc(f.q)}" placeholder="공고명, 기관, 대상으로 검색" /></div>
      </div>
      <div class="sp-row">
        <span class="sp-th">모집 상태</span>
        <div class="sp-td">${[["open", "모집 중"], ["urgent", "7일 내 마감"], ["all", "마감 포함 전체"]].map(([v, l]) => `<label><input type="radio" name="status" value="${v}" ${f.status === v ? "checked" : ""} /> ${l}</label>`).join("")}</div>
      </div>
      <div class="sp-row half">
        <label class="sp-th" for="forg">지원 기관</label>
        <div class="sp-td"><select id="forg" name="org"><option value="">전체 기관</option>${ORGS.map((o) => `<option ${f.org === o ? "selected" : ""}>${o}</option>`).join("")}</select></div>
        <label class="sp-th" for="ftag">내 상황</label>
        <div class="sp-td"><select id="ftag" name="tag"><option value="">전체</option>${EVENTS.map((e) => `<option value="${e.tag}" ${f.tag === e.tag ? "selected" : ""}>${e.title}</option>`).join("")}</select></div>
      </div>
      <div class="sp-row">
        <span class="sp-th">내 조건</span>
        <div class="sp-td">
          <label><input type="checkbox" name="match" value="1" ${f.match ? "checked" : ""} ${state.profile ? "" : "disabled"} /> 해당 가능성 있는 공고만 보기</label>
          ${state.profile ? "" : `<a href="#/diag" class="link">3분 진단을 하면 쓸 수 있어요 →</a>`}
        </div>
      </div>
      <div class="sp-btns"><button type="submit" class="btn btn-primary">검색</button><a href="#/search" class="btn btn-ghost">초기화</a></div>
    </form>

    <div class="list-top">
      <p class="total">총 <b>${total}</b>건${f.q ? ` · ‘${esc(f.q)}’ 검색 결과` : ""}${evTitle ? ` · ‘${evTitle}’ 상황` : ""}</p>
      <div class="sort">${[["new", "최신순"], ["end", "마감 임박순"], ["views", "조회순"]].map(([v, l]) => `<a href="${qs({ sort: v === "new" ? "" : v })}" class="${f.sort === v ? "on" : ""}">${l}</a>`).join("")}</div>
    </div>

    <table class="board-table">
      <caption class="blind">공고 목록</caption>
      <colgroup><col style="width:64px" /><col style="width:96px" /><col /><col style="width:130px" /><col style="width:190px" /><col style="width:80px" /><col style="width:60px" /></colgroup>
      <thead><tr><th scope="col">번호</th><th scope="col">분야</th><th scope="col">공고명</th><th scope="col">지원 기관</th><th scope="col">접수 기간</th><th scope="col">상태</th><th scope="col">관심</th></tr></thead>
      <tbody>
        ${rows.map((n, i) => {
          const dd = dday(n);
          const m = matchLevel(n);
          const saved = !!state.saved[n.id];
          return `<tr>
            <td class="no">${total - ((cur - 1) * PER_PAGE + i)}</td>
            <td class="c-cat"><span class="tag ${catClass(n.cat)}">${n.cat}</span></td>
            <td class="subject">
              <a href="#/notice/${n.id}">${esc(n.title)}</a>${n.posted <= 3 ? '<i class="new" title="새 공고">N</i>' : ""}${n.change ? '<span class="badge-change">마감 연장</span>' : ""}
              <div class="sub-line">${esc(n.target)}${m ? ` · <span class="match ${m.cls}">${m.text}</span>` : ""}</div>
            </td>
            <td class="c-org">${esc(n.org)}</td>
            <td class="date">${fmtDot(n.postedDate)} ~ ${fmtDot(n.endDate)}</td>
            <td class="c-dday"><span class="dday ${dd.cls}">${dd.text}</span></td>
            <td class="c-star"><button class="star-btn ${saved ? "on" : ""}" data-save="${n.id}" aria-label="관심 공고 ${saved ? "해제" : "저장"}" title="관심 공고 ${saved ? "해제" : "저장"}">${saved ? "★" : "☆"}</button></td>
          </tr>`;
        }).join("") || `<tr><td colspan="7" class="empty-row">조건에 맞는 공고가 없습니다.<br /><small>검색어를 바꾸거나 조건을 넓혀 보세요. 이 검색어는 ‘정책 사각지대’ 분석에 익명으로 반영됩니다.</small></td></tr>`}
      </tbody>
    </table>

    <nav class="paging" aria-label="페이지">
      ${cur > 1 ? `<a href="${qs({ page: 1 })}" aria-label="처음">«</a><a href="${qs({ page: cur - 1 })}" aria-label="이전">‹</a>` : `<span class="dis">«</span><span class="dis">‹</span>`}
      ${Array.from({ length: pages }, (_, i) => i + 1).map((p) => (p === cur ? `<strong class="on">${p}</strong>` : `<a href="${qs({ page: p })}">${p}</a>`)).join("")}
      ${cur < pages ? `<a href="${qs({ page: cur + 1 })}" aria-label="다음">›</a><a href="${qs({ page: pages })}" aria-label="끝">»</a>` : `<span class="dis">›</span><span class="dis">»</span>`}
    </nav>`;

  return subPage({
    title: "공고 찾기",
    desc: "광주광역시·구청·유관기관 공고를 AI가 누가·무엇을·언제까지로 정리했어요.",
    crumbs: [["공고 찾기", "#/search"], [f.cat || "전체 공고"]],
    tabs,
    body,
  });
}

// ---------------- 공고 상세 ----------------
function viewNotice(params, seg) {
  const list = visible();
  const n = list.find((x) => x.id === +seg[1]);
  const back = sessionStorage.getItem("gj_lastList") || "#/search";
  if (!n) {
    return subPage({ title: "공고 찾기", crumbs: [["공고 찾기", "#/search"], ["공고 상세"]], body: `<div class="empty-box"><b>존재하지 않거나 게시가 중단된 공고입니다.</b><br /><a class="btn btn-ghost btn-sm" href="${back}">목록으로</a></div>` });
  }
  const dd = dday(n);
  const m = matchLevel(n);
  const saved = !!state.saved[n.id];
  const sorted = [...list].sort((a, b) => a.posted - b.posted || a.id - b.id);
  const idx = sorted.indexOf(n);
  const older = sorted[idx + 1];
  const newer = sorted[idx - 1];
  const related = list.filter((x) => x.cat === n.cat && x.id !== n.id && dday(x).d >= 0).slice(0, 4);
  const done = n.docs.filter((_, i) => state.checks[n.id + "-" + i]).length;

  const body = `
    <div class="view-head">
      <div class="vh-tags"><span class="tag ${catClass(n.cat)}">${n.cat}</span><span class="dday ${dd.cls}">${dd.text}</span>${m ? `<span class="match ${m.cls}">● ${m.text}</span>` : ""}</div>
      <h2>${esc(n.title)}</h2>
      <ul class="vh-meta">
        <li><span>지원 기관</span>${esc(n.org)}</li>
        <li><span>게시일</span>${fmtDot(n.postedDate)}</li>
        <li><span>조회</span>${n.views.toLocaleString()}</li>
      </ul>
    </div>
    ${n.change ? `<div class="change">📌 <b>변경 안내</b> · ${n.change.field}이 <s>${fmt(addDays(n.end - n.change.shift))}</s> → <b>${fmt(n.endDate)}</b>로 연장되었습니다.</div>` : ""}
    <div class="view-tools">
      <button class="btn btn-ghost btn-sm ${saved ? "is-on" : ""}" data-save="${n.id}">${saved ? "★ 관심 공고 저장됨" : "☆ 관심 공고 저장"}</button>
      <button class="btn btn-ghost btn-sm" data-ics="${n.id}">📅 캘린더에 추가</button>
      <button class="btn btn-ghost btn-sm" data-share="${n.id}">🔗 링크 복사</button>
      <button class="btn btn-ghost btn-sm js-print">🖨 인쇄</button>
    </div>

    <div class="view-layout">
    <aside class="view-aside">
      <h3 class="h-tit">포스터 카드</h3>
      ${posterHTML(n)}
      <p class="poster-note">공고 내용으로 자동 생성된 카드예요. 저장해서 단톡방이나 SNS에 공유해 보세요.</p>
    </aside>
    <div class="view-main">
    <h3 class="h-tit">공고 개요</h3>
    <table class="info-table">
      <tbody>
        <tr><th scope="row">지원 분야</th><td>${n.cat}</td><th scope="row">지원 기관</th><td>${esc(n.org)}</td></tr>
        <tr><th scope="row">지원 대상</th><td colspan="3">${esc(n.target)}</td></tr>
        <tr><th scope="row">지원 내용</th><td colspan="3">${esc(n.support)}</td></tr>
        <tr><th scope="row">접수 기간</th><td colspan="3">${fmtDot(n.postedDate)} ~ ${fmtDot(n.endDate)} <span class="dday ${dd.cls}">${dd.text}</span></td></tr>
        <tr><th scope="row">키워드</th><td colspan="3">${n.tags.map((t) => `<a class="kw" href="#/search?q=${encodeURIComponent(t)}">#${esc(t)}</a>`).join(" ")}</td></tr>
      </tbody>
    </table>

    <h3 class="h-tit">AI 3줄 요약 <small>참고용</small></h3>
    <div class="ai-box">
      <ol>${n.summary.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
      <p class="ai-note">AI가 공고 원문을 바탕으로 정리하고 담당자가 검수했습니다. 정확한 내용은 원문을 확인하세요.</p>
    </div>

    <h3 class="h-tit">원문 근거</h3>
    <blockquote class="quote">${esc(n.evidence)}</blockquote>

    <h3 class="h-tit">준비 서류 체크리스트 <small><span class="js-doc-count">${done}</span>/${n.docs.length} 준비</small></h3>
    <div class="checklist">
      ${n.docs.map((d, i) => `<label><input type="checkbox" data-check="${n.id}-${i}" ${state.checks[n.id + "-" + i] ? "checked" : ""} /> ${esc(d)}</label>`).join("")}
    </div>

    <h3 class="h-tit">첨부 파일</h3>
    <ul class="file-list">
      <li><button data-toast="첨부 파일을 내려받습니다 (프로토타입)">📎 ${esc(n.title)} 공고문.hwp</button></li>
      <li><button data-toast="첨부 파일을 내려받습니다 (프로토타입)">📎 신청서 및 제출 서류 양식.hwp</button></li>
    </ul>
    </div>
    </div>

    <div class="view-btns">
      <button class="btn btn-primary" data-toast="기관 원문 페이지로 이동합니다 (프로토타입)">공고 원문 바로가기 ↗</button>
      <a href="${back}" class="btn btn-ghost">목록</a>
    </div>

    <ul class="prev-next">
      <li><span>이전 공고</span>${older ? `<a href="#/notice/${older.id}">${esc(older.title)}</a>` : `<em>이전 공고가 없습니다.</em>`}</li>
      <li><span>다음 공고</span>${newer ? `<a href="#/notice/${newer.id}">${esc(newer.title)}</a>` : `<em>다음 공고가 없습니다.</em>`}</li>
    </ul>

    ${related.length ? `
    <div class="box-head mt-48"><h2>같은 분야 모집 중 공고</h2><a href="#/search?cat=${encodeURIComponent(n.cat)}" class="more">더보기 +</a></div>
    <ul class="board-list">${related.map((x) => `<li><a href="#/notice/${x.id}"><span class="dday ${dday(x).cls}">${dday(x).text}</span><span class="t">${esc(x.title)}</span><span class="d">${esc(x.org)}</span></a></li>`).join("")}</ul>` : ""}`;

  return subPage({ title: "공고 찾기", crumbs: [["공고 찾기", "#/search"], [n.cat, `#/search?cat=${encodeURIComponent(n.cat)}`], ["공고 상세"]], body });
}

// ---------------- 포스터 카드 ----------------
// 자리만 먼저 그리고, 글꼴이 준비되면 캔버스로 이미지를 만들어 채움
function posterHTML(n) {
  return `
    <figure class="poster js-poster" data-id="${n.id}">
      <img alt="${esc(n.title)} 포스터 카드" />
      <button type="button" class="poster-zoom" aria-label="크게 보기" title="크게 보기">⤢</button>
      <a class="poster-dl is-loading" download="GJ_${n.id}_포스터.png" aria-label="포스터 이미지 다운로드">⬇ 이미지 다운로드</a>
    </figure>`;
}
// 포스터 크게 보기 (라이트박스)
function openLightbox(fig) {
  const img = $("img", fig);
  if (!img.src) return;
  closeLightbox();
  const n = NOTICES.find((x) => x.id === +fig.dataset.id);
  const box = document.createElement("div");
  box.className = "lightbox";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "포스터 카드 크게 보기");
  box.innerHTML = `
    <div class="lb-inner">
      <img src="${img.src}" alt="${esc(img.alt)}" />
      <div class="lb-bar">
        <span>${esc(n ? n.title : "")}</span>
        <a class="btn btn-primary btn-sm" href="${img.src}" download="GJ_${fig.dataset.id}_포스터.png">⬇ 이미지 다운로드</a>
      </div>
    </div>
    <button class="lb-close js-lb-close" aria-label="닫기">✕</button>`;
  document.body.appendChild(box);
  document.body.classList.add("lb-open");
  $(".js-lb-close", box).focus();
}
function closeLightbox() {
  const box = $(".lightbox");
  if (box) box.remove();
  document.body.classList.remove("lb-open");
}

async function hydratePosters() {
  const figs = $$(".js-poster");
  if (!figs.length) return;
  try { await document.fonts.ready; } catch { /* 무시 */ }
  figs.forEach((fig) => {
    const n = NOTICES.find((x) => x.id === +fig.dataset.id);
    if (!n || !fig.isConnected) return;
    const url = drawCard(n).toDataURL("image/png");
    $("img", fig).src = url;
    const a = $(".poster-dl", fig);
    a.href = url;
    a.classList.remove("is-loading");
  });
}

// ---------------- 오늘의 브리핑 ----------------
function viewBriefing(params) {
  const dateKey = params.get("date");
  const archive = params.get("tab") === "archive" || !!dateKey;
  const tabs = [["오늘의 브리핑", "#/briefing", !archive], ["지난 브리핑", "#/briefing?tab=archive", archive]];
  const list = briefingArchive(visible());
  const crumbs = [["오늘의 브리핑", "#/briefing"], [archive ? "지난 브리핑" : "오늘의 브리핑", archive && dateKey ? "#/briefing?tab=archive" : ""]];
  let body;
  if (dateKey) {
    // 지난 브리핑 상세: 글 제목을 누르면 들어오는 화면
    const idx = list.findIndex((x) => x.key === dateKey);
    const entry = list[idx];
    if (!entry) {
      body = `<div class="empty-box"><b>해당 날짜의 브리핑이 없어요.</b><br /><a class="btn btn-ghost btn-sm" href="#/briefing?tab=archive">목록으로</a></div>`;
    } else {
      crumbs.push([fmtDot(entry.date)]);
      const newer = list[idx - 1];
      const older = list[idx + 1];
      body = `
        <div class="brief-tools">
          <span class="muted">${fmtDot(entry.date)} 발행 브리핑</span>
          <button class="btn btn-ghost btn-sm js-print">🖨 인쇄하기</button>
        </div>
        ${paperHTML(pastBriefingData(visible(), entry))}
        <div class="view-btns"><a href="#/briefing?tab=archive" class="btn btn-ghost">목록</a></div>
        <ul class="prev-next">
          <li><span>이전 브리핑</span>${older ? `<a href="#/briefing?date=${older.key}">${fmtDot(older.date)} · ${esc(older.head.title)}</a>` : `<em>이전 브리핑이 없습니다.</em>`}</li>
          <li><span>다음 브리핑</span>${newer ? `<a href="#/briefing?date=${newer.key}">${fmtDot(newer.date)} · ${esc(newer.head.title)}</a>` : `<a href="#/briefing">오늘의 브리핑</a>`}</li>
        </ul>`;
    }
  } else if (!archive) {
    const b = briefingData(visible());
    body = `
      <div class="brief-tools">
        <span class="muted">${fmtDot(TODAY)} ${b.published ? `${b.published} 발행` : "아침 자동 편집본"}</span>
        <button class="btn btn-ghost btn-sm js-print">🖨 인쇄하기</button>
      </div>
      ${paperHTML(b)}`;
  } else {
    body = `
      <table class="board-table">
        <caption class="blind">지난 브리핑 목록</caption>
        <colgroup><col style="width:64px" /><col style="width:150px" /><col /><col style="width:120px" /></colgroup>
        <thead><tr><th scope="col">번호</th><th scope="col">발행일</th><th scope="col">주목 공고</th><th scope="col">수록 공고</th></tr></thead>
        <tbody>
          ${list.map((x, i) => `<tr><td class="no">${list.length - i}</td><td class="date">${fmtDot(x.date)} (${"일월화수목금토"[x.date.getDay()]})</td><td class="subject"><a href="#/briefing?date=${x.key}">${esc(x.head.title)}</a><div class="sub-line">GJ 데일리 브리핑 · ${x.date.getMonth() + 1}월 ${x.date.getDate()}일 자</div></td><td>${x.count}건</td></tr>`).join("")}
        </tbody>
      </table>
      <p class="muted small mt-16">지난 브리핑은 최근 30일까지 볼 수 있어요. (예시 목록)</p>`;
  }
  return subPage({ title: "오늘의 브리핑", desc: "매일 아침, 광주 공고를 신문처럼 한 장으로 정리해 드려요.", crumbs, tabs, body });
}

// ---------------- 3분 맞춤 진단 ----------------
const DIAG = [
  { key: "신분", q: "지금 어떤 상황이세요?", opts: [["학생", ["교육"]], ["구직 중", ["구직", "졸업"]], ["예비창업자", ["예비창업", "청년"]], ["사업자", ["사업자"]], ["가게 사장님", ["소상공인", "사업자"]], ["기타", []]] },
  { key: "나이", q: "나이대를 골라 주세요", opts: [["10대", []], ["20대", ["청년"]], ["30대", ["청년"]], ["40대 이상", []]] },
  { key: "지역", q: "어디에 사세요?", opts: [["동구", []], ["서구", []], ["남구", []], ["북구", []], ["광산구", []], ["광주 외", []]] },
  { key: "관심", q: "가장 관심 있는 분야는?", opts: CATS.map((c) => [c.name, []]) },
  { key: "최근", q: "최근에 이런 일이 있었나요?", opts: [["이사 왔어요", ["이사"]], ["졸업했어요", ["졸업"]], ["외국인 주민이에요", ["이주"]], ["해당 없음", []]] },
];

function viewDiag(params) {
  const tab = params.get("tab") === "situation" ? "situation" : "diag";
  const tabs = [["3분 맞춤 진단", "#/diag", tab === "diag"], ["상황별 공고", "#/diag?tab=situation", tab === "situation"]];
  const open = visible().filter((n) => dday(n).d >= 0);
  let body;

  if (tab === "situation") {
    body = `
      <p class="lead">지금 내 상황을 고르면 관련 공고만 모아서 보여 드려요.</p>
      <ul class="situ-list">${EVENTS.map((e) => `<li><a href="#/search?tag=${encodeURIComponent(e.tag)}"><span class="qm-ic">${e.em}</span><div><b>${e.title}</b><small>${e.desc}</small></div><em>${open.filter((n) => n.tags.includes(e.tag)).length}건</em></a></li>`).join("")}</ul>`;
  } else if (params.get("result") === "1" && state.profile) {
    const res = open.map((n) => ({ n, m: matchLevel(n) })).filter((x) => x.m);
    body = `
      <div class="result-head">
        <h2>해당 가능성이 있는 공고 <b>${res.length}건</b>을 찾았어요</h2>
        <p>${Object.values(state.profile.labels).map(esc).join(" · ")}</p>
        <p class="muted small">확정 판정이 아니라 가능성 안내예요. 신청 전 원문을 꼭 확인하세요.</p>
      </div>
      <table class="board-table">
        <caption class="blind">진단 결과 공고</caption>
        <colgroup><col style="width:140px" /><col /><col style="width:130px" /><col style="width:80px" /></colgroup>
        <thead><tr><th scope="col">판정</th><th scope="col">공고명</th><th scope="col">지원 기관</th><th scope="col">상태</th></tr></thead>
        <tbody>${res.map(({ n, m }) => `<tr><td><span class="match ${m.cls}">● ${m.text}</span></td><td class="subject"><a href="#/notice/${n.id}">${esc(n.title)}</a><div class="sub-line">${esc(n.support)}</div></td><td>${esc(n.org)}</td><td><span class="dday ${dday(n).cls}">${dday(n).text}</span></td></tr>`).join("") || `<tr><td colspan="4" class="empty-row">지금 열린 공고 중에는 없어요. 알림을 켜 두면 새 공고가 올라올 때 알려 드려요.</td></tr>`}</tbody>
      </table>
      <div class="form-btns">
        <a class="btn btn-primary" href="#/search?match=1">공고 찾기에서 계속 보기</a>
        <a class="btn btn-ghost" href="#/diag?retry=1">다시 진단하기</a>
        ${state.user ? "" : `<a class="btn btn-ghost" href="#/login?next=my%3Ftab%3Dprofile">로그인하고 조건 저장하기</a>`}
      </div>`;
  } else {
    const prev = state.profile ? state.profile.labels : {};
    body = `
      <p class="lead">다섯 가지 질문에 답하면, 지금 신청할 수 있는 공고 중 나에게 해당될 가능성이 있는 공고를 골라 드려요.</p>
      <form class="js-diag-form">
        ${DIAG.map((s, qi) => `
          <fieldset class="q-block">
            <legend><span class="q-num">Q${qi + 1}.</span>${s.q}</legend>
            <div class="opt-list">${s.opts.map(([label], oi) => `<label><input type="radio" name="q${qi}" value="${oi}" ${prev[s.key] === label ? "checked" : ""} /><span>${label}</span></label>`).join("")}</div>
          </fieldset>`).join("")}
        <p class="notice-txt">🔒 입력한 내용은 이 기기에만 저장돼요. 로그인하면 다른 기기에서도 쓸 수 있어요.</p>
        <div class="form-btns"><button type="submit" class="btn btn-primary">결과 보기</button><button type="reset" class="btn btn-ghost">다시 선택</button></div>
      </form>`;
  }
  return subPage({ title: "맞춤 찾기", desc: "내 상황에 맞는 공고를 빠르게 찾아보세요.", crumbs: [["맞춤 찾기", "#/diag"], [tab === "situation" ? "상황별 공고" : "3분 맞춤 진단"]], tabs, body });
}

// ---------------- 내 공고함 ----------------
function viewMy(params) {
  const tab = params.get("tab") || "saved";
  const tabs = [["저장한 공고", "#/my", tab === "saved"], ["내 조건", "#/my?tab=profile", tab === "profile"], ["알림 설정", "#/my?tab=alert", tab === "alert"]];
  const page = (body) => subPage({ title: "내 공고함", desc: "저장한 공고와 알림을 관리하세요.", crumbs: [["내 공고함", "#/my"], [(tabs.find((t) => t[2]) || tabs[0])[0]]], tabs, body });

  if (!state.user) {
    return page(`
      <div class="empty-box">
        <div class="em">⭐</div>
        <h2>로그인이 필요한 메뉴입니다</h2>
        <p>공고 보기와 검색은 로그인 없이도 이용할 수 있어요.</p>
        <ul class="benefit"><li>관심 공고 저장 + 진행 단계 관리</li><li>마감 D-3 · D-1 카카오톡 알림</li><li>내 조건 한 번 입력 → 모든 공고에 자동 표시</li></ul>
        <a class="btn btn-primary" href="#/login?next=${encodeURIComponent("my" + (tab !== "saved" ? "?tab=" + tab : ""))}">로그인하기</a>
      </div>`);
  }

  if (tab === "profile") {
    const p = state.profile;
    return page(`
      <h3 class="h-tit">내 조건</h3>
      ${p ? `<table class="info-table"><tbody>${Object.entries(p.labels).map(([k, v]) => `<tr><th scope="row">${k}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>` : `<div class="empty-box">아직 조건을 입력하지 않았어요.</div>`}
      <div class="form-btns"><a class="btn btn-primary" href="#/diag?retry=1">${p ? "조건 수정하기" : "3분 진단으로 입력하기"}</a></div>`);
  }

  if (tab === "alert") {
    return page(`
      <h3 class="h-tit">알림 강도</h3>
      <form class="alert-opts js-alert-form">
        ${[["조용히", "🔕", "주간 브리핑만 받아요 (월요일 아침 1회)"], ["보통", "🔔", "주간 브리핑 + 저장한 공고의 마감·변경 알림"], ["적극적", "📢", "위 내용 + 내 조건에 맞는 새 공고 즉시 알림"]]
          .map(([k, e, d]) => `<label><input type="radio" name="alert" value="${k}" ${state.alert === k ? "checked" : ""} /><span class="ao-ic">${e}</span><span><b>${k}</b><small>${d}</small></span></label>`).join("")}
        <p class="notice-txt">알림은 카카오톡 알림톡으로 보내 드려요. 기본값은 가장 조용한 단계예요.</p>
        <div class="form-btns"><button type="submit" class="btn btn-primary">저장</button></div>
      </form>`);
  }

  const st = params.get("st") || "";
  const items = Object.entries(state.saved).map(([id, s]) => ({ n: visible().find((x) => x.id === +id), s })).filter((x) => x.n);
  const shown = st ? items.filter((x) => x.s === st) : items;
  return page(`
    <div class="stage-tabs">
      ${[["", "전체", items.length], ...STAGES.map((s) => [s, s, items.filter((x) => x.s === s).length])].map(([v, l, c]) => `<a href="#/my${v ? "?st=" + encodeURIComponent(v) : ""}" class="${st === v ? "on" : ""}">${l} <b>${c}</b></a>`).join("")}
    </div>
    <table class="board-table">
      <caption class="blind">저장한 공고</caption>
      <colgroup><col style="width:64px" /><col /><col style="width:110px" /><col style="width:110px" /><col style="width:130px" /><col style="width:80px" /></colgroup>
      <thead><tr><th scope="col">번호</th><th scope="col">공고명</th><th scope="col">마감</th><th scope="col">서류 준비</th><th scope="col">진행 상태</th><th scope="col">관리</th></tr></thead>
      <tbody>
        ${shown.map(({ n, s }, i) => {
          const done = n.docs.filter((_, k) => state.checks[n.id + "-" + k]).length;
          return `<tr>
            <td class="no">${shown.length - i}</td>
            <td class="subject"><a href="#/notice/${n.id}">${esc(n.title)}</a><div class="sub-line">${esc(n.org)}</div></td>
            <td><span class="dday ${dday(n).cls}">${dday(n).text}</span></td>
            <td>${done}/${n.docs.length}</td>
            <td><select class="stage-select js-stage" data-id="${n.id}" aria-label="진행 상태">${STAGES.map((x) => `<option ${x === s ? "selected" : ""}>${x}</option>`).join("")}</select></td>
            <td><button class="btn btn-ghost btn-xs" data-save="${n.id}">삭제</button></td>
          </tr>`;
        }).join("") || `<tr><td colspan="6" class="empty-row">저장한 공고가 없어요.<br /><a class="btn btn-ghost btn-sm mt-16" href="#/search">공고 찾으러 가기</a></td></tr>`}
      </tbody>
    </table>`);
}

// ---------------- 동향 분석 ----------------
function viewTrend(params) {
  const gap = params.get("tab") === "gap";
  const tabs = [["공고 동향", "#/trend", !gap], ["정책 사각지대", "#/trend?tab=gap", gap]];
  let body;
  if (!gap) {
    const months = ["7월", "8월", "9월", "10월", "11월", "12월"];
    const vals = [38, 52, 47, 61, 74, 58];
    const max = Math.max(...vals);
    const counts = CATS.map((c) => ({ ...c, v: visible().filter((n) => n.cat === c.name).length }));
    const colors = ["#8b80ff", "#5ec8d1", "#ffb366", "#f58fb6", "#7bc47f"];
    const total = counts.reduce((s, c) => s + c.v, 0) || 1;
    let acc = 0;
    const conic = counts.map((c, i) => { const a = acc; acc += (c.v / total) * 360; return `${colors[i]} ${a}deg ${acc}deg`; }).join(",");
    body = `
      <div class="trend-grid">
        <div class="panel">
          <h3>월별 신규 공고 수</h3><div class="sub">광주 전체 기관 기준 (예시 수치)</div>
          <div class="bars">${vals.map((v, i) => `<div class="bar"><em>${v}</em><i style="height:${(v / max) * 100}%"></i><small>${months[i]}</small></div>`).join("")}</div>
        </div>
        <div class="panel">
          <h3>분야별 비중</h3><div class="sub">현재 게시 중인 공고 기준</div>
          <div class="donut-wrap">
            <div class="donut" style="background:conic-gradient(${conic})"></div>
            <ul class="legend">${counts.map((c, i) => `<li><i style="background:${colors[i]}"></i>${c.name} <b>${c.v}</b></li>`).join("")}</ul>
          </div>
        </div>
        <div class="panel span2">
          <h3>🔁 매년 이맘때 나오는 공고</h3><div class="sub">작년 같은 시기 공고 기준 예고</div>
          <ul class="gap-list">
            <li><span>1월 · 청년 월세 지원</span><span class="muted">작년 1/8 공고</span></li>
            <li><span>2월 · 예비창업패키지</span><span class="muted">작년 2/14 공고</span></li>
            <li><span>3월 · 소상공인 경영개선</span><span class="muted">작년 3/3 공고</span></li>
          </ul>
          <button class="btn btn-ghost btn-sm mt-16" data-toast="예고 알림을 신청했어요 (프로토타입)">🔔 예고 알림 받기</button>
        </div>
      </div>`;
  } else {
    const gaps = [["1인 가구 반려동물", 128], ["프리랜서 지원금", 96], ["야간 돌봄", 74], ["중장년 재취업 교육", 61], ["청년 마음건강", 55]];
    body = `
      <p class="lead">최근 30일 동안 많이 검색됐지만 광주에 해당 공고가 없었던 키워드예요. 이 자료는 정책 담당 기관에 전달돼요. (예시 수치)</p>
      <table class="board-table">
        <caption class="blind">정책 사각지대 키워드</caption>
        <colgroup><col style="width:80px" /><col /><col style="width:140px" /><col style="width:140px" /></colgroup>
        <thead><tr><th scope="col">순위</th><th scope="col">키워드</th><th scope="col">검색 수</th><th scope="col">광주 공고</th></tr></thead>
        <tbody>${gaps.map(([k, v], i) => `<tr><td>${i + 1}</td><td class="subject"><b>${k}</b></td><td>${v}회</td><td><span class="zero">0건</span></td></tr>`).join("")}</tbody>
      </table>`;
  }
  return subPage({ title: "동향 분석", desc: "광주 공고의 흐름과 시민이 찾았지만 공고가 없었던 분야를 보여 드려요.", crumbs: [["동향 분석", "#/trend"], [gap ? "정책 사각지대" : "공고 동향"]], tabs, body });
}

// ---------------- 로그인 ----------------
function viewLogin(params) {
  const join = params.get("join") === "1";
  return subPage({
    title: join ? "회원가입" : "로그인",
    crumbs: [[join ? "회원가입" : "로그인"]],
    body: `
      <div class="login-box">
        <h2>GJ Insight ${join ? "시작하기" : "로그인"}</h2>
        <p class="muted">${join ? "별도 가입 절차 없이 쓰던 계정으로 바로 시작해요." : "로그인하면 저장·알림·조건 기억 기능을 쓸 수 있어요."}</p>
        <div class="login-btns">
          <button class="btn btn-kakao" data-login="카카오">💬 카카오로 ${join ? "시작하기" : "로그인"}</button>
          <button class="btn btn-naver" data-login="네이버">N 네이버로 ${join ? "시작하기" : "로그인"}</button>
        </div>
        <p class="notice-txt">닉네임과 고유 ID만 받아요. 전화번호·이메일은 받지 않아요.<br />(프로토타입: 실제 로그인되지 않음)</p>
        <p class="login-alt">${join ? `이미 이용 중이신가요? <a href="#/login">로그인</a>` : `처음이신가요? <a href="#/login?join=1">회원가입</a>`}</p>
      </div>`,
  });
}
function doLogin(provider) {
  state.user = { name: "광주시민", provider };
  persist();
  toast(`${provider} 계정으로 로그인했어요 (프로토타입)`);
  const next = parseHash().params.get("next");
  location.hash = "#/" + (next || "");
}

// ---------------- 저장 / 캘린더 / 공유 ----------------
function toggleSave(id) {
  if (!state.user) { toast("로그인하면 관심 공고를 저장하고 마감 알림을 받을 수 있어요"); location.hash = "#/login?next=" + encodeURIComponent(location.hash.replace(/^#\//, "")); return; }
  if (state.saved[id]) { delete state.saved[id]; toast("관심 공고에서 뺐어요"); }
  else { state.saved[id] = "관심"; toast("관심 공고에 저장했어요 ⭐"); }
  persist();
  render(true);
}

function downloadICS(id) {
  const n = NOTICES.find((x) => x.id === +id);
  const d = n.endDate;
  const ymd = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GJ Insight//KO", "BEGIN:VEVENT", `UID:gj-${n.id}@gjinsight`, `DTSTART;VALUE=DATE:${ymd}`, `SUMMARY:[마감] ${n.title}`, `DESCRIPTION:${n.org} · ${n.support}`, "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:내일 마감", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = `GJ_${n.id}_마감일.ics`;
  a.click();
  toast("캘린더 파일을 받았어요. 열면 일정에 추가돼요 📅");
}

function copyShare(id) {
  const link = `${location.origin}${location.pathname}#/notice/${id}`;
  (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject())
    .then(() => toast("공고 링크를 복사했어요 🔗"))
    .catch(() => toast("링크: " + link));
}

// ---------------- 이벤트 ----------------
document.addEventListener("submit", (e) => {
  const f = e.target;
  if (f.matches(".js-search-form")) {
    e.preventDefault();
    const q = f.q.value.trim();
    if (q) { const log = store.get("searchLog", {}); log[q] = { count: (log[q]?.count || 0) + 1, results: log[q]?.results ?? null, last: new Date().toISOString() }; store.set("searchLog", log); }
    location.hash = "#/search" + (q ? "?q=" + encodeURIComponent(q) : "");
  } else if (f.matches(".js-filter-form")) {
    e.preventDefault();
    const p = new URLSearchParams();
    const fd = new FormData(f);
    const q = (fd.get("q") || "").trim();
    if (q) { const log = store.get("searchLog", {}); log[q] = { count: (log[q]?.count || 0) + 1, results: log[q]?.results ?? null, last: new Date().toISOString() }; store.set("searchLog", log); }
    for (const [k, v] of fd) { const val = k === "q" ? q : v; if (val && !(k === "status" && val === "open")) p.set(k, val); }
    const s = p.toString();
    location.hash = "#/search" + (s ? "?" + s : "");
  } else if (f.matches(".js-diag-form")) {
    e.preventDefault();
    const fd = new FormData(f);
    if (DIAG.some((_, i) => fd.get("q" + i) === null)) { toast("모든 문항에 답해 주세요"); return; }
    const acc = { tags: [], labels: {} };
    DIAG.forEach((s, i) => { const [label, tags] = s.opts[+fd.get("q" + i)]; acc.labels[s.key] = label; acc.tags.push(...tags); });
    state.profile = { tags: [...new Set(acc.tags)], labels: acc.labels, interest: acc.labels["관심"] };
    persist();
    location.hash = "#/diag?result=1";
  } else if (f.matches(".js-alert-form")) {
    e.preventDefault();
    state.alert = new FormData(f).get("alert") || "조용히";
    persist();
    toast(`알림 강도를 ‘${state.alert}’(으)로 저장했어요`);
  }
});

document.addEventListener("click", (e) => {
  const on = (sel) => e.target.closest(sel);
  let el;
  if (on(".js-lb-close") || e.target.classList.contains("lightbox")) return closeLightbox();
  if ((el = on(".js-poster img, .js-poster .poster-zoom"))) return openLightbox(el.closest(".js-poster"));
  if (on(".js-mmenu")) return $("#siteHeader").classList.toggle("m-open");
  if (on(".js-top")) return window.scrollTo({ top: 0, behavior: "smooth" });
  if (on(".js-print")) return window.print();
  if (on(".js-logout")) { state.user = null; persist(); toast("로그아웃했어요"); return render(true); }
  if ((el = on("[data-toast]"))) return toast(el.dataset.toast);
  if ((el = on("[data-login]"))) return doLogin(el.dataset.login);
  if ((el = on("[data-save]"))) return toggleSave(+el.dataset.save);
  if ((el = on("[data-ics]"))) return downloadICS(el.dataset.ics);
  if ((el = on("[data-share]"))) return copyShare(el.dataset.share);
});

document.addEventListener("change", (e) => {
  const c = e.target.closest("[data-check]");
  if (c) {
    state.checks[c.dataset.check] = c.checked;
    persist();
    const cnt = $(".js-doc-count");
    if (cnt) cnt.textContent = $$(".checklist input:checked").length;
    return;
  }
  const s = e.target.closest(".js-stage");
  if (s) { state.saved[s.dataset.id] = s.value; persist(); toast(`‘${s.value}’ 단계로 바꿨어요`); render(true); }
});

// 메가 메뉴: 주 메뉴에 마우스를 올리면 전체 하위 메뉴가 펼쳐짐
const header = $("#siteHeader");
$(".gnb").addEventListener("mouseenter", () => { if (window.innerWidth > 960) header.classList.add("mega-open"); });
header.addEventListener("mouseleave", () => header.classList.remove("mega-open"));
$(".gnb").addEventListener("focusin", () => { if (window.innerWidth > 960) header.classList.add("mega-open"); });
header.addEventListener("focusout", (e) => { if (!header.contains(e.relatedTarget)) header.classList.remove("mega-open"); });

window.addEventListener("scroll", () => $(".js-top").classList.toggle("show", window.scrollY > 400), { passive: true });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeLightbox(); header.classList.remove("mega-open", "m-open"); } });

render();
