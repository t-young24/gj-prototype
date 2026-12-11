/* ==========================================================
   GJ Insight 관리자 콘솔 스크립트 (admin.html)
   - 해시 라우팅
     #/              대시보드
     #/notices       공고 관리 (?status= &cat= &q=)
     #/notices/:id   공고 수정·검수
     #/sources       수집 관리
     #/briefing      오늘의 브리핑 편집·발행 (+ 카드 이미지)
     #/sns           카드 이미지·SNS 게시 예약 (?id=)
     #/keywords      검색 키워드·정책 사각지대
     #/users         회원·알림
   - 여기서 저장한 내용은 같은 브라우저의 고객 사이트(index.html)에 바로 반영됩니다.
   - 프로토타입: 서버 없이 브라우저 저장소(localStorage)를 씁니다.
   ========================================================== */

const STATUSES = ["게시", "검수대기", "숨김"];
const isAuthed = () => sessionStorage.getItem("gj_admin") !== null;

// ---------------- 관리자 수정분 저장 ----------------
function savePatch(id, fields) {
  const p = store.get("adminPatch", {});
  p[id] = { ...(p[id] || {}), ...fields };
  store.set("adminPatch", p);
  NOTICES = loadNotices();
}
function resetPatch(id) {
  const p = store.get("adminPatch", {});
  delete p[id];
  store.set("adminPatch", p);
  NOTICES = loadNotices();
}
const isPatched = (id) => {
  const p = store.get("adminPatch", {})[id];
  return !!p && Object.keys(p).some((k) => k !== "status");
};

function logAction(msg) {
  const l = store.get("adminLog", []);
  l.unshift({ t: new Date().toISOString(), msg });
  store.set("adminLog", l.slice(0, 50));
}
function getLog() {
  const l = store.get("adminLog", []);
  if (l.length) return l;
  const ago = (m) => new Date(Date.now() - m * 60000).toISOString();
  return [
    { t: ago(35), msg: "자동 수집: 광주광역시 고시·공고 3건 수집 (신규 1건)" },
    { t: ago(80), msg: "자동 수집: 광주 북구 고시공고 2건 수집 (신규 1건)" },
    { t: ago(600), msg: "수집 오류: 광주 남구 공지사항 — 게시판 구조 변경 감지" },
    { t: ago(1440), msg: "브리핑 발행: 어제자 오늘의 브리핑" },
  ];
}

// ---------------- 예시 운영 데이터 ----------------
const DEFAULT_SOURCES = [
  { id: "gj", org: "광주광역시", board: "고시·공고 게시판", cycle: "1시간", on: true, status: "정상", today: 3, ago: 35 },
  { id: "dong", org: "광주 동구", board: "공지사항", cycle: "3시간", on: true, status: "정상", today: 1, ago: 80 },
  { id: "seo", org: "광주 서구", board: "고시공고", cycle: "3시간", on: true, status: "정상", today: 0, ago: 125 },
  { id: "nam", org: "광주 남구", board: "공지사항", cycle: "3시간", on: true, status: "오류", today: 0, ago: 600, note: "게시판 구조 변경 감지 · 수집 규칙 확인 필요" },
  { id: "buk", org: "광주 북구", board: "고시공고", cycle: "3시간", on: true, status: "정상", today: 2, ago: 80 },
  { id: "gs", org: "광주 광산구", board: "새소식", cycle: "3시간", on: true, status: "정상", today: 1, ago: 95 },
  { id: "gjtp", org: "광주테크노파크", board: "사업공고", cycle: "6시간", on: true, status: "정상", today: 1, ago: 210 },
  { id: "ccei", org: "광주창조경제혁신센터", board: "공지사항", cycle: "6시간", on: false, status: "중지", today: 0, ago: 4320 },
];
function loadSources() {
  let s = store.get("sources", null);
  if (!s) {
    s = DEFAULT_SOURCES.map(({ ago, ...x }) => ({ ...x, last: new Date(Date.now() - ago * 60000).toISOString() }));
    store.set("sources", s);
  }
  return s;
}

const BASE_KEYWORDS = [["청년 창업", 412], ["월세", 388], ["소상공인", 301], ["교육", 254], ["인턴", 190], ["1인 가구 반려동물", 128], ["프리랜서 지원금", 96], ["야간 돌봄", 74], ["중장년 재취업 교육", 61], ["청년 마음건강", 55], ["수출", 48], ["외국인", 33]];

const USERS = [
  { name: "광주시민", via: "카카오", joined: 2, saved: 3, alert: "보통", profile: "예비창업자 · 20대 · 북구" },
  { name: "빛고을청년", via: "카카오", joined: 5, saved: 6, alert: "적극적", profile: "구직 중 · 20대 · 광산구" },
  { name: "동명동사장님", via: "네이버", joined: 9, saved: 2, alert: "조용히", profile: "가게 사장님 · 40대 이상 · 동구" },
  { name: "무등산러버", via: "카카오", joined: 12, saved: 1, alert: "조용히", profile: "학생 · 20대 · 남구" },
  { name: "첨단창업", via: "네이버", joined: 15, saved: 8, alert: "적극적", profile: "사업자 · 30대 · 광산구" },
  { name: "Minh", via: "카카오", joined: 21, saved: 2, alert: "보통", profile: "기타 · 30대 · 광산구 · 외국인 주민" },
  { name: "양림동", via: "카카오", joined: 26, saved: 0, alert: "조용히", profile: "미입력" },
  { name: "서구토박이", via: "네이버", joined: 33, saved: 4, alert: "보통", profile: "구직 중 · 40대 이상 · 서구" },
];

// ---------------- 라우팅 ----------------
const NAV_TITLES = { dashboard: "대시보드", notices: "공고 관리", sources: "수집 관리", briefing: "브리핑 발행", sns: "카드 이미지·SNS", keywords: "검색·사각지대", users: "회원·알림" };

