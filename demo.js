/* ==========================================================
   GJ Insight 보여주기용(프로토타입) 기능 데이터 · 도우미
   - 실제 서버·AI·카카오 연동 없이 "이렇게 동작한다"를 보여 주는 용도예요.
   - 모든 값은 예시이며, 브라우저 localStorage에만 저장돼요.
   ========================================================== */

// ---------------- 쉬운 용어 풀이 ----------------
const GLOSSARY = {
  "업력": "사업을 시작한 날(사업자등록일)부터 지금까지 운영한 기간이에요. 예: 업력 3년 이내 = 사업자 낸 지 3년이 안 됨",
  "예비창업자": "아직 사업자등록을 하지 않은, 창업을 준비 중인 사람이에요.",
  "매칭펀드": "지원금을 받는 쪽도 일정 금액을 함께 내는 방식이에요. 예: 지원 70% + 내 돈 30%",
  "자부담": "전체 비용 중 지원받는 사람이 직접 내야 하는 몫이에요.",
  "바우처": "현금 대신 정해진 용도(마케팅, 컨설팅 등)에만 쓸 수 있는 이용권이에요.",
  "소공인": "상시 근로자 10명 미만의 제조업 사업자예요.",
  "소상공인": "상시 근로자가 5명 미만(제조·건설·운수업은 10명 미만)인 작은 사업자예요.",
  "라이브커머스": "실시간 방송으로 물건을 소개하고 바로 판매하는 온라인 판매 방식이에요.",
  "사업화": "아이디어나 기술을 실제 제품·서비스로 만들어 판매하는 단계예요.",
  "시제품": "본격 생산 전에 시험 삼아 만들어 보는 제품이에요.",
  "주민등록초본": "주소가 바뀐 이력이 나오는 서류예요. 정부24에서 무료로 뗄 수 있어요.",
  "주민등록등본": "지금 같은 집에 사는 가족(세대원)이 나오는 서류예요. 정부24에서 무료로 뗄 수 있어요.",
  "사업자등록증명": "사업자등록이 되어 있다는 걸 증명하는 서류예요. 홈택스에서 무료로 발급돼요.",
  "고용보험": "직장에 다니면 가입되는 4대 보험 중 하나예요. ‘미가입’은 지금 직장에 소속되지 않았다는 뜻이에요.",
  "지역화폐": "해당 지역 가맹점에서만 쓸 수 있는 상품권·카드예요. 광주는 ‘광주상생카드’예요.",
  "무주택": "본인(또는 세대원) 이름으로 된 집이 없는 상태예요.",
  "재무제표": "회사의 재산·빚·매출·이익을 정리한 회계 서류예요. 홈택스에서 증명 발급이 가능해요.",
  "수료증": "교육 과정을 정해진 기준 이상 마쳤다는 증명서예요.",
  "전입": "다른 지역에서 이사 와서 주소를 옮기는 것이에요.",
  "멘토링": "경험 많은 전문가가 1:1로 조언해 주는 것이에요.",
};
const TERM_RE = new RegExp(Object.keys(GLOSSARY).sort((a, b) => b.length - a.length).join("|"), "g");

// 글 속 어려운 용어를 눌러 볼 수 있는 버튼으로 바꿔요 (용어마다 첫 번째만)
function withTerms(text, seen = new Set()) {
  return esc(text).replace(TERM_RE, (t) => {
    if (seen.has(t)) return t;
    seen.add(t);
    return `<button type="button" class="term" data-term="${t}">${t}</button>`;
  });
}

// ---------------- 서류 발급처 ----------------
// valid: 발급 후 유효하다고 보는 일수 (0 = 기한 없음)
const DOC_ISSUERS = [
  [/주민등록(초본|등본)/, { where: "정부24", how: "온라인 무료 발급", valid: 90 }],
  [/사업자등록증명/, { where: "홈택스", how: "온라인 무료 발급", valid: 90 }],
  [/사업자등록증/, { where: "홈택스", how: "사업자등록증 재발급(무료)", valid: 0 }],
  [/재무제표/, { where: "홈택스", how: "표준재무제표증명 발급", valid: 90 }],
  [/고용보험/, { where: "고용24", how: "피보험자격 이력 내역서", valid: 30 }],
  [/학력/, { where: "정부24", how: "졸업·학력 증명(학교 연계)", valid: 90 }],
  [/소득/, { where: "홈택스", how: "소득금액증명 발급", valid: 90 }],
  [/외국인등록증|신분증/, { where: "본인 지참", how: "사본 제출", valid: 0 }],
  [/임대차계약서|견적서|수출실적/, { where: "본인 보유 서류", how: "사본 제출", valid: 0 }],
];
function docIssuer(name) {
  for (const [re, info] of DOC_ISSUERS) if (re.test(name)) return info;
  return { where: "공고 첨부 양식", how: "공고문 첨부 파일로 작성", valid: 0 };
}

