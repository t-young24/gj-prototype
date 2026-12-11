/* ==========================================================
   GJ Insight 고객 사이트 스크립트 (index.html)
   - 해시 라우팅
     #/                 메인
     #/search?...       공고 찾기 (게시판형 목록)
     #/notice/:id       공고 상세 (별도 페이지)
     #/briefing         오늘의 브리핑 (?tab=archive 지난 브리핑)
     #/diag             3분 맞춤 진단 (?tab=situation 상황별, ?result=1 결과)
     #/my               내 공고함 (?tab=inbox | docs | history | reco | curation | settings)
     #/trend            동향 분석 (?tab=gap)
     #/login            로그인 / 회원가입 (?join=1) — 일반 아이디 + 카카오·네이버
     #/share/:id        공유 카드 (단톡방 링크로 들어오는 화면)
     #/place/:key       현장 QR로 들어오는 장소별 공고
     #/c/:id            담당자 큐레이션 묶음
   - 보여주기용 기능 데이터·도우미는 demo.js 에 있어요.
   - 카드 이미지 · 인스타 게시 · 브리핑 편집은 관리자(admin.html) 기능입니다.
   ========================================================== */

// ---------------- 상태 ----------------
const state = {
  user: store.get("user", null),
  saved: store.get("saved", {}), // { id: "관심" | "준비 중" | "신청 완료" | "결과 대기" }
  profile: store.get("profile", null), // 진단 결과
  checks: store.get("checks", {}), // { "id-idx": true }
  alert: store.get("alert", "조용히"),
  docIssued: store.get("docIssued", {}), // { 서류명: "YYYY-MM-DD" } 발급일
};
const persist = () => { ["saved", "checks", "profile", "alert", "user", "docIssued"].forEach((k) => store.set(k, state[k])); };
let pendingAction = null; // 로그인 안내 후 이어서 할 일 (예: 저장)

const PER_PAGE = 10;
const STAGES = ["관심", "준비 중", "신청 완료", "결과 대기"];
const visible = () => NOTICES.filter(isPublic);

// 버튼 5개 해당 체크 → 🟢 가능 / 🟡 추가 확인 / ⚪ 해당 아님 (확정 판정이 아닌 가능성 안내)
function matchLevel(n) {
  if (!state.profile) return null;
  const p = state.profile;
  const NO = { cls: "no", em: "⚪", text: "해당 아님 가능성" };
  const gu = (n.target.match(/(동구|서구|남구|북구|광산구)/) || [])[1];
  const where = p.labels["지역"];
  if (gu && where && where !== gu) return NO; // 다른 구 공고
  if (where === "광주 외" && n.target.includes("광주")) return NO;
  let s = 0;
  if (p.tags.some((t) => n.tags.includes(t))) s += 2;
  if (p.interest === n.cat) s += 1;
  if (n.target.includes("누구나")) s += 1;
  if (s >= 2) return { cls: "ok", em: "🟢", text: "해당 가능성 높음" };
  if (s === 1) return { cls: "check", em: "🟡", text: "추가 확인 필요" };
  return NO;
}
const fits = (n) => { const m = matchLevel(n); return m && m.cls !== "no"; };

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
  closeModal();
  closeTerm();
  const { seg, params } = parseHash();
  const sec = seg[0] || "landing";
  document.body.classList.toggle("is-landing", sec === "landing");
  const header = $("#siteHeader");
  header.classList.remove("mega-open", "m-open");
  $$(".gnb > ul > li").forEach((li) => li.classList.toggle("on", li.dataset.sec === ({ notice: "search", share: "search", place: "diag", c: "my" }[sec] || sec)));
  renderUtil();
  const views = { landing: viewLanding, home: viewHome, search: viewSearch, notice: viewNotice, briefing: viewBriefing, diag: viewDiag, my: viewMy, trend: viewTrend, login: viewLogin, share: viewShare, place: viewPlace, c: viewCuration };
  const y = window.scrollY;
  $("#main").innerHTML = (views[sec] || viewNotFound)(params, seg);
  window.scrollTo(0, keepScroll ? y : 0);
  hydratePosters();
}
window.addEventListener("hashchange", () => render());