function route(keepScroll = false) {
  const authed = isAuthed();
  $("#admLogin").classList.toggle("hidden", authed);
  $("#admApp").classList.toggle("hidden", !authed);
  if (!authed) return;

  NOTICES = loadNotices();
  const { seg, params } = parseHash();
  const key = seg[0] || "dashboard";
  let v;
  if (key === "notices" && seg[1]) v = viewNoticeEdit(seg[1]);
  else v = ({ dashboard: viewDashboard, notices: viewNotices, sources: viewSources, briefing: viewBriefing, sns: viewSns, keywords: viewKeywords, users: viewUsers }[key] || viewDashboard)(params);

  $("#admTitle").textContent = v.title;
  $("#admCrumb").textContent = "관리자 › " + (v.crumb || v.title);
  document.title = `${v.title} · GJ Insight 관리자`;
  $("#admName").textContent = sessionStorage.getItem("gj_admin") || "admin";
  $("#admToday").textContent = fmtFull(TODAY);
  $$(".adm-nav a").forEach((a) => a.classList.toggle("on", a.dataset.nav === key || (key === "dashboard" && a.dataset.nav === "dashboard")));
  const pending = NOTICES.filter((n) => n.status === "검수대기").length;
  $(".js-pending-cnt").textContent = pending || "";
  $("#admApp").classList.remove("side-open");

  const y = window.scrollY;
  $("#admView").innerHTML = v.html;
  if (v.after) v.after();
  window.scrollTo(0, keepScroll ? y : 0);
}
window.addEventListener("hashchange", () => route());

const statusBadge = (s) => `<span class="st st-${s}">${s}</span>`;

// ---------------- 대시보드 ----------------
function viewDashboard() {
  const pub = NOTICES.filter(isPublic);
  const pending = NOTICES.filter((n) => n.status === "검수대기");
  const open = pub.filter((n) => dday(n).d >= 0);
  const urgent = open.filter((n) => dday(n).d <= 3);
  const src = loadSources();
  const collected = src.reduce((s, x) => s + (x.on ? x.today : 0), 0);
  const errors = src.filter((x) => x.on && x.status === "오류");
  const brief = todayBriefingCfg();
  const queue = store.get("snsQueue", []).filter((q) => q.state === "예약");
  const days = Array.from({ length: 7 }, (_, i) => addDays(i - 6));
  const visits = [980, 1120, 1045, 1310, 1190, 860, 1284];
  const searches = [410, 455, 430, 520, 498, 360, 512];
  const vmax = Math.max(...visits);

  return {
    title: "대시보드",
    html: `
    <div class="kpis">
      <a class="kpi" href="#/notices?status=게시"><span>게시 중 공고</span><b>${pub.length}</b><small>모집 중 ${open.length}건</small></a>
      <a class="kpi ${pending.length ? "warn" : ""}" href="#/notices?status=검수대기"><span>검수 대기</span><b>${pending.length}</b><small>AI 요약 확인 후 게시</small></a>
      <a class="kpi" href="#/sources"><span>오늘 수집</span><b>${collected}</b><small>${errors.length ? `<em class="red">수집 오류 ${errors.length}곳</em>` : "전 기관 정상"}</small></a>
      <div class="kpi"><span>오늘 방문자</span><b>1,284</b><small>어제보다 ▲ 8% (예시)</small></div>
      <a class="kpi" href="#/users"><span>알림 구독자</span><b>3,412</b><small>이번 주 +126 (예시)</small></a>
    </div>

    <div class="adm-grid">
      <section class="card span2">
        <div class="card-head"><h2 class="card-tit">검수 대기 공고 <small>새로 수집되어 AI가 정리한 공고예요. 원문과 대조 후 게시하세요.</small></h2><a href="#/notices?status=검수대기" class="more">전체 보기 →</a></div>
        <div class="table-wrap"><table class="adm-table">
          <thead><tr><th>분야</th><th>공고명</th><th>기관</th><th>수집일</th><th></th></tr></thead>
          <tbody>${pending.map((n) => `<tr><td><span class="tag ${catClass(n.cat)}">${n.cat}</span></td><td><a class="t" href="#/notices/${n.id}">${esc(n.title)}</a></td><td>${esc(n.org)}</td><td>${fmtDot(n.postedDate)}</td><td class="act"><a class="btn btn-primary btn-xs" href="#/notices/${n.id}">검수하기</a></td></tr>`).join("") || `<tr><td colspan="5" class="empty-row">검수할 공고가 없어요 👍</td></tr>`}</tbody>
        </table></div>
      </section>

      <section class="card">
        <div class="card-head"><h2 class="card-tit">오늘 할 일</h2></div>
        <ul class="todo">
          <li><i class="dot-st ${brief ? "" : "warn"}"></i><span>오늘의 브리핑 ${brief ? `<b>발행 완료</b> (${brief.published})` : "<b>미발행</b> · 자동 편집본 노출 중"}</span><a href="#/briefing">${brief ? "수정" : "발행"}</a></li>
          <li><i class="dot-st ${pending.length ? "warn" : ""}"></i><span>검수 대기 공고 <b>${pending.length}건</b></span><a href="#/notices?status=검수대기">확인</a></li>
          <li><i class="dot-st ${errors.length ? "bad" : ""}"></i><span>수집 오류 <b>${errors.length}곳</b></span><a href="#/sources">점검</a></li>
          <li><i class="dot-st ${queue.length ? "" : "warn"}"></i><span>SNS 게시 예약 <b>${queue.length}건</b></span><a href="#/sns">관리</a></li>
          <li><i class="dot-st ${urgent.length ? "warn" : ""}"></i><span>마감 D-3 이내 공고 <b>${urgent.length}건</b> (알림 발송 대상)</span><a href="#/users">알림</a></li>
        </ul>
      </section>

      <section class="card span2">
        <div class="card-head"><h2 class="card-tit">최근 7일 방문·검색 <small>예시 수치</small></h2><div class="chart-legend"><span><i></i>방문</span><span><i class="s2"></i>검색</span></div></div>
        <div class="chart">${days.map((d, i) => `<div class="col"><div class="pair"><i style="height:${(visits[i] / vmax) * 100}%" title="방문 ${visits[i]}"></i><i class="s2" style="height:${(searches[i] / vmax) * 100}%" title="검색 ${searches[i]}"></i></div><small>${d.getMonth() + 1}/${d.getDate()}</small></div>`).join("")}</div>
      </section>

      <section class="card">
        <div class="card-head"><h2 class="card-tit">최근 작업 기록</h2></div>
        <ul class="log">${getLog().slice(0, 12).map((l) => `<li><time>${fmtTime(l.t)}</time><span>${esc(l.msg)}</span></li>`).join("")}</ul>
      </section>
    </div>`,
  };
}

