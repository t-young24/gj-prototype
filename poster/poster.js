/* ==========================================================
   공고 포스터 카드 자동 렌더러 (고객 사이트 · 관리자 공용)
   규칙 요약 (poster-rules)
   - 템플릿 이미지를 배경으로 쓰고, 그 위에 Canvas로 '실제 한글 텍스트'를 그림 (AI로 글자 이미지 생성 X)
   - 공고 분야 → 템플릿 자동 선택 (poster-config.js 의 categoryMap)
   - 좌표는 상대 좌표(poster-config.js), 이미지 비율은 그대로 유지 (가로 1080px)
   - 원문 데이터에 없는 항목은 만들지 않고 생략
   - 길이에 따라 자동 줄바꿈 · 글자 크기 조절, 항목 개수에 따라 정보 박스 안 배치를 조절
   - 그린 뒤 자동 검수: 글자가 영역을 넘쳐 잘린 경우 warnings에 기록
   필요 파일: common.js(공고 유틸) → poster/poster-config.js → poster/poster.js
   템플릿 이미지(poster/poster-images.js)는 처음 그릴 때 불러옵니다.
   ========================================================== */
const POSTER = (() => {
  const CFG = POSTER_CONFIG;
  const BASE = "poster/";
  const F = CFG.fonts;
  const imgCache = {};

  // ---------- 템플릿 이미지 불러오기 ----------
  function loadImageBundle() {
    if (window.POSTER_IMAGES) return Promise.resolve();
    if (!loadImageBundle.p) {
      loadImageBundle.p = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = BASE + "poster-images.js";
        s.onload = resolve;
        s.onerror = () => { loadImageBundle.p = null; reject(new Error("포스터 템플릿 이미지를 불러오지 못했어요")); };
        document.head.appendChild(s);
      });
    }
    return loadImageBundle.p;
  }
  async function getImage(key) {
    if (imgCache[key]) return imgCache[key];
    await loadImageBundle();
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error(`템플릿 ${key} 이미지를 열 수 없어요`));
      im.src = window.POSTER_IMAGES[key];
    });
    imgCache[key] = img;
    return img;
  }

  // ---------- 템플릿 선택 ----------
  function pick(n) {
    if (n.poster && CFG.templates[n.poster]) return n.poster; // 관리자가 직접 지정한 템플릿
    const m = CFG.categoryMap[n.cat];
    const list = m ? m.templates : ["07"];
    return list[n.id % list.length];
  }

  // ---------- 공고 → 카드에 넣을 정보 (원문 데이터만 사용) ----------
  const WEEK = "일월화수목금토";
  function infoItems(n) {
    const e = n.endDate;
    const closed = dday(n).d < 0;
    const docs = n.docs || [];
    return {
      target: n.target ? { k: "모집 대상", v: n.target } : null,
      support: n.support ? { k: "지원 내용", v: n.support, strong: true } : null, // 금액 강조
      deadline: { k: "신청 마감", v: closed ? `${fmtDot(e)} 접수 마감` : `${e.getMonth() + 1}월 ${e.getDate()}일(${WEEK[e.getDay()]})까지`, strong: true }, // 날짜 강조
      org: n.org ? { k: "담당 기관", v: n.org } : null,
      docs: docs.length ? { k: "제출 서류", v: docs.length <= 3 ? docs.join(", ") : `${docs.slice(0, 2).join(", ")} 외 ${docs.length - 2}종` } : null,
    };
  }
  const subtitleOf = (n) => (n.summary && n.summary[0] && n.summary[0].length <= 40 ? n.summary[0] : "");

  // ---------- 글자 맞추기 ----------
  function font(size, weight) { return `${weight} ${size}px ${F}`; }
  // 단어 단위로 줄바꿈하고, 한 단어가 너무 길면 글자 단위로 자름
  function wrap(ctx, text, maxW) {
    const lines = [];
    let line = "";
    const pushWord = (w) => {
      for (const ch of w) {
        if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; } else line += ch;
      }
    };
    String(text).split(/(\s+)/).forEach((tok) => {
      if (!tok) return;
      if (/^\s+$/.test(tok)) { if (line) line += " "; return; }
      if (ctx.measureText(line + tok).width <= maxW) line += tok;
      else if (ctx.measureText(tok).width <= maxW) { if (line.trim()) lines.push(line.trimEnd()); line = tok; }
      else pushWord(tok);
    });
    if (line.trim()) lines.push(line.trimEnd());
    return lines;
  }
  function ellipsize(ctx, line, maxW) {
    let s = line;
    while (s && ctx.measureText(s + "…").width > maxW) s = s.slice(0, -1);
    return s + "…";
  }
  // 영역(px) 안에 들어가는 가장 큰 글자 크기를 찾음. 최소 크기로도 안 되면 말줄임 + 검수 경고
  function fit(ctx, text, { w, h, size, weight, lines: maxLines }, lh, report, field) {
    const [min, max] = size;
    for (let s = max; s >= min; s -= 2) {
      ctx.font = font(s, weight);
      const ls = wrap(ctx, text, w);
      if (ls.length <= maxLines && ls.length * s * lh <= h + 1) return { size: s, lines: ls };
    }
    ctx.font = font(min, weight);
    let ls = wrap(ctx, text, w);
    const allowed = Math.max(1, Math.min(maxLines, Math.floor((h + 1) / (min * lh))));
    if (ls.length > allowed) {
      ls = ls.slice(0, allowed);
      ls[allowed - 1] = ellipsize(ctx, ls[allowed - 1], w);
      report.push(`${field}: 글이 길어 영역을 넘쳐 일부를 줄였어요`);
    }
    return { size: min, lines: ls };
  }
  function drawLines(ctx, f, { x, y, w, h }, { align = "left", color, weight, lh, valign = "middle" }) {
    ctx.font = font(f.size, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    const lineH = f.size * lh;
    const total = f.lines.length * lineH;
    let top = valign === "top" ? y : y + (h - total) / 2;
    const ax = align === "center" ? x + w / 2 : align === "right" ? x + w : x;
    f.lines.forEach((ln, i) => ctx.fillText(ln, ax, top + lineH * i + lineH / 2));
  }
  function rect(spec, W, H) { return { x: spec.x * W, y: spec.y * H, w: spec.w * W, h: spec.h * H }; }
  function textArea(ctx, text, spec, W, H, report, field, lh = 1.25) {
    if (!spec || !text) return;
    const r = rect(spec, W, H);
    const f = fit(ctx, text, { ...r, size: spec.size, weight: spec.weight, lines: spec.lines || 1 }, lh, report, field);
    drawLines(ctx, f, r, { align: spec.align, color: spec.color, weight: spec.weight, lh });
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---------- 정보 박스 (panel형) : 항목 개수·길이에 따라 행 높이를 유동 배치 ----------
  function drawInfoBox(ctx, items, tpl, W, H, report) {
    const b = rect(tpl.box, W, H);
    if (tpl.box.draw === "card") {
      ctx.save();
      ctx.shadowColor = "rgba(30, 40, 90, .14)";
      ctx.shadowBlur = 36;
      ctx.shadowOffsetY = 10;
      ctx.fillStyle = "rgba(255, 255, 255, .92)";
      roundRectPath(ctx, b.x, b.y, b.w, b.h, 28);
      ctx.fill();
      ctx.restore();
    } else if (tpl.box.draw === "soft") {
      ctx.fillStyle = "#eef2fb";
      roundRectPath(ctx, b.x, b.y, b.w, b.h, 24);
      ctx.fill();
    }
    const pad = 36;
    const inner = { x: b.x + pad, y: b.y + pad * 0.8, w: b.w - pad * 2, h: b.h - pad * 1.6 };
    const labelSize = 30;
    ctx.font = font(labelSize, 800);
    const labelW = Math.max(...items.map((it) => ctx.measureText(it.k).width)) + 28;
    const valueW = inner.w - labelW;
    const lh = 1.3;
    let layout;
    for (let s = 34; s >= 26; s -= 2) {
      const rows = items.map((it) => {
        ctx.font = font(s, it.strong ? 800 : 600);
        const ls = wrap(ctx, it.v, valueW).slice(0, 99);
        return { it, lines: ls, size: s };
      });
      const gap = s * 0.9;
      const heights = rows.map((r) => Math.max(Math.min(r.lines.length, 2), 1) * s * lh);
      const total = heights.reduce((a, c) => a + c, 0) + gap * (rows.length - 1);
      layout = { rows, heights, gap, total, s };
      if (total <= inner.h && rows.every((r) => r.lines.length <= 2)) break;
    }
    // 최소 크기에서도 넘치면 2줄로 자르고 경고
    layout.rows.forEach((r) => {
      if (r.lines.length > 2) {
        ctx.font = font(r.size, r.it.strong ? 800 : 600);
        r.lines = r.lines.slice(0, 2);
        r.lines[1] = ellipsize(ctx, r.lines[1], valueW);
        report.push(`${r.it.k}: 내용이 길어 2줄로 줄였어요`);
      }
    });
    if (layout.total > inner.h + 2) report.push("정보 박스: 항목이 많아 박스를 넘칠 수 있어요");
    let y = inner.y + Math.max(0, (inner.h - layout.total) / 2);
    layout.rows.forEach((r, i) => {
      const rowH = layout.heights[i];
      // 항목명
      ctx.font = font(labelSize, 800);
      ctx.fillStyle = tpl.accent || "#1d4ed8";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(r.it.k, inner.x, y + (r.size * lh) / 2);
      // 내용
      drawLines(ctx, { size: r.size, lines: r.lines }, { x: inner.x + labelW, y, w: valueW, h: rowH }, { color: "#111827", weight: r.it.strong ? 800 : 600, lh, valign: "top" });
      // 구분선
      if (i < layout.rows.length - 1) {
        const ly = y + rowH + layout.gap / 2;
        ctx.save();
        ctx.strokeStyle = "rgba(100, 116, 139, .28)";
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(inner.x, ly);
        ctx.lineTo(inner.x + inner.w, ly);
        ctx.stroke();
        ctx.restore();
      }
      y += rowH + layout.gap;
    });
  }

  // ---------- 항목 칸 (slots형) : 템플릿의 라벨 알약 + 내용 칸에 맞춰 넣음 ----------
  function drawSlotRows(ctx, items, tpl, W, H, report) {
    const R = tpl.rows;
    items.slice(0, R.centers.length).forEach((it, i) => {
      const cy = R.centers[i] * H;
      const rowH = R.rowH * H;
      // 항목명 (알약 가운데)
      ctx.font = font(R.labelSize, 800);
      ctx.fillStyle = R.labelColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(it.k, (R.labelX + R.labelW / 2) * W, cy + 1);
      // 내용
      const box = { x: R.valueX * W, y: cy - rowH / 2, w: R.valueW * W, h: rowH };
      const f = fit(ctx, it.v, { ...box, size: R.valueSize, weight: it.strong ? 800 : 600, lines: 2 }, 1.2, report, it.k);
      drawLines(ctx, f, box, { color: R.valueColor, weight: it.strong ? 800 : 600, lh: 1.2 });
    });
  }

  // ---------- 그리기 ----------
  async function render(n) {
    const key = pick(n);
    const tpl = CFG.templates[key];
    const [img] = await Promise.all([getImage(key), document.fonts ? document.fonts.ready : null]);
    const W = CFG.output.width;
    const H = Math.round((img.naturalHeight * W) / img.naturalWidth); // 비율 유지
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, W, H);
    const report = [];
    const it = infoItems(n);
    const orgCat = `${n.org} · ${n.cat}`;

    if (tpl.type === "slots") {
      if (tpl.label) textArea(ctx, tpl.ribbon ? n.org : orgCat, tpl.label, W, H, report, "상단 기관명");
      if (tpl.ribbon) textArea(ctx, tpl.label ? n.cat : orgCat, tpl.ribbon, W, H, report, "분류");
      textArea(ctx, n.title, tpl.title, W, H, report, "제목", 1.2);
      const order = ["target", "support", "deadline", "org", "docs"].map((k) => it[k]).filter(Boolean);
      drawSlotRows(ctx, order, tpl, W, H, report);
    } else {
      if (tpl.tag) textArea(ctx, n.cat, tpl.tag, W, H, report, "분류");
      textArea(ctx, tpl.tag ? n.org : orgCat, tpl.label, W, H, report, "상단 기관명");
      textArea(ctx, n.title, tpl.title, W, H, report, "제목", 1.2);
      if (tpl.subtitle) textArea(ctx, subtitleOf(n), tpl.subtitle, W, H, report, "부제목", 1.3);
      if (tpl.tab) textArea(ctx, tpl.tab.text, tpl.tab, W, H, report, "탭");
      const order = ["target", "support", "deadline", "docs"].map((k) => it[k]).filter(Boolean);
      drawInfoBox(ctx, order, tpl, W, H, report);
      if (n.org) textArea(ctx, `담당 기관 · ${n.org}`, tpl.footer, W, H, report, "담당 기관");
    }
    return { canvas: c, key, name: tpl.name, type: (CFG.categoryMap[n.cat] || {}).type || "행정·일반 공고", warnings: report };
  }

  async function toDataURL(n) {
    const r = await render(n);
    return { ...r, url: r.canvas.toDataURL("image/png") };
  }

  return { render, toDataURL, pick, templates: CFG.templates, categoryMap: CFG.categoryMap };
})();