// AI가 확신하지 못한 항목 (원문 확인 필요 표시)
const UNSURE = {
  3: { support: "자부담 비율과 한도 세부 기준" },
  11: { target: "소득·재산 기준" },
};

// ---------------- 현장 QR ----------------
const PLACES = [
  { key: "campus", em: "🎓", name: "대학 캠퍼스", where: "대학 취업지원센터·학생회관 게시판", tags: ["졸업", "구직", "교육", "청년"] },
  { key: "center", em: "🏛", name: "행정복지센터", where: "동 행정복지센터 민원실", tags: ["이사", "이주"], cats: ["생활·복지", "교육·문화"] },
  { key: "startup", em: "🚀", name: "창업지원센터", where: "창업보육센터·코워킹 스페이스", tags: ["예비창업", "사업자"], cats: ["창업"] },
  { key: "market", em: "🏪", name: "전통시장 상인회", where: "상인회 사무실·시장 고객센터", tags: ["소상공인"], cats: ["기업지원"] },
];
const placeMatch = (p, n) => n.tags.some((t) => p.tags.includes(t)) || (p.cats || []).includes(n.cat);

// 보여주기용 QR 그림 (실제로 스캔되지 않아요)
function fakeQR(seed, px = 132) {
  const N = 25;
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let a = h >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const finder = (x, y) => [[0, 0], [N - 7, 0], [0, N - 7]].some(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);
  let rects = "";
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!finder(x, y) && rnd() > 0.52) rects += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  const fp = ([fx, fy]) => `<rect x="${fx}" y="${fy}" width="7" height="7"/><rect x="${fx + 1}" y="${fy + 1}" width="5" height="5" fill="#fff"/><rect x="${fx + 2}" y="${fy + 2}" width="3" height="3"/>`;
  return `<svg class="qr" width="${px}" height="${px}" viewBox="-2 -2 ${N + 4} ${N + 4}" shape-rendering="crispEdges" aria-hidden="true"><rect x="-2" y="-2" width="${N + 4}" height="${N + 4}" fill="#fff"/><g fill="#15142b">${[[0, 0], [N - 7, 0], [0, N - 7]].map(fp).join("")}${rects}</g></svg>`;
}

// ---------------- 공고에 물어보기 (규칙 기반 시연) ----------------
// 실제 서비스에서는 원문 PDF를 근거로 AI가 답해요. 여기서는 공고 데이터에서 문장을 찾아 답하는 흉내만 내요.
const ASK_SAMPLES = ["개인사업자도 신청할 수 있나요?", "다른 지역에 살아도 되나요?", "얼마나 받을 수 있어요?", "서류는 뭐가 필요해요?", "언제까지 신청해요?"];
function askNotice(n, q) {
  const has = (...w) => w.some((x) => q.includes(x));
  const period = `${fmtDot(n.postedDate)} ~ ${fmtDot(n.endDate)}`;
  if (has("언제", "마감", "기간", "까지", "날짜", "며칠"))
    return { a: `접수 기간은 ${period}이에요. 오늘 기준 ${dday(n).text}예요.`, quote: `접수 기간: ${period}`, src: "공고 개요 · 접수 기간" };
  if (has("서류", "준비물", "제출", "필요한"))
    return { a: `제출 서류는 ${n.docs.length}종이에요: ${n.docs.join(", ")}. 아래 체크리스트에서 발급처도 확인할 수 있어요.`, quote: `제출서류: ${n.docs.join(" / ")}`, src: "공고문 · 제출 서류" };
  if (has("개인사업자", "법인", "사업자"))
    return /사업자|기업|소상공인|소공인/.test(n.target)
      ? { a: `원문상 대상은 ‘${n.target}’이에요. 개인·법인 사업자 구분은 원문에 따로 적혀 있지 않아 담당 기관 확인이 필요해요.`, quote: n.evidence, src: "공고문 · 신청 자격", unsure: true }
      : { a: `이 공고의 대상은 ‘${n.target}’이에요. 사업자 여부는 신청 조건이 아니에요.`, quote: n.evidence, src: "공고문 · 신청 자격" };
  if (has("지역", "거주", "살아", "사는", "주소", "타지", "다른 구")) {
    const local = n.target.match(/(동구|서구|남구|북구|광산구|광주)/);
    return local
      ? { a: `‘${n.target}’이 대상이라 ${local[1]}에 주소(또는 사업장)가 있어야 해요.`, quote: n.evidence, src: "공고문 · 신청 자격" }
      : { a: `원문에 거주 지역 제한은 따로 없어요. 대상은 ‘${n.target}’이에요.`, quote: n.evidence, src: "공고문 · 신청 자격", unsure: true };
  }
  if (has("나이", "몇 살", "연령", "세 이하", "청년")) {
    const age = n.target.match(/만\s?[\d~～]+세[^\s,)]*/) || n.evidence.match(/만\s?[\d~～]+세[^\s,)]*/);
    return age
      ? { a: `나이 조건은 ‘${age[0]}’이에요.`, quote: n.evidence, src: "공고문 · 신청 자격" }
      : { a: `원문에서 나이 조건을 찾지 못했어요. 대상은 ‘${n.target}’이에요.`, quote: n.evidence, src: "공고문 · 신청 자격", unsure: true };
  }
  if (has("얼마", "금액", "지원금", "받을", "혜택", "무엇", "뭘", "뭐를"))
    return { a: `${n.support}을(를) 지원해요.`, quote: /지원|금액|한도|급여|원/.test(n.evidence) ? n.evidence : `지원내용: ${n.support}`, src: "공고문 · 지원 내용" };
  if (has("외국인"))
    return n.tags.includes("이주") ? { a: "외국인 주민 대상 공고예요.", quote: n.evidence, src: "공고문 · 대상" } : null;
  return null;
}

