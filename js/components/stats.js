/* StatCards — 상단 4개 통계 카드 (등록 데이터로 자동 계산) */
(function () {
  "use strict";
  const { icon, util: U } = window.SIT;

  function card({ label, value, unit, foot, ico, accent, cls }) {
    return `<article class="stat" style="--accent:${accent}">
      <div class="stat-top"><span class="stat-label">${label}</span><span class="stat-ico">${icon(ico)}</span></div>
      <div class="stat-value ${cls || ""}">${value}${unit ? `<small>${unit}</small>` : ""}</div>
      <div class="stat-foot">${foot}</div>
    </article>`;
  }

  window.SIT.StatCards = {
    render(el, list) {
      const s = window.SIT.agg.stats(list);
      const pct = (n) => (s.total ? Math.round((n / s.total) * 100) : 0);
      el.innerHTML = [
        card({ label: "전체 사고", value: s.total, unit: "건", ico: "activity", accent: "var(--cyan)",
          foot: `유출 규모 미공개 <b>${s.undisclosed}건</b>${s.auto ? ` · 자동 수집(미검증) <b>${s.auto}건</b> 포함` : ""}` }),
        card({ label: "개인정보 유출 사고", value: s.pii, unit: "건", ico: "userX", accent: "var(--t-privacy)",
          foot: `전체의 <b>${pct(s.pii)}%</b>${s.piiPossible ? ` · 유출 가능성 ${s.piiPossible}건 별도` : ""}` }),
        card({ label: "금융권 사고", value: s.finance, unit: "건", ico: "landmark", accent: "var(--blue)",
          foot: `은행·저축은행 등 <b>${pct(s.finance)}%</b>` }),
        card({ label: "최근 사고 발생일", value: s.latest ? U.fmtDate(s.latest) : "—", ico: "clock", accent: "var(--t-ransomware)", cls: "date",
          foot: s.latestOrg ? `<b>${U.esc(s.latestOrg)}</b>` : "등록된 사고 없음" })
      ].join("");
    }
  };
})();
