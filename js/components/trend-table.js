/* YearTrend — 작년 vs 올해 월별 보안사고 추이 표 (data/monthly_trend.js, 언론 보도 기준) */
(function () {
  "use strict";
  const SIT = window.SIT;
  const { util: U } = SIT;

  /** 1시간마다 갱신되는 파일이라 캐시를 피해 매번 새로 읽는다 */
  function loadTrend() {
    return new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = `data/monthly_trend.js?v=${Date.now()}`;
      s.onload = s.onerror = () => resolve(window.SIT_TREND || null);
      document.head.appendChild(s);
      setTimeout(() => resolve(window.SIT_TREND || null), 8000);
    });
  }

  function tip(m) {
    if (!m || !m.orgs) return "";
    const list = m.orgs.filter((o) => !o.dup).map((o) => o.org);
    if (!list.length) return "보도된 사고 없음";
    return `${list.slice(0, 12).join(", ")}${list.length > 12 ? ` 외 ${list.length - 12}곳` : ""}`;
  }

  function cell(m, max, cls, state) {
    if (state === "future") return `<td class="yt-na">—</td>`;
    const n = m ? m.count : null;
    if (n == null) return `<td class="yt-na" title="데이터 없음">·</td>`;
    const w = max ? Math.max(4, Math.round((n / max) * 100)) : 0;
    return `<td class="${cls}${state === "now" ? " yt-now" : ""}" title="${U.esc(tip(m))}">
      <span class="yt-n">${n}</span><span class="yt-bar"><i style="width:${w}%"></i></span></td>`;
  }

  SIT.YearTrend = {
    async render(el) {
      const T = await loadTrend();
      if (!T || !T.months) { el.hidden = true; return; }
      const today = U.todayYMD();
      const ty = Number(today.slice(0, 4)), py = ty - 1, tm = Number(today.slice(5, 7));
      const get = (y, m) => T.months[`${y}-${String(m).padStart(2, "0")}`];
      const months = Array.from({ length: 12 }, (_, i) => i + 1);
      const max = Math.max(1, ...months.flatMap((m) => [get(py, m), get(ty, m)]).filter(Boolean).map((x) => x.count || 0));
      const sum = (y, upto) => months.filter((m) => m <= upto).reduce((s, m) => s + ((get(y, m) || {}).count || 0), 0);
      // 비교는 '다 끝난 달'까지만 (이번 달은 집계 중이라 작년 같은 달과 비교하면 불공평)
      const done = Math.max(1, tm - 1);
      const prevYTD = sum(py, done), thisYTD = sum(ty, done), prevAll = sum(py, 12), thisAll = sum(ty, tm);
      const diff = (a, b) => (b == null || a == null ? "—" : a - b === 0 ? "±0" : `${a - b > 0 ? "▲" : "▼"} ${Math.abs(a - b)}`);
      const pct = prevYTD ? Math.round(((thisYTD - prevYTD) / prevYTD) * 100) : null;
      const k = T.kisa || {};
      const kisaLine = [
        k[py] && k[py].total ? `${py}년 ${U.num(k[py].total)}건${k[py].h1 ? `(상반기 ${U.num(k[py].h1)} · 하반기 ${U.num(k[py].h2)})` : ""}` : "",
        k[ty] && k[ty].h1 ? `${ty}년 상반기 ${U.num(k[ty].h1)}건` : ""
      ].filter(Boolean).join(", ");

      el.innerHTML = `
        <div class="panel-hd">
          <h2 class="panel-title" id="t-yoy">작년 vs 올해 월별 보안사고 <span class="tag">YoY</span></h2>
          <div class="yt-legend" aria-hidden="true">
            <span><i class="sw prev"></i>${py}년</span><span><i class="sw cur"></i>${ty}년</span>
          </div>
        </div>
        <div class="panel-bd">
          <div class="yt-summary">
            <div><span>${ty}년 1~${done}월</span><b>${thisYTD}</b><small>건</small></div>
            <div><span>${py}년 1~${done}월</span><b>${prevYTD}</b><small>건</small></div>
            <div><span>같은 기간 증감</span><b class="${pct > 0 ? "up" : pct < 0 ? "down" : ""}">${pct == null ? "—" : `${pct > 0 ? "+" : ""}${pct}%`}</b></div>
            <div><span>${py}년 전체</span><b>${prevAll}</b><small>건</small></div>
          </div>
          <div class="yt-scroll" role="region" aria-labelledby="t-yoy" tabindex="0">
            <table class="yt">
              <caption class="sr-only">${py}년과 ${ty}년의 월별 보안사고 건수 (언론 보도 기준)</caption>
              <thead><tr><th scope="col">연도</th>${months.map((m) => `<th scope="col"${m === tm ? ' class="yt-now"' : ""}>${m}월</th>`).join("")}<th scope="col">합계</th></tr></thead>
              <tbody>
                <tr class="prev"><th scope="row">${py}</th>${months.map((m) => cell(get(py, m), max, "prev")).join("")}<td class="yt-sum">${prevAll}</td></tr>
                <tr class="cur"><th scope="row">${ty}</th>${months.map((m) => cell(get(ty, m), max, "cur", m > tm ? "future" : m === tm ? "now" : "")).join("")}<td class="yt-sum">${thisAll}</td></tr>
                <tr class="diff"><th scope="row">증감</th>${months.map((m) => {
                  if (m > tm) return '<td class="yt-na">—</td>';
                  const a = (get(ty, m) || {}).count, b = (get(py, m) || {}).count;
                  const d = a != null && b != null ? a - b : null;
                  return `<td class="${d > 0 ? "up" : d < 0 ? "down" : ""}">${diff(a, b)}</td>`;
                }).join("")}<td title="1~${done}월 기준" class="${thisYTD - prevYTD > 0 ? "up" : thisYTD < prevYTD ? "down" : ""}">${diff(thisYTD, prevYTD)}</td></tr>
              </tbody>
            </table>
          </div>
          <p class="yt-note">언론 보도 기준 집계: 구글 뉴스에서 보안사고가 보도된 기관 수를 달마다 셉니다(같은 기관이 60일 안에 다시 보도되면 1건). 두 해를 같은 방법으로 세어 비교할 수 있지만, 검색 결과 한도 때문에 실제 사고 수보다 적을 수 있습니다. ${tm}월은 집계 중이며, 숫자에 마우스를 올리면 해당 기관이 보입니다.
          ${kisaLine ? `<br>참고 · KISA 공식 침해사고 신고: ${kisaLine}` : ""} · 갱신 ${U.esc((T.generated_at || "").slice(0, 16).replace("T", " "))} KST</p>
        </div>`;
    }
  };
})();