// ---------------- 공고 관리 ----------------
function viewNotices(params) {
  const st = params.get("status") || "";
  const q = params.get("q") || "";
  const cat = params.get("cat") || "";
  const list = NOTICES.filter((n) => (!st || n.status === st) && (!cat || n.cat === cat) && (!q || (n.title + n.org).includes(q)))
    .sort((a, b) => (b.status === "검수대기") - (a.status === "검수대기") || a.posted - b.posted); // 검수 대기를 맨 위로
  const link = (s) => `#/notices${s ? "?status=" + encodeURIComponent(s) : ""}`;

  return {
    title: "공고 관리",
    html: `
    <section class="card">
      <div class="status-tabs">
        ${[["", "전체", NOTICES.length], ...STATUSES.map((s) => [s, s, NOTICES.filter((n) => n.status === s).length])].map(([v, l, c]) => `<a href="${link(v)}" class="${st === v ? "on" : ""}">${l}<b>${c}</b></a>`).join("")}
      </div>
      <form class="adm-filter js-notice-filter">
        <input type="hidden" name="status" value="${esc(st)}" />
        <select name="cat"><option value="">전체 분야</option>${CATS.map((c) => `<option ${cat === c.name ? "selected" : ""}>${c.name}</option>`).join("")}</select>
        <input type="search" name="q" value="${esc(q)}" placeholder="공고명·기관 검색" />
        <button class="btn btn-primary btn-sm">검색</button>
        <div class="bulk">선택한 공고를
          <button type="button" class="btn btn-ghost btn-xs" data-bulk="게시">게시</button>
          <button type="button" class="btn btn-ghost btn-xs" data-bulk="숨김">숨김</button>
          <button type="button" class="btn btn-ghost btn-xs" data-bulk="검수대기">검수대기로</button>
        </div>
      </form>
      <div class="table-wrap"><table class="adm-table">
        <thead><tr><th><input type="checkbox" class="js-check-all" aria-label="전체 선택" /></th><th>ID</th><th>상태</th><th>분야</th><th>공고명</th><th>기관</th><th>마감</th><th class="num">조회</th><th class="act">관리</th></tr></thead>
        <tbody>
          ${list.map((n) => `<tr>
            <td><input type="checkbox" class="js-row-check" value="${n.id}" aria-label="선택" /></td>
            <td class="muted">#${n.id}</td>
            <td>${statusBadge(n.status)}</td>
            <td><span class="tag ${catClass(n.cat)}">${n.cat}</span></td>
            <td><a class="t" href="#/notices/${n.id}">${esc(n.title)}</a>${isPatched(n.id) ? '<span class="edited">수정됨</span>' : ""}</td>
            <td>${esc(n.org)}</td>
            <td><span class="dday ${dday(n).cls}">${dday(n).text}</span> <span class="muted">${fmtDot(n.endDate)}</span></td>
            <td class="num">${n.views.toLocaleString()}</td>
            <td class="act"><a class="btn btn-soft btn-xs" href="#/notices/${n.id}">${n.status === "검수대기" ? "검수" : "수정"}</a><button class="btn btn-ghost btn-xs" data-set-status="${n.id}" data-to="${n.status === "게시" ? "숨김" : "게시"}">${n.status === "게시" ? "숨김" : "게시"}</button></td>
          </tr>`).join("") || `<tr><td colspan="9" class="empty-row">조건에 맞는 공고가 없어요.</td></tr>`}
        </tbody>
      </table></div>
    </section>`,
  };
}

function viewNoticeEdit(id) {
  const n = NOTICES.find((x) => x.id === +id);
  if (!n) return { title: "공고 수정", crumb: "공고 관리 › 수정", html: `<div class="card">공고를 찾을 수 없어요. <a class="link" href="#/notices">목록으로</a></div>` };
  const patched = isPatched(n.id);
  const pending = n.status === "검수대기";
  return {
    title: pending ? "공고 검수" : "공고 수정",
    crumb: `공고 관리 › #${n.id}`,
    html: `
    <form class="edit-layout js-notice-form" data-id="${n.id}" autocomplete="off">
      <div class="edit-main">
        <section class="card">
          <div class="card-head"><h2 class="card-tit">기본 정보</h2>${statusBadge(n.status)}</div>
          <div class="form-grid">
            <label class="fld full">공고명<input name="title" value="${esc(n.title)}" required /></label>
            <label class="fld">지원 기관<select name="org">${ORGS.map((o) => `<option ${o === n.org ? "selected" : ""}>${o}</option>`).join("")}</select></label>
            <label class="fld">분야<select name="cat">${CATS.map((c) => `<option ${c.name === n.cat ? "selected" : ""}>${c.name}</option>`).join("")}</select></label>
            <label class="fld">마감일<input type="date" name="endDate" value="${fmtISO(n.endDate)}" required /></label>
            <label class="fld">게시 상태<select name="status">${STATUSES.map((s) => `<option ${s === n.status ? "selected" : ""}>${s}</option>`).join("")}</select></label>
            <label class="fld full">지원 대상<input name="target" value="${esc(n.target)}" required /></label>
            <label class="fld full">지원 내용<input name="support" value="${esc(n.support)}" required /></label>
            <label class="fld full">키워드 <small>쉼표로 구분 · 상황별 찾기와 맞춤 진단에 쓰여요 (예: 청년, 이사, 졸업, 예비창업, 사업자, 소상공인, 이주)</small><input name="tags" value="${esc(n.tags.join(", "))}" /></label>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h2 class="card-tit">AI 3줄 요약 <small>고객 사이트 상세 페이지에 그대로 보여요</small></h2><button type="button" class="btn btn-ghost btn-sm js-regen" data-id="${n.id}">✨ AI 요약 다시 만들기</button></div>
          ${n.summary.map((s, i) => `<label class="sum-line"><span>${i + 1}</span><textarea name="summary${i}" rows="2" required>${esc(s)}</textarea></label>`).join("")}
          <div class="form-grid" style="margin-top:8px">
            <label class="fld full">원문 근거 문장 <small>요약의 근거가 된 원문 문장</small><textarea name="evidence" rows="2">${esc(n.evidence)}</textarea></label>
            <label class="fld full">준비 서류 <small>한 줄에 하나씩</small><textarea name="docs" rows="4">${esc(n.docs.join("\n"))}</textarea></label>
          </div>
        </section>
      </div>

      <aside class="edit-side">
        <section class="card">
          <h2 class="card-tit">검수 체크리스트</h2>
          <p class="muted small" style="margin:4px 0 8px">AI 요약을 원문과 대조해 확인하세요. 모두 체크해야 게시할 수 있어요.</p>
          ${["지원 금액이 원문과 같다", "마감일·접수 기간이 원문과 같다", "지원 대상(나이·지역·자격)이 원문과 같다", "준비 서류가 빠짐없이 들어갔다"].map((t) => `<label class="chk"><input type="checkbox" class="js-review" ${pending ? "" : "checked"} /> ${t}</label>`).join("")}
          <div class="src-box" style="margin-top:10px"><b>원문 (예시)</b><br />${esc(n.evidence)}</div>
        </section>

        <section class="card">
          <h2 class="card-tit" style="margin-bottom:12px">정보</h2>
          <dl class="meta-dl">
            <dt>공고 ID</dt><dd>#${n.id}</dd>
            <dt>수집일</dt><dd>${fmtDot(n.postedDate)}</dd>
            <dt>조회수</dt><dd>${n.views.toLocaleString()}</dd>
            <dt>내용</dt><dd>${patched ? "관리자 수정됨" : "원본 (AI 정리)"}</dd>
          </dl>
          <div class="stack">
            ${n.status === "게시" ? `<a class="btn btn-ghost btn-sm full-btn" href="index.html#/notice/${n.id}" target="_blank" rel="noopener">고객 화면에서 보기 ↗</a>` : `<p class="muted small" style="margin:0">‘게시’ 상태일 때만 고객 사이트에 보여요.</p>`}
            <button type="button" class="btn btn-ghost btn-sm full-btn" data-card="${n.id}">🖼 카드 이미지 만들기</button>
          </div>
        </section>

        <section class="card stack">
          <button type="submit" class="btn btn-primary full-btn" value="save">저장</button>
          ${n.status !== "게시" ? `<button type="submit" class="btn btn-soft full-btn" value="publish">검수 완료 · 게시</button>` : ""}
          ${patched ? `<button type="button" class="btn btn-ghost btn-sm full-btn js-reset-patch" data-id="${n.id}">원본(AI 정리)으로 되돌리기</button>` : ""}
          <a href="#/notices" class="btn btn-ghost btn-sm full-btn">목록으로</a>
        </section>
      </aside>
    </form>`,
  };
}

