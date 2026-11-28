/* MonthlyChart (SVG 막대) + Distribution (유형·분류 가로 막대) */
(function () {
  "use strict";
  const SIT = window.SIT;
  const { util: U } = SIT;

  /** 위쪽 모서리만 둥근 막대 path (하단은 기준선에 고정) */
  function barPath(x, y, w, h, r) {
    if (h <= 0) return "";
    r = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }
  function niceMax(v) {
    if (v <= 4) return 4;
    const step = v <= 10 ? 2 : v <= 20 ? 5 : v <= 50 ? 10 : 20;
    return Math.ceil(v / step) * step;
  }

  SIT.MonthlyChart = {
    render(el, list, { onPick } = {}) {
      const months = SIT.agg.monthly(list, window.SIT_CONFIG.RANGE_START, U.todayYMD());
      const cur = U.todayYMD().slice(0, 7);
      const W = Math.max(260, el.clientWidth || 340);
      const H = W < 360 ? 200 : 220;
      const pad = { t: 22, r: 4, b: 28, l: 26 };
      const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
      const max = niceMax(Math.max(1, ...months.map((m) => m.count)));
      const ticks = [0, Math.round(max / 2), max];
      const band = iw / months.length;
      const bw = Math.min(44, band * 0.56);
      const y = (v) => pad.t + ih - (v / max) * ih;

      const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="월별 사고 발생 건수 막대 차트">
        <defs><linearGradient id="barCurrent" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#3b82f6"/></linearGradient></defs>
        ${ticks.map((t) => `<line class="gridline" x1="${pad.l}" x2="${W - pad.r}" y1="${y(t)}" y2="${y(t)}"/>
          <text class="axis-lbl" x="${pad.l - 8}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join("")}
        ${months.map((m, i) => {
          const cx = pad.l + band * i + band / 2;
          const bh = (m.count / max) * ih;
          return `<g data-i="${i}">
            <path class="bar ${m.key === cur ? "current" : ""}" d="${barPath(cx - bw / 2, y(m.count), bw, bh, 4)}"/>
            ${m.count ? `<text class="val-lbl" x="${cx}" y="${y(m.count) - 7}" text-anchor="middle">${m.count}</text>` : ""}
            <text class="axis-lbl" x="${cx}" y="${H - 8}" text-anchor="middle">${String(m.m).padStart(2, "0")}월</text>
            <rect class="bar-hit" x="${pad.l + band * i}" y="${pad.t}" width="${band}" height="${ih + pad.b}"/>
          </g>`;
        }).join("")}
      </svg>`;

      const total = months.reduce((s, m) => s + m.count, 0);
      const peak = months.reduce((a, b) => (b.count > a.count ? b : a), months[0]);
      el.innerHTML = `<div class="chart">${svg}<div class="tooltip" role="status"></div></div>
        <div class="chart-foot"><span>누적 <b>${total}건</b></span><span>최다 <b>${peak.y}.${String(peak.m).padStart(2, "0")} · ${peak.count}건</b></span></div>
        <button type="button" class="link-btn table-toggle" aria-expanded="false">표로 보기</button>
        <table class="data-table" hidden><thead><tr><th>월</th><th class="n">전체</th><th class="n">금융권</th><th class="n">개인정보</th></tr></thead>
        <tbody>${months.map((m) => `<tr><td>${m.y}.${String(m.m).padStart(2, "0")}</td><td class="n">${m.count}</td><td class="n">${m.finance}</td><td class="n">${m.pii}</td></tr>`).join("")}</tbody></table>`;

      const chart = el.querySelector(".chart");
      const tip = el.querySelector(".tooltip");
      const show = (g) => {
        const m = months[+g.dataset.i];
        chart.classList.add("hovering");
        chart.querySelectorAll(".bar").forEach((b, i) => b.classList.toggle("hot", i === +g.dataset.i));
        tip.innerHTML = `<div class="tt-h">${m.y}년 ${m.m}월</div>
          <div class="tt-r"><span>전체</span><b>${m.count}건</b></div>
          <div class="tt-r"><span>금융권</span><b>${m.finance}건</b></div>
          <div class="tt-r"><span>개인정보 유출</span><b>${m.pii}건</b></div>
          ${m.count ? '<div class="tt-r" style="margin-top:6px;color:var(--cyan)">클릭하면 이 달만 보기</div>' : ""}`;
        const scale = chart.clientWidth / W;
        const cx = (pad.l + band * +g.dataset.i + band / 2) * scale;
        tip.style.left = `${Math.min(Math.max(cx, 80), chart.clientWidth - 80)}px`;
        tip.style.top = `${y(m.count) * scale}px`;
        tip.classList.add("show");
      };
      const hide = () => { chart.classList.remove("hovering"); tip.classList.remove("show"); };
      chart.querySelectorAll("g[data-i]").forEach((g) => {
        g.addEventListener("mouseenter", () => show(g));
        g.addEventListener("mouseleave", hide);
        g.addEventListener("click", () => { const m = months[+g.dataset.i]; if (m.count && onPick) onPick(m.key); });
        g.addEventListener("touchstart", () => show(g), { passive: true });
      });
      const tg = el.querySelector(".table-toggle");
      tg.addEventListener("click", () => {
        const t = el.querySelector(".data-table");
        t.hidden = !t.hidden;
        tg.setAttribute("aria-expanded", String(!t.hidden));
        tg.textContent = t.hidden ? "표로 보기" : "표 닫기";
      });
    }
  };

  SIT.Distribution = {
    /** rows: [{key,label,color,count}] */
    render(el, rows, { onPick } = {}) {
      const max = Math.max(1, ...rows.map((r) => r.count));
      el.innerHTML = `<div class="dist">${rows.map((r) => `
        <button type="button" class="dist-row" data-k="${r.key}" style="--c:${r.color}" ${r.count ? "" : "disabled"}>
          <span class="nm"><span class="dot"></span>${r.label}</span>
          <span class="track"><span class="fill" style="width:${(r.count / max) * 100}%"></span></span>
          <span class="v">${r.count}</span>
        </button>`).join("")}</div>`;
      if (onPick) el.querySelectorAll(".dist-row").forEach((b) => b.addEventListener("click", () => onPick(b.dataset.k)));
    }
  };
})();
