/* Filters — 검색·기간·유형·분류·정렬. 상태는 URL 해시에 보존(공유 가능) */
(function () {
  "use strict";
  const SIT = window.SIT;
  const { icon, util: U } = SIT;

  const DEFAULT = { q: "", from: "", to: "", types: [], sector: "all", sort: "desc", auto: true };

  function readHash() {
    const p = new URLSearchParams(location.hash.replace(/^#\??/, ""));
    return {
      q: p.get("q") || "",
      from: p.get("from") || "",
      to: p.get("to") || "",
      types: (p.get("type") || "").split(",").filter((t) => SIT.TYPES[t]),
      sector: SIT.SECTORS[p.get("sector")] ? p.get("sector") : "all",
      sort: p.get("sort") === "asc" ? "asc" : "desc",
      auto: p.get("auto") !== "0"
    };
  }
  function writeHash(s) {
    const p = new URLSearchParams();
    if (s.q) p.set("q", s.q);
    if (s.from) p.set("from", s.from);
    if (s.to) p.set("to", s.to);
    if (s.types.length) p.set("type", s.types.join(","));
    if (s.sector !== "all") p.set("sector", s.sector);
    if (s.sort !== "desc") p.set("sort", s.sort);
    if (!s.auto) p.set("auto", "0");
    const h = p.toString();
    history.replaceState(null, "", h ? `#${h}` : location.pathname + location.search);
  }

  SIT.Filters = {
    state: Object.assign({}, DEFAULT),

    apply(list) {
      const s = this.state;
      const q = s.q.trim().toLowerCase();
      const out = list.filter((r) => {
        if (q && !(`${r.org_name} ${r.org_subsector || ""}`.toLowerCase().includes(q))) return false;
        if (s.from && r.occurred_date < s.from) return false;
        if (s.to && r.occurred_date > s.to) return false;
        if (s.types.length && !s.types.includes(r.incident_type)) return false;
        if (s.sector !== "all" && r.org_sector !== s.sector) return false;
        if (!s.auto && r.auto) return false;
        return true;
      });
      out.sort((a, b) => {
        const c = a.occurred_date.localeCompare(b.occurred_date) || (a.disclosed_date || "").localeCompare(b.disclosed_date || "");
        return s.sort === "asc" ? c : -c;
      });
      return out;
    },

    isActive() {
      const s = this.state;
      return !!(s.q || s.from || s.to || s.types.length || s.sector !== "all" || !s.auto);
    },

    mount(el, all, onChange) {
      this.state = readHash();
      const counts = SIT.agg.countBy(all, "incident_type");
      const usedTypes = Object.keys(SIT.TYPES).filter((t) => counts[t]);
      const s = this.state;

      el.innerHTML = `
        <div class="f-row">
          <label class="field search">${icon("search")}
            <span class="sr-only">회사명 검색</span>
            <input id="f-q" type="search" placeholder="회사·기관명 검색 (예: 은행, 한전)" autocomplete="off" value="${U.esc(s.q)}">
          </label>
        </div>
        <div class="f-row dates">
          <label class="field date">${icon("calendar")}<span class="sr-only">시작일</span>
            <input id="f-from" type="date" min="${window.SIT_CONFIG.RANGE_START}" value="${s.from}" aria-label="사고 발생일 시작"></label>
          <span class="date-sep">~</span>
          <label class="field date">${icon("calendar")}<span class="sr-only">종료일</span>
            <input id="f-to" type="date" min="${window.SIT_CONFIG.RANGE_START}" value="${s.to}" aria-label="사고 발생일 종료"></label>
        </div>
        <div class="chips" role="group" aria-label="사고 유형 필터">
          ${usedTypes.map((t) => `<button type="button" class="chip" data-type="${t}" style="--c:${SIT.TYPES[t].color}" aria-pressed="${s.types.includes(t)}">
              <span class="dot"></span>${SIT.TYPES[t].label}<span class="n">${counts[t]}</span></button>`).join("")}
        </div>
        <div class="f-row ctrl">
          <div class="seg" role="group" aria-label="기관 분류">
            ${[["all", "전체"], ["finance", "금융권"], ["public", "공공기관"], ["enterprise", "일반기업"]]
              .map(([k, l]) => `<button type="button" data-sector="${k}" aria-pressed="${s.sector === k}">${l}</button>`).join("")}
          </div>
          <label class="field sort">${icon("sort")}<span class="sr-only">정렬</span>
            <select id="f-sort"><option value="desc">최신순</option><option value="asc">과거순</option></select>
          </label>
        </div>
        <div class="result-bar" aria-live="polite">
          <span id="f-count"></span>
          <label class="auto-toggle"><input type="checkbox" id="f-auto" ${s.auto ? "checked" : ""}> 자동 수집(미검증) 포함</label>
          <button type="button" class="link-btn" id="f-reset" hidden>필터 초기화</button>
        </div>`;

      const $ = (sel) => el.querySelector(sel);
      $("#f-sort").value = s.sort;

      const emit = () => { writeHash(this.state); onChange(); };
      $("#f-q").addEventListener("input", U.debounce((e) => { this.state.q = e.target.value; emit(); }, 160));
      $("#f-from").addEventListener("change", (e) => { this.state.from = e.target.value; emit(); });
      $("#f-to").addEventListener("change", (e) => { this.state.to = e.target.value; emit(); });
      $("#f-sort").addEventListener("change", (e) => { this.state.sort = e.target.value; emit(); });
      $("#f-auto").addEventListener("change", (e) => { this.state.auto = e.target.checked; emit(); });
      el.querySelectorAll("[data-type]").forEach((b) => b.addEventListener("click", () => {
        const t = b.dataset.type;
        const on = this.state.types.includes(t);
        this.state.types = on ? this.state.types.filter((x) => x !== t) : this.state.types.concat(t);
        b.setAttribute("aria-pressed", String(!on));
        emit();
      }));
      el.querySelectorAll("[data-sector]").forEach((b) => b.addEventListener("click", () => {
        this.state.sector = b.dataset.sector;
        el.querySelectorAll("[data-sector]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        emit();
      }));
      $("#f-reset").addEventListener("click", () => {
        this.state = Object.assign({}, DEFAULT, { sort: this.state.sort });
        $("#f-q").value = ""; $("#f-from").value = ""; $("#f-to").value = ""; $("#f-auto").checked = true;
        el.querySelectorAll("[data-type]").forEach((x) => x.setAttribute("aria-pressed", "false"));
        el.querySelectorAll("[data-sector]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.sector === "all")));
        emit();
      });
    },

    /** 외부(차트·분포 클릭)에서 유형/분류를 지정 */
    setType(t, el, onChange) {
      this.state.types = [t];
      el.querySelectorAll("[data-type]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.type === t)));
      writeHash(this.state); onChange();
    },
    setMonth(key, el, onChange) {
      const [y, m] = key.split("-").map(Number);
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      this.state.from = `${key}-01`; this.state.to = `${key}-${String(last).padStart(2, "0")}`;
      el.querySelector("#f-from").value = this.state.from; el.querySelector("#f-to").value = this.state.to;
      writeHash(this.state); onChange();
    },

    updateCount(el, shown, total) {
      el.querySelector("#f-count").innerHTML = `<b>${shown}</b> / ${total}건 표시`;
      el.querySelector("#f-reset").hidden = !this.isActive();
    }
  };
})();