// ---------------- 수집 관리 ----------------
function viewSources() {
  const src = loadSources();
  const logs = getLog().filter((l) => /수집/.test(l.msg)).slice(0, 10);
  return {
    title: "수집 관리",
    html: `
    <section class="card">
      <div class="card-head"><h2 class="card-tit">수집 대상 게시판 <small>기관 게시판을 주기적으로 확인해 새 공고를 가져와요</small></h2><button class="btn btn-primary btn-sm" data-src-run="all">전체 지금 수집</button></div>
      <div class="table-wrap"><table class="adm-table">
        <thead><tr><th>사용</th><th>기관</th><th>게시판</th><th>수집 주기</th><th>마지막 수집</th><th>상태</th><th class="num">오늘 수집</th><th class="act">관리</th></tr></thead>
        <tbody>${src.map((s) => `<tr>
          <td><input type="checkbox" data-src-toggle="${s.id}" ${s.on ? "checked" : ""} aria-label="${s.org} 수집 사용" /></td>
          <td class="t">${esc(s.org)}</td>
          <td>${esc(s.board)}${s.note && s.status === "오류" ? `<div class="red small">${esc(s.note)}</div>` : ""}</td>
          <td>${s.cycle}</td>
          <td>${fmtTime(s.last)}</td>
          <td>${statusBadge(s.status)}</td>
          <td class="num">${s.today}건</td>
          <td class="act"><button class="btn btn-ghost btn-xs" data-src-run="${s.id}" ${s.on ? "" : "disabled"}>지금 수집</button></td>
        </tr>`).join("")}</tbody>
      </table></div>
    </section>
    <section class="card">
      <div class="card-head"><h2 class="card-tit">수집 기록</h2></div>
      <ul class="log">${logs.map((l) => `<li><time>${fmtTime(l.t)}</time><span>${esc(l.msg)}</span></li>`).join("") || `<li>기록이 없어요.</li>`}</ul>
    </section>`,
  };
}
function runSource(id) {
  const src = loadSources();
  const targets = id === "all" ? src.filter((s) => s.on) : src.filter((s) => s.id === id);
  const msgs = [];
  targets.forEach((s) => {
    s.last = new Date().toISOString();
    if (s.status === "오류") { msgs.push(`${s.org}: 실패`); logAction(`수집 오류: ${s.org} ${s.board} — ${s.note || "응답 없음"}`); return; }
    const got = Math.random() < 0.4 ? 1 : 0;
    s.today += got;
    msgs.push(`${s.org}: ${got}건`);
    logAction(`수동 수집: ${s.org} ${s.board} ${got}건 수집`);
  });
  store.set("sources", src);
  toast(id === "all" ? `전체 수집 완료 · ${msgs.filter((m) => m.includes("실패")).length}곳 실패 (프로토타입)` : `${msgs[0]} (프로토타입)`);
  route(true);
}

