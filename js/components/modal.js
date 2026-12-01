/* IncidentModal — 사고 상세 (PC: 중앙 모달 / 모바일: 바텀시트). URL ?id= 로 딥링크 */
(function () {
  "use strict";
  const SIT = window.SIT;
  const { icon, util: U, model: M } = SIT;

  let root, overlay, lastFocus;

  function ensure() {
    if (root) return;
    overlay = document.createElement("div");
    overlay.className = "overlay";
    root = document.createElement("div");
    root.className = "modal";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-labelledby", "m-title");
    document.body.append(overlay, root);
    overlay.addEventListener("click", close);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("open")) close(); });
  }

  function tl(label, ymd, primary) {
    return `<li class="${primary ? "primary" : ""}"><div class="tl-k">${label}</div>
      <div class="tl-v ${ymd ? "" : "na"}">${ymd ? U.fmtDate(ymd) : "미공개"}</div></li>`;
  }

  function open(r) {
    ensure();
    lastFocus = document.activeElement;
    const T = SIT.TYPES[r.incident_type];
    const V = SIT.VERIFICATION[r.verification];
    const occurredLabel = { occurred: "사고 발생일", detected: "사고 인지일", reported: "첫 보도일" }[r.date_basis];
    const newsList = (list) => `<ul class="sources">
          ${list.map((s) => `<li><a href="${U.esc(s.url)}" target="_blank" rel="noopener noreferrer">
              <span><div class="s-t">${U.esc(s.title || s.url)}</div>
              <div class="s-m">${U.esc(s.publisher || "")}${s.published_at ? ` · ${U.fmtDate(s.published_at.slice(0, 10))} ${s.published_at.slice(11, 16)}` : s.published_date ? ` · 게시 ${U.fmtDate(s.published_date)}` : ""}</div></span>
              ${icon("external")}</a></li>`).join("")}
        </ul>`;
    root.innerHTML = `
      <header class="modal-hd" style="--c:${T.color}">
        <span class="type-ico" style="--c:${T.color}">${icon(T.icon)}</span>
        <div style="min-width:0">
          <h2 id="m-title">${U.esc(r.org_name)}</h2>
          <div class="sub">
            <span class="badge" style="--sc:${T.color}">${T.label}</span>
            <span class="sector">${SIT.SECTORS[r.org_sector].label}${r.org_subsector ? ` · ${U.esc(r.org_subsector)}` : ""}</span>
            <span class="badge ${r.verification}">${icon(V.icon)}${V.label}</span>
          </div>
        </div>
        <button type="button" class="close-btn" aria-label="닫기">${icon("x")}</button>
      </header>
      <div class="modal-bd">
        <dl class="kv">
          <div><dt>${occurredLabel}</dt><dd class="mono">${U.fmtDate(r.occurred_date)}</dd></div>
          <div><dt>유출 규모${r.leak_estimate ? " (추정)" : ""}</dt><dd class="${r.leak_count == null ? "" : "big"}">${M.leakText(r)}</dd></div>
          <div class="wide"><dt>사고 발생 사유 ${r.cause_status === "investigating" ? '<span class="badge investigating" style="margin-left:6px">조사 중</span>' : ""}</dt>
            <dd>${U.esc(M.causeText(r))}</dd></div>
        </dl>
        ${r.auto ? `<div class="note-box auto-note">${icon("radar")}<span>구글 뉴스에서 자동으로 모아 분류한 항목입니다. 관리자가 아직 확인하지 않았으므로 기관명·유형·규모가 실제와 다를 수 있습니다. 새 보도가 나오면 1시간 안에 이 항목에 자동으로 추가됩니다.</span></div>` : ""}
        ${r.leak_note ? `<div class="note-box">${icon("alert")}<span>${U.esc(r.leak_note)}</span></div>` : ""}

        <div class="sec-title">Timeline</div>
        <ol class="timeline">
          ${r.auto
            ? tl("첫 보도", r.occurred_date, true) + tl("최근 보도", (r.last_seen || "").slice(0, 10))
            : tl(r.date_basis === "occurred" ? "발생" : "발생 (미공개)", r.date_basis === "occurred" ? r.occurred_date : null, r.date_basis === "occurred")
              + tl("인지", r.detected_date || (r.date_basis === "detected" ? r.occurred_date : null), r.date_basis === "detected")
              + tl("최초 공개·보도", M.firstReported(r))}
        </ol>

        <div class="sec-title">사고 개요</div>
        <p class="desc">${U.esc(r.description || r.summary || "")}</p>

        ${r.leaked_items.length ? `<div class="sec-title">유출 항목</div>
          <div class="items">${r.leaked_items.map((x) => `<span>${U.esc(x)}</span>`).join("")}</div>` : ""}

        ${r.news.length ? `<div class="sec-title">최신 보도 · 자동 수집 (${r.news.length})</div>
        <p class="sec-hint">등록 이후 새로 나온 기사입니다. 피해 규모 등이 바뀌었는지 확인하세요.</p>
        ${newsList(r.news.slice(0, 15))}` : ""}

        <div class="sec-title">${r.auto ? "수집된 보도" : "출처"} (${r.sources.length})</div>
        ${newsList(r.sources)}

        <div class="audit">
          <span>정보 최종 확인일 <b>${U.fmtDate(r.last_verified)}</b></span>
          <span>확인 상태 <b>${V.label}</b></span>
          <span>ID <b>${U.esc(r.id)}</b></span>
        </div>
      </div>`;
    root.querySelector(".close-btn").addEventListener("click", close);
    document.body.classList.add("no-scroll");
    overlay.classList.add("open");
    root.classList.add("open");
    root.querySelector(".modal-bd").scrollTop = 0;
    setTimeout(() => root.querySelector(".close-btn").focus(), 50);
    const url = new URL(location.href);
    url.searchParams.set("id", r.id);
    history.replaceState(null, "", url);
  }

  function close() {
    if (!root) return;
    root.classList.remove("open");
    overlay.classList.remove("open");
    document.body.classList.remove("no-scroll");
    const url = new URL(location.href);
    url.searchParams.delete("id");
    history.replaceState(null, "", url);
    if (lastFocus) lastFocus.focus();
  }

  SIT.IncidentModal = { open, close };
})();
