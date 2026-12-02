#!/usr/bin/env python3
"""
보안사고 자동 수집기 (표준 라이브러리만 사용)

1시간마다(GitHub Actions) 구글 뉴스에서 국내 보안사고 기사를 모아 두 파일을 만듭니다.

1) data/auto_incidents.js  → 대시보드에 '바로' 표시
   - 기사 제목에서 기관명을 찾아 같은 기관의 기사를 1건의 사고로 묶습니다.
   - 유형(해킹·랜섬웨어 …)·분류(금융·공공·일반)·유출 규모를 제목에서 자동 분류합니다.
   - ★ 표시 기준: 기사 제목에 '유출 규모(○○명/○○건)'가 함께 보도된 사고만 대시보드에 표시합니다.
     (예: "한화생명 … 288명 개인정보 유출" → 표시 / "KB국민은행, 해킹 방지 위해 IT 투자 강화" → 숨김)
     규모가 아직 없는 기사는 'pending'(보류)에 쌓아 두었다가, 나중에 규모가 보도되면 자동으로 표시됩니다.
   - 새 기사가 나오면 같은 사고에 계속 쌓습니다. (한 번 만든 자동 사고는 지우지 않고 누적합니다)
   - 이미 관리자가 등록한 사고와 같은 기관이면 새 사고를 만들지 않고
     그 사고의 '최신 보도'로 붙입니다.
   - 화면에는 '자동 수집 · 미검증' 배지가 붙습니다. 관리자가 확인해 정식 등록하면
     자동 사고는 다음 수집 때 정식 사고에 합쳐집니다.

2) data/candidates.js → 관리자 화면(admin.html)의 '검토 대기 후보' (기존과 동일)

실행: python scripts/collect.py            (평소: 최근 7일 기사)
      python scripts/collect.py --days 92  (과거 기사 한꺼번에 채우기: 최근 92일)
      python scripts/collect.py --rebuild  (분류 규칙을 바꾼 뒤: 쌓아 둔 기사 전체를 처음부터 다시 분류)
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_CAND = ROOT / "data" / "candidates.js"
OUT_AUTO = ROOT / "data" / "auto_incidents.js"
INCIDENTS = ROOT / "data" / "incidents.js"
CONFIG = ROOT / "js" / "config.js"
KST = timezone(timedelta(hours=9))
RANGE_START = "2026-09-01"
CAND_KEEP_DAYS = 21
CAND_MAX = 200
MAX_ARTICLES = 40          # 사고 1건에 보관할 기사 수
GROUP_GAP_DAYS = 30        # 같은 기관이라도 마지막 보도 후 30일이 지나면 새 사고로 본다
MATCH_BEFORE_DAYS = 7      # 등록 사고와 같은 사고로 볼 범위: 등록 사고일 7일 전 ~
MATCH_AFTER_DAYS = 60      #                                  ~ 60일 후 보도
UA = "Mozilla/5.0 (compatible; SecurityIncidentTracker/2.0)"

QUERIES = [
    "개인정보 유출",
    "고객정보 유출",
    "회원정보 유출",
    "개인정보 유출 해킹",
    "해킹 정보 유출",
    "해킹 피해 고객",
    "랜섬웨어 감염",
    "랜섬웨어 공격 피해",
    "침해사고 신고",
    "개인정보보호위원회 유출 신고",
    "고객정보 유출 금융감독원 보고",
    "은행 해킹",
    "저축은행 해킹",
    "보험사 해킹 유출",
    "생명 해킹 개인정보 유출",
    "손해보험 해킹 유출",
    "증권사 해킹 유출",
    "카드사 개인정보 유출",
    "공공기관 해킹 개인정보",
    "지자체 개인정보 유출",
    "대학 개인정보 유출",
    "병원 개인정보 유출",
    "쇼핑몰 회원 정보 유출",
    "사이버 공격 서비스 장애 해킹",
]
MUST = ["유출", "해킹", "랜섬웨어", "침해", "뚫렸", "털렸", "탈취", "노출", "사이버 공격", "사이버공격", "해커"]
EXCLUDE = ["美", "中 ", "日 ", "일본", "해외 ", "글로벌", "칼럼", "기고", "사설", "[인터뷰]", "인터뷰", "전망", "동향 보고서",
           "웨비나", "세미나", "훈련", "캠페인", "법안", "개정안", "토론회", "포럼", "컨퍼런스", "채용", "[기자수첩]", "[시론]",
           "[포토]", "주가", "특징주", "관련주", "수혜", "모의해킹", "브리핑", "맞손", "협약", "MOU", "출시", "선보",
           "1년 지났", "1년 만에", "1년만에", "성적표", "과징금", "제재", "징계", "구금고", "보고서", "올해 국내",
           "PoC", "무상", "블로그", "유출 1년", "사태보다", "업무정지", "6년여간", "10년간", "공동 대응", "배상하라", "경고", "시민단체", "홍콩", "미국", "FBI", "CIA", "대만", "영국", "유럽", "북한"]

# ---------------- 기관명 추출 ----------------
ORG_SUFFIX = [
    "저축은행", "은행", "생명", "화재", "손해보험", "손보", "보험", "카드", "증권", "투자증권", "캐피탈", "금융", "금고", "신협",
    "농협", "수협", "자산운용", "페이", "뱅크", "공사", "공단", "재단", "진흥원", "연구원", "연구소", "협회", "공제회", "조합",
    "시청", "군청", "구청", "도청", "교육청", "대학교", "대학", "병원", "의료원", "도서관", "교회", "우체국", "그룹", "전자",
    "텔레콤", "통신", "홀딩스", "쇼핑", "마켓", "컴퍼니", "코리아", "테크", "소프트", "랩스", "게임즈", "건설", "제약",
    "바이오", "항공", "호텔", "택배", "물류", "모빌리티", "닷컴", "센터", "학교", "유치원", "법인", "학원", "몰", "본부",
]
# 알려진 기관명 (접미사로 못 찾는 이름). 등록된 사고의 기관명은 실행 시 자동으로 추가됩니다.
KNOWN_ORGS = ["한전", "쿠팡", "다나와", "컬리", "할리스", "가비아", "더존비즈온", "에프앤가이드", "KT", "SKT", "SK텔레콤",
              "LG유플러스", "강남언니", "무인양품", "플라이빗", "메가커피", "카카오", "네이버", "토스", "인터파크", "예스24", "GS리테일", "롯데카드", "알바몬", "팸텍"]
# 같은 기관의 다른 이름 → 대표 이름 (소문자·기호 제거 후 비교)
ALIASES = {"한전": "한국전력공사", "우체국": "인터넷우체국", "우정사업본부": "인터넷우체국", "skt": "sk텔레콤",
           "우정본부": "인터넷우체국", "스카이라이프": "kt스카이라이프", "nh증권": "nh투자증권", "거래소": "한국거래소", "금투협": "금융투자협회", "올리브영": "cj올리브영",
           "과기인공제회": "과학기술인공제회", "과기공제회": "과학기술인공제회", "과기공": "과학기술인공제회",
           "한투저축은행": "한국투자저축은행", "신한베트남은행": "신한은행베트남법인", "kt스카이라이프": "kt스카이라이프"}
# 기관이 아닌 단어 (규제·수사기관, 업권 통칭 등)
STOP = {
    "개인정보보호위원회", "개인정보위", "개보위", "금융감독원", "금감원", "금융위원회", "금융위", "금융당국", "당국", "정부",
    "과기정통부", "과학기술정보통신부", "한국인터넷진흥원", "인터넷진흥원", "KISA", "경찰", "경찰청", "국가정보원", "국정원",
    "금융보안원", "금보원", "검찰", "국회", "행안부", "행정안전부", "감사원", "공정위",
    "저축은행", "은행", "보험사", "카드사", "증권사", "금융사", "금융회사", "공공기관", "지자체", "대학", "병원", "기업",
    "보험", "증권", "카드", "금융", "생명", "화재", "학교", "교회", "쇼핑몰", "센터", "그룹", "통신", "몰", "업계", "협회",
    "보안업계", "금융권", "은행권", "보험권", "증권가", "카드업계", "보험업계", "공공", "민간", "국내", "해외", "단독", "속보",
    "종합", "이슈", "이슈플러스", "또", "잇단", "연이은", "잇따른", "외부", "내부", "개인정보", "고객정보", "회원정보", "정보",
    "해킹", "유출", "랜섬웨어", "피해", "사고", "공격", "보안", "비상", "사이버", "침해", "고객", "회원", "직원", "임직원",
    "이번엔", "이번에는", "올해", "최근", "결국", "다시", "또다시", "대규모", "수천억", "수백만", "수십만", "AI",
    "콜센터", "고객센터", "데이터센터", "보안센터", "관제센터", "사이버보안센터", "지원센터", "피해지원센터",
    "국무조정실", "국조실", "대통령실", "법무법인", "로펌", "비자", "마스터카드", "체이스", "JP모간", "칼리지보드",
    "포티넷", "포티넷코리아", "신한금융", "금융지주", "중학교", "고등학교", "초등학교", "해외법인", "공공부문", "줄잇", "MMORPG", "본부", "법인", "자회사", "계열사",
    "서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충북", "충남", "전북", "전남", "경북",
    "경남", "제주", "수도권", "지방", "전국",
    "지난해", "작년", "신종", "온라인몰", "취업사이트", "대응센터", "해외송금업체", "대학병원", "CVE", "FIFA",
    "다크웹", "텔레그램", "보름넘게", "신용카드", "이름", "전화번호", "전방위", "공무원", "공무원이", "의료기관", "시술", "코인마켓",
    # 해외 기업·기관 (국내 사고만 다룸)
    "소니", "오라클", "머스크", "도이체뱅크", "아마데우스", "앤트로픽", "오픈AI", "구글", "애플", "마이크로소프트", "MS",
    "메타", "아마존", "테슬라", "엔비디아", "시스코", "닛산", "도요타", "니토리", "오사키전기공업", "산토스항", "디즈니",
    "넷플릭스", "우버", "하버드대학교", "하버드대", "하버드", "캡콤", "닌텐도", "에어비앤비", "삼성전자서비스센터",
}
FOREIGN_MARK = re.compile(r"[日中美英獨佛露]|^[A-Za-z]{5,}$")   # 해외 표기·영문 전용 긴 이름(국내 기관은 대개 한글)
INCIDENT_WORDS = ["유출", "해킹", "고객", "개인정보", "회원", "랜섬웨어", "침해", "서버", "시스템", "홈페이지", "사이버",
                  "외부", "정보", "공격", "피해", "전산", "앱", "누리집"]
PARTICLES = ["에서도", "에서는", "에서", "서도", "으로", "에게", "까지", "마저", "조차", "에도", "에선", "도", "서", "은", "는",
             "이", "가", "을", "를", "의", "에", "와", "과", "측"]
NEGATION = re.compile(r"유출\s*(안\s*돼|안돼|없|되지\s*않|된\s*것\s*없|확인\s*안|정황\s*없)")


def clean_title(t: str) -> str:
    t = re.sub(r"\s+-\s+[^-]+$", "", t)               # " - 언론사" 꼬리
    t = re.sub(r"\s*:\s*[가-힣]{2,4}\s*$", "", t)       # " : 사회" 꼬리
    return t.strip()


def tokens(t: str) -> list[str]:
    t = re.sub(r"[\[\(【<].*?[\]\)】>]", " ", t)        # [단독] (종합) 등
    t = re.sub(r"[,…·ㆍ‥\.\"'‘’“”`!?|/~\-]+", " , ", t)
    return [x for x in t.split() if x]


def strip_particle(tok: str) -> list[str]:
    out = [tok]
    for p in PARTICLES:
        if tok.endswith(p) and len(tok) - len(p) >= 2:
            out.append(tok[: -len(p)])
    return out


def is_orgish(tok: str, known: list[str]) -> bool:
    if FOREIGN_MARK.search(tok) and tok not in known:
        return False
    if tok in STOP or tok.upper() in STOP or re.fullmatch(r"[\d,.만천억명건여%]+", tok):
        return False
    if any(w in tok for w in ("유출", "해킹", "개인정보", "고객정보", "랜섬웨어", "피해", "사고")):
        return False
    if any(tok == k or (len(k) >= 2 and tok.startswith(k)) for k in known):
        return True
    return any(tok.endswith(s) and len(tok) > len(s) for s in ORG_SUFFIX)


def extract_org(title: str, known: list[str]) -> str | None:
    toks = tokens(clean_title(title))
    # "A 이어 B도 …" → 이번 기사의 주인공은 B
    if "이어" in toks and toks.index("이어") <= 4 and toks.index("이어") < len(toks) - 1:   # 제목 앞부분의 '이어'만
        toks = toks[toks.index("이어") + 1:]
    words = [x for x in toks if x != ","]
    # 1) 기관명 접미사·알려진 이름이 있는 첫 단어
    for i, tok in enumerate(toks):
        if tok == ",":
            continue
        forms = strip_particle(tok)
        exact = [f for f in forms if f in known]       # 알려진 이름과 정확히 같은 형태 최우선 ("한전서도" → "한전")
        for cand in exact[:1] + list(reversed(forms)):   # 그다음 조사를 뗀 형태 우선
            if is_orgish(cand, known):
                # "신한은행 베트남법인" 처럼 뒤 단어가 '법인/지점/자회사'면 붙여 준다
                nxt = toks[i + 1] if i + 1 < len(toks) else ""
                if re.search(r"(법인|지점|자회사|계열사)$", nxt):
                    return f"{cand} {strip_particle(nxt)[-1]}"
                return cand
    # 2) 제목 첫 단어 + (쉼표 또는 사고 관련 단어가 바로 뒤따름) → 기관명으로 본다
    if words:
        first = words[0]
        for p in ("에서도", "에서는", "에서", "에선", "서도", "까지", "마저", "조차", "도", "서", "은", "는", "의"):   # '이/가'는 이름 끝일 수 있어 떼지 않음
            if first.endswith(p) and len(first) - len(p) >= 2:
                first = first[: -len(p)]
                break
        after = toks[1] if len(toks) > 1 else ""
        if (2 <= len(first) <= 20 and first not in STOP and first.upper() not in STOP
                and not FOREIGN_MARK.search(first) and not re.search(r"\d", first)
                and not any(w in first for w in INCIDENT_WORDS)
                and not re.search(r"(는|던|된|한|운|인|된|을|를)$", words[0])
                and (after == "," or any(w in after for w in INCIDENT_WORDS))):
            return first
    return None


def org_key(name: str) -> str:
    n = re.sub(r"\(.*?\)", "", name or "")
    n = n.replace("銀", "은행").replace("證", "증권").replace("保", "보험")   # 한투저축銀 → 한투저축은행
    n = re.sub(r"손보$", "손해보험", n)                                         # 예별손보 → 예별손해보험
    n = re.sub(r"주식회사|㈜|\(주\)", "", n).lower()
    n = re.sub(r"[^0-9a-z가-힣]", "", n)
    n = re.sub(r"^sh", "", n)
    return ALIASES.get(n, n).lower()


def same_org(a: str, b: str) -> bool:
    a, b = org_key(a), org_key(b)
    if not a or not b:
        return False
    if a == b:
        return True
    short, long_ = (a, b) if len(a) <= len(b) else (b, a)
    return len(short) >= 3 and short in long_


# ---------------- 자동 분류 ----------------
def classify_type(text: str) -> str:
    if "랜섬웨어" in text:
        return "ransomware"
    if re.search(r"내부자|전\s*직원|퇴사자|직원이\s*(빼|유출)|무단\s*열람", text):
        return "insider"
    if re.search(r"해킹|해커|털렸|털려|사이버\s*공격|외부\s*공격|침해|침입|탈취|뚫|크리덴셜|디도스|DDoS", text):
        return "hacking"
    if re.search(r"노출|설정\s*오류|오류로|실수로|오발송|잘못\s*발송", text):
        return "misconfig"
    if "취약점" in text:
        return "vulnerability"
    if "유출" in text:
        return "privacy_leak"
    return "unknown"


FIN = r"(은행|생명|화재|보험|손보|카드|증권|캐피탈|금융|금고|신협|농협|수협|저축|페이|뱅크|자산운용|에프앤가이드|토스)"
PUB = (r"(공사|공단|시청|군청|구청|도청|교육청|진흥원|연구원|우체국|우정사업|국립|군립|시립|도립|구립|공제회|위원회|정부|"
       r"주민센터|보건소|[가-힣]+(시|군|구|도|부|처|청)$)")


def classify_sector(org: str, text: str) -> str:
    if re.search(FIN, org):
        return "finance"
    if re.search(PUB, org):
        return "public"
    return "enterprise"


def classify_pii_one(text: str) -> str:
    if NEGATION.search(text):
        return "none"
    if re.search(r"유출\s*(가능성|우려|의혹)", text):
        return "possible"
    if re.search(r"개인정보|고객\s*정보|회원\s*정보|정보\s*유출|주민등록|주민번호|연락처|계좌|이력서", text):
        return "confirmed"
    if re.search(r"유출|노출|털렸", text):
        return "possible"
    return None                          # 정보 유출 언급 없음 → 판단 보류


def classify_pii(titles: list[str]) -> str:
    """기사마다 판정한 뒤 가장 많은 쪽 (동률이면 확인 > 가능성 > 없음)"""
    votes = [v for v in (classify_pii_one(t) for t in titles) if v]
    if sum(1 for t in titles if NEGATION.search(t)) >= 2:   # '유출 없다'는 보도가 여럿이면 그쪽을 따른다
        return "none"
    if not votes:
        return "none"
    return max(["confirmed", "possible", "none"], key=lambda k: (votes.count(k), -["confirmed", "possible", "none"].index(k)))


NUM_RE = re.compile(r"((?:\d[\d,]*(?:\.\d+)?\s*[억만천]?\s*)+)(여\s*)?(만\s*)?(명|건)")


LEAK_WORD = re.compile(r"유출|털렸|털려|노출|탈취|빠져나|새어|피해")


def parse_count(title: str) -> tuple[int, bool, str] | None:
    """제목에서 유출 규모(명/건)를 찾는다. 유출을 말하는 제목에서, 맨 앞에 나온 수치를 쓴다.
    (뒤쪽 수치는 '두 달 새 13만건' 같은 업계 누적·다른 사고 수치인 경우가 많다)"""
    if not LEAK_WORD.search(title) or NEGATION.search(title):
        return None
    for m in NUM_RE.finditer(title):
        raw = m.group(1).replace(",", "").replace(" ", "")
        total, cur = 0.0, ""
        for ch in raw:
            if ch.isdigit() or ch == ".":
                cur += ch
            else:
                unit = {"억": 1e8, "만": 1e4, "천": 1e3}[ch]
                total += (float(cur) if cur else 1) * unit
                cur = ""
        total += float(cur) if cur else 0
        if m.group(3):   # "73만여명" 의 '여' 뒤 '만' 같은 드문 표기
            total *= 1e4
        n = int(round(total))
        if n <= 0 or n > 1e9 or re.search(r"\d+\s*차", title[m.start(): m.end() + 1]) \
                or re.match(r"\s*(규모|가입자|교인|회원사|고객사)", title[m.end():]) \
                or re.search(r"(만에|이어|이후|에 이어)", title[m.end(): m.end() + 14]):   # 앞선 다른 사고의 수치   # "교인 7만 명 규모" 같은 조직 규모는 제외
            continue
        return (n, bool(m.group(2)), m.group(4))
    return None


# ---------------- 입출력 ----------------
def gnews_url(q: str, days_back: int = 7) -> str:
    return "https://news.google.com/rss/search?" + urllib.parse.urlencode(
        {"q": f"{q} when:{days_back}d", "hl": "ko", "gl": "KR", "ceid": "KR:ko"})


def fetch(url: str, headers: dict | None = None) -> bytes:
    req = urllib.request.Request(url, headers=dict({"User-Agent": UA}, **(headers or {})))
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read()


def norm_title(t: str) -> str:
    t = clean_title(t)
    t = re.sub(r"[\[\(【].*?[\]\)】]", "", t)
    return re.sub(r"[^0-9a-z가-힣]", "", t.lower())


def norm_url(u: str) -> str:
    u = re.sub(r"^https?://(www\.|m\.|amp\.)?", "", (u or "").strip())
    return re.sub(r"[?#].*$", "", u).rstrip("/")


def read_js_object(path: Path, var: str) -> dict | None:
    if not path.exists():
        return None
    m = re.search(rf"window\.{var}\s*=\s*(\{{.*\}});?\s*$", path.read_text(encoding="utf-8"), re.S)
    try:
        return json.loads(m.group(1)) if m else None
    except json.JSONDecodeError:
        return None


def write_js(path: Path, var: str, comment: str, payload: dict) -> None:
    path.write_text(f"/* {comment} */\nwindow.{var} = {json.dumps(payload, ensure_ascii=False, indent=1)};\n",
                    encoding="utf-8")


def load_registered() -> list[dict]:
    """관리자가 등록한 사고 (Supabase 공개 읽기 → 실패 시 시드 파일)"""
    cfg = CONFIG.read_text(encoding="utf-8") if CONFIG.exists() else ""
    url = re.search(r'SUPABASE_URL:\s*"([^"]*)"', cfg)
    key = re.search(r'SUPABASE_ANON_KEY:\s*"([^"]*)"', cfg)
    if url and key and url.group(1) and key.group(1):
        try:
            api = url.group(1).rstrip("/") + "/rest/v1/incidents?select=id,org_name,occurred_date,disclosed_date,sources"
            rows = json.loads(fetch(api, {"apikey": key.group(1), "Authorization": f"Bearer {key.group(1)}"}))
            print(f"registered (supabase): {len(rows)}")
            return rows
        except Exception as e:
            print(f"[warn] supabase read failed, using seed: {e}", file=sys.stderr)
    if INCIDENTS.exists():
        txt = INCIDENTS.read_text(encoding="utf-8")
        rows = []
        for blk in re.split(r"\n\s*\{\s*\n\s*id:", txt)[1:]:
            g = lambda k: (re.search(rf'{k}:\s*"([^"]*)"', blk) or [None, None])[1]
            rows.append({"id": (re.match(r'\s*"([^"]+)"', blk) or [None, ""])[1], "org_name": g("org_name"),
                         "occurred_date": g("occurred_date"), "disclosed_date": g("disclosed_date"),
                         "sources": [{"url": u} for u in re.findall(r'url:\s*"([^"]+)"', blk)]})
        print(f"registered (seed): {len(rows)}")
        return rows
    return []


def parse_feed(xml: bytes, query: str) -> list[dict]:
    items = []
    for it in ET.fromstring(xml).iter("item"):
        title = (it.findtext("title") or "").strip()
        link = (it.findtext("link") or "").strip()
        src_el = it.find("source")
        publisher = (src_el.text or "").strip() if src_el is not None else ""
        try:
            pub = parsedate_to_datetime(it.findtext("pubDate") or "").astimezone(KST)
        except (TypeError, ValueError):
            pub = datetime.now(KST)
        if not title or not link:
            continue
        if not any(k in title for k in MUST) or any(k in title for k in EXCLUDE):
            continue
        items.append({
            "id": hashlib.sha1(norm_title(title).encode()).hexdigest()[:12],
            "title": title,
            "url": link,
            "source": publisher,
            "published": pub.strftime("%Y-%m-%d %H:%M"),
            "keywords": [k for k in ["유출", "해킹", "랜섬웨어", "침해", "금융", "은행", "공공", "개인정보"] if k in title],
            "query": query,
        })
    return items


def days(a: str, b: str) -> int:
    return (date.fromisoformat(b[:10]) - date.fromisoformat(a[:10])).days


def find_registered(org: str, pub: str, registered: list[dict]) -> dict | None:
    for r in registered:
        if r.get("org_name") and r.get("occurred_date") and same_org(org, r["org_name"]):
            d = days(r["occurred_date"], pub)
            if -MATCH_BEFORE_DAYS <= d <= MATCH_AFTER_DAYS:
                return r
    return None


def to_source(a: dict) -> dict:
    return {"title": clean_title(a["title"]), "publisher": a["source"], "url": a["url"],
            "published_date": a["published"][:10], "published_at": a["published"], "aid": a["id"]}


def build_auto(inc: dict) -> dict:
    """기사 묶음 → 대시보드용 사고 객체 (모든 값은 기사 제목에서 자동 산출)"""
    arts = sorted(inc["sources"], key=lambda s: s["published_at"], reverse=True)[:MAX_ARTICLES]
    text = " ".join(s["title"] for s in arts)
    first = min(s["published_date"] for s in inc["sources"])
    last = max(s["published_at"] for s in inc["sources"])
    t = classify_type(text)
    pii = classify_pii([s["title"] for s in arts])
    # 유출 규모: 최근 기사 10건에서 가장 많이 보도된 수치 (동률이면 최신) — 규모가 갱신되면 따라간다
    found = [(parse_count(s["title"]), s) for s in arts[:10]]
    found = [(c, s) for c, s in found if c]
    count = None
    if found and pii != "none":
        freq = {}
        for c, s in found:
            freq[c[0]] = freq.get(c[0], 0) + 1
        top = max(freq.values())
        count = next((c, s) for c, s in found if freq[c[0]] == top)
    inc.update({
        "org_sector": classify_sector(inc["org_name"], text),
        "incident_type": t,
        "pii": pii,
        "occurred_date": first,
        "date_basis": "reported",
        "detected_date": None,
        "disclosed_date": first,
        "cause": "언론 보도 기반 자동 분류 — 원인·경위 미확인",
        "cause_status": "investigating",
        "leak_count": count[0][0] if count else None,
        "leak_unit": count[0][2] if count else "명",
        "leak_estimate": bool(count and count[0][1]),
        "leak_note": (f"최신 보도 제목에서 자동 추출한 수치입니다 ({count[1]['publisher']} {count[1]['published_date']}). "
                      "공식 발표로 확인되기 전까지 바뀔 수 있습니다.") if count else
                     "유출 규모가 아직 보도되지 않았습니다.",
        "leaked_items": [],
        "verification": "auto",
        "summary": arts[0]["title"],
        "description": (f"구글 뉴스에서 자동 수집한 보도 {len(inc['sources'])}건을 하나의 사고로 묶었습니다. "
                        f"최신 보도: “{arts[0]['title']}” ({arts[0]['publisher']}). "
                        "관리자 검증 전 항목이므로 세부 사실은 아래 출처 기사에서 확인하세요."),
        "sources": arts,
        "first_seen": inc.get("first_seen") or first,
        "last_seen": last,
        "last_verified": last[:10],
    })
    return inc


def is_reportable(x: dict) -> bool:
    """대시보드 표시 여부: 유출이 확인/의심되고 유출 규모(명·건)가 보도된 사고만"""
    return bool(x.get("leak_count")) and x.get("pii") != "none"


def main() -> int:
    # --days N : 최근 N일 기사를 모은다 (기본 7일, 처음 세팅·누락 복구 때 크게)
    days_back = int(sys.argv[sys.argv.index("--days") + 1]) if "--days" in sys.argv else 7
    now = datetime.now(KST)
    registered = load_registered()
    known = KNOWN_ORGS + [re.sub(r"\s*\(.*?\)", "", r["org_name"]).strip() for r in registered if r.get("org_name")]
    known = sorted({k for k in known if len(k) >= 2}, key=len, reverse=True)
    known_urls = {norm_url(s.get("url")) for r in registered for s in (r.get("sources") or []) if isinstance(s, dict)}

    # --- 1. 뉴스 수집 ---
    articles: dict[str, dict] = {}
    ok = 0
    for q in QUERIES:
        for attempt in range(3):           # 구글이 잠시 막으면(429) 쉬었다가 다시 시도
            try:
                for a in parse_feed(fetch(gnews_url(q, days_back)), q):
                    articles.setdefault(a["id"], a)
                ok += 1
                break
            except Exception as e:  # 한 피드 실패가 전체를 멈추지 않도록
                print(f"[warn] {q} (try {attempt + 1}): {e}", file=sys.stderr)
                time.sleep(5 * (attempt + 1))
        time.sleep(1.5)
    if ok == 0:
        print("[error] 모든 뉴스 피드 수집 실패 — 기존 파일을 유지합니다.", file=sys.stderr)
        return 1
    print(f"feeds ok: {ok}/{len(QUERIES)}, relevant articles: {len(articles)}")

    # --- 2. 관리자 검토용 후보 (기존 형식 유지) ---
    cand_cut = (now - timedelta(days=CAND_KEEP_DAYS)).strftime("%Y-%m-%d")
    old_c = (read_js_object(OUT_CAND, "SIT_CANDIDATES") or {}).get("items", [])
    by_id = {x["id"]: x for x in old_c if x.get("published", "") >= cand_cut}
    for a in articles.values():
        if a["published"] >= cand_cut and norm_url(a["url"]) not in known_urls:
            by_id.setdefault(a["id"], a)
    cand = sorted(by_id.values(), key=lambda x: x["published"], reverse=True)[:CAND_MAX]
    write_js(OUT_CAND, "SIT_CANDIDATES", "자동 수집된 '검토 대기' 후보 (관리자 화면용). scripts/collect.py 가 생성",
             {"generated_at": now.isoformat(timespec="seconds"), "items": cand})

    # --- 3. 자동 사고 (대시보드 표시, 누적) ---
    prev = read_js_object(OUT_AUTO, "SIT_AUTO") or {}
    # 표시 중(incidents) + 규모 미보도로 보류 중(pending)을 함께 이어서 관리
    autos: list[dict] = prev.get("incidents", []) + prev.get("pending", [])
    updates: dict[str, list] = prev.get("updates", {})
    if "--rebuild" in sys.argv:
        # 쌓아 둔 기사를 모두 '새 기사'로 되돌려 처음부터 다시 묶는다 (기관명·규모 규칙이 바뀌었을 때)
        for s in [s for x in autos for s in x["sources"]] + [s for v in updates.values() for s in v]:
            articles.setdefault(s["aid"], {"id": s["aid"], "title": s["title"], "url": s["url"],
                                           "source": s.get("publisher", ""), "published": s["published_at"]})
        autos, updates = [], {}
        print(f"rebuild: re-classifying {len(articles)} articles")
    seen = {s["aid"] for x in autos for s in x["sources"]} | {s["aid"] for v in updates.values() for s in v}

    # 3-1. 관리자가 정식 등록한 사고와 겹치는 자동 사고 → 정식 사고의 '최신 보도'로 이관
    kept = []
    for x in autos:
        reg = find_registered(x["org_name"], x["first_seen"], registered)
        if reg:
            updates.setdefault(reg["id"], []).extend(x["sources"])
            print(f"merged auto → registered: {x['org_name']} → {reg['id']}")
        else:
            kept.append(x)
    autos = kept

    # 3-2. 새 기사 배치
    added, unplaced = 0, 0
    for a in sorted(articles.values(), key=lambda x: x["published"]):
        if a["id"] in seen or a["published"][:10] < RANGE_START or norm_url(a["url"]) in known_urls:
            continue
        org = extract_org(a["title"], known)
        if not org:
            unplaced += 1          # 기관을 특정 못한 기사(일반 동향 등)는 관리자 후보에만 남김
            continue
        src = to_source(a)
        seen.add(a["id"])
        added += 1
        reg = find_registered(org, a["published"], registered)
        if reg:
            updates.setdefault(reg["id"], []).append(src)
            continue
        hit = next((x for x in autos
                    if same_org(org, x["org_name"]) and days(x["last_seen"], a["published"]) <= GROUP_GAP_DAYS), None)
        if hit:
            hit["sources"].append(src)
            hit["last_seen"] = max(hit["last_seen"], a["published"])
        else:
            slug = hashlib.sha1(org_key(org).encode()).hexdigest()[:8]
            autos.append({"id": f"auto-{a['published'][:10]}-{slug}", "org_name": org, "org_subsector": None,
                          "auto": True, "first_seen": a["published"][:10], "last_seen": a["published"], "sources": [src]})

    autos = [build_auto(x) for x in autos]
    autos.sort(key=lambda x: x["last_seen"], reverse=True)
    # ★ 표시 기준: 유출 규모가 보도된 사고만 대시보드에 표시, 나머지는 보류
    shown = [x for x in autos if is_reportable(x)]
    pending = [x for x in autos if not is_reportable(x)]
    for k in list(updates):
        uniq = {s["aid"]: s for s in updates[k]}
        updates[k] = sorted(uniq.values(), key=lambda s: s["published_at"], reverse=True)[:MAX_ARTICLES]

    write_js(OUT_AUTO, "SIT_AUTO",
             "구글 뉴스 자동 수집 사고 (미검증, 대시보드에 '자동 수집' 배지로 표시). scripts/collect.py 가 1시간마다 생성",
             {"generated_at": now.isoformat(timespec="seconds"), "criteria": "leak_count_reported",
              "incidents": shown, "pending": pending, "updates": updates})
    print(f"auto incidents shown: {len(shown)}, pending(no leak size): {len(pending)}, updates on registered: {sum(len(v) for v in updates.values())} "
          f"(new placed this run: {added}, no-org skipped: {unplaced}), candidates: {len(cand)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