function renderUtil() {
  $("#utilLinks").innerHTML = state.user
    ? `<span><b>${esc(state.user.name)}</b>님</span><span class="bar"></span><a href="#/my?tab=inbox">알림${unreadCount() ? ` <i class="cnt">${unreadCount()}</i>` : ""}</a><span class="bar"></span><a href="#/my">내 공고함</a><span class="bar"></span><button class="js-logout">로그아웃</button>`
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
      <div class="guide-box"><h3>카톡으로 받아 보기</h3><p>매주 월요일 아침 이번 주 광주 공고 5개를 카톡으로 보내 드려요. 로그인 없이 친구 추가만 하면 돼요.</p><a href="#/briefing?tab=kakao" class="more">주간 브리핑 받기 →</a></div>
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
    if (f.match && !fits(n)) return false;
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
              <div class="sub-line">${esc(n.target)}${m ? ` · <span class="match ${m.cls}">${m.em} ${m.text}</span>` : ""}</div>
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
  const seen = new Set(); // 용어 풀이는 페이지에서 처음 나올 때만

  const body = `
    <div class="view-head">
      <div class="vh-tags"><span class="tag ${catClass(n.cat)}">${n.cat}</span><span class="dday ${dd.cls}">${dd.text}</span>${m ? `<span class="match ${m.cls}">${m.em} ${m.text}</span>` : ""}</div>
      <h2>${esc(n.title)}</h2>
      <ul class="vh-meta">
        <li><span>지원 기관</span>${esc(n.org)}</li>
        <li><span>게시일</span>${fmtDot(n.postedDate)}</li>
        <li><span>조회</span>${n.views.toLocaleString()}</li>
      </ul>
    </div>
    ${n.change ? `<div class="change">📌 <b>변경 안내</b> · ${n.change.field}이 <s>${fmt(addDays(n.end - n.change.shift))}</s> → <b>${fmt(n.endDate)}</b>로 연장되었습니다.</div>` : ""}
    ${quick3HTML(n, seen)}
    <div class="fit-bar ${m ? m.cls : ""}">
      ${m
        ? `<span class="fit-em">${m.em}</span><div><b>${m.text}</b> <span class="muted">· 내 조건(${Object.values(state.profile.labels).map(esc).join(" · ")}) 기준</span><small>확정 판정이 아니라 가능성 안내예요. 신청 전 원문을 꼭 확인하세요.</small></div><a class="link" href="#/diag?retry=1">조건 바꾸기</a>`
        : `<span class="fit-em">🟢🟡⚪</span><div><b>나도 해당될까요?</b><small>신분·나이·지역 등 버튼 5개만 누르면 모든 공고에 해당 가능성을 표시해 드려요. 입력값은 이 기기에만 저장돼요.</small></div><a class="btn btn-soft btn-sm" href="#/diag">해당 체크하기</a>`}
    </div>
    <div class="view-tools">
      <button class="btn btn-primary btn-sm" data-toast="기관 원문 페이지로 이동합니다 (프로토타입)">공고 원문 바로가기 ↗</button>
      <button class="btn btn-ghost btn-sm ${saved ? "is-on" : ""}" data-save="${n.id}">${saved ? "★ 관심 공고 저장됨" : "☆ 관심 공고 저장"}</button>
      <button class="btn btn-ghost btn-sm" data-ics="${n.id}">📅 캘린더에 추가</button>
      <button class="btn btn-ghost btn-sm" data-sharemodal="${n.id}">💬 공유하기</button>
      <button class="btn btn-ghost btn-sm js-print">🖨 인쇄</button>
    </div>

    <div class="view-layout">
    <aside class="view-aside">
      <h3 class="h-tit">포스터 카드</h3>
      ${posterHTML(n)}
      <p class="poster-note">공고 내용으로 자동 생성된 카드예요. 저장해서 단톡방이나 SNS에 공유해 보세요.</p>
    </aside>
    <div class="view-main">
    <div class="attach">
      <span class="at-label">📎 첨부 파일 <b>2</b></span>
      <ul>
        ${[["HWP", `${n.title} 공고문.hwp`, "182KB"], ["HWP", "신청서 및 제출 서류 양식.hwp", "64KB"]].map(([ext, name, size]) => `
        <li><button type="button" data-toast="첨부 파일을 내려받습니다 (프로토타입)" title="${esc(name)} 내려받기">
          <i class="ext ext-${ext.toLowerCase()}">${ext}</i><span class="at-name">${esc(name)}</span><small>${size}</small><span class="at-dl" aria-hidden="true">⬇</span>
        </button></li>`).join("")}
      </ul>
    </div>
    <h3 class="h-tit">공고 개요</h3>
    <table class="info-table">
      <tbody>
        <tr><th scope="row">지원 분야</th><td>${n.cat}</td><th scope="row">지원 기관</th><td>${esc(n.org)}</td></tr>
        <tr><th scope="row">지원 대상</th><td colspan="3">${withTerms(n.target, seen)}</td></tr>
        <tr><th scope="row">지원 내용</th><td colspan="3">${withTerms(n.support, seen)}</td></tr>
        <tr><th scope="row">접수 기간</th><td colspan="3">${fmtDot(n.postedDate)} ~ ${fmtDot(n.endDate)} <span class="dday ${dd.cls}">${dd.text}</span></td></tr>
        <tr><th scope="row">키워드</th><td colspan="3">${n.tags.map((t) => `<a class="kw" href="#/search?q=${encodeURIComponent(t)}">#${esc(t)}</a>`).join(" ")}</td></tr>
      </tbody>
    </table>

    <h3 class="h-tit">AI 3줄 요약 <small>참고용</small></h3>
    <div class="ai-box">
      <ol>${n.summary.map((s) => `<li>${withTerms(s, seen)}</li>`).join("")}</ol>
      <p class="ai-note">AI가 공고 원문을 바탕으로 정리하고 담당자가 검수했습니다. 밑줄 친 용어를 누르면 쉬운 설명이 나와요.</p>
    </div>

    <h3 class="h-tit">원문 근거 <small>첨부 PDF 2쪽 (예시)</small></h3>
    <blockquote class="quote">${withTerms(n.evidence, seen)}</blockquote>

    <h3 class="h-tit">공고에 물어보기 <small>AI 시범 · 원문에 있는 내용으로만 답해요</small></h3>
    <div class="ask-box" data-id="${n.id}">
      <div class="ask-log js-ask-log"><div class="bubble bot">이 공고에 대해 궁금한 점을 물어보세요. 원문 문장을 근거로 답하고, 원문에 없는 내용은 문의처를 알려 드릴게요.</div></div>
      <div class="ask-chips">${ASK_SAMPLES.map((q) => `<button type="button" class="chip-q" data-ask="${esc(q)}">${esc(q)}</button>`).join("")}</div>
      <form class="ask-form js-ask-form" autocomplete="off"><input name="q" placeholder="예: 개인사업자도 신청할 수 있나요?" aria-label="공고에 질문하기" /><button class="btn btn-primary btn-sm">질문</button></form>
    </div>

    <h3 class="h-tit">준비 서류 체크리스트 <small><span class="js-doc-count">${done}</span>/${n.docs.length} 준비</small></h3>
    <div class="checklist">
      ${n.docs.map((d, i) => {
        const iss = docIssuer(d);
        const elsewhere = state.user && !state.checks[n.id + "-" + i] && readyElsewhere(d, n.id);
        return `<div class="cl-row">
          <label><input type="checkbox" data-check="${n.id}-${i}" ${state.checks[n.id + "-" + i] ? "checked" : ""} /> ${esc(d)}</label>
          ${elsewhere ? `<em class="cl-ready">✔ 다른 공고에서 준비함</em>` : ""}
          <span class="cl-meta">${iss.where === "공고 첨부 양식" || iss.where.startsWith("본인") ? esc(iss.where) : `<button type="button" class="cl-where" data-toast="${esc(iss.where)}(으)로 이동합니다 (프로토타입)">${esc(iss.where)} ↗</button>`} · ${esc(iss.how)}</span>
        </div>`;
      }).join("")}
    </div>
    ${state.user ? `<p class="notice-txt">✔ 체크한 서류는 같은 서류가 필요한 다른 공고에도 ‘준비함’으로 표시돼요. <a class="link" href="#/my?tab=docs">서류 준비 현황 →</a></p>`
      : `<p class="hint-login js-cl-hint hidden">💡 로그인하면 다음에 이어서 할 수 있어요. 지금 체크한 내용은 이 기기에만 남아요. <a class="link" href="#/login?next=${encodeURIComponent("notice/" + n.id)}">로그인</a></p>`}
    </div>
    </div>

    <div class="view-btns">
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

// 3초 요약 카드: 누가 / 뭘 받나 / 언제까지
function quick3HTML(n, seen = new Set(), compact = false) {
  const dd = dday(n);
  const un = UNSURE[n.id] || {};
  const flag = (k) => (un[k] ? `<span class="unsure" title="AI가 원문에서 확실히 찾지 못한 내용이에요">⚠ 원문 확인 필요 · ${esc(un[k])}</span>` : "");
  return `
    <div class="quick3 ${compact ? "compact" : ""}">
      <div><span class="q3-k">👤 누가</span><p>${withTerms(n.target, seen)}</p>${flag("target")}</div>
      <div><span class="q3-k">🎁 뭘 받나</span><p>${withTerms(n.support, seen)}</p>${flag("support")}</div>
      <div><span class="q3-k">⏰ 언제까지</span><p><b>${fmt(n.endDate)}</b>${dd.d >= 0 ? " 마감" : " 마감됨"} <span class="dday ${dd.cls}">${dd.text}</span></p></div>
    </div>`;
}
// 같은 서류를 다른 공고에서 이미 준비했는지
function readyElsewhere(doc, exceptId) {
  return NOTICES.some((x) => x.id !== exceptId && x.docs.some((d, i) => d === doc && state.checks[x.id + "-" + i]));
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
  for (const fig of figs) {
    const n = NOTICES.find((x) => x.id === +fig.dataset.id);
    if (!n) continue;
    try {
      const { url } = await POSTER.toDataURL(n); // 템플릿 배경 + 공고 텍스트 자동 렌더링
      if (!fig.isConnected) continue;
      $("img", fig).src = url;
      fig.classList.add("loaded");
      const a = $(".poster-dl", fig);
      a.href = url;
      a.classList.remove("is-loading");
    } catch (err) {
      fig.classList.add("failed");
      $(".poster-dl", fig).textContent = "포스터를 만들지 못했어요";
    }
  }
}

// ---------------- 오늘의 브리핑 ----------------
function viewBriefing(params) {
  const dateKey = params.get("date");
  const kakao = params.get("tab") === "kakao";
  const archive = params.get("tab") === "archive" || !!dateKey;
  const tabs = [["오늘의 브리핑", "#/briefing", !archive && !kakao], ["지난 브리핑", "#/briefing?tab=archive", archive], ["카톡 주간 브리핑", "#/briefing?tab=kakao", kakao]];
  const list = briefingArchive(visible());
  const crumbs = [["오늘의 브리핑", "#/briefing"], [kakao ? "카톡 주간 브리핑" : archive ? "지난 브리핑" : "오늘의 브리핑", archive && dateKey ? "#/briefing?tab=archive" : ""]];
  let body;
  if (kakao) {
    body = kakaoBriefingHTML();
  } else if (dateKey) {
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

// 카톡 주간 브리핑 (로그인 없이 친구 추가만으로 구독 — 시연용)
function weeklyPicks(cats) {
  const open = visible().filter((n) => dday(n).d >= 0 && (!cats || !cats.length || cats.includes(n.cat)));
  return [...open].sort((a, b) => b.views - a.views).slice(0, 5);
}
function kakaoMsgHTML(picks, mon = nextMonday()) {
  return `
    <div class="kk-msg">
      <div class="kk-head">📰 이번 주 광주 공고 ${picks.length}개</div>
      <div class="kk-sub">${mon.getMonth() + 1}월 ${mon.getDate()}일(월) · GJ Insight 주간 브리핑</div>
      <ol>${picks.map((n) => `<li><a href="#/share/${n.id}"><b>[${n.cat}] ${esc(n.title)}</b><span>${esc(n.support)} · ${dday(n).text}</span></a></li>`).join("") || "<li>이번 주 해당 분야 공고가 없어요.</li>"}</ol>
      <a class="kk-btn" href="#/briefing">브리핑 전체 보기</a>
      <p class="kk-foot">수신 거부: 채널 차단 · 주 1회만 보내요</p>
    </div>`;
}
function kakaoBriefingHTML() {
  const sub = store.get("kakaoSub", null);
  const cats = sub ? sub.cats : [];
  const mon = nextMonday();
  return `
    <div class="kakao-wrap">
      <div class="kk-info">
        <h3>월요일 아침, 카톡으로 <em>이번 주 광주 공고 5개</em></h3>
        <p class="muted">사이트에 들어오지 않아도 돼요. 카카오톡 채널을 친구 추가하면 매주 월요일 오전 8시에 한 줄 요약을 보내 드려요.</p>
        <ul class="benefit"><li>회원가입·로그인 없이 친구 추가 한 번이면 끝</li><li>주 1회만 보내요 — 알림 폭탄 없음</li><li>관심 분야만 골라 받을 수 있어요</li></ul>
        <form class="js-kakao-form">
          <p class="kk-label">받고 싶은 분야 <small class="muted">(선택하지 않으면 전체)</small></p>
          <div class="kk-cats">${CATS.map((c) => `<label><input type="checkbox" name="cat" value="${c.name}" ${cats.includes(c.name) ? "checked" : ""} /> ${c.em} ${c.name}</label>`).join("")}</div>
          ${sub
            ? `<div class="kk-on">✅ 구독 중 · 다음 발송 <b>${fmt(mon)}(월) 오전 8:00</b></div>
               <div class="form-btns"><button class="btn btn-primary">분야 저장</button><button type="button" class="btn btn-ghost js-kakao-off">구독 해지</button></div>`
            : `<div class="form-btns"><button class="btn btn-kakao btn-auto">💬 카카오톡 채널 친구 추가하고 받기</button></div>`}
        </form>
        <p class="notice-txt">프로토타입: 실제 메시지는 보내지 않아요. 정식 서비스는 정보성 메시지 수신 동의·발송 비용 확인 후 운영하며, 시연 단계에서는 카카오 채널 또는 이메일로 대신할 수 있어요.</p>
      </div>
      <div class="phone" aria-label="카카오톡 메시지 미리보기">
        <div class="phone-top"><span>‹</span><b>GJ 인사이트</b><span>≡</span></div>
        <div class="chat">
          <div class="chat-date">${fmtFull(mon)}</div>
          <div class="chat-row"><span class="chat-pf">GJ</span><div>${kakaoMsgHTML(weeklyPicks(cats), mon)}<span class="chat-time">오전 8:00</span></div></div>
        </div>
      </div>
    </div>`;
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
  const tab = ["situation", "qr"].includes(params.get("tab")) ? params.get("tab") : "diag";
  const tabs = [["3분 맞춤 진단", "#/diag", tab === "diag"], ["상황별 공고", "#/diag?tab=situation", tab === "situation"], ["현장 QR", "#/diag?tab=qr", tab === "qr"]];
  const open = visible().filter((n) => dday(n).d >= 0);
  let body;

  if (tab === "qr") {
    body = `
      <p class="lead">대학·행정복지센터·창업센터 게시판에 붙은 포스터 QR을 찍으면, 검색하지 않아도 <b>그 장소에 맞는 공고만</b> 바로 보여 드려요.</p>
      <ul class="qr-grid">${PLACES.map((p) => `
        <li class="qr-card">
          ${fakeQR(p.key)}
          <div>
            <b>${p.em} ${p.name}</b>
            <small>${p.where}</small>
            <em>${open.filter((n) => placeMatch(p, n)).length}건 모집 중</em>
            <a class="btn btn-ghost btn-sm" href="#/place/${p.key}">QR 찍은 화면 보기 →</a>
          </div>
        </li>`).join("")}</ul>
      <p class="notice-txt">예시 QR이라 실제로 스캔되지는 않아요. 정식 서비스에서는 관리자 페이지에서 장소별 QR 포스터를 인쇄해 배포해요.</p>`;
  } else if (tab === "situation") {
    body = `
      <p class="lead">지금 내 상황을 고르면 관련 공고만 모아서 보여 드려요.</p>
      <ul class="situ-list">${EVENTS.map((e) => `<li><a href="#/search?tag=${encodeURIComponent(e.tag)}"><span class="qm-ic">${e.em}</span><div><b>${e.title}</b><small>${e.desc}</small></div><em>${open.filter((n) => n.tags.includes(e.tag)).length}건</em></a></li>`).join("")}</ul>`;
  } else if (params.get("result") === "1" && state.profile) {
    const all = open.map((n) => ({ n, m: matchLevel(n) }));
    const res = all.filter((x) => x.m.cls !== "no").sort((a, b) => (a.m.cls === b.m.cls ? 0 : a.m.cls === "ok" ? -1 : 1));
    const noCnt = all.length - res.length;
    body = `
      <div class="result-head">
        <h2>해당 가능성이 있는 공고 <b>${res.length}건</b>을 찾았어요</h2>
        <p>${Object.values(state.profile.labels).map(esc).join(" · ")}</p>
        <p class="fit-legend"><span>🟢 해당 가능성 높음 <b>${res.filter((x) => x.m.cls === "ok").length}</b></span><span>🟡 추가 확인 필요 <b>${res.filter((x) => x.m.cls === "check").length}</b></span><span>⚪ 해당 아님 가능성 <b>${noCnt}</b> (목록에서 숨김)</span></p>
        <p class="muted small">확정 판정이 아니라 가능성 안내예요. 신청 전 원문을 꼭 확인하세요.</p>
      </div>
      ${state.user ? "" : `<div class="login-nudge">💡 <b>이 조건을 저장하면 다음부터 모든 공고에 자동 표시돼요.</b> 지금은 이 기기에만 저장되어 있어요. <a class="btn btn-soft btn-sm" href="#/login?next=${encodeURIComponent("my?tab=settings")}">로그인하고 저장</a></div>`}
      <table class="board-table">
        <caption class="blind">진단 결과 공고</caption>
        <colgroup><col style="width:140px" /><col /><col style="width:130px" /><col style="width:80px" /></colgroup>
        <thead><tr><th scope="col">판정</th><th scope="col">공고명</th><th scope="col">지원 기관</th><th scope="col">상태</th></tr></thead>
        <tbody>${res.map(({ n, m }) => `<tr><td><span class="match ${m.cls}">${m.em} ${m.text}</span></td><td class="subject"><a href="#/notice/${n.id}">${esc(n.title)}</a><div class="sub-line">${esc(n.support)}</div></td><td>${esc(n.org)}</td><td><span class="dday ${dday(n).cls}">${dday(n).text}</span></td></tr>`).join("") || `<tr><td colspan="4" class="empty-row">지금 열린 공고 중에는 없어요. 알림을 켜 두면 새 공고가 올라올 때 알려 드려요.</td></tr>`}</tbody>
      </table>
      <div class="form-btns">
        <a class="btn btn-primary" href="#/search?match=1">공고 찾기에서 계속 보기</a>
        <a class="btn btn-ghost" href="#/diag?retry=1">다시 진단하기</a>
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

// ---------------- 내 공고함 (로그인 이후 기능 — 시연용) ----------------
const LEVELS = ["조용히", "보통", "적극적"];
const savedItems = () => Object.entries(state.saved).map(([id, s]) => ({ n: NOTICES.find((x) => x.id === +id), s })).filter((x) => x.n && isPublic(x.n));

// 알림함: 저장한 공고의 마감·변경 + 내 조건에 맞는 새 공고 + 주간 브리핑
function buildInbox() {
  const out = [];
  out.push({ key: "brief", lv: "조용히", ic: "📰", title: "주간 브리핑이 도착했어요", body: `이번 주 광주 공고 5개 · ${fmt(nextMonday())}(월) 발송 예정`, href: "#/briefing?tab=kakao", when: "매주 월 08:00" });
  savedItems().forEach(({ n }) => {
    const d = dday(n).d;
    if (d >= 0 && d <= 3) out.push({ key: "dl-" + n.id, lv: "보통", ic: "⏰", title: `마감 ${dday(n).text} · 서두르세요`, body: n.title, href: `#/notice/${n.id}`, when: "오늘 09:00" });
    if (n.change) out.push({ key: "ch-" + n.id, lv: "보통", ic: "📌", title: `${n.change.field} 변경`, body: n.title, diff: [fmt(addDays(n.end - n.change.shift)), fmt(n.endDate)], href: `#/notice/${n.id}`, when: "어제 17:20" });
  });
  if (state.profile) {
    visible().filter((n) => n.posted <= 5 && dday(n).d >= 0 && !state.saved[n.id] && matchLevel(n).cls === "ok")
      .forEach((n) => out.push({ key: "new-" + n.id, lv: "적극적", ic: "🆕", title: "내 조건에 맞는 새 공고", body: n.title, href: `#/notice/${n.id}`, when: `${n.posted}일 전` }));
  }
  const cap = LEVELS.indexOf(state.alert);
  const read = store.get("inboxRead", {});
  return out.map((x) => ({ ...x, sent: LEVELS.indexOf(x.lv) <= cap, read: !!read[x.key] }));
}
const unreadCount = () => (state.user ? buildInbox().filter((x) => x.sent && !x.read).length : 0);

function historyRows() {
  const res = store.get("histResult", {});
  const fromSaved = savedItems().filter(({ s }) => s === "신청 완료" || s === "결과 대기")
    .map(({ n }) => ({ key: "n" + n.id, id: n.id, title: n.title, org: n.org, date: fmtISO(TODAY), result: "결과 대기", amount: n.support }));
  return [...fromSaved, ...DEMO_HISTORY].map((r) => ({ ...r, result: res[r.key] || r.result }));
}

function recommend() {
  const hidden = store.get("recoHidden", []);
  const savedCats = savedItems().map(({ n }) => n.cat);
  const p = state.profile;
  return visible().filter((n) => dday(n).d >= 0 && !state.saved[n.id] && !hidden.includes(n.id)).map((n) => {
    const why = [];
    let s = 0;
    const tag = p && p.tags.find((t) => n.tags.includes(t));
    if (tag) { why.push(`내 조건 ‘${tag}’과 맞아요`); s += 2; }
    if (savedCats.includes(n.cat)) { why.push(`저장한 ‘${n.cat}’ 공고와 같은 분야`); s += 2; }
    if (p && p.interest === n.cat && !savedCats.includes(n.cat)) { why.push(`관심 분야 ‘${n.cat}’`); s += 1; }
    if (n.views > 1000) { why.push("많은 사람이 본 공고"); s += 0.5; }
    if (dday(n).d <= 7) why.push("마감이 가까워요");
    if (p && matchLevel(n).cls === "no") s -= 3;
    return { n, s, why };
  }).sort((a, b) => b.s - a.s).slice(0, 6);
}

function viewMy(params) {
  let tab = params.get("tab") || "saved";
  if (tab === "profile" || tab === "alert") tab = "settings";
  const TABS = [["saved", "저장한 공고"], ["inbox", "알림함"], ["docs", "서류 준비"], ["history", "지원 이력"], ["reco", "맞춤 추천"], ["curation", "큐레이션"], ["settings", "내 정보·설정"]];
  const unread = unreadCount();
  const tabs = TABS.map(([k, l]) => [l + (k === "inbox" && unread ? ` <i class="cnt">${unread}</i>` : ""), k === "saved" ? "#/my" : `#/my?tab=${k}`, tab === k]);
  const label = (TABS.find((t) => t[0] === tab) || TABS[0])[1];
  const page = (body) => subPage({ title: "내 공고함", desc: "저장한 공고, 알림, 서류 준비를 한곳에서 관리하세요.", crumbs: [["내 공고함", "#/my"], [label]], tabs, body });

  if (!state.user) {
    return page(`
      <div class="empty-box">
        <div class="em">⭐</div>
        <h2>로그인이 필요한 메뉴입니다</h2>
        <p>공고 보기·검색·해당 체크·주간 브리핑은 로그인 없이도 이용할 수 있어요.</p>
        <a class="btn btn-primary" href="#/login?next=${encodeURIComponent("my" + (tab !== "saved" ? "?tab=" + tab : ""))}">로그인하기</a>
      </div>
      ${compareHTML()}`);
  }

  if (tab === "inbox") return page(inboxHTML());
  if (tab === "docs") return page(docsHTML());
  if (tab === "history") return page(historyHTML());
  if (tab === "reco") return page(recoHTML());
  if (tab === "curation") return page(curationAdminHTML());
  if (tab === "settings") return page(settingsHTML());

  // 저장한 공고 (기본: D-day 순)
  const st = params.get("st") || "";
  const sort = params.get("sort") || "dday";
  const items = savedItems();
  const shown = (st ? items.filter((x) => x.s === st) : items).sort((a, b) => {
    if (sort === "saved") return 0;
    const da = dday(a.n).d, db = dday(b.n).d;
    return (da < 0) - (db < 0) || da - db; // 마감된 공고는 맨 뒤
  });
  const q = (o) => { const p = new URLSearchParams({ ...(st ? { st } : {}), ...(sort !== "dday" ? { sort } : {}), ...o }); [...p].forEach(([k, v]) => { if (!v) p.delete(k); }); const s = p.toString(); return "#/my" + (s ? "?" + s : ""); };
  return page(`
    <div class="list-top">
      <div class="stage-tabs">
        ${[["", "전체", items.length], ...STAGES.map((s) => [s, s, items.filter((x) => x.s === s).length])].map(([v, l, c]) => `<a href="${q({ st: v })}" class="${st === v ? "on" : ""}">${l} <b>${c}</b></a>`).join("")}
      </div>
      <div class="sort">${[["dday", "D-day 순"], ["saved", "저장 순"]].map(([v, l]) => `<a href="${q({ sort: v === "dday" ? "" : v })}" class="${sort === v ? "on" : ""}">${l}</a>`).join("")}</div>
    </div>
    <table class="board-table">
      <caption class="blind">저장한 공고</caption>
      <colgroup><col style="width:64px" /><col /><col style="width:110px" /><col style="width:110px" /><col style="width:130px" /><col style="width:80px" /></colgroup>
      <thead><tr><th scope="col">번호</th><th scope="col">공고명</th><th scope="col">마감</th><th scope="col">서류 준비</th><th scope="col">진행 상태</th><th scope="col">관리</th></tr></thead>
      <tbody>
        ${shown.map(({ n, s }, i) => {
          const done = n.docs.filter((_, k) => state.checks[n.id + "-" + k]).length;
          const m = matchLevel(n);
          return `<tr>
            <td class="no">${shown.length - i}</td>
            <td class="subject"><a href="#/notice/${n.id}">${esc(n.title)}</a><div class="sub-line">${esc(n.org)}${m ? ` · <span class="match ${m.cls}">${m.em} ${m.text}</span>` : ""}</div></td>
            <td><span class="dday ${dday(n).cls}">${dday(n).text}</span></td>
            <td><a class="link" href="#/my?tab=docs">${done}/${n.docs.length}</a></td>
            <td><select class="stage-select js-stage" data-id="${n.id}" aria-label="진행 상태">${STAGES.map((x) => `<option ${x === s ? "selected" : ""}>${x}</option>`).join("")}</select></td>
            <td><button class="btn btn-ghost btn-xs" data-save="${n.id}">삭제</button></td>
          </tr>`;
        }).join("") || `<tr><td colspan="6" class="empty-row">저장한 공고가 없어요.<br /><a class="btn btn-ghost btn-sm mt-16" href="#/search">공고 찾으러 가기</a></td></tr>`}
      </tbody>
    </table>
    <p class="notice-txt">진행 상태를 ‘신청 완료’로 바꾸면 <a class="link" href="#/my?tab=history">지원 이력</a>에 자동으로 기록돼요.</p>`);
}

function inboxHTML() {
  const list = buildInbox();
  return `
    <div class="list-top">
      <p class="total">현재 알림 강도 <b>${{ 조용히: "🔕", 보통: "🔔", 적극적: "📢" }[state.alert]} ${state.alert}</b> · 카톡으로 받은 알림 <b>${list.filter((x) => x.sent).length}</b>건</p>
      <div class="sort"><button class="link js-inbox-read">모두 읽음</button><a class="link" href="#/my?tab=settings">알림 강도 바꾸기</a></div>
    </div>
    <ul class="inbox">${list.map((x) => `
      <li class="${x.sent ? "" : "muted-item"} ${x.read || !x.sent ? "" : "unread"}">
        <a href="${x.href}" data-read="${x.key}">
          <span class="ib-ic">${x.ic}</span>
          <div class="ib-body">
            <b>${esc(x.title)}</b>
            <p>${esc(x.body)}</p>
            ${x.diff ? `<p class="ib-diff">이전 <s>${x.diff[0]}</s> → 새 값 <b>${x.diff[1]}</b></p>` : ""}
            <small>${x.sent ? `💬 카카오톡으로 보냄 · ${x.when}` : `현재 ‘${state.alert}’ 단계라 카톡으로 보내지 않았어요 (여기에만 표시) · ‘${x.lv}’ 이상에서 받음`}</small>
          </div>
        </a>
      </li>`).join("")}</ul>
    ${Object.keys(state.saved).length ? "" : `<p class="notice-txt">공고를 ☆ 저장하면 마감 D-3·D-1, 마감 연장, 대상 변경, 추가 모집 소식이 여기에 와요.</p>`}
    <p class="notice-txt">서식 정리나 오타 수정 같은 사소한 변경은 알리지 않아요. (프로토타입: 실제 카톡 발송 없음)</p>`;
}

function docsHTML() {
  const need = {};
  savedItems().forEach(({ n }) => n.docs.forEach((d, i) => { (need[d] ||= []).push({ n, i }); }));
  const docs = Object.entries(need).sort((a, b) => b[1].length - a[1].length);
  if (!docs.length) return `<div class="empty-box">저장한 공고가 없어서 준비할 서류가 없어요.<br /><a class="btn btn-ghost btn-sm" href="#/search">공고 찾으러 가기</a></div>`;
  const ready = docs.filter(([, l]) => l.every(({ n, i }) => state.checks[n.id + "-" + i])).length;
  return `
    <div class="doc-progress"><div><b>${ready}</b> / ${docs.length}종 준비 완료</div><span class="dp-bar"><i style="width:${(ready / docs.length) * 100}%"></i></span></div>
    <p class="lead small">저장한 공고 ${Object.keys(state.saved).length}건에 필요한 서류를 모았어요. 공통 서류는 한 번만 체크하면 모든 공고에 ‘준비됨’으로 표시돼요.</p>
    <table class="board-table doc-table">
      <caption class="blind">서류 준비 현황</caption>
      <colgroup><col style="width:56px" /><col /><col style="width:170px" /><col style="width:150px" /><col style="width:130px" /></colgroup>
      <thead><tr><th scope="col">준비</th><th scope="col">서류 · 필요한 공고</th><th scope="col">발급처</th><th scope="col">발급일</th><th scope="col">유효기간</th></tr></thead>
      <tbody>${docs.map(([d, list]) => {
        const iss = docIssuer(d);
        const ok = list.every(({ n, i }) => state.checks[n.id + "-" + i]);
        const issued = state.docIssued[d];
        let valid = `<span class="muted">기한 없음</span>`;
        if (iss.valid && issued) {
          const left = iss.valid - Math.round((TODAY - new Date(issued + "T00:00:00")) / 86400000);
          valid = left >= 0 ? `<span class="${left <= 14 ? "red" : ""}">D-${left} <small class="muted">(${iss.valid}일)</small></span>` : `<span class="red">만료 · 재발급 필요</span>`;
        } else if (iss.valid) valid = `<span class="muted">발급 후 ${iss.valid}일</span>`;
        return `<tr>
          <td><input type="checkbox" data-doccheck="${esc(d)}" ${ok ? "checked" : ""} aria-label="${esc(d)} 준비 완료" /></td>
          <td class="subject"><b>${esc(d)}</b>${list.length > 1 ? ` <span class="common">공통 ${list.length}건</span>` : ""}<div class="sub-line">${list.map(({ n }) => `<a href="#/notice/${n.id}">${esc(n.title)}</a>`).join(" · ")}</div></td>
          <td>${iss.where === "공고 첨부 양식" || iss.where.startsWith("본인") ? esc(iss.where) : `<button class="cl-where" data-toast="${esc(iss.where)}(으)로 이동합니다 (프로토타입)">${esc(iss.where)} ↗</button>`}<div class="sub-line">${esc(iss.how)}</div></td>
          <td>${iss.valid ? `<input type="date" class="date-in" data-issued="${esc(d)}" value="${issued || ""}" max="${fmtISO(TODAY)}" aria-label="${esc(d)} 발급일" />` : "-"}</td>
          <td>${valid}</td>
        </tr>`;
      }).join("")}</tbody>
    </table>
    <p class="notice-txt">발급일을 입력하면 유효기간이 14일 이하로 남았을 때 알려 드려요. (예시 기준 · 기관마다 다를 수 있어요)</p>`;
}

function historyHTML() {
  const rows = historyRows();
  const retry = store.get("histRetry", {});
  const sel = rows.filter((r) => r.result === "선정");
  return `
    <div class="hist-sum">
      <div><span>${TODAY.getFullYear()}년 지원</span><b>${rows.length}건</b></div>
      <div><span>선정</span><b class="green">${sel.length}건</b></div>
      <div><span>탈락</span><b>${rows.filter((r) => r.result === "탈락").length}건</b></div>
      <div><span>결과 대기</span><b>${rows.filter((r) => r.result === "결과 대기").length}건</b></div>
    </div>
    ${sel.length ? `<div class="hist-note">🎉 <b>연말 총정리</b> · 올해 받은 지원: ${sel.map((r) => esc(r.amount || r.title)).join(" / ")}</div>` : ""}
    <table class="board-table">
      <caption class="blind">나의 지원 이력</caption>
      <colgroup><col /><col style="width:120px" /><col style="width:120px" /><col style="width:240px" /></colgroup>
      <thead><tr><th scope="col">공고명</th><th scope="col">신청일</th><th scope="col">결과</th><th scope="col">안내</th></tr></thead>
      <tbody>${rows.map((r) => `<tr>
        <td class="subject">${r.id ? `<a href="#/notice/${r.id}">${esc(r.title)}</a>` : `<b>${esc(r.title)}</b>`}<div class="sub-line">${esc(r.org)}</div></td>
        <td class="date">${r.date.replace(/-/g, ".")}</td>
        <td><select class="stage-select js-hist" data-key="${r.key}" aria-label="결과">${["결과 대기", "선정", "탈락"].map((x) => `<option ${x === r.result ? "selected" : ""}>${x}</option>`).join("")}</select></td>
        <td class="small">${r.result === "선정" ? `⚠ 중복 수혜 주의 — 같은 목적의 사업은 함께 지원받지 못할 수 있어요`
          : r.result === "탈락" ? `<button class="btn btn-ghost btn-xs ${retry[r.key] ? "is-on" : ""}" data-retry="${r.key}">${retry[r.key] ? "🔔 재공고 알림 켜짐" : "🔔 재공고 알림 받기"}</button>`
          : `<span class="muted">발표 후 결과를 바꿔 주세요</span>`}</td>
      </tr>`).join("")}</tbody>
    </table>
    <p class="notice-txt">🔒 지원 이력은 본인만 볼 수 있어요. 기관이나 다른 사용자에게 공개되지 않아요. (예시 데이터 포함)</p>`;
}

function recoHTML() {
  const list = recommend();
  const hidden = store.get("recoHidden", []);
  const tags = state.profile ? state.profile.tags : [];
  const fc = FORECAST.filter((f) => !tags.length || f.tags.some((t) => tags.includes(t)));
  return `
    <p class="lead small">저장한 공고와 내 조건을 바탕으로 골랐어요. 👎를 누르면 비슷한 공고를 덜 보여 드려요.${state.profile ? "" : ` <a class="link" href="#/diag">내 조건을 입력하면 더 정확해져요 →</a>`}</p>
    <ul class="reco-list">${list.map(({ n, why }) => `
      <li>
        <div class="rc-top"><span class="tag ${catClass(n.cat)}">${n.cat}</span><span class="dday ${dday(n).cls}">${dday(n).text}</span></div>
        <a class="rc-title" href="#/notice/${n.id}">${esc(n.title)}</a>
        <p class="rc-sup">${esc(n.support)}</p>
        <div class="rc-why">${(why.length ? why : ["새로 올라온 공고"]).map((w) => `<span>💡 ${esc(w)}</span>`).join("")}</div>
        <div class="rc-btns"><button class="btn btn-ghost btn-xs" data-save="${n.id}">☆ 저장</button><button class="btn btn-ghost btn-xs" data-hide="${n.id}" title="이런 공고 덜 보기">👎 덜 보기</button></div>
      </li>`).join("") || `<li class="none">추천할 공고가 없어요.</li>`}</ul>
    ${hidden.length ? `<p class="notice-txt">덜 보기로 숨긴 공고 ${hidden.length}건 · <button class="link js-reco-reset">되돌리기</button></p>` : ""}

    <h3 class="h-tit">개인 맞춤 예고 <small>작년 이맘때 나온 공고 기준</small></h3>
    <ul class="gap-list fc-list">${fc.map((f) => `<li><span><b>${f.month}쯤</b> · ${esc(f.title)} <span class="muted small">— 올해도 나올 수 있어요</span></span><span class="muted">${f.last}</span></li>`).join("")}</ul>
    <button class="btn btn-ghost btn-sm mt-16" data-toast="공고가 올라오면 카톡으로 알려 드릴게요 (프로토타입)">🔔 예고 공고 나오면 알림 받기</button>`;
}

// 담당자 큐레이션: 멘토·센터 매니저가 공고를 묶어 링크로 전달
function curations() {
  let list = store.get("curations", null);
  if (!list) {
    list = [{ id: "demo1", owner: "demo", title: "[창업센터] 이번 달 청년 창업 공고 모음", note: "입주 기업 대표님들께 공유드려요. 마감 순으로 정리했어요.", ids: [10, 2, 1], views: 37, created: fmtISO(addDays(-3)) }];
    store.set("curations", list);
  }
  return list;
}
function curationAdminHTML() {
  const mine = curations();
  const open = visible().filter((n) => dday(n).d >= 0);
  return `
    <p class="lead small">멘토·센터 매니저처럼 여러 사람에게 공고를 전해야 할 때, 공고를 골라 <b>링크 하나</b>로 묶어 보내세요. 받는 사람은 로그인 없이 볼 수 있어요.</p>
    <table class="board-table">
      <caption class="blind">내 큐레이션</caption>
      <colgroup><col /><col style="width:80px" /><col style="width:90px" /><col style="width:230px" /></colgroup>
      <thead><tr><th scope="col">묶음 제목</th><th scope="col">공고</th><th scope="col">열람 수</th><th scope="col">관리</th></tr></thead>
      <tbody>${mine.map((c) => `<tr>
        <td class="subject"><a href="#/c/${c.id}">${esc(c.title)}</a><div class="sub-line">${c.created.replace(/-/g, ".")} 만듦${c.note ? " · " + esc(c.note) : ""}</div></td>
        <td>${c.ids.length}건</td>
        <td><b>${c.views}</b>회</td>
        <td><button class="btn btn-ghost btn-xs" data-copylink="c/${c.id}">🔗 링크 복사</button> <a class="btn btn-ghost btn-xs" href="#/c/${c.id}">보기</a> <button class="btn btn-ghost btn-xs" data-cdel="${c.id}">삭제</button></td>
      </tr>`).join("") || `<tr><td colspan="4" class="empty-row">아직 만든 묶음이 없어요.</td></tr>`}</tbody>
    </table>

    <h3 class="h-tit">새 묶음 만들기</h3>
    <form class="cur-form js-cur-form">
      <div class="fld"><label for="ct">제목</label><input id="ct" name="title" maxlength="40" placeholder="예: [OO대 취업지원센터] 12월 졸업생 추천 공고" /></div>
      <div class="fld"><label for="cn">한마디 <small class="muted">(선택)</small></label><input id="cn" name="note" maxlength="60" placeholder="받는 분들께 전할 말" /></div>
      <p class="kk-label">담을 공고</p>
      <div class="cur-pick">${open.map((n) => `<label><input type="checkbox" name="ids" value="${n.id}" /> <span class="tag ${catClass(n.cat)}">${n.cat}</span> ${esc(n.title)} <span class="dday ${dday(n).cls}">${dday(n).text}</span></label>`).join("")}</div>
      <div class="form-btns"><button class="btn btn-primary">묶음 만들고 링크 받기</button></div>
    </form>`;
}
function viewCuration(params, seg) {
  const list = curations();
  const c = list.find((x) => x.id === seg[1]);
  if (!c) return subPage({ title: "공고 묶음", crumbs: [["공고 묶음"]], body: `<div class="empty-box"><b>삭제되었거나 없는 묶음이에요.</b><br /><a class="btn btn-ghost btn-sm" href="#/search">공고 찾기</a></div>` });
  c.views += 1; // 열람 수 (시연용: 열 때마다 +1)
  store.set("curations", list);
  const items = c.ids.map((id) => visible().find((n) => n.id === id)).filter(Boolean).sort((a, b) => a.end - b.end);
  return subPage({
    title: "공고 묶음",
    desc: "담당자가 골라 보낸 공고예요. 로그인 없이 볼 수 있어요.",
    crumbs: [["공고 묶음"]],
    body: `
      <div class="cur-head"><span class="pill">📎 큐레이션</span><h2>${esc(c.title)}</h2>${c.note ? `<p>“${esc(c.note)}”</p>` : ""}<small class="muted">공고 ${items.length}건 · 열람 ${c.views}회</small></div>
      <ul class="share-list">${items.map((n) => `<li><a href="#/share/${n.id}"><span class="dday ${dday(n).cls}">${dday(n).text}</span><div><b>${esc(n.title)}</b><small>${esc(n.target)} · ${esc(n.support)}</small></div><i>›</i></a></li>`).join("")}</ul>`,
  });
}

function settingsHTML() {
  const p = state.profile;
  const u = state.user;
  const sub = store.get("kakaoSub", null);
  const acct = u.provider === "일반" ? AUTH.users().find((x) => x.uid === u.uid) : null;
  return `
    <h3 class="h-tit">내 조건 <small>모든 공고에 🟢🟡⚪ 자동 표시</small></h3>
    ${p ? `<table class="info-table"><tbody>${Object.entries(p.labels).map(([k, v]) => `<tr><th scope="row">${k}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>` : `<div class="empty-box">아직 조건을 입력하지 않았어요. 한 번만 입력하면 다시 체크할 필요가 없어요.</div>`}
    <div class="form-btns"><a class="btn btn-primary" href="#/diag?retry=1">${p ? "조건 수정하기" : "버튼 5개로 입력하기"}</a></div>

    <h3 class="h-tit">알림 강도</h3>
    <form class="alert-opts js-alert-form">
      ${[["조용히", "🔕", "주간 브리핑만 받아요 (월요일 아침 1회) · 기본값"], ["보통", "🔔", "주간 브리핑 + 저장한 공고의 마감(D-3·D-1)·변경 알림"], ["적극적", "📢", "위 내용 + 내 조건에 맞는 새 공고 즉시 알림"]]
        .map(([k, e, d]) => `<label><input type="radio" name="alert" value="${k}" ${state.alert === k ? "checked" : ""} /><span class="ao-ic">${e}</span><span><b>${k}</b><small>${d}</small></span></label>`).join("")}
      <p class="notice-txt">알림은 카카오톡으로 보내 드려요. 카톡 주간 브리핑: ${sub ? `<b>구독 중</b>` : `구독 안 함 · <a class="link" href="#/briefing?tab=kakao">구독하기</a>`}</p>
      <div class="form-btns"><button type="submit" class="btn btn-primary">저장</button></div>
    </form>

    <h3 class="h-tit">계정</h3>
    <table class="info-table"><tbody>
      <tr><th scope="row">로그인 방식</th><td>${u.provider === "일반" ? "아이디 로그인" : esc(u.provider) + " 간편 로그인"}</td></tr>
      <tr><th scope="row">${u.provider === "일반" ? "아이디" : "고유 ID"}</th><td>${esc(u.uid || "kakao_29381•••• (예시)")}</td></tr>
      <tr><th scope="row">닉네임</th><td>${esc(u.name)}</td></tr>
      ${acct ? `<tr><th scope="row">가입일</th><td>${acct.joined.replace(/-/g, ".")}</td></tr>` : ""}
      <tr><th scope="row">수집 정보</th><td>${u.provider === "일반" ? "아이디·닉네임" : "닉네임·고유 ID"}만 보관해요. 전화번호·이메일·사업자번호는 받지 않아요.</td></tr>
    </tbody></table>
    <div class="form-btns"><button class="btn btn-ghost js-logout">로그아웃</button><button class="btn btn-danger js-withdraw">탈퇴하고 내 데이터 모두 삭제</button></div>`;
}

// 비로그인 / 로그인 차이
function compareHTML() {
  const rows = [["공고 검색·요약 보기", "○", "○"], ["해당 여부 체크", "○ (이 기기만)", "○ (모든 기기)"], ["카톡 주간 브리핑", "○", "○"], ["관심 공고 저장", "✕", "○"], ["내 공고 맞춤 알림", "✕", "○"], ["서류 준비 이어서 하기", "✕", "○"], ["지원 이력 관리", "✕", "○"], ["맞춤 추천", "✕", "○"]];
  return `
    <h3 class="h-tit">로그인하면 이런 게 달라져요</h3>
    <table class="board-table cmp-table">
      <caption class="blind">비로그인과 로그인 비교</caption>
      <colgroup><col /><col style="width:160px" /><col style="width:160px" /></colgroup>
      <thead><tr><th scope="col">기능</th><th scope="col">비로그인</th><th scope="col">로그인</th></tr></thead>
      <tbody>${rows.map(([a, b, c]) => `<tr><td class="subject">${a}</td><td class="${b.startsWith("✕") ? "x" : ""}">${b}</td><td class="o">${c}</td></tr>`).join("")}</tbody>
    </table>`;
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

// ---------------- 로그인 / 회원가입 ----------------
// 일반 아이디 로그인 + 카카오·네이버 간편 로그인 (모두 프로토타입: 이 브라우저에만 저장)
function viewLogin(params) {
  const join = params.get("join") === "1";
  const next = params.get("next") || "";
  const nx = next ? `&next=${encodeURIComponent(next)}` : "";
  const social = (verb) => `
    <div class="login-btns">
      <button class="btn btn-kakao" data-login="카카오">💬 카카오로 ${verb}</button>
      <button class="btn btn-naver" data-login="네이버">N 네이버로 ${verb}</button>
    </div>`;
  if (state.user) {
    return subPage({ title: join ? "회원가입" : "로그인", crumbs: [[join ? "회원가입" : "로그인"]], body: `<div class="login-box"><h2>이미 로그인되어 있어요</h2><p class="muted"><b>${esc(state.user.name)}</b>님으로 이용 중이에요.</p><div class="login-btns"><a class="btn btn-primary" href="#/my">내 공고함으로</a><button class="btn btn-ghost js-logout">로그아웃</button></div></div>` });
  }
  const body = join
    ? `
      <div class="login-box join-box">
        <h2>회원가입</h2>
        <p class="muted">공고 보기·검색은 가입 없이도 돼요. 저장·알림이 필요할 때만 가입하세요.</p>
        ${social("3초 만에 가입")}
        <p class="notice-txt">간편 가입은 닉네임과 고유 ID만 받아요.</p>
        <div class="or"><span>또는 아이디로 가입</span></div>
        <form class="auth-form js-join-form" novalidate autocomplete="off">
          <div class="af-row">
            <label for="j-id">아이디</label>
            <div class="af-in"><input id="j-id" name="uid" placeholder="영문 소문자·숫자 4~16자" maxlength="16" autocomplete="username" /><button type="button" class="btn btn-ghost btn-sm js-idcheck">중복 확인</button></div>
            <p class="af-msg" data-for="uid"></p>
          </div>
          <div class="af-row">
            <label for="j-pw">비밀번호</label>
            <input id="j-pw" type="password" name="pw" placeholder="영문+숫자 포함 8자 이상" autocomplete="new-password" />
            <p class="af-msg" data-for="pw"></p>
          </div>
          <div class="af-row">
            <label for="j-pw2">비밀번호 확인</label>
            <input id="j-pw2" type="password" name="pw2" placeholder="한 번 더 입력" autocomplete="new-password" />
            <p class="af-msg" data-for="pw2"></p>
          </div>
          <div class="af-row">
            <label for="j-nick">닉네임</label>
            <input id="j-nick" name="nick" placeholder="사이트에서 불러 드릴 이름 (2~10자)" maxlength="10" />
            <p class="af-msg" data-for="nick"></p>
          </div>
          <div class="agree">
            <label class="all"><input type="checkbox" class="js-agree-all" /> <b>전체 동의</b></label>
            <label><input type="checkbox" name="a1" class="js-agree" /> [필수] 이용약관 동의 <button type="button" class="link" data-toast="이용약관 전문 보기 (프로토타입)">보기</button></label>
            <label><input type="checkbox" name="a2" class="js-agree" /> [필수] 개인정보 수집·이용 동의 <small class="muted">(아이디·닉네임만 수집)</small></label>
            <label><input type="checkbox" name="a3" class="js-agree" /> [선택] 카카오톡 알림 수신 동의</label>
            <p class="af-msg" data-for="agree"></p>
          </div>
          <button class="btn btn-primary btn-block">가입하기</button>
        </form>
        <p class="notice-txt">전화번호·이메일·사업자번호는 받지 않아요. (프로토타입: 서버로 전송되지 않고 이 브라우저에만 저장돼요)</p>
        <p class="login-alt">이미 회원이신가요? <a href="#/login${next ? "?next=" + encodeURIComponent(next) : ""}">로그인</a></p>
      </div>`
    : `
      <div class="login-box">
        <h2>로그인</h2>
        <p class="muted">로그인하면 저장·알림·조건 기억 기능을 쓸 수 있어요.</p>
        <form class="auth-form js-login-form" novalidate>
          <input name="uid" placeholder="아이디" aria-label="아이디" autocomplete="username" value="${esc(store.get("lastUid", ""))}" />
          <input type="password" name="pw" placeholder="비밀번호" aria-label="비밀번호" autocomplete="current-password" />
          <p class="af-msg" data-for="login"></p>
          <label class="keep"><input type="checkbox" name="keep" ${store.get("lastUid", "") ? "checked" : ""} /> 아이디 저장</label>
          <button class="btn btn-primary btn-block">로그인</button>
        </form>
        <div class="login-links">
          <button data-toast="가입한 닉네임으로 아이디를 찾아요 (프로토타입)">아이디 찾기</button><span class="sep"></span>
          <button data-toast="비밀번호 재설정 화면으로 이동해요 (프로토타입)">비밀번호 찾기</button><span class="sep"></span>
          <a href="#/login?join=1${nx}">회원가입</a>
        </div>
        <div class="or"><span>또는 간편 로그인</span></div>
        ${social("로그인")}
        <p class="demo-acct">체험용 계정 · 아이디 <b>demo</b> / 비밀번호 <b>demo1234</b> <button type="button" class="link js-demo-fill">자동 입력</button></p>
      </div>`;
  return subPage({ title: join ? "회원가입" : "로그인", crumbs: [[join ? "회원가입" : "로그인"]], body: body + `<div class="cmp-wrap">${compareHTML()}</div>` });
}

function finishLogin(user, msg) {
  state.user = user;
  persist();
  toast(msg);
  const act = pendingAction;
  pendingAction = null;
  const { seg, params } = parseHash();
  if (seg[0] === "login") {
    location.hash = "#/" + (params.get("next") || "home");
  } else {
    closeModal();
    render(true);
  }
  if (act) act();
}
function doLogin(provider) {
  finishLogin({ name: provider === "카카오" ? "카카오 사용자" : "네이버 사용자", provider }, `${provider} 계정으로 로그인했어요 (프로토타입)`);
}

const JOIN_RULES = {
  uid: (v) => (!v ? "아이디를 입력해 주세요." : !/^[a-z0-9]{4,16}$/.test(v) ? "영문 소문자·숫자 4~16자로 입력해 주세요." : AUTH.exists(v) ? "이미 사용 중인 아이디예요." : ""),
  pw: (v) => (!v ? "비밀번호를 입력해 주세요." : v.length < 8 || !/[a-zA-Z]/.test(v) || !/\d/.test(v) ? "영문과 숫자를 섞어 8자 이상 입력해 주세요." : ""),
  pw2: (v, f) => (!v ? "비밀번호를 한 번 더 입력해 주세요." : v !== f.pw.value ? "비밀번호가 서로 달라요." : ""),
  nick: (v) => (v.trim().length < 2 ? "닉네임을 2자 이상 입력해 주세요." : ""),
};
function setMsg(form, key, msg, ok) {
  const el = $(`.af-msg[data-for="${key}"]`, form);
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle("ok", !!ok);
}

// 로그인 안내 팝업 (저장 등 로그인이 필요한 순간에만)
function loginPrompt(msg, after) {
  pendingAction = after || null;
  const next = encodeURIComponent(location.hash.replace(/^#\//, ""));
  openModal(`
    <div class="lp">
      <div class="lp-ic">⭐</div>
      <h3>${msg}</h3>
      <p class="muted">공고 보기·검색은 지금처럼 로그인 없이 쓸 수 있어요.</p>
      <div class="login-btns">
        <button class="btn btn-kakao" data-login="카카오">💬 카카오로 3초 만에 시작</button>
        <button class="btn btn-naver" data-login="네이버">N 네이버로 시작</button>
        <a class="btn btn-ghost" href="#/login?next=${next}">아이디로 로그인 · 회원가입</a>
      </div>
      <button class="lp-later js-modal-close">나중에 할게요</button>
    </div>`);
}

// ---------------- 공유 ----------------
const shareLink = (path) => `${location.origin}${location.pathname}#/${path}`;
function openShare(id) {
  const n = NOTICES.find((x) => x.id === +id);
  const img = $(".js-poster.loaded img");
  openModal(`
    <h3 class="md-tit">공유하기</h3>
    <p class="muted small">단톡방에 보내면 이렇게 보여요. 받는 사람은 로그인 없이 요약을 바로 볼 수 있어요.</p>
    <div class="kk-preview">
      <div class="chat-row"><span class="chat-pf">나</span>
        <div class="kk-card">
          ${img ? `<img src="${img.src}" alt="" />` : ""}
          <div class="kc-body"><b>${esc(n.title)}</b><p>👤 ${esc(n.target)}<br />🎁 ${esc(n.support)}<br />⏰ ${fmt(n.endDate)} 마감 (${dday(n).text})</p></div>
          <span class="kc-btn">요약 보기</span>
          <span class="kc-foot">GJ Insight</span>
        </div>
      </div>
    </div>
    <div class="share-btns">
      <button class="btn btn-kakao" data-toast="카카오톡 공유 창을 엽니다 (프로토타입)">💬 카카오톡으로 보내기</button>
      <button class="btn btn-ghost" data-copylink="share/${n.id}">🔗 공유 링크 복사</button>
      <a class="btn btn-ghost" href="#/share/${n.id}">받는 사람 화면 보기</a>
    </div>`, "md-share");
}
function copyLink(path) {
  const link = shareLink(path);
  (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject())
    .then(() => toast("링크를 복사했어요 🔗"))
    .catch(() => toast("링크: " + link));
}

// 공유 카드: 단톡방 링크로 들어온 사람이 보는 화면 (로그인 없음)
function viewShare(params, seg) {
  const n = visible().find((x) => x.id === +seg[1]);
  if (!n) return viewNotFound();
  const similar = visible().filter((x) => x.cat === n.cat && x.id !== n.id && dday(x).d >= 0).slice(0, 3);
  return `
    <div class="share-page"><div class="wrap">
      <article class="share-card">
        <p class="sc-from">💬 친구가 공유한 광주 공고</p>
        <div class="vh-tags"><span class="tag ${catClass(n.cat)}">${n.cat}</span><span class="muted small">${esc(n.org)}</span></div>
        <h1>${esc(n.title)}</h1>
        ${quick3HTML(n, new Set(), true)}
        <ol class="sc-sum">${n.summary.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
        <p class="ai-note">AI가 정리한 요약이에요. 신청 전 원문을 확인하세요.</p>
        <div class="sc-btns">
          <a class="btn btn-ghost" href="#/notice/${n.id}">공고 자세히 보기</a>
          <button class="btn btn-primary" data-similar="${esc(n.cat)}">🔔 비슷한 공고 받기</button>
        </div>
        <p class="sc-foot">로그인 없이 볼 수 있어요 · <a href="#/">GJ Insight</a></p>
      </article>
      ${similar.length ? `<h3 class="sc-h">같은 분야 모집 중</h3><ul class="share-list">${similar.map((x) => `<li><a href="#/share/${x.id}"><span class="dday ${dday(x).cls}">${dday(x).text}</span><div><b>${esc(x.title)}</b><small>${esc(x.support)}</small></div><i>›</i></a></li>`).join("")}</ul>` : ""}
    </div></div>`;
}
function openSimilar(cat) {
  openModal(`
    <div class="lp">
      <div class="lp-ic">🔔</div>
      <h3>‘${esc(cat)}’ 새 공고를 카톡으로 받아요</h3>
      <p class="muted">매주 월요일 아침, 이 분야 공고만 골라 한 줄씩 보내 드려요. 로그인은 필요 없어요.</p>
      <div class="login-btns"><button class="btn btn-kakao js-sub-cat" data-cat="${esc(cat)}">💬 카카오톡 채널 친구 추가</button></div>
      <button class="lp-later js-modal-close">괜찮아요</button>
    </div>`);
}

// 현장 QR로 들어온 화면
function viewPlace(params, seg) {
  const p = PLACES.find((x) => x.key === seg[1]);
  if (!p) return viewNotFound();
  const list = visible().filter((n) => dday(n).d >= 0 && placeMatch(p, n)).sort((a, b) => a.end - b.end);
  return subPage({
    title: "현장 맞춤 공고",
    crumbs: [["맞춤 찾기", "#/diag"], ["현장 QR", "#/diag?tab=qr"], [p.name]],
    body: `
      <div class="place-banner"><span class="pb-ic">${p.em}</span><div><b>${p.name} QR로 들어오셨네요</b><p>검색하지 않아도 이 장소에 맞는 공고 <b>${list.length}건</b>만 모았어요.</p></div></div>
      <ul class="share-list">${list.map((n) => `<li><a href="#/notice/${n.id}"><span class="dday ${dday(n).cls}">${dday(n).text}</span><div><b>${esc(n.title)}</b><small>${esc(n.target)} · ${esc(n.support)}</small></div><i>›</i></a></li>`).join("") || `<li class="none">지금 모집 중인 공고가 없어요.</li>`}</ul>
      <div class="form-btns"><a class="btn btn-ghost" href="#/briefing?tab=kakao">💬 이 장소 공고 카톡으로 받기</a><a class="btn btn-ghost" href="#/search">전체 공고 보기</a></div>`,
  });
}

// ---------------- 팝업 · 용어 풀이 ----------------
function openModal(html, cls = "") {
  closeModal();
  const m = document.createElement("div");
  m.className = "modal " + cls;
  m.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true">${html}<button class="modal-x js-modal-close" aria-label="닫기">✕</button></div>`;
  document.body.appendChild(m);
  document.body.classList.add("lb-open");
}
function closeModal() {
  const m = $(".modal");
  if (m) m.remove();
  if (!$(".lightbox")) document.body.classList.remove("lb-open");
}
function showTerm(btn) {
  closeTerm();
  const pop = document.createElement("div");
  pop.className = "term-pop";
  pop.innerHTML = `<b>${esc(btn.dataset.term)}</b><p>${esc(GLOSSARY[btn.dataset.term])}</p>`;
  document.body.appendChild(pop);
  const r = btn.getBoundingClientRect();
  const maxL = document.documentElement.clientWidth - pop.offsetWidth - 12;
  pop.style.left = window.scrollX + Math.max(12, Math.min(r.left, maxL)) + "px";
  pop.style.top = window.scrollY + r.bottom + 8 + "px";
}
function closeTerm() { const p = $(".term-pop"); if (p) p.remove(); }

// 공고에 물어보기
function ask(box, q) {
  q = q.trim();
  if (!q) return;
  const n = NOTICES.find((x) => x.id === +box.dataset.id);
  const log = $(".js-ask-log", box);
  log.insertAdjacentHTML("beforeend", `<div class="bubble me">${esc(q)}</div><div class="bubble bot typing"><i></i><i></i><i></i></div>`);
  log.scrollTop = log.scrollHeight;
  setTimeout(() => {
    const r = askNotice(n, q);
    $(".typing", log).remove();
    log.insertAdjacentHTML("beforeend", r
      ? `<div class="bubble bot">${esc(r.a)}<blockquote>📄 ${esc(r.quote)}<small>출처: ${esc(r.src)}</small></blockquote>${r.unsure ? `<span class="unsure">⚠ 원문 확인 필요</span>` : ""}</div>`
      : `<div class="bubble bot">공고 원문에서 관련 내용을 찾지 못했어요. 추측해서 답하지 않을게요.<br />정확한 답은 담당 기관에 문의해 주세요.<blockquote>☎ ${esc(n.org)} 담당 부서 · 062-000-0000 (예시)</blockquote></div>`);
    log.scrollTop = log.scrollHeight;
  }, 650);
}

// ---------------- 저장 / 캘린더 ----------------
function toggleSave(id) {
  if (!state.user) return loginPrompt("로그인하면 저장되고, 마감 전에 알려드려요", () => { if (!state.saved[id]) toggleSave(id); });
  if (state.saved[id]) { delete state.saved[id]; toast("관심 공고에서 뺐어요"); }
  else { state.saved[id] = "관심"; toast("관심 공고에 저장했어요 ⭐"); }
  persist();
  render(true);
}

function downloadICS(id) {
  const n = NOTICES.find((x) => x.id === +id);
  const d = n.endDate;
  const ymd = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GJ Insight//KO", "BEGIN:VEVENT", `UID:gj-${n.id}@gjinsight`, `DTSTART;VALUE=DATE:${ymd}`, `SUMMARY:[마감] ${n.title}`, `DESCRIPTION:${n.org} · ${n.support} · ${shareLink("notice/" + n.id)}`, "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:내일 마감", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  a.download = `GJ_${n.id}_마감일.ics`;
  a.click();
  toast("캘린더 파일을 받았어요. 열면 일정에 추가돼요 📅");
}

function withdraw() {
  const u = state.user;
  if (u && u.provider === "일반") AUTH.remove(u.uid);
  ["user", "saved", "profile", "checks", "alert", "docIssued", "inboxRead", "histResult", "histRetry", "recoHidden", "kakaoSub", "curations"].forEach((k) => store.del(k));
  Object.assign(state, { user: null, saved: {}, profile: null, checks: {}, alert: "조용히", docIssued: {} });
  closeModal();
  toast("탈퇴했어요. 저장된 데이터를 모두 지웠어요");
  location.hash = "#/home";
}

// ---------------- 이벤트 ----------------
const logSearch = (q) => { if (!q) return; const log = store.get("searchLog", {}); log[q] = { count: (log[q]?.count || 0) + 1, results: log[q]?.results ?? null, last: new Date().toISOString() }; store.set("searchLog", log); };

document.addEventListener("submit", (e) => {
  const f = e.target;
  if (f.matches(".js-search-form")) {
    e.preventDefault();
    const q = f.q.value.trim();
    logSearch(q);
    location.hash = "#/search" + (q ? "?q=" + encodeURIComponent(q) : "");
  } else if (f.matches(".js-filter-form")) {
    e.preventDefault();
    const p = new URLSearchParams();
    const fd = new FormData(f);
    const q = (fd.get("q") || "").trim();
    logSearch(q);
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
    render(true);
  } else if (f.matches(".js-ask-form")) {
    e.preventDefault();
    ask(f.closest(".ask-box"), f.q.value);
    f.q.value = "";
  } else if (f.matches(".js-kakao-form")) {
    e.preventDefault();
    const cats = new FormData(f).getAll("cat");
    const had = store.get("kakaoSub", null);
    store.set("kakaoSub", { cats, since: (had && had.since) || fmtISO(TODAY) });
    toast(had ? "받을 분야를 저장했어요" : "카카오톡 채널을 친구 추가했어요 💬 (프로토타입)");
    render(true);
  } else if (f.matches(".js-login-form")) {
    e.preventDefault();
    const uid = f.uid.value.trim(), pw = f.pw.value;
    if (!uid || !pw) return setMsg(f, "login", "아이디와 비밀번호를 입력해 주세요.");
    const r = AUTH.login(uid, pw);
    if (r.err) return setMsg(f, "login", r.err);
    if (f.keep.checked) store.set("lastUid", uid); else store.del("lastUid");
    finishLogin({ name: r.user.nick, provider: "일반", uid }, `${r.user.nick}님, 반가워요!`);
  } else if (f.matches(".js-join-form")) {
    e.preventDefault();
    let bad = false;
    Object.entries(JOIN_RULES).forEach(([k, fn]) => { const m = fn(f[k].value, f); setMsg(f, k, m); if (m) bad = true; });
    if (!f.a1.checked || !f.a2.checked) { setMsg(f, "agree", "필수 약관에 동의해 주세요."); bad = true; } else setMsg(f, "agree", "");
    if (bad) { const first = $(".af-msg:not(:empty):not(.ok)", f); if (first) first.closest(".af-row, .agree").scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    const uid = f.uid.value.trim(), nick = f.nick.value.trim();
    AUTH.join({ uid, pw: f.pw.value, nick, marketing: f.a3.checked });
    finishLogin({ name: nick, provider: "일반", uid }, `가입을 환영해요, ${nick}님! 🎉`);
  } else if (f.matches(".js-cur-form")) {
    e.preventDefault();
    const fd = new FormData(f);
    const title = (fd.get("title") || "").trim();
    const ids = fd.getAll("ids").map(Number);
    if (!title) return toast("묶음 제목을 입력해 주세요");
    if (!ids.length) return toast("담을 공고를 하나 이상 골라 주세요");
    const list = curations();
    const id = Date.now().toString(36);
    list.unshift({ id, owner: state.user.uid || state.user.name, title, note: (fd.get("note") || "").trim(), ids, views: 0, created: fmtISO(TODAY) });
    store.set("curations", list);
    copyLink("c/" + id);
    toast("묶음을 만들고 링크를 복사했어요 📎");
    render(true);
  }
});

document.addEventListener("click", (e) => {
  const on = (sel) => e.target.closest(sel);
  let el;
  if ((el = on(".term"))) return showTerm(el);
  if (!on(".term-pop")) closeTerm();
  if (on(".js-lb-close") || e.target.classList.contains("lightbox")) return closeLightbox();
  if (on(".js-modal-close") || e.target.classList.contains("modal")) { pendingAction = null; return closeModal(); }
  if ((el = on(".js-poster img, .js-poster .poster-zoom"))) return openLightbox(el.closest(".js-poster"));
  if (on(".js-mmenu")) return $("#siteHeader").classList.toggle("m-open");
  if (on(".js-top")) return window.scrollTo({ top: 0, behavior: "smooth" });
  if (on(".js-print")) return window.print();
  if (on(".js-logout")) { state.user = null; persist(); toast("로그아웃했어요"); return parseHash().seg[0] === "login" ? (location.hash = "#/home") : render(true); }
  if (on(".js-withdraw")) return openModal(`<div class="lp"><div class="lp-ic">⚠</div><h3>정말 탈퇴할까요?</h3><p class="muted">저장한 공고, 내 조건, 서류 준비, 지원 이력, 알림 설정이 모두 지워지고 되돌릴 수 없어요.</p><div class="login-btns"><button class="btn btn-danger js-withdraw-yes">탈퇴하고 모두 삭제</button><button class="btn btn-ghost js-modal-close">취소</button></div></div>`);
  if (on(".js-withdraw-yes")) return withdraw();
  if ((el = on("[data-ask]"))) return ask(el.closest(".ask-box"), el.dataset.ask);
  if ((el = on("[data-sharemodal]"))) return openShare(el.dataset.sharemodal);
  if ((el = on("[data-copylink]"))) return copyLink(el.dataset.copylink);
  if ((el = on("[data-similar]"))) return openSimilar(el.dataset.similar);
  if ((el = on(".js-sub-cat"))) {
    const had = store.get("kakaoSub", null);
    store.set("kakaoSub", { cats: [...new Set([...((had && had.cats) || []), el.dataset.cat])], since: (had && had.since) || fmtISO(TODAY) });
    closeModal();
    return toast(`‘${el.dataset.cat}’ 공고를 매주 카톡으로 보내 드릴게요 💬 (프로토타입)`);
  }
  if (on(".js-kakao-off")) { store.del("kakaoSub"); toast("카톡 주간 브리핑 구독을 해지했어요"); return render(true); }
  if (on(".js-demo-fill")) { const f = $(".js-login-form"); f.uid.value = "demo"; f.pw.value = "demo1234"; return f.pw.focus(); }
  if (on(".js-idcheck")) {
    const f = on(".js-join-form");
    const m = JOIN_RULES.uid(f.uid.value.trim());
    return setMsg(f, "uid", m || "사용할 수 있는 아이디예요.", !m);
  }
  if (on(".js-inbox-read")) { const r = store.get("inboxRead", {}); buildInbox().forEach((x) => { r[x.key] = true; }); store.set("inboxRead", r); return render(true); }
  if ((el = on("[data-read]"))) { const r = store.get("inboxRead", {}); r[el.dataset.read] = true; store.set("inboxRead", r); }
  if ((el = on("[data-hide]"))) { const h = store.get("recoHidden", []); h.push(+el.dataset.hide); store.set("recoHidden", h); toast("비슷한 공고를 덜 보여 드릴게요 👎"); return render(true); }
  if (on(".js-reco-reset")) { store.del("recoHidden"); return render(true); }
  if ((el = on("[data-retry]"))) { const r = store.get("histRetry", {}); r[el.dataset.retry] = !r[el.dataset.retry]; store.set("histRetry", r); toast(r[el.dataset.retry] ? "재공고가 올라오면 알려 드릴게요 🔔" : "재공고 알림을 껐어요"); return render(true); }
  if ((el = on("[data-cdel]"))) { store.set("curations", curations().filter((c) => c.id !== el.dataset.cdel)); toast("묶음을 삭제했어요"); return render(true); }
  if ((el = on("[data-toast]"))) return toast(el.dataset.toast);
  if ((el = on("[data-login]"))) return doLogin(el.dataset.login);
  if ((el = on("[data-save]"))) return toggleSave(+el.dataset.save);
  if ((el = on("[data-ics]"))) return downloadICS(el.dataset.ics);
});

document.addEventListener("change", (e) => {
  const t = e.target;
  const c = t.closest("[data-check]");
  if (c) {
    state.checks[c.dataset.check] = c.checked;
    persist();
    const cnt = $(".js-doc-count");
    if (cnt) cnt.textContent = $$(".checklist input:checked").length;
    const hint = $(".js-cl-hint");
    if (hint) hint.classList.remove("hidden"); // 비로그인: "로그인하면 이어서 할 수 있어요"
    return;
  }
  if (t.matches("[data-doccheck]")) {
    // 공통 서류: 이 서류가 필요한 모든 공고에 한 번에 반영
    const d = t.dataset.doccheck;
    NOTICES.forEach((n) => n.docs.forEach((x, i) => { if (x === d) state.checks[n.id + "-" + i] = t.checked; }));
    persist();
    toast(t.checked ? `‘${d}’ 준비 완료 — 필요한 모든 공고에 표시했어요` : `‘${d}’ 준비 해제`);
    return render(true);
  }
  if (t.matches("[data-issued]")) { state.docIssued[t.dataset.issued] = t.value; persist(); return render(true); }
  if (t.matches(".js-hist")) { const r = store.get("histResult", {}); r[t.dataset.key] = t.value; store.set("histResult", r); toast(`결과를 ‘${t.value}’(으)로 기록했어요`); return render(true); }
  if (t.matches(".js-agree-all")) { $$(".js-agree", t.form).forEach((x) => { x.checked = t.checked; }); return; }
  if (t.matches(".js-agree")) { const all = $$(".js-agree", t.form); $(".js-agree-all", t.form).checked = all.every((x) => x.checked); return; }
  const s = t.closest(".js-stage");
  if (s) { state.saved[s.dataset.id] = s.value; persist(); toast(`‘${s.value}’ 단계로 바꿨어요${s.value === "신청 완료" ? " · 지원 이력에 기록했어요" : ""}`); render(true); }
});

// 회원가입 입력칸: 칸을 벗어나면 바로 확인
document.addEventListener("focusout", (e) => {
  const f = e.target.form;
  if (!f || !f.matches(".js-join-form") || !JOIN_RULES[e.target.name] || !e.target.value) return;
  const m = JOIN_RULES[e.target.name](e.target.value, f);
  setMsg(f, e.target.name, m || (e.target.name === "uid" ? "사용할 수 있는 아이디예요." : "좋아요."), !m);
});

// 메가 메뉴: 주 메뉴에 마우스를 올리면 전체 하위 메뉴가 펼쳐짐
const header = $("#siteHeader");
$(".gnb").addEventListener("mouseenter", () => { if (window.innerWidth > 960) header.classList.add("mega-open"); });
header.addEventListener("mouseleave", () => header.classList.remove("mega-open"));
$(".gnb").addEventListener("focusin", () => { if (window.innerWidth > 960) header.classList.add("mega-open"); });
header.addEventListener("focusout", (e) => { if (!header.contains(e.relatedTarget)) header.classList.remove("mega-open"); });

window.addEventListener("scroll", () => { $(".js-top").classList.toggle("show", window.scrollY > 400); closeTerm(); }, { passive: true });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeLightbox(); closeModal(); closeTerm(); pendingAction = null; header.classList.remove("mega-open", "m-open"); } });

render();
