/* ==========================================================
   GJ Insight 공통 스크립트 (고객 사이트 index.html + 관리자 admin.html 공용)
   - 예시 데이터, 날짜·문자 유틸, 저장소
   - 관리자가 수정한 내용(adminPatch)을 공고 데이터에 반영
   - 모든 공고는 예시 데이터입니다.
   ========================================================== */

// ---------------- 유틸 ----------------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);
const pad = (n) => String(n).padStart(2, "0");
const addDays = (n) => { const d = new Date(TODAY); d.setDate(d.getDate() + n); return d; };
const daysFromToday = (d) => Math.round((d - TODAY) / 86400000);
const fmt = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일`;
const fmtFull = (d) => `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${"일월화수목금토"[d.getDay()]})`;
const fmtDot = (d) => `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
const fmtISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtTime = (iso) => { const d = new Date(iso); return `${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const catClass = (c) => "tag-" + c.replace("·", "");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));

const store = {
  get(k, def) { try { const v = localStorage.getItem("gj_" + k); return v ? JSON.parse(v) : def; } catch { return def; } },
  set(k, v) { try { localStorage.setItem("gj_" + k, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } },
  del(k) { try { localStorage.removeItem("gj_" + k); } catch { /* 무시 */ } },
};

function toast(msg) {
  const t = $("#toast");
  if (!t) return;
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), 2400);
}

// ---------------- 예시 데이터 ----------------
// end: 오늘 기준 마감까지 남은 일수 / posted: 게시(수집)된 지 지난 일수
// status: 게시(고객 사이트 노출) · 검수대기(관리자 확인 전) · 숨김
const BASE_NOTICES = [
  { id: 1, status: "게시", title: "2027 예비창업자 사업화 지원 참여자 모집", org: "광주광역시", cat: "창업", target: "광주 거주 만 39세 이하 예비창업자", support: "최대 2,000만 원 사업화 자금 + 1:1 멘토링", end: 9, posted: 3, tags: ["청년", "예비창업", "졸업"], views: 1820,
    summary: ["지역 청년의 아이디어 사업화를 돕기 위한 지원사업입니다.", "광주에 사는 만 39세 이하 예비창업자에게 최대 2,000만 원과 멘토링을 지원합니다.", "온라인 접수이며 사업계획서 등 3종 서류가 필요합니다."],
    docs: ["사업계획서(지정 양식)", "주민등록초본", "개인정보 수집·이용 동의서"],
    evidence: "신청자격: 공고일 기준 광주광역시에 주민등록이 되어 있는 만 39세 이하 예비창업자 (예시 문구)",
    change: { field: "마감일", shift: 5 } },
  { id: 2, status: "게시", title: "청년 창업공간 입주기업 모집", org: "광주테크노파크", cat: "창업", target: "업력 3년 이내 창업기업", support: "사무공간 1년 무상 + 시제품 제작 지원", end: 4, posted: 6, tags: ["사업자", "청년"], views: 960,
    summary: ["초기 창업기업에 업무 공간을 제공하는 사업입니다.", "업력 3년 이내 기업에 사무공간을 1년간 무상으로 제공합니다.", "발표 평가가 있으며 입주 후 시제품 제작도 지원합니다."],
    docs: ["입주신청서", "사업자등록증명", "사업계획서"], evidence: "지원대상: 공고일 기준 업력 3년 이내 창업기업 (예시 문구)" },
  { id: 3, status: "게시", title: "중소기업 수출 바우처 지원", org: "광주테크노파크", cat: "기업지원", target: "광주 소재 수출 희망 중소기업", support: "해외 마케팅 비용 최대 70% 지원", end: 16, posted: 2, tags: ["사업자", "제조"], views: 640,
    summary: ["지역 중소기업의 해외 진출을 돕는 바우처 사업입니다.", "광주 소재 중소기업에 해외 마케팅 비용의 최대 70%를 지원합니다.", "서류 평가 후 선정되며 자부담금이 있습니다."],
    docs: ["신청서", "사업자등록증명", "재무제표(최근 1년)", "수출실적 증빙(해당 시)"], evidence: "지원내용: 해외 마케팅 비용의 70% 이내 지원, 자부담 30% (예시 문구)" },
  { id: 4, status: "게시", title: "소상공인 온라인 판로 지원 (라이브커머스)", org: "광주 북구", cat: "기업지원", target: "북구 소재 소상공인", support: "라이브커머스 교육 + 방송 촬영 지원", end: 2, posted: 8, tags: ["소상공인", "사업자"], views: 1210,
    summary: ["가게의 온라인 판매를 돕는 교육·촬영 지원 사업입니다.", "북구 소상공인에게 라이브커머스 교육과 방송 촬영을 지원합니다.", "선착순 30곳이며 마감이 임박했습니다."],
    docs: ["참가신청서", "사업자등록증 사본"], evidence: "모집인원: 30개 업체 (선착순) (예시 문구)" },
  { id: 5, status: "게시", title: "청년 일자리 연계 인턴십 참여자 모집", org: "광주광역시", cat: "일자리", target: "미취업 청년 (만 18~39세)", support: "3개월 인턴십 · 월 230만 원", end: 12, posted: 1, tags: ["청년", "졸업", "구직"], views: 2410,
    summary: ["지역 기업과 청년을 연결하는 인턴십 사업입니다.", "미취업 청년에게 3개월간 월 230만 원 수준의 인턴 근무를 지원합니다.", "참여 후 정규직 전환 기회가 있습니다."],
    docs: ["참여신청서", "주민등록초본", "최종학력 증명서", "고용보험 미가입 확인서"], evidence: "참여기간: 3개월, 급여: 월 230만 원 내외 (예시 문구)" },
  { id: 6, status: "게시", title: "전입 청년 정착 지원금", org: "광주 광산구", cat: "생활·복지", target: "최근 1년 내 광산구로 전입한 청년", support: "1회 50만 원 지역화폐 지급", end: 20, posted: 4, tags: ["이사", "청년"], views: 1530,
    summary: ["새로 이사 온 청년의 정착을 돕는 지원금입니다.", "최근 1년 내 전입한 청년에게 지역화폐 50만 원을 1회 지급합니다.", "행정복지센터 방문 또는 온라인으로 신청합니다."],
    docs: ["신청서", "주민등록등본", "신분증 사본"], evidence: "지원대상: 신청일 기준 1년 이내 전입한 만 19~39세 (예시 문구)" },
  { id: 7, status: "게시", title: "시민 AI 기초 무료 교육 (야간반)", org: "광주 동구", cat: "교육·문화", target: "광주 시민 누구나", support: "8주 무료 교육 + 수료증", end: 6, posted: 5, tags: ["교육", "구직", "졸업"], views: 870,
    summary: ["시민 대상 인공지능 기초 교육 프로그램입니다.", "광주 시민 누구나 8주 과정을 무료로 들을 수 있습니다.", "선착순 40명이며 노트북 대여가 가능합니다."],
    docs: ["온라인 신청서"], evidence: "교육대상: 광주광역시 거주 또는 재직 시민 (예시 문구)" },
  { id: 8, status: "게시", title: "소공인 작업환경 개선 지원", org: "광주 서구", cat: "기업지원", target: "서구 소재 제조 소공인", support: "작업환경 개선비 최대 500만 원", end: -3, posted: 20, tags: ["사업자", "제조", "소상공인"], views: 410,
    summary: ["제조 소공인의 작업장 환경을 개선하는 사업입니다.", "서구 소공인에게 개선비를 최대 500만 원 지원합니다.", "접수가 마감되었습니다."],
    docs: ["신청서", "사업자등록증명", "견적서"], evidence: "지원한도: 업체당 500만 원 이내 (예시 문구)" },
  { id: 9, status: "게시", title: "외국인 주민 한국어·생활 안내 교실", org: "광주 광산구", cat: "교육·문화", target: "광산구 거주 외국인 주민", support: "무료 한국어 수업 + 생활 정보 통역 안내", end: 25, posted: 2, tags: ["이주", "교육"], views: 380,
    summary: ["외국인 주민의 정착을 돕는 교육 프로그램입니다.", "광산구 외국인 주민에게 한국어와 생활 정보를 무료로 안내합니다.", "러시아어·베트남어 통역이 지원됩니다(예시)."],
    docs: ["신청서", "외국인등록증 사본"], evidence: "대상: 광산구 거주 외국인 주민 및 그 가족 (예시 문구)" },
  { id: 10, status: "게시", title: "여성 1인 창업자 마케팅 컨설팅", org: "광주 남구", cat: "창업", target: "남구 소재 여성 1인 사업자", support: "1:1 마케팅 컨설팅 4회", end: 1, posted: 10, tags: ["사업자", "소상공인"], views: 520,
    summary: ["여성 1인 창업자의 홍보·판로를 돕는 컨설팅입니다.", "남구 여성 1인 사업자에게 1:1 마케팅 컨설팅을 4회 제공합니다.", "내일 마감되니 서둘러 신청하세요."],
    docs: ["신청서", "사업자등록증 사본"], evidence: "지원대상: 대표자가 여성인 1인 사업자 (예시 문구)" },
  // ↓ 오늘 새로 수집되어 관리자 검수를 기다리는 공고 (고객 사이트에는 아직 안 보임)
  { id: 11, status: "검수대기", title: "광주 청년 월세 한시 특별지원 (2차)", org: "광주광역시", cat: "생활·복지", target: "광주 거주 무주택 청년 (만 19~34세)", support: "월 최대 20만 원 · 최대 12개월", end: 30, posted: 0, tags: ["청년", "이사"], views: 0,
    summary: ["청년의 주거비 부담을 덜기 위한 월세 지원 사업입니다.", "광주에 사는 무주택 청년에게 월 최대 20만 원을 최대 12개월 지원합니다.", "소득·재산 기준이 있어 원문 확인이 필요합니다."],
    docs: ["신청서", "임대차계약서 사본", "주민등록등본", "소득 증빙 서류"], evidence: "지원금액: 실제 납부 임차료 범위 내 월 최대 20만 원, 최대 12개월 (예시 문구)" },
  { id: 12, status: "검수대기", title: "북구 전통시장 청년상인 창업 지원", org: "광주 북구", cat: "창업", target: "북구 전통시장 입점 예정 청년 (만 39세 이하)", support: "임대료 50% · 인테리어 최대 300만 원", end: 22, posted: 0, tags: ["예비창업", "청년", "소상공인"], views: 0,
    summary: ["전통시장에 청년 점포를 늘리기 위한 창업 지원 사업입니다.", "북구 전통시장에 입점할 청년에게 임대료 절반과 인테리어비를 지원합니다.", "면접 심사가 있으며 1년 이상 영업 조건이 붙습니다."],
    docs: ["신청서", "사업계획서", "주민등록초본"], evidence: "지원내용: 점포 임대료 50%(최대 1년), 인테리어 비용 최대 300만 원 (예시 문구)" },
];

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
const ORGS = [...new Set(BASE_NOTICES.map((n) => n.org))];

// ---------------- 공고 불러오기 (관리자 수정분 반영) ----------------
function loadNotices() {
  const patch = store.get("adminPatch", {});
  return BASE_NOTICES.map((b) => {
    const n = { ...b, ...(patch[b.id] || {}) };
    n.endDate = addDays(n.end);
    n.postedDate = addDays(-n.posted);
    return n;
  });
}
let NOTICES = loadNotices();
const isPublic = (n) => n.status === "게시";

function dday(n) {
  const d = daysFromToday(n.endDate);
  if (d < 0) return { text: "마감", cls: "closed", d };
  if (d === 0) return { text: "D-DAY", cls: "urgent", d };
  return { text: "D-" + d, cls: d <= 3 ? "urgent" : "", d };
}

// 검색어 매칭 (고객 검색 · 관리자 키워드 분석 공용)
function matchesQuery(n, q) {
  const hay = [n.title, n.org, n.cat, n.target, n.support, ...n.tags].join(" ");
  return q.split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

// ---------------- 오늘의 브리핑 ----------------
// 관리자가 '브리핑 발행'에서 정한 구성(오늘 날짜일 때만)을 쓰고, 없으면 조회수 기준 자동 편집
function todayBriefingCfg() {
  const cfg = store.get("briefing", null);
  return cfg && cfg.date === fmtISO(TODAY) ? cfg : null;
}
function briefingData(list, override) {
  const cfg = override !== undefined ? override : todayBriefingCfg();
  const open = list.filter((n) => dday(n).d >= 0);
  const byViews = [...open].sort((a, b) => b.views - a.views);
  const head = (cfg && open.find((n) => n.id === +cfg.head)) || byViews[0];
  let rest = cfg ? (cfg.picks || []).map((id) => open.find((n) => n.id === +id)).filter((n) => n && n !== head) : [];
  if (!rest.length) rest = byViews.filter((n) => n !== head).slice(0, 4);
  const urgent = [...open].sort((a, b) => a.end - b.end).slice(0, 4);
  return { open, head, rest, urgent, note: (cfg && cfg.note) || "", published: (cfg && cfg.published) || null };
}
function paperHTML(b, link = (id) => `#/notice/${id}`) {
  if (!b.head) return `<div class="paper"><p class="muted" style="text-align:center;margin:40px 0">오늘 브리핑에 실을 모집 중 공고가 없어요.</p></div>`;
  const h = b.head;
  const day = b.date || TODAY;
  return `
    <article class="paper">
      <div class="masthead">
        <div class="kicker">GWANGJU PUBLIC NOTICE DAILY</div>
        <h1>GJ 데일리 브리핑</h1>
        <div class="meta"><span>${fmtFull(day)}</span><span>${b.date ? "수록" : "오늘의"} 공고 ${b.count || b.open.length}건</span><span>AI 정리 · 예시 데이터</span></div>
      </div>
      ${b.note ? `<div class="editor-note"><b>편집자 한마디</b> ${esc(b.note)}</div>` : ""}
      <div class="paper-grid">
        <div>
          <div class="headline">
            <span class="tag ${catClass(h.cat)}">${b.date ? "이날의" : "오늘의"} 주목 공고 · ${h.cat}</span>
            <h2><a href="${link(h.id)}">${esc(h.title)}</a></h2>
            <p><b>${esc(h.org)}</b> — ${esc(h.summary[0])} ${esc(h.summary[1])}</p>
            <p>${esc(h.summary[2])} 마감은 <b>${fmt(h.endDate)}</b>입니다.</p>
          </div>
          <div class="cols">
            ${b.rest.map((n) => `<div class="article"><span class="tag ${catClass(n.cat)}">${n.cat}</span><h3><a href="${link(n.id)}">${esc(n.title)}</a></h3><p>${esc(n.summary[1])} <span class="muted">· ${fmt(n.endDate)} 마감</span></p></div>`).join("")}
          </div>
        </div>
        <aside>
          <div class="sidebox"><h4>⏰ 마감 임박</h4><ul>${b.urgent.map((n) => `<li><a href="${link(n.id)}">${esc(n.title)} <b>(${dday(n).text})</b></a></li>`).join("")}</ul></div>
          <div class="sidebox"><h4>📊 ${b.date ? "이날의" : "오늘의"} 숫자</h4><div class="bignum">${b.count || b.open.length}건</div><p class="muted" style="margin:4px 0 0">${b.date ? "이날 브리핑에 실린 광주 공고" : "지금 신청할 수 있는 광주 공고"}</p></div>
          <div class="sidebox"><h4>💡 이런 분께 추천</h4><ul><li><a href="#/search?tag=졸업">막 졸업한 청년</a></li><li><a href="#/search?tag=이사">광주로 이사 온 분</a></li><li><a href="#/search?tag=소상공인">가게를 운영하는 사장님</a></li></ul></div>
        </aside>
      </div>
    </article>`;
}