// ---------------- 브리핑 발행 ----------------
function viewBriefing() {
  const pub = NOTICES.filter(isPublic);
  const open = pub.filter((n) => dday(n).d >= 0).sort((a, b) => b.views - a.views);
  const cfg = todayBriefingCfg();
  const auto = briefingData(pub, null);
  const draft = cfg || { head: auto.head?.id, picks: auto.rest.map((n) => n.id), note: "" };
  return {
    title: "브리핑 발행",
    html: `
    <div class="brief-layout">
      <form class="card brief-form js-brief-form">
        <h2 class="card-tit">오늘의 브리핑 편집 <small>${fmtDot(TODAY)}</small></h2>
        <div class="pub-state ${cfg ? "done" : ""}">${cfg ? `✅ ${cfg.published}에 발행됨 · 고객 사이트에 노출 중` : "아직 발행하지 않았어요. 고객 사이트에는 조회수 기준 자동 편집본이 보여요."}</div>
        <label class="fld">오늘의 주목 공고
          <select name="head">${open.map((n) => `<option value="${n.id}" ${+draft.head === n.id ? "selected" : ""}>${esc(n.title)}</option>`).join("")}</select>
        </label>
        <div class="fld">함께 실을 공고 <small>최대 4개</small>
          <div class="pick-list">${open.map((n) => `<label class="chk"><input type="checkbox" name="picks" value="${n.id}" ${(draft.picks || []).map(Number).includes(n.id) ? "checked" : ""} /> ${esc(n.title)} <span class="muted">(${dday(n).text})</span></label>`).join("")}</div>
        </div>
        <label class="fld">편집자 한마디 <small>선택 · 브리핑 상단에 보여요</small><textarea name="note" rows="3" placeholder="예: 이번 주는 청년 대상 공고가 많아요!">${esc(draft.note || "")}</textarea></label>
        <div class="stack">
          <button type="submit" class="btn btn-primary full-btn">${cfg ? "수정 내용 다시 발행" : "발행하기"}</button>
          ${cfg ? `<button type="button" class="btn btn-ghost btn-sm full-btn js-brief-unpublish">발행 취소 (자동 편집본으로)</button>` : ""}
        </div>
        <hr style="border:0;border-top:1px solid var(--line-2);margin:4px 0" />
        <h2 class="card-tit">홍보용 이미지</h2>
        <div class="stack">
          <button type="button" class="btn btn-ghost btn-sm full-btn js-brief-card">🖼 주목 공고 카드 이미지 만들기</button>
          <button type="button" class="btn btn-ghost btn-sm full-btn js-brief-insta">📷 인스타 게시 미리보기</button>
        </div>
      </form>
      <section class="card">
        <div class="card-head"><h2 class="card-tit">미리보기 <small>고객 사이트 ‘오늘의 브리핑’ 화면</small></h2><a class="more" href="index.html#/briefing" target="_blank" rel="noopener">고객 화면 열기 ↗</a></div>
        <div class="preview-frame js-brief-preview">${paperHTML(briefingData(pub, draft))}</div>
      </section>
    </div>`,
  };
}
function briefDraftFromForm(f) {
  const fd = new FormData(f);
  return { head: +fd.get("head"), picks: fd.getAll("picks").map(Number), note: (fd.get("note") || "").trim() };
}

