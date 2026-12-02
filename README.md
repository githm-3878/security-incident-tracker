# SECURITY INCIDENT TRACKER

**Korea Cyber Security Incident Monitor** — 2026년 9월 1일 이후 국내 기업·기관의 개인정보 유출·해킹·랜섬웨어 사고를 출처와 함께 기록하는 보안 인텔리전스 대시보드.

- 대시보드: `index.html`
- 관리자(등록·수정): `admin.html`

## 구조

```
index.html              대시보드
admin.html              관리자 화면 (수동 등록·수정·삭제, 수집 후보 검토)
css/style.css           디자인 시스템 (색상·간격 토큰은 :root 변수)
css/admin.css
js/config.js            Supabase 연결 설정 (비우면 시드 파일 사용)
js/core.js              분류 체계·아이콘·유틸·데이터 모델·검증·중복 탐지·집계
js/components/          화면 컴포넌트
  stats.js              통계 카드 4개
  filters.js            검색·기간·유형·분류·정렬 (URL 해시에 상태 저장)
  feed.js               월별 사고 카드 목록
  charts.js             월별 추이 막대 차트, 유형·분류 분포
  modal.js              사고 상세 (PC 모달 / 모바일 바텀시트, ?id= 딥링크)
js/app.js               대시보드 조립
js/admin.js             관리자 로직
data/incidents.js       사고 데이터 (시드 / DB 장애 시 대체)
data/auto_incidents.js  자동 수집 사고 (구글 뉴스 → 기관별로 묶어 대시보드에 바로 표시, 누적)
data/candidates.js      자동 수집된 '검토 대기' 후보 (관리자 화면용)
scripts/collect.py      뉴스 수집기 (구글 뉴스 RSS → 위 두 파일 생성)
scripts/build_seed_sql.py  incidents.js → supabase/seed.sql 변환
supabase/schema.sql     DB 테이블·중복방지 키·보안 정책(RLS)
.github/workflows/collect.yml  1시간마다 자동 수집
```

빌드 과정이 없습니다. 파일을 더블클릭해 브라우저로 열면 바로 동작하고, GitHub Pages 에 그대로 올리면 배포됩니다.
(React/Next.js 대신 순수 HTML/JS 를 쓴 이유: 이 PC 에 Node.js 가 없고, 빌드 없이 GitHub Pages 에 바로 올릴 수 있어 입문자가 관리하기 쉽기 때문입니다. 화면은 컴포넌트 단위 파일로 나눠 두었습니다.)

## 데이터 원칙

1. 확인되지 않은 사고는 등록하지 않는다. 모든 사고는 출처 URL 이 1개 이상 있어야 한다. 관리자 화면과 DB 가 이를 강제한다.
2. **사고 일자**(`occurred_date`)와 **최초 보도일**(`disclosed_date`)을 따로 저장한다. 발생일이 공개되지 않았으면 기관이 밝힌 인지일을 쓰고 `date_basis = detected` 로 표시한다.
3. 유출 규모가 공개되지 않으면 `leak_count = null` → 화면에 **'미공개'**. 기관이 '약'으로 밝힌 수치만 `leak_estimate = true`.
4. 원인이 확인되지 않으면 `cause_status = investigating` → **'조사 중'**.
5. 같은 사고를 여러 언론이 보도해도 1건으로 관리하고, 출처는 `sources` 에 누적한다. 같은 기관이 14일 이내에 등록됐거나 출처 URL 이 같으면 관리자 화면이 경고하고, DB 의 `dedupe_key`(기관명+날짜)가 중복 저장을 막는다.
6. 확인 상태: `official`(당사자·당국 확인) / `press`(언론 보도만) / `investigating`(피해 범위 조사 중).
7. 다크웹에 게시됐다는 주장만 있고 당사자가 부인한 건은 등록하지 않는다. 수집 범위(9/1) 이전에 발생한 건도 제외한다.

## 새 사고가 생겼을 때 (운영 흐름)

1. **자동 수집 → 바로 표시**: GitHub Actions 가 1시간마다 구글 뉴스에서 보안사고 기사를 모은다.
   - 기사 제목에서 기관명을 찾아 같은 기관 기사를 1건으로 묶고, 유형·분류·유출 규모를 자동 분류해 `data/auto_incidents.js` 에 저장한다.
   - **유출 규모(○○명·○○건)가 보도된 사고만** 대시보드에 '자동 수집 · 미검증' 배지로 표시된다. 규모 없는 기사(예: "해킹 방지 위해 IT 투자 강화")는 `pending`(보류)에 쌓아 두었다가, 나중에 규모가 보도되면 자동으로 표시된다. 새 기사는 같은 사고에 계속 쌓인다(누적).
   - 이미 등록된 사고의 새 기사는 그 사고의 **'최신 보도'** 로 붙는다 (예: 피해 규모가 늘었다는 후속 보도).
   - 기관명을 특정할 수 없는 기사(일반 동향 등)는 대시보드에 올리지 않고 관리자 후보(`data/candidates.js`)에만 남긴다.
   - 잘못 묶이거나 해외 기사가 섞이면 `scripts/collect.py` 의 `EXCLUDE`(제외 단어)·`STOP`(기관 아님)·`ALIASES`(같은 기관 별칭)에 추가한다.
2. **사람이 검토**: `admin.html` 의 '검토 대기 후보'에서 기사 원문을 확인한다.
   - 새 사고라면 → '사고로 등록'을 누르고, 확인된 정보만 채운다. 등록하면 같은 기관의 자동 수집 사고는 화면에서 자동으로 합쳐진다. 구글 뉴스 링크 대신 원문 URL 을 넣는다.
   - 이미 등록된 사고의 후속 보도라면 → '기존 사고에 출처 추가'를 누르고, 규모나 원인이 바뀌었으면 함께 고친다.
3. **반영**
   - DB 연결 후: 저장하는 즉시 대시보드에 반영된다.
   - DB 연결 전: '파일로 내보내기'로 받은 `incidents.js` 를 `data/` 폴더에 덮어쓰고 GitHub 에 push 한다.

## Supabase 연결 (DB)

1. Supabase 에서 프로젝트를 만든 뒤 **SQL Editor** 에서 `supabase/schema.sql` → `supabase/seed.sql` 순서로 실행한다.
2. **회원가입 끄기**: Authentication > Sign In / Providers 에서 "Allow new users to sign up" 을 끈다. 이 서비스에는 회원가입이 없으며, 방문자는 로그인 없이 열람만 한다. (현재 운영 DB 는 꺼져 있음)
3. 관리자 계정 만들기: Authentication > Users 에서 이메일 사용자를 직접 추가하고, SQL Editor 에서 다음을 실행한다.
   `insert into public.admin_users (email) values ('본인 이메일');`
4. Project Settings > API 에서 **Project URL** 과 **anon public key** 를 복사해 `js/config.js` 에 넣는다.
   - anon key 는 공개용이라 웹에 올려도 된다. 읽기만 허용되고, 쓰기는 RLS 정책이 관리자에게만 허용한다.
   - **service_role key 와 개인 액세스 토큰(sbp_...)은 절대 코드에 넣지 않는다.**
5. 헤더의 표시가 `STATIC DATA` 에서 `LIVE DB` 로 바뀌면 연결된 것이다.

## 로컬에서 보기

`index.html` 을 더블클릭하면 된다. 수집기를 직접 돌려보려면 `python scripts/collect.py` 를 실행한다.