// ---------------- 지난 브리핑 (예시 목록) ----------------
// 실제 서비스에서는 발행 기록을 저장해 두고 불러옵니다. 프로토타입은 현재 공고로 다시 구성해요.
function briefingArchive(list, days = 8) {
  const byViews = [...list].sort((a, b) => b.views - a.views);
  return Array.from({ length: days }, (_, i) => {
    const head = byViews[(i + 1) % byViews.length];
    return { date: addDays(-(i + 1)), key: fmtISO(addDays(-(i + 1))), head, count: 7 + ((i * 3) % 5) };
  }).filter((x) => x.head);
}
function pastBriefingData(list, entry) {
  const others = [...list].filter((n) => n !== entry.head).sort((a, b) => b.views - a.views);
  return { open: list, head: entry.head, rest: others.slice(0, 4), urgent: others.filter((n) => dday(n).d >= 0).sort((a, b) => a.end - b.end).slice(0, 4), note: "", date: entry.date, count: entry.count };
}

// ---------------- 공고 포스터 카드 (자동 생성) ----------------
// 공고 데이터로 템플릿에 글자를 넣어 그리므로 날짜·금액이 원문과 정확히 같아요.
function wrapText(ctx, text, maxW) {
  const lines = [];
  let line = "";
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; } else line += ch;
  }
  if (line) lines.push(line);
  return lines;
}
function roundRect(x, l, t, w, h, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }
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
  const y = 390 + lines.length * 88 + 50;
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

function parseHash() {
  const h = location.hash.replace(/^#/, "") || "/";
  const [path, qs] = h.split("?");
  return { path, seg: path.split("/").filter(Boolean), params: new URLSearchParams(qs || "") };
}