// ---------------- 카드 이미지 · SNS ----------------
function viewSns(params) {
  const open = NOTICES.filter(isPublic).filter((n) => dday(n).d >= 0).sort((a, b) => a.end - b.end);
  const sel = open.find((n) => n.id === +params.get("id"));
  const queue = store.get("snsQueue", []);
  const tomorrow = addDays(1);
  return {
    title: "카드 이미지·SNS",
    html: `
    <div class="sns-layout">
      <section class="card">
        <div class="card-head"><h2 class="card-tit">1. 공고 선택 <small>게시 중·모집 중 공고</small></h2></div>
        <div class="table-wrap"><table class="adm-table">
          <thead><tr><th>분야</th><th>공고명</th><th>마감</th><th></th></tr></thead>
          <tbody>${open.map((n) => `<tr class="${sel && sel.id === n.id ? "picked" : ""}"><td><span class="tag ${catClass(n.cat)}">${n.cat}</span></td><td class="t">${esc(n.title)}</td><td><span class="dday ${dday(n).cls}">${dday(n).text}</span></td><td class="act"><a class="btn btn-soft btn-xs" href="#/sns?id=${n.id}">선택</a></td></tr>`).join("")}</tbody>
        </table></div>
      </section>

      <section class="card">
        <div class="card-head"><h2 class="card-tit">2. 카드 이미지 · 게시 예약</h2></div>
        ${sel ? `
        <form class="js-sns-form" data-id="${sel.id}">
          <div class="sns-preview">
            <div><img class="js-sns-img" alt="카드 이미지 미리보기" /></div>
            <div class="stack">
              <label class="fld">포스터 템플릿 <small>공고 분야에 맞춰 자동 선택돼요</small>
                <select class="js-poster-tpl" data-id="${sel.id}">
                  <option value="">자동 (${esc((POSTER.categoryMap[sel.cat] || {}).type || "행정·일반 공고")} 추천)</option>
                  ${Object.entries(POSTER.templates).map(([k, t]) => `<option value="${k}" ${sel.poster === k ? "selected" : ""}>${k} · ${esc(t.name)}</option>`).join("")}
                </select>
              </label>
              <div class="poster-check js-poster-check">자동 검수 중…</div>
              <label class="fld">캡션<textarea name="caption" rows="7">${esc(captionFor(sel))}</textarea></label>
              <label class="fld">게시 예약 일시<input type="datetime-local" name="at" value="${fmtISO(tomorrow)}T08:00" required /></label>
              <label class="fld">채널<select name="ch"><option>인스타그램</option><option>카카오톡 채널</option><option>블로그</option></select></label>
            </div>
          </div>
          <div class="modal-actions">
            <button type="submit" class="btn btn-primary btn-sm">✅ 확인하고 게시 예약</button>
            <a class="btn btn-ghost btn-sm js-sns-download" download="GJ_card_${sel.id}.png">⬇ PNG 다운로드</a>
            <button type="button" class="btn btn-ghost btn-sm" data-insta="${sel.id}">📷 인스타 미리보기</button>
          </div>
          <p class="notice-txt">글자는 템플릿으로 넣어 날짜·금액이 원문과 정확히 일치해요. 담당자 확인 후 예약돼요.</p>
        </form>` : `<div class="sns-preview"><div class="placeholder">왼쪽에서 공고를<br />선택하세요</div><p class="muted">공고를 고르면 카드 이미지와 캡션이 자동으로 만들어져요.<br />확인 후 게시 일시를 정해 예약하세요.</p></div>`}
      </section>

      <section class="card span-all" style="grid-column:1/-1">
        <div class="card-head"><h2 class="card-tit">게시 예약 목록</h2></div>
        <div class="table-wrap"><table class="adm-table">
          <thead><tr><th>예약 일시</th><th>채널</th><th>공고</th><th>상태</th><th>등록</th><th class="act">관리</th></tr></thead>
          <tbody>${queue.map((q, i) => `<tr><td>${esc(q.at.replace("T", " "))}</td><td>${esc(q.ch)}</td><td class="t">${esc(q.title)}</td><td>${statusBadge(q.state)}</td><td class="muted">${fmtTime(q.created)}</td><td class="act">${q.state === "예약" ? `<button class="btn btn-ghost btn-xs" data-q-done="${i}">게시 완료 처리</button><button class="btn btn-ghost btn-xs" data-q-cancel="${i}">취소</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="6" class="empty-row">예약된 게시물이 없어요.</td></tr>`}</tbody>
        </table></div>
      </section>
    </div>`,
    after: async () => {
      if (!sel) return;
      const r = await POSTER.toDataURL(sel);
      const img = $(".js-sns-img");
      if (img) img.src = r.url;
      const a = $(".js-sns-download");
      if (a) a.href = r.url;
      const chk = $(".js-poster-check");
      if (chk) chk.outerHTML = posterCheckHTML(r);
    },
  };
}
function captionFor(n) {
  return `📌 ${n.title}\n👤 ${n.target}\n💰 ${n.support}\n⏰ ${fmt(n.endDate)} 마감\n\n자세한 내용은 프로필 링크에서!\n#광주 #지원사업 #${n.cat.replace("·", "")} ${n.tags.map((t) => "#" + t).join(" ")}`;
}

// 포스터 카드는 poster/poster.js 가 템플릿 위에 글자를 그려 만들어요 (고객 사이트 공고 상세와 같은 결과).
// 자동 검수 결과: 글자 넘침 여부 + 원문과 같은 데이터로 그렸는지 안내
function posterCheckHTML(r) {
  return `<div class="poster-check ${r.warnings.length ? "warn" : "ok"}">
    <b>${r.warnings.length ? "⚠ 자동 검수: 확인 필요" : "✅ 자동 검수 통과"}</b> · 템플릿 ${r.key} (${esc(r.name)})
    ${r.warnings.length ? `<ul>${r.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : `<span class="muted">글자 넘침 없음 · 날짜·금액은 공고 데이터 그대로</span>`}
  </div>`;
}
async function cardModal(id, insta = false) {
  const n = NOTICES.find((x) => x.id === +id);
  if (!n) return;
  const r = await POSTER.toDataURL(n);
  const url = r.url;
  openModal(insta
    ? `<h2>📷 인스타 게시 미리보기</h2><p class="muted">공고 DB → 카드 이미지 자동 생성 → 담당자 확인 → 게시</p>
       <div class="phone"><div class="ig-head"><span class="av">GJ</span>gj.insight</div><img src="${url}" alt="카드 이미지" /><div class="ig-cap">${esc(captionFor(n)).replace(/\n/g, "<br />")}</div></div>
       <div class="modal-actions" style="justify-content:center"><a class="btn btn-primary btn-sm" href="#/sns?id=${n.id}">게시 예약하러 가기</a><a class="btn btn-ghost btn-sm" href="${url}" download="GJ_card_${n.id}.png">이미지 저장</a></div>`
    : `<h2>🖼 포스터 카드</h2><p class="muted">템플릿 배경 위에 공고 데이터로 글자를 넣어 날짜·금액이 원문과 같아요.</p>${posterCheckHTML(r)}
       <img class="canvas-preview" src="${url}" alt="카드 이미지 미리보기" />
       <div class="modal-actions"><a class="btn btn-primary btn-sm" href="${url}" download="GJ_card_${n.id}.png">⬇ PNG 다운로드</a><button class="btn btn-ghost btn-sm" data-insta="${n.id}">📷 인스타 미리보기</button><a class="btn btn-ghost btn-sm" href="#/sns?id=${n.id}">게시 예약</a></div>`);
}
function openModal(html) { $("#modalBody").innerHTML = html; $("#modal").classList.remove("hidden"); }
function closeModal() { $("#modal").classList.add("hidden"); }

// ---------------- 검색·사각지대 ----------------
function keywordRows() {
  const pub = NOTICES.filter(isPublic).filter((n) => dday(n).d >= 0);
  const map = new Map(BASE_KEYWORDS.map(([k, c]) => [k, { k, count: c, mine: 0 }]));
  Object.entries(store.get("searchLog", {})).forEach(([k, v]) => {
    const row = map.get(k) || { k, count: 0, mine: 0 };
    row.count += v.count; row.mine = v.count;
    map.set(k, row);
  });
  return [...map.values()].map((r) => ({ ...r, results: pub.filter((n) => matchesQuery(n, r.k)).length })).sort((a, b) => b.count - a.count);
}
function viewKeywords(params) {
  const onlyGap = params.get("gap") === "1";
  const rows = keywordRows();
  const shown = onlyGap ? rows.filter((r) => r.results === 0) : rows;
  const gaps = rows.filter((r) => r.results === 0);
  return {
    title: "검색·사각지대",
    html: `
    <div class="kpis" style="grid-template-columns:repeat(3,1fr)">
      <div class="kpi"><span>최근 30일 검색</span><b>${rows.reduce((s, r) => s + r.count, 0).toLocaleString()}</b><small>예시 + 이 브라우저 검색 기록</small></div>
      <div class="kpi"><span>검색 키워드 수</span><b>${rows.length}</b><small>중복 제외</small></div>
      <a class="kpi ${gaps.length ? "warn" : ""}" href="#/keywords?gap=1"><span>정책 사각지대</span><b>${gaps.length}</b><small>검색은 많은데 공고 0건</small></a>
    </div>
    <section class="card">
      <div class="status-tabs">
        <a href="#/keywords" class="${onlyGap ? "" : "on"}">전체 키워드<b>${rows.length}</b></a>
        <a href="#/keywords?gap=1" class="${onlyGap ? "on" : ""}">사각지대만<b>${gaps.length}</b></a>
      </div>
      <div class="adm-filter"><span class="muted">결과 수는 지금 게시 중·모집 중인 공고로 다시 계산해요. 고객 사이트에서 검색하면 여기에 바로 쌓여요.</span><div class="bulk"><button class="btn btn-ghost btn-sm js-csv">⬇ CSV 다운로드</button></div></div>
      <div class="table-wrap"><table class="adm-table">
        <thead><tr><th>순위</th><th>키워드</th><th class="num">검색 수</th><th class="num">이 브라우저</th><th class="num">현재 공고</th><th>판정</th></tr></thead>
        <tbody>${shown.map((r, i) => `<tr><td>${i + 1}</td><td class="t">${esc(r.k)}</td><td class="num">${r.count.toLocaleString()}</td><td class="num muted">${r.mine || "-"}</td><td class="num">${r.results}건</td><td>${r.results === 0 ? '<span class="st st-오류">사각지대</span>' : '<span class="st st-정상">공고 있음</span>'}</td></tr>`).join("") || `<tr><td colspan="6" class="empty-row">해당 키워드가 없어요.</td></tr>`}</tbody>
      </table></div>
    </section>`,
  };
}
function downloadCSV() {
  const rows = keywordRows();
  const csv = "﻿" + [["순위", "키워드", "검색 수", "현재 공고 수", "판정"], ...rows.map((r, i) => [i + 1, r.k, r.count, r.results, r.results === 0 ? "사각지대" : "공고 있음"])]
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `GJ_검색키워드_${fmtISO(TODAY)}.csv`;
  a.click();
  logAction("검색 키워드 리포트 CSV 다운로드");
  toast("CSV 파일을 내려받았어요");
}

// ---------------- 회원·알림 ----------------
function viewUsers() {
  const dist = [["조용히", 1820], ["보통", 1096], ["적극적", 496]];
  const total = dist.reduce((s, d) => s + d[1], 0);
  const urgent = NOTICES.filter(isPublic).filter((n) => { const d = dday(n).d; return d >= 0 && d <= 3; });
  return {
    title: "회원·알림",
    html: `
    <div class="kpis" style="grid-template-columns:repeat(4,1fr)">
      <div class="kpi"><span>전체 회원</span><b>3,412</b><small>이번 주 +126 (예시)</small></div>
      <div class="kpi"><span>가입 경로</span><b>72 : 28</b><small>카카오 : 네이버 (%)</small></div>
      <div class="kpi"><span>맞춤 조건 입력</span><b>64%</b><small>3분 진단 완료 회원</small></div>
      <div class="kpi"><span>오늘 마감 알림 대상</span><b>${urgent.length}건</b><small>D-3 이내 저장 공고</small></div>
    </div>
    <div class="adm-grid">
      <section class="card span2">
        <div class="card-head"><h2 class="card-tit">최근 가입 회원 <small>예시 데이터 · 닉네임과 고유 ID만 보관</small></h2></div>
        <div class="table-wrap"><table class="adm-table">
          <thead><tr><th>닉네임</th><th>가입 경로</th><th>가입일</th><th>내 조건</th><th class="num">저장 공고</th><th>알림 강도</th></tr></thead>
          <tbody>${USERS.map((u) => `<tr><td class="t">${esc(u.name)}</td><td>${u.via}</td><td>${fmtDot(addDays(-u.joined))}</td><td class="muted">${esc(u.profile)}</td><td class="num">${u.saved}</td><td>${u.alert}</td></tr>`).join("")}</tbody>
        </table></div>
      </section>
      <section class="card">
        <div class="card-head"><h2 class="card-tit">알림 강도 분포</h2></div>
        <ul class="dist">${dist.map(([k, v]) => `<li><span>${k}</span><div class="meter"><i style="width:${(v / total) * 100}%"></i></div><b class="num">${Math.round((v / total) * 100)}%</b></li>`).join("")}</ul>
        <hr style="border:0;border-top:1px solid var(--line-2);margin:16px 0" />
        <form class="stack js-notify-form">
          <h2 class="card-tit">공지 알림 보내기</h2>
          <label class="fld">받는 사람<select name="to"><option value="3412">전체 회원 (3,412명)</option><option value="496">알림 ‘적극적’ 회원 (496명)</option><option value="1592">알림 ‘보통’ 이상 (1,592명)</option></select></label>
          <label class="fld">내용<textarea name="msg" rows="4" required placeholder="예: 2027 예비창업자 사업화 지원 마감이 연장되었어요."></textarea></label>
          <button class="btn btn-primary btn-sm">발송 예약</button>
          <p class="notice-txt" style="margin:0">카카오 알림톡으로 발송돼요. (프로토타입: 실제 발송 안 됨)</p>
        </form>
      </section>
    </div>`,
  };
}

// ---------------- 이벤트 ----------------
document.addEventListener("submit", (e) => {
  const f = e.target;
  if (f.matches(".js-adm-login")) {
    e.preventDefault();
    sessionStorage.setItem("gj_admin", f.id.value.trim() || "admin");
    logAction(`관리자 로그인 (${f.id.value.trim() || "admin"})`);
    toast("관리자로 로그인했어요");
    route();
  } else if (f.matches(".js-notice-filter")) {
    e.preventDefault();
    const p = new URLSearchParams();
    for (const [k, v] of new FormData(f)) if (String(v).trim()) p.set(k, String(v).trim());
    location.hash = "#/notices" + (p.toString() ? "?" + p : "");
  } else if (f.matches(".js-notice-form")) {
    e.preventDefault();
    const publish = e.submitter && e.submitter.value === "publish";
    const fd = new FormData(f);
    const id = +f.dataset.id;
    let status = fd.get("status");
    if (publish || (status === "게시" && NOTICES.find((n) => n.id === id).status !== "게시")) {
      if ($$(".js-review", f).some((c) => !c.checked)) { toast("검수 체크리스트를 모두 확인해야 게시할 수 있어요"); return; }
      status = "게시";
    }
    const end = daysFromToday(new Date(fd.get("endDate") + "T00:00:00"));
    savePatch(id, {
      status,
      title: fd.get("title").trim(),
      org: fd.get("org"),
      cat: fd.get("cat"),
      end,
      target: fd.get("target").trim(),
      support: fd.get("support").trim(),
      tags: fd.get("tags").split(",").map((t) => t.trim()).filter(Boolean),
      summary: [0, 1, 2].map((i) => fd.get("summary" + i).trim()),
      evidence: fd.get("evidence").trim(),
      docs: fd.get("docs").split("\n").map((t) => t.trim()).filter(Boolean),
    });
    logAction(`공고 #${id} ${status === "게시" && publish ? "검수 완료 · 게시" : "수정"}: ${fd.get("title").trim()}`);
    toast(status === "게시" ? "저장했어요. 고객 사이트에 반영됐어요" : `저장했어요 (상태: ${status})`);
    location.hash = "#/notices";
  } else if (f.matches(".js-brief-form")) {
    e.preventDefault();
    const d = briefDraftFromForm(f);
    store.set("briefing", { ...d, date: fmtISO(TODAY), published: nowHM() });
    logAction(`브리핑 발행: ${NOTICES.find((n) => n.id === d.head)?.title || ""} 외 ${d.picks.length}건`);
    toast("오늘의 브리핑을 발행했어요. 고객 사이트에 반영됐어요");
    route(true);
  } else if (f.matches(".js-sns-form")) {
    e.preventDefault();
    const fd = new FormData(f);
    const n = NOTICES.find((x) => x.id === +f.dataset.id);
    const q = store.get("snsQueue", []);
    q.unshift({ id: n.id, title: n.title, at: fd.get("at"), ch: fd.get("ch"), caption: fd.get("caption"), state: "예약", created: new Date().toISOString() });
    store.set("snsQueue", q);
    logAction(`SNS 게시 예약: ${fd.get("ch")} · ${n.title} (${fd.get("at").replace("T", " ")})`);
    toast("게시를 예약했어요 (프로토타입: 실제 게시 안 됨)");
    location.hash = "#/sns";
  } else if (f.matches(".js-notify-form")) {
    e.preventDefault();
    const fd = new FormData(f);
    logAction(`공지 알림 발송 예약: ${Number(fd.get("to")).toLocaleString()}명 · ${fd.get("msg").slice(0, 30)}`);
    toast(`${Number(fd.get("to")).toLocaleString()}명에게 발송을 예약했어요 (프로토타입)`);
    f.reset();
  }
});

