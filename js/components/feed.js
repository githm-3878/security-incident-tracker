/* IncidentFeed — 월별로 묶은 사고 카드 목록 */
(function () {
  "use strict";
  const SIT = window.SIT;
  const { icon, util: U, model: M } = SIT;

  function leakBlock(r) {
    if (r.leak_count == null) {
      return `<div class="leak"><div class="leak-lbl">유출 규모</div><div class="leak-num undisclosed">미공개</div></div>`;
    }
    const s = U.leakShort(r.leak_count);
    return `<div class="leak">
      <div class="leak-lbl">유출 규모${r.leak_estimate ? " · 추정" : ""}</div>
      <div class="leak-num">${r.leak_estimate ? '<small style="margin:0 2px 0 0">약</small>' : ""}${s.v}<small>${s.u}${r.leak_unit}</small></div>
    </div>`;
  }

  SIT.cardHTML = function (r, idx, isNew) {
    const T = SIT.TYPES[r.incident_type];
    const V = SIT.VERIFICATION[r.verification];
    return `<button type="button" class="card ${isNew ? "is-new" : ""}" data-id="${U.esc(r.id)}" style="--c:${T.color};animation-delay:${Math.min(idx, 12) * 35}ms"
        aria-label="${U.esc(r.org_name)} ${T.label} 상세 보기">
      <span class="type-ico">${icon(T.icon)}</span>
      <span class="card-main">
        <span class="card-top">
          <span class="org">${U.esc(r.org_name)}</span>
          <span class="sector">${SIT.SECTORS[r.org_sector].label}</span>
          <span class="badge ${r.verification}">${icon(V.icon)}${V.label}</span>
        </span>
        ${r.auto
          ? `<p class="cause">${U.esc(r.summary || "")}</p>`
          : `<p class="cause">${r.cause_status === "investigating" ? '<span class="badge investigating" style="margin-right:6px">원인 조사 중</span>' : ""}${U.esc(M.causeText(r))}</p>`}
        <span class="card-meta">
          <span class="m type-label">${T.label}</span>
          <span class="m">${icon("calendar")}${SIT.DATE_BASIS[r.date_basis]} <span class="mono">${U.fmtDate(r.occurred_date)}</span></span>
          ${r.auto
            ? `<span class="m">${icon("news")}보도 <span class="mono">${r.sources.length}</span>건 · 최근 <span class="mono">${U.fmtDateShort((r.last_seen || "").slice(0, 10))}</span></span>`
            : r.disclosed_date ? `<span class="m">${icon("news")}공개 <span class="mono">${U.fmtDateShort(r.disclosed_date)}</span></span>` : ""}
          ${!r.auto && r.news.length ? `<span class="m news-up">${icon("radar")}최신 보도 <span class="mono">${r.news.length}</span>건 · <span class="mono">${U.fmtDateShort(r.news[0].published_date)}</span></span>` : ""}
        </span>
      </span>
      ${leakBlock(r)}
    </button>`;
  };

  SIT.IncidentFeed = {
    render(el, list) {
      if (!list.length) {
        el.innerHTML = `<div class="empty">${icon("search")}<strong>조건에 맞는 사고가 없습니다</strong>검색어나 필터를 조정해 보세요.</div>`;
        return;
      }
      const today = U.todayYMD();
      const newDays = window.SIT_CONFIG.NEW_DAYS || 5;
      const groups = [];
      list.forEach((r) => {
        const k = U.monthKey(r.occurred_date);
        if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, rows: [] });
        groups[groups.length - 1].rows.push(r);
      });
      let i = 0;
      el.innerHTML = groups.map((g) => {
        const [y, m] = g.k.split("-");
        return `<div class="month-label">${y}. ${m} · ${g.rows.length}건</div>
          <div class="cards">${g.rows.map((r) => {
            const fr = M.firstReported(r);
            const isNew = !!fr && U.daysBetween(fr, today) <= newDays && U.daysBetween(r.occurred_date, today) <= 30;
            return SIT.cardHTML(r, i++, isNew);
          }).join("")}</div>`;
      }).join("");
    },
    skeleton(el) {
      el.innerHTML = `<div class="cards" style="padding-top:16px">${'<div class="skel"></div>'.repeat(5)}</div>`;
    }
  };
})();
