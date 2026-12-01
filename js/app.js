/* app.js — 대시보드 조립: 데이터 로드 → 통계/목록/차트 렌더 → 필터 연동 */
(function () {
  "use strict";
  const SIT = window.SIT;
  const { util: U } = SIT;
  const $ = (s) => document.querySelector(s);

  let ALL = [];

  function fmtUpdated(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return "—";
    const k = new Date(d.getTime() + 9 * 3600 * 1000).toISOString();
    return `${k.slice(0, 10).replace(/-/g, ".")} ${k.slice(11, 16)} KST`;
  }

  function renderList() {
    const rows = SIT.Filters.apply(ALL);
    SIT.IncidentFeed.render($("#feed"), rows);
    SIT.Filters.updateCount($("#filters"), rows.length, ALL.length);
  }

  function renderSide() {
    SIT.MonthlyChart.render($("#chart"), ALL, {
      onPick: (key) => { SIT.Filters.setMonth(key, $("#filters"), renderList); scrollToFeed(); }
    });
    const tc = SIT.agg.countBy(ALL, "incident_type");
    SIT.Distribution.render($("#dist-type"),
      Object.keys(SIT.TYPES).filter((k) => tc[k]).map((k) => ({ key: k, label: SIT.TYPES[k].short, color: SIT.TYPES[k].color, count: tc[k] })),
      { onPick: (k) => { SIT.Filters.setType(k, $("#filters"), renderList); scrollToFeed(); } });
    const sc = SIT.agg.countBy(ALL, "org_sector");
    SIT.Distribution.render($("#dist-sector"),
      Object.keys(SIT.SECTORS).map((k) => ({ key: k, label: SIT.SECTORS[k].label, color: "var(--cyan)", count: sc[k] || 0 })),
      { onPick: (k) => { document.querySelector(`[data-sector="${k}"]`).click(); scrollToFeed(); } });
  }

  function scrollToFeed() {
    if (window.innerWidth <= 1180) $("#incidents").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function setMeta(res) {
    const updated = fmtUpdated(res.updatedAt);
    const basis = U.fmtDate(U.todayYMD());
    document.querySelectorAll("[data-basis]").forEach((n) => (n.textContent = basis));
    document.querySelectorAll("[data-updated]").forEach((n) => (n.textContent = updated));
    document.querySelectorAll("[data-auto-at]").forEach((n) => (n.textContent = res.autoAt ? fmtUpdated(res.autoAt) : "—"));
    const live = $("#live");
    const remote = res.source === "supabase";
    live.classList.toggle("offline", !remote);
    live.querySelector("span:last-child").textContent = remote ? "LIVE DB" : "STATIC DATA";
    live.title = remote ? `Supabase 실시간 데이터 · 뉴스 자동 수집 ${res.autoAt ? fmtUpdated(res.autoAt) : "없음"}` : res.error ? `DB 연결 실패 — 시드 데이터 표시 중 (${res.error})` : "시드 데이터(data/incidents.js) 표시 중";
  }

  function wireNav() {
    const btn = $("#menu-btn"), drawer = $("#drawer");
    const toggle = (open) => {
      drawer.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", String(open));
      btn.innerHTML = SIT.icon(open ? "x" : "menu");
    };
    btn.addEventListener("click", () => toggle(!drawer.classList.contains("open")));
    drawer.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => toggle(false)));
    window.addEventListener("resize", () => { if (window.innerWidth > 960) toggle(false); });
  }

  async function init() {
    wireNav();
    SIT.IncidentFeed.skeleton($("#feed"));
    SIT.YearTrend.render($("#yoy"));
    const res = await SIT.data.load();
    ALL = res.incidents.filter((r) => r.occurred_date >= window.SIT_CONFIG.RANGE_START);
    setMeta(res);
    SIT.StatCards.render($("#stats"), ALL);
    SIT.Filters.mount($("#filters"), ALL, renderList);
    renderList();
    renderSide();

    $("#feed").addEventListener("click", (e) => {
      const card = e.target.closest(".card");
      if (!card) return;
      const r = ALL.find((x) => x.id === card.dataset.id);
      if (r) SIT.IncidentModal.open(r);
    });

    const deep = new URLSearchParams(location.search).get("id");
    if (deep) { const r = ALL.find((x) => x.id === deep); if (r) SIT.IncidentModal.open(r); }

    let w = window.innerWidth;
    window.addEventListener("resize", U.debounce(() => { if (window.innerWidth !== w) { w = window.innerWidth; renderSide(); } }, 150));
  }

  document.addEventListener("DOMContentLoaded", init);
})();
