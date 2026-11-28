#!/usr/bin/env python3
"""
신규 보안사고 '후보' 수집기 (표준 라이브러리만 사용)

- 뉴스 RSS 에서 보안사고 관련 기사를 찾아 data/candidates.js 에 저장합니다.
- 여기서 모은 것은 '후보'일 뿐이며 대시보드에는 표시되지 않습니다.
  관리자 화면(admin.html)에서 사람이 원문을 확인한 뒤에만 사고로 등록됩니다.
  → 확인되지 않은 내용을 사실처럼 보여주지 않기 위한 설계입니다.
- 이미 등록된 사고의 출처 URL·같은 제목은 자동으로 걸러 중복을 막습니다.

실행: python scripts/collect.py
(GitHub Actions 가 1시간마다 자동 실행 — .github/workflows/collect.yml)
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "candidates.js"
INCIDENTS = ROOT / "data" / "incidents.js"
KST = timezone(timedelta(hours=9))
KEEP_DAYS = 21
MAX_ITEMS = 200

# 검색어: 공식기관 + 사고 유형 중심
QUERIES = [
    "개인정보 유출 해킹",
    "고객정보 유출 금융감독원 보고",
    "랜섬웨어 감염 신고 KISA",
    "개인정보보호위원회 유출 신고",
    "침해사고 서버 해킹 유출",
    "은행 해킹 고객정보",
    "저축은행 해킹",
    "카드사 개인정보 유출",
    "공공기관 해킹 개인정보",
]
# 제목에 이 중 하나는 있어야 후보로 인정
MUST = ["유출", "해킹", "랜섬웨어", "침해", "뚫렸", "털렸", "탈취", "노출"]
# 해외 사고·칼럼·일반 동향 기사 제외용
EXCLUDE = ["美", "중국", "日 ", "일본", "해외", "글로벌", "칼럼", "기고", "사설", "[인터뷰]", "전망", "동향 보고서", "웨비나", "세미나"]
UA = "Mozilla/5.0 (compatible; SecurityIncidentTracker/1.0)"


def gnews_url(q: str) -> str:
    return "https://news.google.com/rss/search?" + urllib.parse.urlencode(
        {"q": f"{q} when:7d", "hl": "ko", "gl": "KR", "ceid": "KR:ko"}
    )


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read()


def norm_title(t: str) -> str:
    t = re.sub(r"\s+-\s+[^-]+$", "", t)          # " - 언론사" 꼬리 제거
    t = re.sub(r"[\[\(【].*?[\]\)】]", "", t)       # [속보] (종합) 등
    return re.sub(r"[^0-9a-z가-힣]", "", t.lower())


def norm_url(u: str) -> str:
    u = re.sub(r"^https?://(www\.|m\.|amp\.)?", "", u.strip())
    return re.sub(r"[?#].*$", "", u).rstrip("/")


def known_urls() -> set[str]:
    if not INCIDENTS.exists():
        return set()
    txt = INCIDENTS.read_text(encoding="utf-8")
    return {norm_url(u) for u in re.findall(r'url"?\s*:\s*"([^"]+)"', txt)}


def load_existing() -> list[dict]:
    if not OUT.exists():
        return []
    m = re.search(r"window\.SIT_CANDIDATES\s*=\s*(\{.*\});?\s*$", OUT.read_text(encoding="utf-8"), re.S)
    try:
        return json.loads(m.group(1)).get("items", []) if m else []
    except json.JSONDecodeError:
        return []


def parse(xml: bytes, query: str) -> list[dict]:
    items = []
    root = ET.fromstring(xml)
    for it in root.iter("item"):
        title = (it.findtext("title") or "").strip()
        link = (it.findtext("link") or "").strip()
        src_el = it.find("source")
        source = (src_el.text or "").strip() if src_el is not None else ""
        try:
            pub = parsedate_to_datetime(it.findtext("pubDate") or "").astimezone(KST)
        except (TypeError, ValueError):
            pub = datetime.now(KST)
        if not title or not link:
            continue
        if not any(k in title for k in MUST) or any(k in title for k in EXCLUDE):
            continue
        kws = [k for k in ["유출", "해킹", "랜섬웨어", "침해", "금융", "은행", "공공", "개인정보"] if k in title]
        items.append({
            "id": hashlib.sha1(norm_title(title).encode()).hexdigest()[:12],
            "title": title,
            "url": link,
            "source": source,
            "published": pub.strftime("%Y-%m-%d %H:%M"),
            "keywords": kws,
            "query": query,
        })
    return items


def main() -> int:
    known = known_urls()
    cutoff = (datetime.now(KST) - timedelta(days=KEEP_DAYS)).strftime("%Y-%m-%d")
    by_id: dict[str, dict] = {x["id"]: x for x in load_existing() if x.get("published", "") >= cutoff}
    fetched = 0
    for q in QUERIES:
        try:
            for x in parse(fetch(gnews_url(q)), q):
                if norm_url(x["url"]) in known or x["published"] < cutoff:
                    continue
                by_id.setdefault(x["id"], x)
                fetched += 1
        except Exception as e:  # 한 피드 실패가 전체를 멈추지 않도록
            print(f"[warn] {q}: {e}", file=sys.stderr)

    items = sorted(by_id.values(), key=lambda x: x["published"], reverse=True)[:MAX_ITEMS]
    payload = {"generated_at": datetime.now(KST).isoformat(timespec="seconds"), "items": items}
    OUT.write_text(
        "/* 자동 수집된 '검토 대기' 후보 — 대시보드에 직접 표시되지 않음. scripts/collect.py 가 생성 */\n"
        f"window.SIT_CANDIDATES = {json.dumps(payload, ensure_ascii=False, indent=1)};\n",
        encoding="utf-8",
    )
    print(f"candidates: {len(items)} (matched this run: {fetched})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
