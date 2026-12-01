/*
 * core.js — 상수, 아이콘, 유틸, 데이터 모델/서비스
 * 대시보드(index.html)와 관리자(admin.html)가 함께 사용합니다.
 */
(function () {
  "use strict";
  const SIT = (window.SIT = window.SIT || {});

  /* ---------------- 분류 체계 ---------------- */
  SIT.TYPES = {
    privacy_leak:  { label: "개인정보 유출",   short: "개인정보",  color: "var(--t-privacy)",       icon: "userX" },
    ransomware:    { label: "랜섬웨어",        short: "랜섬웨어",  color: "var(--t-ransomware)",    icon: "lock" },
    hacking:       { label: "외부 해킹",       short: "외부 해킹", color: "var(--t-hacking)",       icon: "terminal" },
    vulnerability: { label: "시스템 취약점",   short: "취약점",    color: "var(--t-vulnerability)", icon: "bug" },
    insider:       { label: "내부자 유출",     short: "내부자",    color: "var(--t-insider)",       icon: "user" },
    misconfig:     { label: "설정 오류·노출",  short: "설정 오류", color: "var(--t-misconfig)",     icon: "settings" },
    unknown:       { label: "원인 조사 중",    short: "조사 중",   color: "var(--t-unknown)",       icon: "help" }
  };
  SIT.SECTORS = {
    finance:    { label: "금융권",   icon: "landmark" },
    public:     { label: "공공기관", icon: "building" },
    enterprise: { label: "일반기업", icon: "briefcase" }
  };
  SIT.VERIFICATION = {
    official:      { label: "공식 확인", icon: "check" },
    press:         { label: "언론 보도", icon: "news" },
    investigating: { label: "조사 중",   icon: "clock" },
    auto:          { label: "자동 수집 · 미검증", icon: "radar" }
  };
  SIT.DATE_BASIS = { occurred: "발생일", detected: "인지일", reported: "첫 보도" };

  /* ---------------- 아이콘 (Lucide 기반 인라인 SVG) ---------------- */
  const P = {
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
    userX: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="17" x2="22" y1="8" y2="13"/><line x1="22" x2="17" y1="8" y2="13"/>',
    lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>',
    bug: '<path d="m8 2 1.88 1.88"/><path d="M14.12 3.88 16 2"/><path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/><path d="M12 20v-9"/><path d="M6.53 9C4.6 8.8 3 7.1 3 5"/><path d="M6 13H2"/><path d="M3 21c0-2.1 1.7-3.9 3.8-4"/><path d="M20.97 5c0 2.1-1.6 3.8-3.5 4"/><path d="M22 13h-4"/><path d="M17.2 17c2.1.1 3.8 1.9 3.8 4"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    landmark: '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
    building: '<rect width="16" height="20" x="4" y="2" rx="2" ry="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/>',
    briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    news: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/>',
    menu: '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    sort: '<path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="m21 8-4-4-4 4"/><path d="M17 4v16"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    radar: '<path d="M19.07 4.93A10 10 0 0 0 6.99 3.34"/><path d="M4 6h.01"/><path d="M2.29 9.62A10 10 0 1 0 21.31 8.35"/><path d="M16.24 7.76A6 6 0 1 0 8.23 16.67"/><path d="M12 18h.01"/><path d="M17.99 11.66A6 6 0 0 1 15.77 16.67"/><circle cx="12" cy="12" r="2"/><path d="m13.41 10.59 5.66-5.66"/>',
    inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>'
  };
  SIT.icon = (name, cls) => `<svg class="i ${cls || ""}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.help}</svg>`;

  /* ---------------- 유틸 ---------------- */
  const U = (SIT.util = {});
  U.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  U.fmtDate = (ymd) => (ymd ? ymd.replace(/-/g, ".") : "—");
  U.fmtDateShort = (ymd) => (ymd ? ymd.slice(5).replace("-", ".") : "—");
  U.monthKey = (ymd) => ymd.slice(0, 7);
  U.todayYMD = () => {
    const d = new Date(Date.now() + 9 * 3600 * 1000); // KST
    return d.toISOString().slice(0, 10);
  };
  U.daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  U.num = (n) => Number(n).toLocaleString("ko-KR");
  /** 유출 규모 → 카드용 축약 표기 (예: 1,520,248 → 152만) */
  U.leakShort = (n) => {
    if (n == null) return null;
    if (n >= 100000000) return { v: (n / 100000000).toFixed(n % 100000000 ? 1 : 0).replace(/\.0$/, ""), u: "억" };
    if (n >= 10000) {
      const man = n / 10000;
      return { v: man >= 100 ? Math.round(man).toLocaleString("ko-KR") : man.toFixed(1).replace(/\.0$/, ""), u: "만" };
    }
    return { v: U.num(n), u: "" };
  };
  U.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  /** 중복 판별용 기관명 정규화: 괄호·공백·법인 표기 제거 */
  U.normOrg = (s) => String(s || "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/주식회사|㈜|\(주\)|\s+|[·.,\-_/]/g, "")
    .replace(/^sh/, "");
  U.normUrl = (u) => String(u || "").trim().replace(/^https?:\/\/(www\.|m\.|amp\.)?/, "").replace(/[?#].*$/, "").replace(/\/$/, "");

  /* ---------------- 데이터 모델 ---------------- */
  const M = (SIT.model = {});
  M.FIELDS = [
    "id", "org_name", "org_sector", "org_subsector", "incident_type", "pii",
    "occurred_date", "date_basis", "detected_date", "disclosed_date",
    "cause", "cause_status", "leak_count", "leak_unit", "leak_note", "leak_estimate", "leaked_items",
    "verification", "summary", "description", "sources", "last_verified"
  ];

  /** DB/시드 어느 쪽에서 와도 동일한 형태로 정규화 */
  M.normalize = (raw) => {
    const r = Object.assign({}, raw);
    r.org_sector = SIT.SECTORS[r.org_sector] ? r.org_sector : "enterprise";
    r.incident_type = SIT.TYPES[r.incident_type] ? r.incident_type : "unknown";
    r.verification = SIT.VERIFICATION[r.verification] ? r.verification : "press";
    r.date_basis = SIT.DATE_BASIS[r.date_basis] ? r.date_basis : "occurred";
    r.cause_status = r.cause_status === "confirmed" ? "confirmed" : "investigating";
    r.pii = ["confirmed", "possible", "none"].includes(r.pii) ? r.pii : "none";
    r.leak_count = r.leak_count === "" || r.leak_count == null || isNaN(Number(r.leak_count)) ? null : Number(r.leak_count);
    r.leak_unit = r.leak_unit === "건" ? "건" : "명";
    r.leak_estimate = !!r.leak_estimate;
    r.leaked_items = Array.isArray(r.leaked_items) ? r.leaked_items : [];
    r.sources = Array.isArray(r.sources) ? r.sources.filter((s) => s && s.url) : [];
    r.cause = (r.cause || "").trim();
    r.auto = r.verification === "auto";
    r.news = Array.isArray(r.news) ? r.news : [];   // 자동 수집된 후속 보도 (정식 사고에 붙음)
    return r;
  };

  /** 화면 표시용 파생값 */
  M.causeText = (r) => (r.cause_status === "investigating" && !r.cause ? "조사 중" : r.cause || "조사 중");
  M.leakText = (r) => (r.leak_count == null ? "미공개" : `${r.leak_estimate ? "약 " : ""}${U.num(r.leak_count)}${r.leak_unit}`);
  M.firstReported = (r) => {
    const dates = [r.disclosed_date].concat(r.sources.map((s) => s.published_date)).filter(Boolean).sort();
    return dates[0] || null;
  };

  /** 등록 전 검증 — 사실관계 원칙을 코드로 강제 */
  M.validate = (r) => {
    const errs = [];
    if (!r.org_name) errs.push("사고 기업명은 필수입니다.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.occurred_date || "")) errs.push("사고 발생일(또는 인지일)을 YYYY-MM-DD 형식으로 입력하세요.");
    if (!r.sources.length) errs.push("출처 URL 을 최소 1개 이상 입력하세요. (출처 없는 사고는 등록할 수 없습니다)");
    r.sources.forEach((s, i) => {
      if (!/^https?:\/\//.test(s.url)) errs.push(`출처 ${i + 1}의 URL 형식이 올바르지 않습니다.`);
      else if (/news\.google\.com/.test(s.url)) errs.push(`출처 ${i + 1}: 구글 뉴스 중계 링크 대신 기사를 열어 '원문 URL'을 넣어주세요.`);
    });
    if (r.disclosed_date && r.occurred_date && r.disclosed_date < r.occurred_date)
      errs.push("최초 공개일이 발생일보다 빠릅니다. 발생일과 보도일을 혼동하지 않았는지 확인하세요.");
    if (r.detected_date && r.occurred_date && r.date_basis === "occurred" && r.detected_date < r.occurred_date)
      errs.push("인지일이 발생일보다 빠릅니다.");
    if (r.leak_count != null && r.leak_count < 0) errs.push("유출 규모는 0 이상이어야 합니다.");
    return errs;
  };

  /** 동일 사고 중복 후보 탐지: 같은 기관 + 14일 이내, 또는 같은 출처 URL */
  M.findDuplicates = (cand, list) => {
    const key = U.normOrg(cand.org_name);
    const urls = new Set(cand.sources.map((s) => U.normUrl(s.url)));
    return list.filter((x) => {
      if (x.id === cand.id) return false;
      const sameUrl = x.sources.some((s) => urls.has(U.normUrl(s.url)));
      const sameOrg = U.normOrg(x.org_name) === key && cand.occurred_date && Math.abs(U.daysBetween(x.occurred_date, cand.occurred_date)) <= 14;
      return sameUrl || sameOrg;
    });
  };
  M.makeId = (r) => {
    const slug = U.normOrg(r.org_name).replace(/[^a-z0-9가-힣]/g, "").slice(0, 24) || "incident";
    return `${(r.occurred_date || U.todayYMD()).slice(0, 7)}-${slug}-${Math.random().toString(36).slice(2, 6)}`;
  };

  /* ---------------- 데이터 서비스 ---------------- */
  const D = (SIT.data = {});
  const cfg = () => window.SIT_CONFIG || {};
  D.hasRemote = () => !!(cfg().SUPABASE_URL && cfg().SUPABASE_ANON_KEY);

  D.rest = async (path, opts = {}, token) => {
    const c = cfg();
    const res = await fetch(`${c.SUPABASE_URL.replace(/\/$/, "")}/rest/v1/${path}`, Object.assign({}, opts, {
      headers: Object.assign({
        apikey: c.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token || c.SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json"
      }, opts.headers || {})
    }));
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
    return res.status === 204 ? null : res.json();
  };

  /** 정식 사고 목록 로드. 우선순위: Supabase → 시드 파일. */
  D.loadRegistered = async () => {
    const seed = window.SIT_SEED || { incidents: [] };
    if (D.hasRemote()) {
      try {
        const rows = await D.rest(`${cfg().TABLE}?select=*&order=occurred_date.desc`);
        const updatedAt = rows.reduce((m, r) => (r.updated_at && r.updated_at > m ? r.updated_at : m), "");
        return { incidents: rows.map(M.normalize), source: "supabase", updatedAt: updatedAt || new Date().toISOString() };
      } catch (e) {
        console.warn("[SIT] Supabase 로드 실패 — 시드 데이터로 대체합니다.", e);
        return { incidents: seed.incidents.map(M.normalize), source: "seed", updatedAt: seed.generated_at, error: e.message };
      }
    }
    return { incidents: seed.incidents.map(M.normalize), source: "seed", updatedAt: seed.generated_at };
  };

  /**
   * 자동 수집 데이터(data/auto_incidents.js) 로드.
   * 1시간마다 갱신되므로 브라우저 캐시를 피하려고 매번 새 주소(?v=시각)로 읽는다.
   * file:// 로 열어도 동작하도록 fetch 대신 <script> 태그를 쓴다.
   */
  D.loadAuto = () => new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = `data/auto_incidents.js?v=${Date.now()}`;
    s.onload = () => resolve(window.SIT_AUTO || null);
    s.onerror = () => resolve(window.SIT_AUTO || null);
    document.head.appendChild(s);
    setTimeout(() => resolve(window.SIT_AUTO || null), 8000);
  });

  /** 두 기관명이 같은 기관인지 (정규화 후 같거나, 3글자 이상이 서로 포함) */
  M.sameOrg = (a, b) => {
    const x = U.normOrg(a).replace(/[^0-9a-z가-힣]/g, ""), y = U.normOrg(b).replace(/[^0-9a-z가-힣]/g, "");
    if (!x || !y) return false;
    if (x === y) return true;
    const [s, l] = x.length <= y.length ? [x, y] : [y, x];
    return s.length >= 3 && l.includes(s);
  };

  /**
   * 사고 목록 로드 = 정식 사고 + 자동 수집 사고.
   * - 자동 사고가 이미 등록된 정식 사고와 같은 기관·시기면 숨기고, 그 기사들을 정식 사고의 '최신 보도'로 붙인다.
   * 반환: { incidents, source, updatedAt, autoAt, autoCount, error? }
   */
  D.load = async () => {
    const [reg, auto] = await Promise.all([D.loadRegistered(), D.loadAuto()]);
    const list = reg.incidents.slice();
    const byId = new Map(list.map((r) => [r.id, r]));
    let autoCount = 0;
    if (auto) {
      Object.entries(auto.updates || {}).forEach(([id, news]) => { const r = byId.get(id); if (r) r.news = r.news.concat(news); });
      (auto.incidents || []).forEach((raw) => {
        const a = M.normalize(raw);
        const dup = list.find((r) => !r.auto && M.sameOrg(r.org_name, a.org_name)
          && U.daysBetween(r.occurred_date, a.occurred_date) >= -7 && U.daysBetween(r.occurred_date, a.occurred_date) <= 60);
        if (dup) { dup.news = dup.news.concat(a.sources); return; }
        list.push(a); autoCount++;
      });
      list.forEach((r) => {   // 중복 기사 제거 + 최신순
        const seen = new Set();
        r.news = r.news.filter((n) => !seen.has(n.aid || n.url) && seen.add(n.aid || n.url))
          .sort((p, q) => (q.published_at || q.published_date || "").localeCompare(p.published_at || p.published_date || ""));
      });
    }
    const autoAt = auto && auto.generated_at;
    const t = (iso) => (iso ? Date.parse(iso) || 0 : 0);
    return Object.assign({}, reg, { incidents: list, autoAt, autoCount,
      updatedAt: t(autoAt) > t(reg.updatedAt) ? autoAt : reg.updatedAt });
  };

  /* ---------------- 집계 ---------------- */
  const A = (SIT.agg = {});
  A.stats = (list) => {
    const latest = list.reduce((m, r) => (r.occurred_date > m ? r.occurred_date : m), "");
    const latestItems = list.filter((r) => r.occurred_date === latest);
    return {
      total: list.length,
      pii: list.filter((r) => r.pii === "confirmed").length,
      piiPossible: list.filter((r) => r.pii === "possible").length,
      finance: list.filter((r) => r.org_sector === "finance").length,
      latest,
      auto: list.filter((r) => r.auto).length,
      latestOrg: latestItems.map((r) => r.org_name.replace(/\s*\(.*\)$/, "")).join(", "),
      totalLeak: list.reduce((s, r) => s + (r.leak_count || 0), 0),
      undisclosed: list.filter((r) => r.leak_count == null).length
    };
  };
  /** RANGE_START 월부터 이번 달까지 빈 달 없이 월별 건수 */
  A.monthly = (list, start, endYMD) => {
    const out = [];
    let [y, m] = start.slice(0, 7).split("-").map(Number);
    const [ey, em] = endYMD.slice(0, 7).split("-").map(Number);
    while (y < ey || (y === ey && m <= em)) {
      const key = `${y}-${String(m).padStart(2, "0")}`;
      const rows = list.filter((r) => U.monthKey(r.occurred_date) === key);
      out.push({ key, y, m, count: rows.length, finance: rows.filter((r) => r.org_sector === "finance").length, pii: rows.filter((r) => r.pii === "confirmed").length });
      m++; if (m > 12) { m = 1; y++; }
    }
    return out;
  };
  A.countBy = (list, field) => list.reduce((acc, r) => ((acc[r[field]] = (acc[r[field]] || 0) + 1), acc), {});
})();
