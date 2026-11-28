#!/usr/bin/env python3
"""
data/incidents.js → supabase/seed.sql 변환.
Supabase SQL Editor 에 seed.sql 을 붙여넣으면 초기 데이터가 DB 에 들어갑니다.
(이미 있는 id 는 최신 내용으로 덮어씀 — 여러 번 실행해도 안전)

실행: python scripts/build_seed_sql.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
src = (ROOT / "data" / "incidents.js").read_text(encoding="utf-8")
body = re.search(r"window\.SIT_SEED\s*=\s*(\{.*\});?\s*$", src, re.S).group(1)
# 시드 파일은 JS 객체 리터럴이므로 JSON 으로 바꿔 파싱 (키에 따옴표 추가, 끝 쉼표 제거)
js = re.sub(r"/\*.*?\*/", "", body, flags=re.S)
js = re.sub(r'(?m)^(\s*)([A-Za-z_]\w*)\s*:', r'\1"\2":', js)
js = re.sub(r'([{,]\s*)([A-Za-z_]\w*)\s*:(?=\s)', r'\1"\2":', js)
js = re.sub(r",(\s*[}\]])", r"\1", js)
data = json.loads(js)

COLS = ["id", "org_name", "org_sector", "org_subsector", "incident_type", "pii", "occurred_date", "date_basis",
        "detected_date", "disclosed_date", "cause", "cause_status", "leak_count", "leak_unit", "leak_estimate",
        "leak_note", "leaked_items", "verification", "summary", "description", "sources", "last_verified"]


def lit(k, v):
    if v is None:
        return "null"
    if k == "leaked_items":
        return "array[" + ",".join("'" + s.replace("'", "''") + "'" for s in v) + "]::text[]" if v else "'{}'::text[]"
    if k == "sources":
        return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    return "'" + str(v).replace("'", "''") + "'"


rows = []
for r in data["incidents"]:
    r.setdefault("leak_estimate", False)
    rows.append("(" + ", ".join(lit(c, r.get(c)) for c in COLS) + ")")

sql = (
    "-- 자동 생성: scripts/build_seed_sql.py (원본 data/incidents.js)\n"
    f"insert into public.incidents ({', '.join(COLS)}) values\n"
    + ",\n".join(rows)
    + "\non conflict (id) do update set "
    + ", ".join(f"{c} = excluded.{c}" for c in COLS if c != "id")
    + ";\n"
)
(ROOT / "supabase" / "seed.sql").write_text(sql, encoding="utf-8")
print(f"seed.sql: {len(rows)} rows")