document.addEventListener("click", (e) => {
  const on = (sel) => e.target.closest(sel);
  let el;
  if (on(".js-adm-logout")) { sessionStorage.removeItem("gj_admin"); toast("로그아웃했어요"); return route(); }
  if (on(".js-adm-menu")) return $("#admApp").classList.toggle("side-open");
  if (on(".js-modal-close") || e.target.id === "modal") return closeModal();
  if ((el = on("[data-card]"))) return cardModal(el.dataset.card);
  if ((el = on("[data-insta]"))) return cardModal(el.dataset.insta, true);
  if ((el = on("[data-set-status]"))) {
    const id = +el.dataset.setStatus;
    savePatch(id, { status: el.dataset.to });
    logAction(`공고 #${id} 상태 변경 → ${el.dataset.to}`);
    toast(`#${id} 공고를 ‘${el.dataset.to}’ 상태로 바꿨어요`);
    return route(true);
  }
  if ((el = on("[data-bulk]"))) {
    const ids = $$(".js-row-check:checked").map((c) => +c.value);
    if (!ids.length) return toast("먼저 공고를 선택하세요");
    ids.forEach((id) => savePatch(id, { status: el.dataset.bulk }));
    logAction(`공고 ${ids.length}건 일괄 변경 → ${el.dataset.bulk} (${ids.map((i) => "#" + i).join(", ")})`);
    toast(`${ids.length}건을 ‘${el.dataset.bulk}’ 상태로 바꿨어요`);
    return route(true);
  }
  if ((el = on(".js-reset-patch"))) {
    if (!confirm("관리자가 수정한 내용을 지우고 AI 정리 원본으로 되돌릴까요?")) return;
    resetPatch(+el.dataset.id);
    logAction(`공고 #${el.dataset.id} 원본으로 되돌림`);
    toast("원본으로 되돌렸어요");
    return route();
  }
  if ((el = on(".js-regen"))) {
    const base = BASE_NOTICES.find((n) => n.id === +el.dataset.id);
    base.summary.forEach((s, i) => { const t = $(`[name=summary${i}]`); if (t) t.value = s; });
    $$(".js-review").forEach((c) => (c.checked = false));
    return toast("AI 요약을 다시 만들었어요. 원문과 다시 대조해 주세요 (프로토타입)");
  }
  if ((el = on("[data-src-run]"))) return runSource(el.dataset.srcRun);
  if (on(".js-brief-unpublish")) {
    store.del("briefing");
    logAction("브리핑 발행 취소 (자동 편집본으로 전환)");
    toast("발행을 취소했어요. 자동 편집본이 보여요");
    return route(true);
  }
  if (on(".js-brief-card") || on(".js-brief-insta")) {
    const head = +$(".js-brief-form [name=head]").value;
    return cardModal(head, !!on(".js-brief-insta"));
  }
  if ((el = on("[data-q-done]")) || (el = on("[data-q-cancel]"))) {
    const q = store.get("snsQueue", []);
    const i = +(el.dataset.qDone ?? el.dataset.qCancel);
    q[i].state = el.dataset.qDone !== undefined ? "게시완료" : "취소";
    store.set("snsQueue", q);
    logAction(`SNS 예약 ${q[i].state}: ${q[i].title}`);
    toast(`‘${q[i].state}’ 처리했어요`);
    return route(true);
  }
  if (on(".js-csv")) return downloadCSV();
});

