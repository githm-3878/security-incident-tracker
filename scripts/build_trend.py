#!/usr/bin/env python3
"""
작년·올해 월별 보안사고 추이 (언론 보도 기준) → data/monthly_trend.js

- 구글 뉴스에서 달마다 기간을 지정해(after:/before:) 보안사고 기사를 찾고,
  collect.py 와 같은 규칙으로 기관명을 뽑아 '사고를 겪은 기관 수'를 셉니다.
- 같은 기관이 60일 안에 다시 보도되면 같은 사고로 보고 처음 보도된 달에만 셉니다.
- 두 해 모두 같은 방법으로 세므로 서로 비교할 수 있습니다.
  (구글 뉴스 검색 결과에 상한이 있어 실제 사고 수보다 적게 잡힐 수 있습니다)

실행:
  python scripts/build_trend.py          # 작년 1월 ~ 이번 달 전체 다시 계산 (약 10분)
  python scripts/build_trend.py --recent # 지난달·이번 달만 다시 계산 (collect.py 가 매시간 호출)
"""
from __future__ import annotations

import json
import sys
import time
import urllib.parse
from datetime import date, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import collect as C  # noqa: E402

OUT = C.ROOT / "data" / "monthly_trend.js"
QUERIES = ["개인정보 유출", "고객정보 유출", "회원정보 유출", "해킹 정보 유출", "해킹 피해",
           "랜섬웨어 감염", "랜섬웨어 공격", "침해사고", "사이버 공격 유출", "개인정보 유출 신고"]
SAME_INCIDENT_DAYS = 60

# KISA(한국인터넷진흥원) 공식 침해사고 신고 건수 — 참고용 (출처: KISA 사이버 위협 동향 보고서)
KISA = {
    "2024": {"total": 1887, "h1": 899, "h2": 988},
    "2025": {"total": 2383, "h1": 1034, "h2": 1349,
             "monthly": {"01": 88, "02": 129, "03": 138, "04": 171, "05": 233, "06": 275}},
    "2026": {"h1": 1236},
}


def month_range(y: int, m: int) -> tuple[str, str]:
    ny, nm = (y + 1, 1) if m == 12 else (y, m + 1)
    return f"{y}-{m:02d}-01", f"{ny}-{nm:02d}-01"


def fetch_month(y: int, m: int) -> list[dict]:
    a, b = month_range(y, m)
    arts: dict[str, dict] = {}
    for q in QUERIES:
        url = "https://news.google.com/rss/search?" + urllib.parse.urlencode(
            {"q": f"{q} after:{a} before:{b}", "hl": "ko", "gl": "KR", "ceid": "KR:ko"})
        for attempt in range(3):
            try:
                for x in C.parse_feed(C.fetch(url), q):
                    if a <= x["published"][:10] < b:
                        arts.setdefault(x["id"], x)
                break
            except Exception as e:
                print(f"[warn] {y}-{m:02d} {q} (try {attempt + 1}): {e}", file=sys.stderr)
                time.sleep(5 * (attempt + 1))
        time.sleep(1.2)
    return sorted(arts.values(), key=lambda x: x["published"])


def orgs_of(articles: list[dict], known: list[str]) -> list[dict]:
    """기사 → [{org, date, title, type}] (같은 달 안에서 같은 기관은 1건)"""
    out: list[dict] = []
    for x in articles:
        org = C.extract_org(x["title"], known)
        if not org:
            continue
        hit = next((o for o in out if C.same_org(o["org"], org)), None)
        if hit:
            hit["titles"].append(x["title"])
        else:
            out.append({"org": org, "date": x["published"][:10], "titles": [x["title"]]})
    for o in out:
        o["type"] = C.classify_type(" ".join(o["titles"]))
        o["pii"] = C.classify_pii(o["titles"])
        o["title"] = C.clean_title(o["titles"][0])
        del o["titles"]
    return out


def load() -> dict:
    return C.read_js_object(OUT, "SIT_TREND") or {"months": {}}


def main() -> int:
    recent = "--recent" in sys.argv
    today = datetime.now(C.KST).date()
    data = load()
    months: dict = data.get("months", {})
    known = sorted({k for k in C.KNOWN_ORGS if len(k) >= 2}, key=len, reverse=True)

    todo = []
    y, m = today.year - 1, 1
    while (y, m) <= (today.year, today.month):
        key = f"{y}-{m:02d}"
        last_month = (today.replace(day=1) - date.resolution).strftime("%Y-%m")
        if not recent or key in (today.strftime("%Y-%m"), last_month) or key not in months:
            todo.append((y, m))
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)

    for y, m in todo:
        key = f"{y}-{m:02d}"
        found = orgs_of(fetch_month(y, m), known)
        months[key] = {"orgs": found}
        print(f"{key}: {len(found)} orgs")

    # 60일 안에 다시 나온 같은 기관은 앞 달 사고의 후속 보도 → 처음 달에만 센다
    keys = sorted(k for k in months if k[:4] >= str(today.year - 1))
    history: list[dict] = []
    for k in keys:
        cnt = pii = 0
        for o in months[k]["orgs"]:
            dup = any(C.same_org(h["org"], o["org"]) and 0 <= C.days(h["date"], o["date"]) <= SAME_INCIDENT_DAYS
                      for h in history)
            o["dup"] = dup
            if not dup:
                cnt += 1
                pii += o["pii"] == "confirmed"
        history.extend(months[k]["orgs"])
        months[k]["count"] = cnt
        months[k]["pii"] = pii
    months = {k: months[k] for k in keys}

    payload = {"generated_at": datetime.now(C.KST).isoformat(timespec="seconds"),
               "method": "구글 뉴스 보도 기준 · 기관별 1건 · 60일 내 재보도는 같은 사고로 처리",
               "kisa": KISA, "months": months}
    C.write_js(OUT, "SIT_TREND", "작년·올해 월별 보안사고 추이 (언론 보도 기준). scripts/build_trend.py 가 생성", payload)
    print("trend:", {k: v["count"] for k, v in months.items()})
    return 0


if __name__ == "__main__":
    sys.exit(main())
