-- =====================================================================
-- SECURITY INCIDENT TRACKER — Supabase 스키마
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 Run 하면 됩니다.
-- (다시 실행해도 안전하도록 IF NOT EXISTS / OR REPLACE 사용)
-- =====================================================================

create table if not exists public.incidents (
  id               text primary key,
  org_name         text not null,
  org_sector       text not null check (org_sector in ('finance','public','enterprise')),
  org_subsector    text,
  incident_type    text not null check (incident_type in ('privacy_leak','ransomware','hacking','vulnerability','insider','misconfig','unknown')),
  pii              text not null default 'none' check (pii in ('confirmed','possible','none')),

  -- 날짜: 발생일과 보도일을 분리해서 저장
  occurred_date    date not null,                       -- 발생일 또는 (발생일 미공개 시) 인지일
  date_basis       text not null default 'occurred' check (date_basis in ('occurred','detected')),
  detected_date    date,                                -- 기관이 사고를 인지한 날
  disclosed_date   date,                                -- 최초 공개(보도/공지)일

  cause            text,                                -- 확인된 원인만
  cause_status     text not null default 'investigating' check (cause_status in ('confirmed','investigating')),

  leak_count       bigint check (leak_count is null or leak_count >= 0),  -- NULL = 미공개 (추정치 입력 금지)
  leak_unit        text not null default '명' check (leak_unit in ('명','건')),
  leak_estimate    boolean not null default false,      -- 기관이 '약/추정'으로 밝힌 경우만 true
  leak_note        text,
  leaked_items     text[] not null default '{}',

  verification     text not null default 'press' check (verification in ('official','press','investigating')),
  summary          text,
  description      text,
  sources          jsonb not null default '[]'::jsonb   -- [{url,title,publisher,published_date}]
                   check (jsonb_typeof(sources) = 'array' and jsonb_array_length(sources) >= 1),
  last_verified    date not null default current_date,

  -- 중복 방지 키: 같은 기관 + 같은 날짜는 하나의 사고 (아래 트리거가 자동 계산)
  dedupe_key       text,

  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint disclosed_after_occurred check (disclosed_date is null or date_basis = 'detected' or disclosed_date >= occurred_date)
);

create unique index if not exists incidents_dedupe_key_uq on public.incidents (dedupe_key);
create index if not exists incidents_occurred_idx on public.incidents (occurred_date desc);
create index if not exists incidents_sector_idx on public.incidents (org_sector);
create index if not exists incidents_type_idx on public.incidents (incident_type);

-- updated_at 자동 갱신 + dedupe_key 계산 (기관명 정규화 + 날짜)
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.dedupe_key := regexp_replace(lower(regexp_replace(new.org_name, '\(.*?\)', '', 'g')), '[^0-9a-z가-힣]', '', 'g')
                    || ':' || to_char(new.occurred_date, 'YYYY-MM-DD');
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  return new;
end $$;
drop trigger if exists trg_incidents_touch on public.incidents;
create trigger trg_incidents_touch before insert or update on public.incidents
  for each row execute function public.touch_updated_at();

-- 관리자 목록 (여기에 등록된 이메일만 쓰기 가능)
create table if not exists public.admin_users (
  email text primary key,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where email = (auth.jwt() ->> 'email'));
$$;

-- RLS: 누구나 읽기, 관리자만 쓰기
alter table public.incidents enable row level security;
alter table public.admin_users enable row level security;

drop policy if exists "incidents read" on public.incidents;
create policy "incidents read" on public.incidents for select using (true);

drop policy if exists "incidents admin insert" on public.incidents;
create policy "incidents admin insert" on public.incidents for insert to authenticated with check (public.is_admin());

drop policy if exists "incidents admin update" on public.incidents;
create policy "incidents admin update" on public.incidents for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "incidents admin delete" on public.incidents;
create policy "incidents admin delete" on public.incidents for delete to authenticated using (public.is_admin());

-- admin_users 는 본인 확인용 읽기만 허용 (추가/삭제는 SQL Editor 에서)
drop policy if exists "admin self read" on public.admin_users;
create policy "admin self read" on public.admin_users for select to authenticated using (email = (auth.jwt() ->> 'email'));

-- 관리자 등록 예시 (본인 이메일로 바꿔 실행):
-- insert into public.admin_users (email) values ('you@example.com') on conflict do nothing;
