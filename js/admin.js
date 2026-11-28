/*
 * admin.js — 사고 데이터 수동 등록·수정·삭제 + 수집 후보 검토
 *
 * 두 가지 모드
 *  1) DB 모드 (config 에 Supabase 키가 있을 때)
 *     관리자 계정으로 로그인 → 저장 즉시 DB 반영 → 대시보드에 바로 표시.
 *  2) 로컬 모드 (Supabase 미설정)
 *     브라우저에 임시 저장 → '파일로 내보내기'로 data/incidents.js 를 받아
 *     프로젝트 파일을 교체하고 GitHub 에 올리면 반영.
 */
(function () {
  "use strict";
  const SIT = window.SIT;
  const { util: U, model: M, data: D } = SIT;
  const $ = (s, r = document) => r.querySelector(s);
  const LS_LIST = "sit_local_incidents";
  const LS_DISMISS = "sit_dismissed_candidates";
  const SS_TOKEN = "sit_admin_token";

  const S = { list: [], remote: D.hasRemote(), token: sessionStorage.getItem(SS_TOKEN), editing: null, forceSave: false };

  /* ---------------- helpers ---------------- */
  function toast(msg) {
    let t = $(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.append(t); }
    t.textContent = msg; t.classList.add("show");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2600);
  }
  const sortList = () => S.list.sort((a, b) => b.occurred_date.localeCompare(a.occurred_date));
  const persistLocal = () => localStorage.setItem(LS_LIST, JSON.stringify(S.list));
  const clean = (r) => { const o = {}; M.FIELDS.forEach((k) => (o[k] = r[k] === undefined ? null : r[k])); return o; };

  /* ---------------- banner / mode ---------------- */
  function renderBanner() {
    const mode = $("#mode");
    if (S.remote) {
      mode.classList.toggle("offline", !S.token);
      mode.lastElementChild.textContent = S.token ? "DB 연결됨" : "로그인 필요";
      $("#banner").innerHTML = S.token
        ? `<div class="bn ok"><span><b>DB 모드</b> — 저장하면 Supabase 에 즉시 반영되고 대시보드에 바로 나타납니다. <a href="#" id="logout">로그아웃</a></span></div>`
        : `<div class="bn warn"><span><b>DB 모드</b> — 수정하려면 관리자 계정으로 로그인하세요. (Supabase Authentication 에서 만든 계정 + admin_users 테이블에 등록된 이메일만 저장 가능)</span></div>`;
      $("#login").hidden = !!S.token;
      const lo = $("#logout");
      if (lo) lo.addEventListener("click", (e) => { e.preventDefault(); sessionStorage.removeItem(SS_TOKEN); S.token = null; renderBanner(); });
    } else {
      const dirty = !!localStorage.getItem(LS_LIST);
      $("#banner").innerHTML = `<div class="bn warn"><span><b>로컬 모드</b> — DB(Supabase)가 아직 연결되지 않았습니다. 여기서 고친 내용은 <b>이 브라우저에만 임시 저장</b>됩니다.
        반영하려면 <b>'파일로 내보내기'</b>로 받은 <code>incidents.js</code> 를 프로젝트의 <code>data/</code> 폴더에 덮어쓰고 GitHub 에 올리세요.
        ${dirty ? ' <a href="#" id="reset-local">임시 수정 내용 버리기</a>' : ""}</span></div>`;
      const rl = $("#reset-local");
      if (rl) rl.addEventListener("click", async (e) => {
        e.preventDefault();
        if (!confirm("이 브라우저에 임시 저장된 수정 내용을 버리고 원본 데이터로 되돌릴까요?")) return;
        localStorage.removeItem(LS_LIST); await load(); toast("원본 데이터로 되돌렸습니다.");
      });
    }
  }

  /* ---------------- table ---------------- */
  function renderTable() {
    const q = $("#adm-q").value.trim().toLowerCase();
    const rows = S.list.filter((r) => !q || r.org_name.toLowerCase().includes(q));
    $("#cnt").textContent = S.list.length;
    $("#tbl").innerHTML = `<thead><tr><th>기관</th><th>일자</th><th>유형</th><th class="n">유출 규모</th><th>확인</th><th>최종 확인</th><th></th></tr></thead>
      <tbody>${rows.map((r) => `<tr>
        <td class="org-cell">${U.esc(r.org_name)}<small>${SIT.SECTORS[r.org_sector].label}${r.org_subsector ? " · " + U.esc(r.org_subsector) : ""}</small></td>
        <td class="mono">${U.fmtDate(r.occurred_date)}<br><span class="hint">${SIT.DATE_BASIS[r.date_basis]}</span></td>
        <td><span class="badge" style="--sc:${SIT.TYPES[r.incident_type].color}">${SIT.TYPES[r.incident_type].short}</span></td>
        <td class="n">${M.leakText(r)}</td>
        <td><span class="badge ${r.verification}">${SIT.VERIFICATION[r.verification].label}</span></td>
        <td class="mono">${U.fmtDate(r.last_verified)}</td>
        <td><button class="btn sm" data-edit="${U.esc(r.id)}">수정</button></td></tr>`).join("")}</tbody>`;
  }

  /* ---------------- candidate queue ---------------- */
  function renderQueue() {
    const c = window.SIT_CANDIDATES || { items: [] };
    const dismissed = new Set(JSON.parse(localStorage.getItem(LS_DISMISS) || "[]"));
    const known = new Set(S.list.flatMap((r) => r.sources.map((s) => U.normUrl(s.url))));
    const items = (c.items || []).filter((x) => !dismissed.has(x.id) && !known.has(U.normUrl(x.url)));
    // 이미 등록된 사고의 후속 보도인지 판별 (제목에 기관명 포함)
    const keys = S.list.map((r) => ({ id: r.id, k: U.normOrg(r.org_name) })).filter((o) => o.k.length >= 2);
    items.forEach((x) => { const t = U.normOrg(x.title); const hit = keys.find((o) => t.includes(o.k)); x._related = hit ? hit.id : null; });
    const fresh = items.filter((x) => !x._related);
    const related = items.filter((x) => x._related);
    const itemHTML = (x) => {
      const rel = x._related && S.list.find((r) => r.id === x._related);
      return `<div class="q-item">
        <a href="${U.esc(x.url)}" target="_blank" rel="noopener noreferrer">${U.esc(x.title)}</a>
        <div class="q-m">${U.esc(x.source || "")} · ${U.esc(x.published || "")}${rel ? ` · 관련: <b>${U.esc(rel.org_name)}</b>` : ""}</div>
        <div>${(x.keywords || []).map((k) => `<span class="q-kw">${U.esc(k)}</span>`).join("")}</div>
        <div class="row-gap" style="margin-top:8px">
          ${rel ? `<button class="btn sm" data-attach="${U.esc(x.id)}">기존 사고에 출처 추가</button>` : `<button class="btn sm" data-promote="${U.esc(x.id)}">사고로 등록</button>`}
          <button class="btn sm ghost" data-dismiss="${U.esc(x.id)}">무관함</button>
        </div>
      </div>`;
    };
    $("#qcnt").textContent = fresh.length;
    $("#queue").innerHTML = items.length
      ? `<p class="hint">마지막 수집: ${U.esc((c.generated_at || "").replace("T", " ").slice(0, 16)) || "—"}</p>
        ${fresh.length ? fresh.slice(0, 60).map(itemHTML).join("") : '<div class="empty" style="padding:20px 8px">새로운 사고 후보가 없습니다.</div>'}
        ${related.length ? `<details style="margin-top:12px"><summary class="hint" style="cursor:pointer">이미 등록된 사고의 후속 보도 ${related.length}건</summary>${related.slice(0, 80).map(itemHTML).join("")}</details>` : ""}`
      : `<div class="empty" style="padding:28px 8px">검토할 후보가 없습니다.</div>`;
    S.candidates = items;
  }

  /* ---------------- editor ---------------- */
  const form = () => $("#ed-form");
  function srcRow(s = {}) {
    const d = document.createElement("div");
    d.className = "src-row";
    d.innerHTML = `<input class="in" name="url" placeholder="https:// 출처 URL *" value="${U.esc(s.url || "")}">
      <input class="in" name="title" placeholder="기사·공지 제목" value="${U.esc(s.title || "")}">
      <input class="in" name="publisher" placeholder="언론사·기관" value="${U.esc(s.publisher || "")}">
      <input class="in mono" type="date" name="published_date" title="출처 게시일" value="${U.esc(s.published_date || "")}">
      <button type="button" class="btn" aria-label="출처 삭제">✕</button>`;
    d.querySelector("button").addEventListener("click", () => d.remove());
    $("#src-list").append(d);
  }

  function openEditor(r, prefill) {
    S.editing = r ? r.id : null;
    S.forceSave = false;
    const f = form();
    f.reset();
    const v = Object.assign({ org_sector: "enterprise", incident_type: "hacking", pii: "confirmed", date_basis: "occurred", cause_status: "investigating", verification: "press", leak_unit: "명", last_verified: U.todayYMD(), sources: [] }, prefill || {}, r || {});
    ["org_name", "org_sector", "org_subsector", "incident_type", "pii", "occurred_date", "date_basis", "detected_date", "disclosed_date", "cause", "cause_status", "verification", "leak_count", "leak_unit", "leak_note", "summary", "description", "last_verified"]
      .forEach((k) => { if (f.elements[k]) f.elements[k].value = v[k] == null ? "" : v[k]; });
    f.elements.leak_estimate.checked = !!v.leak_estimate;
    f.elements.leaked_items.value = (v.leaked_items || []).join(", ");
    $("#src-list").innerHTML = "";
    (v.sources.length ? v.sources : [{}]).forEach(srcRow);
    $("#ed-title").textContent = r ? `수정 — ${r.org_name}` : "새 사고 등록";
    $("#ed-del").hidden = !r;
    $("#ed-msg").innerHTML = "";
    $("#ov").classList.add("open"); $("#editor").classList.add("open"); document.body.classList.add("no-scroll");
    setTimeout(() => f.elements.org_name.focus(), 60);
  }
  function closeEditor() {
    $("#ov").classList.remove("open"); $("#editor").classList.remove("open"); document.body.classList.remove("no-scroll");
  }

  function readForm() {
    const f = form();
    const g = (k) => f.elements[k].value.trim();
    const sources = [...document.querySelectorAll(".src-row")].map((row) => ({
      url: row.querySelector('[name="url"]').value.trim(),
      title: row.querySelector('[name="title"]').value.trim(),
      publisher: row.querySelector('[name="publisher"]').value.trim(),
      published_date: row.querySelector('[name="published_date"]').value || null
    })).filter((s) => s.url || s.title);
    const prev = S.editing ? S.list.find((x) => x.id === S.editing) : null;
    const r = {
      id: S.editing || null,
      org_name: g("org_name"), org_sector: g("org_sector"), org_subsector: g("org_subsector") || null,
      incident_type: g("incident_type"), pii: g("pii"),
      occurred_date: g("occurred_date"), date_basis: g("date_basis"),
      detected_date: g("detected_date") || null, disclosed_date: g("disclosed_date") || null,
      cause: g("cause"), cause_status: g("cause") ? g("cause_status") : "investigating",
      leak_count: g("leak_count") === "" ? null : Number(g("leak_count")),
      leak_unit: g("leak_unit"), leak_estimate: f.elements.leak_estimate.checked, leak_note: g("leak_note") || null,
      leaked_items: g("leaked_items").split(",").map((s) => s.trim()).filter(Boolean),
      verification: g("verification"), summary: g("summary"), description: g("description"),
      sources, last_verified: g("last_verified") || U.todayYMD()
    };
    const n = M.normalize(r);
    // 정규화가 지운 '비어 있는 URL' 도 검증 대상이 되도록 원본 유지
    n.sources = sources;
    if (!n.id) n.id = M.makeId(n);
    n._prev = prev;
    return n;
  }

  async function persist(rec) {
    const row = clean(rec);
    if (S.remote) {
      if (!S.token) throw new Error("로그인이 필요합니다.");
      const saved = await D.rest(`${window.SIT_CONFIG.TABLE}?on_conflict=id`, {
        method: "POST", body: JSON.stringify(row),
        headers: { Prefer: "resolution=merge-duplicates,return=representation" }
      }, S.token);
      return M.normalize(saved[0] || row);
    }
    return M.normalize(row);
  }
  function upsertLocal(rec) {
    const i = S.list.findIndex((x) => x.id === rec.id);
    if (i >= 0) S.list[i] = rec; else S.list.push(rec);
    sortList();
    if (!S.remote) persistLocal();
  }

  async function onSave(e) {
    e.preventDefault();
    const rec = readForm();
    const errs = M.validate(rec);
    const msg = $("#ed-msg");
    if (errs.length) { msg.innerHTML = `<div class="err"><b>저장할 수 없습니다</b><ul>${errs.map((x) => `<li>${U.esc(x)}</li>`).join("")}</ul></div>`; return; }

    // 동일 사고 중복 방지
    const dups = M.findDuplicates(rec, S.list);
    if (dups.length && !S.forceSave) {
      msg.innerHTML = `<div class="dup"><b>같은 사고로 보이는 항목이 이미 있습니다.</b> 여러 언론이 같은 사고를 보도한 경우 새로 만들지 말고 출처만 추가하세요.
        <ul>${dups.map((d) => `<li>${U.esc(d.org_name)} · ${U.fmtDate(d.occurred_date)} — <button type="button" class="btn sm" data-merge="${U.esc(d.id)}">이 사고에 출처 병합</button></li>`).join("")}</ul>
        <div style="margin-top:8px"><button type="button" class="btn sm ghost" id="force">다른 사고가 맞습니다 — 별도로 저장</button></div></div>`;
      msg.querySelectorAll("[data-merge]").forEach((b) => b.addEventListener("click", () => mergeInto(b.dataset.merge, rec)));
      $("#force").addEventListener("click", () => { S.forceSave = true; form().requestSubmit(); });
      return;
    }
    try {
      $("#ed-save").disabled = true;
      delete rec._prev;
      const saved = await persist(rec);
      upsertLocal(saved);
      renderAll(); closeEditor();
      toast(S.remote ? "DB 에 저장했습니다." : "임시 저장했습니다. '파일로 내보내기'로 반영하세요.");
    } catch (err) {
      msg.innerHTML = `<div class="err"><b>저장 실패</b><ul><li>${U.esc(err.message)}</li></ul></div>`;
    } finally { $("#ed-save").disabled = false; }
  }

  async function mergeInto(id, rec) {
    const target = S.list.find((x) => x.id === id);
    const seen = new Set(target.sources.map((s) => U.normUrl(s.url)));
    const merged = Object.assign({}, target, {
      sources: target.sources.concat(rec.sources.filter((s) => !seen.has(U.normUrl(s.url)))),
      last_verified: U.todayYMD()
    });
    try {
      upsertLocal(await persist(merged));
      renderAll(); closeEditor(); toast(`'${target.org_name}' 에 출처를 병합했습니다.`);
    } catch (err) { toast(`병합 실패: ${err.message}`); }
  }

  async function onDelete() {
    const r = S.list.find((x) => x.id === S.editing);
    if (!r || !confirm(`'${r.org_name}' 사고를 삭제할까요? 되돌릴 수 없습니다.`)) return;
    try {
      if (S.remote) await D.rest(`${window.SIT_CONFIG.TABLE}?id=eq.${encodeURIComponent(r.id)}`, { method: "DELETE" }, S.token);
      S.list = S.list.filter((x) => x.id !== r.id);
      if (!S.remote) persistLocal();
      renderAll(); closeEditor(); toast("삭제했습니다.");
    } catch (err) { toast(`삭제 실패: ${err.message}`); }
  }

  /* ---------------- export ---------------- */
  function exportFile() {
    const payload = { generated_at: new Date().toISOString(), incidents: S.list.map(clean) };
    const body = `/*\n * SECURITY INCIDENT TRACKER — 사고 데이터 (관리자 화면에서 내보냄)\n * 내보낸 시각: ${payload.generated_at}\n * 작성 원칙은 README.md "데이터 원칙" 참고.\n */\nwindow.SIT_SEED = ${JSON.stringify(payload, null, 2)};\n`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: "text/javascript" }));
    a.download = "incidents.js";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("incidents.js 를 내려받았습니다. data/ 폴더의 파일을 교체하세요.");
  }

  /* ---------------- login ---------------- */
  async function onLogin(e) {
    e.preventDefault();
    const f = e.target, c = window.SIT_CONFIG;
    $("#login-msg").textContent = "확인 중…";
    try {
      const res = await fetch(`${c.SUPABASE_URL.replace(/\/$/, "")}/auth/v1/token?grant_type=password`, {
        method: "POST", headers: { apikey: c.SUPABASE_ANON_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email: f.email.value, password: f.password.value })
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error_description || j.msg || "로그인 실패");
      S.token = j.access_token; sessionStorage.setItem(SS_TOKEN, S.token);
      $("#login-msg").textContent = ""; renderBanner(); toast("로그인했습니다.");
    } catch (err) { $("#login-msg").textContent = err.message; }
  }

  /* ---------------- boot ---------------- */
  function renderAll() { renderTable(); renderQueue(); renderBanner(); }

  async function load() {
    const local = !S.remote && localStorage.getItem(LS_LIST);
    if (local) S.list = JSON.parse(local).map(M.normalize);
    else S.list = (await D.load()).incidents;
    sortList(); renderAll();
  }

  document.addEventListener("DOMContentLoaded", async () => {
    form().elements.incident_type.innerHTML = Object.entries(SIT.TYPES).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join("");
    await load();

    $("#adm-q").addEventListener("input", renderTable);
    $("#btn-new").addEventListener("click", () => openEditor(null));
    $("#btn-export").addEventListener("click", exportFile);
    $("#tbl").addEventListener("click", (e) => { const b = e.target.closest("[data-edit]"); if (b) openEditor(S.list.find((x) => x.id === b.dataset.edit)); });
    $("#queue").addEventListener("click", (e) => {
      const p = e.target.closest("[data-promote]"), d = e.target.closest("[data-dismiss]"), a = e.target.closest("[data-attach]");
      const items = S.candidates || [];
      if (a) {
        const x = items.find((i) => i.id === a.dataset.attach);
        const r = S.list.find((i) => i.id === x._related);
        const withSrc = Object.assign({}, r, { sources: r.sources.concat({ url: x.url, title: x.title, publisher: x.source, published_date: (x.published || "").slice(0, 10) || null }) });
        openEditor(r, null); // 기존 값 채운 뒤 출처만 추가
        srcRow(withSrc.sources[withSrc.sources.length - 1]);
        toast("새 출처를 추가했습니다. 내용 확인 후 저장하세요.");
      }
      if (p) {
        const x = items.find((i) => i.id === p.dataset.promote);
        openEditor(null, { sources: [{ url: x.url, title: x.title, publisher: x.source, published_date: (x.published || "").slice(0, 10) || null }], verification: "press" });
      }
      if (d) {
        const set = new Set(JSON.parse(localStorage.getItem(LS_DISMISS) || "[]")); set.add(d.dataset.dismiss);
        localStorage.setItem(LS_DISMISS, JSON.stringify([...set])); renderQueue();
      }
    });
    $("#src-add").addEventListener("click", () => srcRow());
    form().addEventListener("submit", onSave);
    form().addEventListener("input", () => { S.forceSave = false; });
    $("#ed-close").addEventListener("click", closeEditor);
    $("#ed-cancel").addEventListener("click", closeEditor);
    $("#ov").addEventListener("click", closeEditor);
    $("#ed-del").addEventListener("click", onDelete);
    $("#login-form").addEventListener("submit", onLogin);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeEditor(); });
  });
})();