// ---------------- 지원 이력 · 예고 예시 ----------------
const DEMO_HISTORY = [
  { key: "h1", title: "2026 청년 창업 아카데미 (상반기)", org: "광주광역시", date: "2026-03-18", result: "선정", amount: "교육비 전액 + 시제품비 300만 원" },
  { key: "h2", title: "소상공인 디지털 전환 바우처", org: "광주 북구", date: "2026-06-02", result: "탈락", amount: "" },
  { key: "h3", title: "청년 일경험 드림 (하반기)", org: "광주광역시", date: "2026-09-10", result: "선정", amount: "월 210만 원 × 3개월" },
];
const FORECAST = [
  { tags: ["청년", "이사"], month: "1월", title: "청년 월세 한시 지원", last: "작년 1월 8일 공고" },
  { tags: ["예비창업", "청년"], month: "2월", title: "예비창업패키지 (지역 트랙)", last: "작년 2월 14일 공고" },
  { tags: ["소상공인", "사업자"], month: "3월", title: "소상공인 경영개선 지원", last: "작년 3월 3일 공고" },
  { tags: ["구직", "졸업"], month: "1월", title: "청년 일경험 드림 (상반기)", last: "작년 1월 20일 공고" },
  { tags: ["교육"], month: "2월", title: "시민 디지털 배움터", last: "작년 2월 6일 공고" },
];

// ---------------- 일반 회원 (프로토타입용 가짜 인증) ----------------
// ⚠ 실제 서비스에서는 서버에서 bcrypt 같은 안전한 방식으로 처리해야 해요. 여기서는 브라우저에만 저장하는 흉내예요.
const AUTH = {
  hash(pw) {
    let h = 2166136261;
    for (const c of "gj-proto:" + pw) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return (h >>> 0).toString(16);
  },
  users() {
    const list = store.get("users", null);
    if (list) return list;
    const seed = [{ uid: "demo", nick: "체험회원", pw: this.hash("demo1234"), joined: fmtISO(addDays(-40)) }];
    store.set("users", seed);
    return seed;
  },
  exists(uid) { return this.users().some((u) => u.uid === uid); },
  join({ uid, pw, nick, marketing }) {
    const list = this.users();
    list.push({ uid, nick, pw: this.hash(pw), joined: fmtISO(TODAY), marketing: !!marketing });
    store.set("users", list);
  },
  login(uid, pw) {
    const u = this.users().find((x) => x.uid === uid);
    if (!u) return { err: "등록되지 않은 아이디예요." };
    if (u.pw !== this.hash(pw)) return { err: "비밀번호가 맞지 않아요." };
    return { user: u };
  },
  remove(uid) { store.set("users", this.users().filter((u) => u.uid !== uid)); },
};
const nextMonday = () => { const d = TODAY.getDay(); return addDays(((8 - d) % 7) || 7); };