document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.matches(".js-poster-tpl")) {
    const id = +t.dataset.id;
    savePatch(id, { poster: t.value || null });
    logAction(`공고 #${id} 포스터 템플릿 → ${t.value || "자동"}`);
    toast(`포스터 템플릿을 ${t.value ? t.value + "번으로" : "자동 선택으로"} 바꿨어요. 고객 사이트에도 반영돼요`);
    return route(true);
  }
  if (t.matches(".js-check-all")) { $$(".js-row-check").forEach((c) => (c.checked = t.checked)); return; }
  if (t.matches("[data-src-toggle]")) {
    const src = loadSources();
    const s = src.find((x) => x.id === t.dataset.srcToggle);
    s.on = t.checked;
    s.status = t.checked ? (s.note ? "오류" : "정상") : "중지";
    store.set("sources", src);
    logAction(`수집 ${t.checked ? "사용" : "중지"}: ${s.org} ${s.board}`);
    toast(`${s.org} 수집을 ${t.checked ? "켰어요" : "껐어요"}`);
    return route(true);
  }
  const bf = t.closest(".js-brief-form");
  if (bf) {
    if (t.name === "picks" && $$("[name=picks]:checked", bf).length > 4) { t.checked = false; toast("함께 실을 공고는 최대 4개예요"); return; }
    $(".js-brief-preview").innerHTML = paperHTML(briefingData(NOTICES.filter(isPublic), briefDraftFromForm(bf)));
  }
});
document.addEventListener("input", (e) => {
  const bf = e.target.closest(".js-brief-form");
  if (bf && e.target.name === "note") $(".js-brief-preview").innerHTML = paperHTML(briefingData(NOTICES.filter(isPublic), briefDraftFromForm(bf)));
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

route();
