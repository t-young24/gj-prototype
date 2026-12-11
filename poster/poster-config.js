/* ==========================================================
   포스터 카드 템플릿 설정 (JSON 형식)
   - 좌표는 모두 이미지 크기에 대한 '상대 좌표'입니다. x·w는 가로 비율, y·h는 세로 비율.
   - type
       slots : 템플릿에 제목칸·항목칸(라벨 알약)이 그려져 있음 → 칸에 맞춰 글자를 넣음
       panel : 넓은 여백형 → 제목·부제목 영역 + 정보 박스(box) + 하단 담당 기관(footer)
               box.draw = "card"(반투명 흰 카드를 그림) | "soft"(옅은 박스) | false(템플릿에 박스가 있음)
   - size: [최소, 최대] 글자 크기(px, 출력 가로 1080 기준). 글이 길면 최대→최소로 줄여 맞춤.
   - categoryMap: 공고 분야 → 사용할 템플릿 후보 (공고 ID로 돌아가며 선택)
   - 웹 서버에 올릴 때는 이 객체를 poster/templates.json 으로 옮겨 fetch로 불러와도 됩니다.
     (파일을 직접 여는 file:// 환경에서는 fetch가 막혀 JS로 둡니다.)
   ========================================================== */
const POSTER_CONFIG = {
  "output": { "width": 1080, "safeMargin": 48 },
  "fonts": "\"Pretendard\", \"Noto Sans KR\", \"Apple SD Gothic Neo\", \"Malgun Gothic\", sans-serif",

  "categoryMap": {
    "일자리":   { "type": "채용·일자리",   "templates": ["02", "09"] },
    "교육·문화": { "type": "교육·강좌",     "templates": ["08", "06"] },
    "생활·복지": { "type": "복지·지원사업", "templates": ["01", "03"] },
    "창업":     { "type": "청년·창업",     "templates": ["10", "03"] },
    "기업지원":  { "type": "행정·일반 공고", "templates": ["05", "07", "11", "04"] }
  },

  "templates": {
    "01": {
      "name": "초록 · 시민(아이들) 일러스트", "file": "poster_all_v2_01.png", "type": "slots",
      "label": { "x": 0.18, "y": 0.075, "w": 0.64, "h": 0.12, "align": "center", "color": "#c2410c", "size": [34, 44], "weight": 800, "lines": 2 },
      "title": { "x": 0.08, "y": 0.255, "w": 0.84, "h": 0.15, "align": "center", "color": "#1f2937", "size": [58, 84], "weight": 800, "lines": 2 },
      "rows": { "labelX": 0.035, "labelW": 0.22, "valueX": 0.285, "valueW": 0.63, "rowH": 0.052,
                "centers": [0.483, 0.551, 0.618, 0.685], "labelColor": "#ffffff", "labelSize": 30, "valueColor": "#1f2937", "valueSize": [26, 34] }
    },
    "03": {
      "name": "하늘 · 청년 시민 일러스트", "file": "poster_all_v2_03.png", "type": "slots",
      "ribbon": { "x": 0.30, "y": 0.083, "w": 0.40, "h": 0.040, "align": "center", "color": "#7c4a03", "size": [26, 32], "weight": 800, "lines": 1 },
      "title": { "x": 0.11, "y": 0.140, "w": 0.78, "h": 0.135, "align": "center", "color": "#1e3a8a", "size": [56, 80], "weight": 800, "lines": 2 },
      "rows": { "labelX": 0.075, "labelW": 0.16, "valueX": 0.26, "valueW": 0.66, "rowH": 0.055,
                "centers": [0.380, 0.443, 0.508, 0.573, 0.637], "labelColor": "#ffffff", "labelSize": 28, "valueColor": "#1f2937", "valueSize": [26, 32] }
    },
    "08": {
      "name": "하늘 · 책 읽는 가족 일러스트", "file": "poster_all_v2_08.png", "type": "slots",
      "label": { "x": 0.23, "y": 0.090, "w": 0.56, "h": 0.095, "align": "center", "color": "#1d4ed8", "size": [34, 44], "weight": 800, "lines": 2 },
      "ribbon": { "x": 0.35, "y": 0.216, "w": 0.30, "h": 0.034, "align": "center", "color": "#7c4a03", "size": [24, 30], "weight": 800, "lines": 1 },
      "title": { "x": 0.09, "y": 0.258, "w": 0.82, "h": 0.112, "align": "center", "color": "#1f2937", "size": [54, 76], "weight": 800, "lines": 2 },
      "rows": { "labelX": 0.105, "labelW": 0.155, "valueX": 0.285, "valueW": 0.62, "rowH": 0.050,
                "centers": [0.452, 0.519, 0.585, 0.650], "labelColor": "#1f2937", "labelSize": 28, "valueColor": "#1f2937", "valueSize": [26, 32] }
    },
    "05": {
      "name": "남색 프레임 · 깃발", "file": "poster_all_v2_05.png", "type": "panel", "accent": "#1d4ed8",
      "tag":      { "x": 0.35, "y": 0.068, "w": 0.30, "h": 0.050, "align": "center", "color": "#ffffff", "size": [28, 34], "weight": 800, "lines": 1 },
      "label":    { "x": 0.10, "y": 0.165, "w": 0.80, "h": 0.055, "align": "center", "color": "#ffffff", "size": [32, 40], "weight": 800, "lines": 1 },
      "title":    { "x": 0.09, "y": 0.280, "w": 0.82, "h": 0.170, "align": "left", "color": "#0b1f5c", "size": [60, 84], "weight": 800, "lines": 2 },
      "subtitle": { "x": 0.09, "y": 0.455, "w": 0.82, "h": 0.070, "align": "left", "color": "#475569", "size": [30, 36], "weight": 500, "lines": 2 },
      "box":      { "x": 0.07, "y": 0.540, "w": 0.78, "h": 0.300, "draw": "soft" },
      "footer":   { "x": 0.09, "y": 0.858, "w": 0.70, "h": 0.040, "align": "left", "color": "#334155", "size": [26, 30], "weight": 600, "lines": 1 }
    },
    "06": {
      "name": "베이지 · 빨강 포인트", "file": "poster_all_v2_06.png", "type": "panel", "accent": "#b91c1c",
      "label":    { "x": 0.20, "y": 0.150, "w": 0.60, "h": 0.045, "align": "center", "color": "#b91c1c", "size": [30, 38], "weight": 800, "lines": 1 },
      "title":    { "x": 0.10, "y": 0.215, "w": 0.80, "h": 0.200, "align": "center", "color": "#1f2937", "size": [64, 88], "weight": 900, "lines": 2 },
      "subtitle": { "x": 0.12, "y": 0.430, "w": 0.76, "h": 0.090, "align": "center", "color": "#6b4f3a", "size": [30, 38], "weight": 500, "lines": 2 },
      "box":      { "x": 0.07, "y": 0.612, "w": 0.86, "h": 0.208, "draw": false },
      "footer":   { "x": 0.25, "y": 0.862, "w": 0.50, "h": 0.035, "align": "center", "color": "#7f1d1d", "size": [26, 30], "weight": 700, "lines": 1 }
    },
    "11": {
      "name": "다크 네이비 · 확성기", "file": "poster_all_v2_11.png", "type": "panel", "accent": "#1d4ed8",
      "label":    { "x": 0.13, "y": 0.160, "w": 0.50, "h": 0.045, "align": "left", "color": "#93c5fd", "size": [28, 34], "weight": 800, "lines": 1 },
      "title":    { "x": 0.13, "y": 0.245, "w": 0.80, "h": 0.130, "align": "left", "color": "#ffffff", "size": [60, 84], "weight": 800, "lines": 2 },
      "tab":      { "x": 0.10, "y": 0.400, "w": 0.34, "h": 0.030, "align": "left", "color": "#ffffff", "size": [28, 32], "weight": 800, "lines": 1, "text": "모집 안내" },
      "box":      { "x": 0.07, "y": 0.455, "w": 0.86, "h": 0.320, "draw": false },
      "footer":   { "x": 0.35, "y": 0.838, "w": 0.58, "h": 0.034, "align": "right", "color": "#cbd5e1", "size": [26, 30], "weight": 600, "lines": 1 }
    },
    "02": {
      "name": "파랑 · 사원증·확성기", "file": "poster_all_v2_02.png", "type": "panel", "accent": "#2563eb",
      "label":    { "x": 0.10, "y": 0.070, "w": 0.80, "h": 0.042, "align": "center", "color": "#1d4ed8", "size": [30, 36], "weight": 800, "lines": 1 },
      "title":    { "x": 0.10, "y": 0.120, "w": 0.80, "h": 0.165, "align": "center", "color": "#0f172a", "size": [62, 86], "weight": 900, "lines": 2 },
      "subtitle": { "x": 0.12, "y": 0.290, "w": 0.76, "h": 0.065, "align": "center", "color": "#334155", "size": [28, 34], "weight": 500, "lines": 2 },
      "box":      { "x": 0.08, "y": 0.368, "w": 0.84, "h": 0.272, "draw": "card" },
      "footer":   { "x": 0.30, "y": 0.660, "w": 0.40, "h": 0.034, "align": "center", "color": "#1e3a8a", "size": [26, 30], "weight": 700, "lines": 1 }
    },
    "04": {
      "name": "파랑 · 빌딩 라인", "file": "poster_all_v2_04.png", "type": "panel", "accent": "#1d4ed8",
      "label":    { "x": 0.10, "y": 0.115, "w": 0.60, "h": 0.042, "align": "left", "color": "#1e40af", "size": [30, 36], "weight": 800, "lines": 1 },
      "title":    { "x": 0.10, "y": 0.160, "w": 0.80, "h": 0.160, "align": "left", "color": "#0f172a", "size": [62, 86], "weight": 900, "lines": 2 },
      "subtitle": { "x": 0.10, "y": 0.328, "w": 0.75, "h": 0.065, "align": "left", "color": "#334155", "size": [28, 34], "weight": 500, "lines": 2 },
      "box":      { "x": 0.08, "y": 0.410, "w": 0.84, "h": 0.330, "draw": "card" },
      "footer":   { "x": 0.10, "y": 0.762, "w": 0.60, "h": 0.034, "align": "left", "color": "#1e3a8a", "size": [26, 30], "weight": 700, "lines": 1 }
    },
    "07": {
      "name": "화이트 · 남색 사선 프레임", "file": "poster_all_v2_07.png", "type": "panel", "accent": "#1e3a8a",
      "label":    { "x": 0.20, "y": 0.085, "w": 0.60, "h": 0.042, "align": "center", "color": "#1e3a8a", "size": [30, 36], "weight": 800, "lines": 1 },
      "title":    { "x": 0.15, "y": 0.135, "w": 0.70, "h": 0.160, "align": "center", "color": "#0f172a", "size": [60, 84], "weight": 900, "lines": 2 },
      "subtitle": { "x": 0.14, "y": 0.302, "w": 0.72, "h": 0.065, "align": "center", "color": "#475569", "size": [28, 34], "weight": 500, "lines": 2 },
      "box":      { "x": 0.08, "y": 0.385, "w": 0.84, "h": 0.340, "draw": "card" },
      "footer":   { "x": 0.08, "y": 0.762, "w": 0.50, "h": 0.034, "align": "left", "color": "#1e3a8a", "size": [26, 30], "weight": 700, "lines": 1 }
    },
    "09": {
      "name": "피치 · 사무용품 일러스트", "file": "poster_all_v2_09.png", "type": "panel", "accent": "#c2410c",
      "label":    { "x": 0.25, "y": 0.065, "w": 0.46, "h": 0.040, "align": "center", "color": "#c2410c", "size": [28, 34], "weight": 800, "lines": 1 },
      "title":    { "x": 0.22, "y": 0.110, "w": 0.50, "h": 0.150, "align": "center", "color": "#1f2937", "size": [54, 80], "weight": 900, "lines": 2 },
      "subtitle": { "x": 0.22, "y": 0.268, "w": 0.56, "h": 0.060, "align": "center", "color": "#6b4f3a", "size": [26, 32], "weight": 500, "lines": 2 },
      "box":      { "x": 0.10, "y": 0.345, "w": 0.80, "h": 0.300, "draw": "card" },
      "footer":   { "x": 0.30, "y": 0.675, "w": 0.40, "h": 0.034, "align": "center", "color": "#9a3412", "size": [26, 30], "weight": 700, "lines": 1 }
    },
    "10": {
      "name": "라벤더 · 깃발·물결", "file": "poster_all_v2_10.png", "type": "panel", "accent": "#4f46e5",
      "label":    { "x": 0.10, "y": 0.190, "w": 0.60, "h": 0.040, "align": "left", "color": "#4338ca", "size": [30, 36], "weight": 800, "lines": 1 },
      "title":    { "x": 0.10, "y": 0.235, "w": 0.75, "h": 0.130, "align": "left", "color": "#1e1b4b", "size": [62, 86], "weight": 900, "lines": 2 },
      "subtitle": { "x": 0.10, "y": 0.372, "w": 0.72, "h": 0.060, "align": "left", "color": "#3730a3", "size": [28, 34], "weight": 500, "lines": 2 },
      "box":      { "x": 0.08, "y": 0.450, "w": 0.76, "h": 0.280, "draw": "card" },
      "footer":   { "x": 0.15, "y": 0.748, "w": 0.40, "h": 0.032, "align": "left", "color": "#3730a3", "size": [26, 30], "weight": 700, "lines": 1 }
    }
  }
};
