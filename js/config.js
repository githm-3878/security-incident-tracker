/*
 * 환경 설정
 * ------------------------------------------------------------------
 * SUPABASE_URL / SUPABASE_ANON_KEY 를 채우면 대시보드가 Supabase DB 에서
 * 사고 데이터를 읽습니다. 비워두면 data/incidents.js(시드 데이터)를 사용합니다.
 *
 * ※ anon key 는 "공개용" 키라서 웹페이지에 넣어도 됩니다.
 *    (읽기 권한만 열려 있도록 supabase/schema.sql 의 RLS 정책이 막아줍니다)
 * ※ service_role key 나 개인 액세스 토큰(sbp_...)은 절대 여기에 넣지 마세요.
 */
window.SIT_CONFIG = {
  SUPABASE_URL: "https://kehkxvcgwjvaajehibxz.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtlaGt4dmNnd2p2YWFqZWhpYnh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4ODIzMjUsImV4cCI6MjExMTQ1ODMyNX0.6iCMnEDGPi_G65Jacy-4YWJep-MON-bZG0IGvVGIDvI",
  TABLE: "incidents",

  // 수집 범위 시작일 — 차트/통계 기준
  RANGE_START: "2026-09-01",

  // 최초 공개 후 이 일수 이내(그리고 발생 30일 이내)인 사고는 카드에 NEW 표시
  NEW_DAYS: 7
};
