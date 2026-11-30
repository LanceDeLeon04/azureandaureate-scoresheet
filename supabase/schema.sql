-- =====================================================================
-- Mr. & Ms. SCS 2026 : AZURE & AUREATE — Judges' Tabulation System
-- Run this whole file once in the Supabase SQL Editor (same project as
-- the Princess Mood Checker). All objects are prefixed `scs_pageant_`
-- so they never collide with your existing tables.
--
-- Security model: RLS is enabled with NO policies, so the public anon key
-- cannot read or write any table directly. Everything goes through
-- SECURITY DEFINER functions that validate a session token obtained by
-- signing in with the admin passcode or a judge access key.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- Tables ----------------------------------------------------
create table if not exists public.scs_pageant_settings (
  key   text primary key,
  value text not null
);

create table if not exists public.scs_pageant_candidates (
  id                   uuid primary key default gen_random_uuid(),
  number               int  not null,  -- unique per gender: Mr. 1 and Ms. 1 may both exist
  sort_order           int  not null default 0,  -- admin-defined running order (drag & drop)
  name                 text not null,
  gender               text not null check (gender in ('Mr','Ms')),
  program              text,
  year_level           text,
  is_finalist          boolean not null default false,
  people_choice_votes  int not null default 0,
  faculty_choice_votes int not null default 0,
  created_at           timestamptz not null default now()
);

create table if not exists public.scs_pageant_judges (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  access_key text not null unique,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

-- Photos: small cropped JPEG data-URLs (set by the admin). Kept out of the polled snapshots;
-- clients fetch them with scs_pageant_get_photos and refetch only when photo_ver changes.
alter table public.scs_pageant_candidates add column if not exists photo     text;
alter table public.scs_pageant_candidates add column if not exists photo_ver int not null default 0;
alter table public.scs_pageant_judges     add column if not exists photo     text;
alter table public.scs_pageant_judges     add column if not exists photo_ver int not null default 0;

create table if not exists public.scs_pageant_scores (
  id           uuid primary key default gen_random_uuid(),
  judge_id     uuid not null references public.scs_pageant_judges(id)    on delete cascade,
  candidate_id uuid not null references public.scs_pageant_candidates(id) on delete cascade,
  segment      text not null,
  criterion    text not null,
  score        numeric(4,2) not null check (score >= 0 and score <= 10),
  updated_at   timestamptz not null default now(),
  unique (judge_id, candidate_id, segment, criterion)
);

create table if not exists public.scs_pageant_submissions (
  judge_id     uuid not null references public.scs_pageant_judges(id) on delete cascade,
  round        text not null check (round in ('round1','round2','photogenic')),
  submitted_at timestamptz not null default now(),
  primary key (judge_id, round)
);

create table if not exists public.scs_pageant_sessions (
  token      text primary key,
  role       text not null check (role in ('admin','judge')),
  judge_id   uuid references public.scs_pageant_judges(id) on delete cascade,
  expires_at timestamptz not null
);

-- Candidate numbers are unique per category (Mr. 1 and Ms. 1 are allowed). Upgrades older installs.
alter table public.scs_pageant_candidates drop constraint if exists scs_pageant_candidates_number_key;
create unique index if not exists scs_pageant_candidates_gender_number_uq on public.scs_pageant_candidates (gender, number);

-- Admin-defined candidate sequence (older installs: add the column and seed it from gender/number once).
alter table public.scs_pageant_candidates add column if not exists sort_order int not null default 0;
update public.scs_pageant_candidates c set sort_order = s.rn
from (select id, row_number() over (order by gender, number) rn from public.scs_pageant_candidates) s
where c.id = s.id and not exists (select 1 from public.scs_pageant_candidates where sort_order <> 0);

-- Faculty Choice: one single-use voting link per faculty member (admin enters the name only).
create table if not exists public.scs_pageant_faculty_links (
  id           uuid primary key default gen_random_uuid(),
  faculty_name text not null,
  link_token   text not null unique,
  mister_id    uuid references public.scs_pageant_candidates(id) on delete set null,
  miss_id      uuid references public.scs_pageant_candidates(id) on delete set null,
  used_at      timestamptz,
  created_at   timestamptz not null default now()
);

-- Per-part running order: each segment (Production, Business Formal, ...) can have its own candidate sequence.
create table if not exists public.scs_pageant_segment_orders (
  segment       text primary key check (segment in ('production','formal','casual','qa','posture','photogenic')),
  candidate_ids uuid[] not null
);
alter table public.scs_pageant_segment_orders enable row level security;
revoke all on table public.scs_pageant_segment_orders from anon, authenticated;
-- Round 2 parts have no sequence until the Top 3 are determined: drop any stale one.
delete from public.scs_pageant_segment_orders
where segment in ('qa','posture') and not exists (select 1 from public.scs_pageant_candidates where is_finalist);

-- ---------- Lock the tables down -------------------------------------
alter table public.scs_pageant_settings    enable row level security;
alter table public.scs_pageant_candidates  enable row level security;
alter table public.scs_pageant_judges      enable row level security;
alter table public.scs_pageant_scores      enable row level security;
alter table public.scs_pageant_submissions enable row level security;
alter table public.scs_pageant_sessions    enable row level security;
alter table public.scs_pageant_faculty_links enable row level security;

revoke all on table public.scs_pageant_settings    from anon, authenticated;
revoke all on table public.scs_pageant_candidates  from anon, authenticated;
revoke all on table public.scs_pageant_judges      from anon, authenticated;
revoke all on table public.scs_pageant_scores      from anon, authenticated;
revoke all on table public.scs_pageant_submissions from anon, authenticated;
revoke all on table public.scs_pageant_sessions    from anon, authenticated;
revoke all on table public.scs_pageant_faculty_links from anon, authenticated;

-- ---------- Seed settings --------------------------------------------
insert into public.scs_pageant_settings (key, value) values
  ('round1_open',        'false'),
  ('round2_open',        'false'),
  ('photogenic_open',    'false'),
  ('passcode_is_default','true')
on conflict (key) do nothing;

-- DEFAULT ADMIN PASSCODE: ChangeMe-2026   (change it in Settings after first login!)
insert into public.scs_pageant_settings (key, value)
values ('admin_passcode_hash', extensions.crypt('ChangeMe-2026', extensions.gen_salt('bf')))
on conflict (key) do nothing;

-- ---------- Internal helpers -----------------------------------------
create or replace function public.scs_pageant_require_admin(p_token text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (
    select 1 from scs_pageant_sessions
    where token = p_token and role = 'admin' and expires_at > now()
  ) then
    raise exception 'Session expired. Please sign in again.' using errcode = '28000';
  end if;
end $$;

create or replace function public.scs_pageant_require_judge(p_token text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  select s.judge_id into v_id
  from scs_pageant_sessions s
  join scs_pageant_judges j on j.id = s.judge_id
  where s.token = p_token and s.role = 'judge' and s.expires_at > now() and j.is_active;
  if v_id is null then
    raise exception 'Session expired. Please sign in again.' using errcode = '28000';
  end if;
  return v_id;
end $$;

create or replace function public.scs_pageant_new_token()
returns text language sql security definer set search_path = public, extensions as $$
  select encode(extensions.gen_random_bytes(32), 'hex')
$$;

create or replace function public.scs_pageant_gen_key()
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 chars, no 0/O/1/I
  k text := '';
  i int;
begin
  for i in 1..8 loop
    k := k || substr(chars, 1 + (get_byte(extensions.gen_random_bytes(1), 0) % 32), 1);
  end loop;
  return 'SCS-' || substr(k, 1, 4) || '-' || substr(k, 5, 4);
end $$;

create or replace function public.scs_pageant_valid_criterion(p_seg text, p_crit text)
returns boolean language sql immutable as $$
  select exists (
    select 1 from (values
      ('production','stage_presence'), ('production','execution'),
      ('production','teamwork'),       ('production','creativity'),
      ('casual','style'),              ('casual','confidence'),
      ('casual','personality'),        ('casual','stage_presence'),
      ('formal','professionalism'),    ('formal','poise'),
      ('formal','confidence'),         ('formal','polish_fit'),
      ('formal','overall_impact'),
      ('qa','intelligence'),           ('qa','content'),
      ('qa','delivery'),               ('qa','communication'),
      ('posture','posture_elegance'),
      ('photogenic','photogenic')
    ) v(s, c) where s = p_seg and c = p_crit
  )
$$;

create or replace function public.scs_pageant_settings_json()
returns jsonb language sql security definer set search_path = public, extensions as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  from scs_pageant_settings where key <> 'admin_passcode_hash'
$$;

revoke all on function public.scs_pageant_require_admin(text)  from public, anon, authenticated;
revoke all on function public.scs_pageant_require_judge(text)  from public, anon, authenticated;
revoke all on function public.scs_pageant_new_token()          from public, anon, authenticated;
revoke all on function public.scs_pageant_gen_key()            from public, anon, authenticated;
revoke all on function public.scs_pageant_settings_json()      from public, anon, authenticated;

-- ---------- Auth ------------------------------------------------------
create or replace function public.scs_pageant_login_admin(p_passcode text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_hash text; v_token text;
begin
  select value into v_hash from scs_pageant_settings where key = 'admin_passcode_hash';
  if v_hash is null or extensions.crypt(coalesce(p_passcode,''), v_hash) <> v_hash then
    perform pg_sleep(1);  -- slow down guessing
    raise exception 'Incorrect admin passcode.';
  end if;
  delete from scs_pageant_sessions where expires_at < now();
  v_token := scs_pageant_new_token();
  insert into scs_pageant_sessions (token, role, expires_at)
  values (v_token, 'admin', now() + interval '12 hours');
  return jsonb_build_object('token', v_token, 'role', 'admin');
end $$;

create or replace function public.scs_pageant_login_judge(p_key text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_judge scs_pageant_judges; v_token text;
begin
  select * into v_judge from scs_pageant_judges
  where access_key = upper(trim(coalesce(p_key,''))) and is_active;
  if v_judge.id is null then
    perform pg_sleep(1);
    raise exception 'Invalid or inactive access key.';
  end if;
  delete from scs_pageant_sessions where expires_at < now();
  v_token := scs_pageant_new_token();
  insert into scs_pageant_sessions (token, role, judge_id, expires_at)
  values (v_token, 'judge', v_judge.id, now() + interval '12 hours');
  return jsonb_build_object('token', v_token, 'role', 'judge',
                            'judge', jsonb_build_object('id', v_judge.id, 'name', v_judge.name));
end $$;

create or replace function public.scs_pageant_logout(p_token text)
returns void language sql security definer set search_path = public, extensions as $$
  delete from scs_pageant_sessions where token = p_token
$$;

-- ---------- Judge API -------------------------------------------------
create or replace function public.scs_pageant_judge_snapshot(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_judge uuid;
begin
  v_judge := scs_pageant_require_judge(p_token);
  return jsonb_build_object(
    'judge', (select jsonb_build_object('id', id, 'name', name, 'photo_ver', photo_ver) from scs_pageant_judges where id = v_judge),
    'settings', scs_pageant_settings_json(),
    'candidates', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'number', c.number, 'name', c.name, 'gender', c.gender,
        'program', c.program, 'year_level', c.year_level, 'is_finalist', c.is_finalist,
        'photo_ver', c.photo_ver
      ) order by c.sort_order, c.gender, c.number) from scs_pageant_candidates c), '[]'::jsonb),
    'scores', coalesce((
      select jsonb_agg(jsonb_build_object(
        'candidate_id', s.candidate_id, 'segment', s.segment,
        'criterion', s.criterion, 'score', s.score))
      from scs_pageant_scores s where s.judge_id = v_judge), '[]'::jsonb),
    'submissions', coalesce((
      select jsonb_agg(jsonb_build_object('round', round, 'submitted_at', submitted_at))
      from scs_pageant_submissions where judge_id = v_judge), '[]'::jsonb),
    'orders', coalesce((select jsonb_object_agg(o.segment, to_jsonb(o.candidate_ids)) from scs_pageant_segment_orders o
      where o.segment not in ('qa','posture') or exists (select 1 from scs_pageant_candidates where is_finalist)), '{}'::jsonb)
  );
end $$;

create or replace function public.scs_pageant_save_scores(p_token text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_judge uuid; r jsonb; v_seg text; v_crit text; v_round text; v_cand uuid;
  v_score numeric; v_n int := 0;
begin
  v_judge := scs_pageant_require_judge(p_token);
  for r in select value from jsonb_array_elements(p_rows) loop
    v_seg  := r->>'segment';
    v_crit := r->>'criterion';
    v_cand := (r->>'candidate_id')::uuid;

    if not scs_pageant_valid_criterion(v_seg, v_crit) then
      raise exception 'Unknown criterion % / %', v_seg, v_crit;
    end if;

    v_round := case
      when v_seg in ('production','casual','formal') then 'round1'
      when v_seg in ('qa','posture') then 'round2'
      else 'photogenic' end;

    if coalesce((select value from scs_pageant_settings where key = v_round || '_open'), 'false') <> 'true' then
      raise exception 'This round is currently closed by the admin.';
    end if;
    if exists (select 1 from scs_pageant_submissions where judge_id = v_judge and round = v_round) then
      raise exception 'You already submitted this round. Ask the admin to reopen it.';
    end if;
    if v_round = 'round2' and not exists (select 1 from scs_pageant_candidates where id = v_cand and is_finalist) then
      raise exception 'Only finalists can be scored in Round 2.';
    end if;
    if not exists (select 1 from scs_pageant_candidates where id = v_cand) then
      raise exception 'Unknown candidate.';
    end if;

    if r->'score' is null or jsonb_typeof(r->'score') = 'null' then
      delete from scs_pageant_scores
      where judge_id = v_judge and candidate_id = v_cand and segment = v_seg and criterion = v_crit;
    else
      v_score := (r->>'score')::numeric;
      if v_score < 0 or v_score > 10 then
        raise exception 'Scores must be between 0 and 10.';
      end if;
      insert into scs_pageant_scores (judge_id, candidate_id, segment, criterion, score, updated_at)
      values (v_judge, v_cand, v_seg, v_crit, v_score, now())
      on conflict (judge_id, candidate_id, segment, criterion)
      do update set score = excluded.score, updated_at = now();
    end if;
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('saved', v_n);
end $$;

create or replace function public.scs_pageant_submit_round(p_token text, p_round text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_judge uuid; v_segs text[]; v_per int; v_cands int; v_need int; v_have int;
begin
  v_judge := scs_pageant_require_judge(p_token);
  if p_round = 'round1' then
    v_segs := array['production','casual','formal']; v_per := 13;
    select count(*) into v_cands from scs_pageant_candidates;
  elsif p_round = 'round2' then
    v_segs := array['qa','posture']; v_per := 5;
    select count(*) into v_cands from scs_pageant_candidates where is_finalist;
  elsif p_round = 'photogenic' then
    v_segs := array['photogenic']; v_per := 1;
    select count(*) into v_cands from scs_pageant_candidates;
  else
    raise exception 'Unknown round.';
  end if;

  if coalesce((select value from scs_pageant_settings where key = p_round || '_open'), 'false') <> 'true' then
    raise exception 'This round is currently closed by the admin.';
  end if;
  if v_cands = 0 then raise exception 'There are no candidates to score for this round.'; end if;

  v_need := v_per * v_cands;
  select count(*) into v_have
  from scs_pageant_scores s
  join scs_pageant_candidates c on c.id = s.candidate_id
  where s.judge_id = v_judge and s.segment = any(v_segs)
    and (p_round <> 'round2' or c.is_finalist);

  if v_have < v_need then
    raise exception 'Incomplete: % of % scores entered. Complete every criterion before submitting.', v_have, v_need;
  end if;

  insert into scs_pageant_submissions (judge_id, round) values (v_judge, p_round)
  on conflict do nothing;
  return jsonb_build_object('submitted', true);
end $$;

-- ---------- Admin API -------------------------------------------------
create or replace function public.scs_pageant_admin_snapshot(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  return jsonb_build_object(
    'settings', scs_pageant_settings_json(),
    -- faculty_choice_votes is derived from the faculty links (one vote per used link)
    'candidates', coalesce((
      select jsonb_agg((to_jsonb(c) - 'photo') || jsonb_build_object('faculty_choice_votes',
        (select count(*) from scs_pageant_faculty_links f where f.mister_id = c.id or f.miss_id = c.id))
        order by c.sort_order, c.gender, c.number) from scs_pageant_candidates c), '[]'::jsonb),
    'judges', coalesce((select jsonb_agg((to_jsonb(j) - 'photo') order by j.created_at) from scs_pageant_judges j), '[]'::jsonb),
    'orders', coalesce((select jsonb_object_agg(o.segment, to_jsonb(o.candidate_ids)) from scs_pageant_segment_orders o
      where o.segment not in ('qa','posture') or exists (select 1 from scs_pageant_candidates where is_finalist)), '{}'::jsonb),
    'faculty_links', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'faculty_name', f.faculty_name, 'link_token', f.link_token,
        'used_at', f.used_at, 'created_at', f.created_at,
        'mister_id', f.mister_id, 'miss_id', f.miss_id) order by f.created_at)
      from scs_pageant_faculty_links f), '[]'::jsonb),
    'scores', coalesce((
      select jsonb_agg(jsonb_build_object(
        'judge_id', s.judge_id, 'candidate_id', s.candidate_id,
        'segment', s.segment, 'criterion', s.criterion, 'score', s.score))
      from scs_pageant_scores s), '[]'::jsonb),
    'submissions', coalesce((
      select jsonb_agg(jsonb_build_object('judge_id', judge_id, 'round', round, 'submitted_at', submitted_at))
      from scs_pageant_submissions), '[]'::jsonb),
    'server_time', now()
  );
end $$;

create or replace function public.scs_pageant_admin_save_candidate(p_token text, p jsonb)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  perform scs_pageant_require_admin(p_token);
  if nullif(p->>'id','') is null then
    insert into scs_pageant_candidates (number, name, gender, program, year_level, sort_order)
    values ((p->>'number')::int, trim(p->>'name'), p->>'gender',
            nullif(trim(p->>'program'),''), nullif(trim(p->>'year_level'),''),
            coalesce((select max(sort_order) from scs_pageant_candidates), 0) + 1)
    returning id into v_id;
  else
    v_id := (p->>'id')::uuid;
    update scs_pageant_candidates set
      number = (p->>'number')::int, name = trim(p->>'name'), gender = p->>'gender',
      program = nullif(trim(p->>'program'),''), year_level = nullif(trim(p->>'year_level'),'')
    where id = v_id;
  end if;
  return v_id;
exception when unique_violation then
  raise exception '% % already exists. Choose another number.', case when p->>'gender' = 'Mr' then 'Mr.' else 'Ms.' end, p->>'number';
end $$;

-- Admin: set the running order of candidates (array of candidate ids, first = first on stage).
create or replace function public.scs_pageant_admin_reorder_candidates(p_token text, p_ids uuid[])
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  update scs_pageant_candidates c set sort_order = o.ord
  from unnest(p_ids) with ordinality as o(id, ord)
  where c.id = o.id;
end $$;

-- Admin: set (or clear, with an empty array) the running order for one segment.
create or replace function public.scs_pageant_admin_set_segment_order(p_token text, p_segment text, p_ids uuid[])
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_ids uuid[];
begin
  perform scs_pageant_require_admin(p_token);
  v_ids := p_ids;
  -- Round 2 parts (Q&A, Posture) are sequenced only once the Top 3 per category are determined, and only for them.
  if p_segment in ('qa','posture') then
    if not exists (select 1 from scs_pageant_candidates where is_finalist) then
      delete from scs_pageant_segment_orders where segment = p_segment;
      if coalesce(array_length(p_ids, 1), 0) > 0 then
        raise exception 'The Top 3 have not been determined yet. Advance finalists before setting the Q&A / Posture sequence.';
      end if;
      return;
    end if;
    select coalesce(array_agg(x.id order by x.ord), '{}') into v_ids
    from unnest(p_ids) with ordinality as x(id, ord)
    where x.id in (select id from scs_pageant_candidates where is_finalist);
  end if;
  if coalesce(array_length(v_ids, 1), 0) = 0 then
    delete from scs_pageant_segment_orders where segment = p_segment;
  else
    insert into scs_pageant_segment_orders (segment, candidate_ids) values (p_segment, v_ids)
    on conflict (segment) do update set candidate_ids = excluded.candidate_ids;
  end if;
end $$;

create or replace function public.scs_pageant_admin_delete_candidate(p_token text, p_id uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  delete from scs_pageant_candidates where id = p_id;
end $$;

create or replace function public.scs_pageant_admin_create_judge(p_token text, p_name text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_key text; v_id uuid;
begin
  perform scs_pageant_require_admin(p_token);
  if length(trim(coalesce(p_name,''))) = 0 then raise exception 'Judge name is required.'; end if;
  loop
    v_key := scs_pageant_gen_key();
    exit when not exists (select 1 from scs_pageant_judges where access_key = v_key);
  end loop;
  insert into scs_pageant_judges (name, access_key) values (trim(p_name), v_key) returning id into v_id;
  return jsonb_build_object('id', v_id, 'access_key', v_key);
end $$;

create or replace function public.scs_pageant_admin_regen_key(p_token text, p_judge uuid)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_key text;
begin
  perform scs_pageant_require_admin(p_token);
  loop
    v_key := scs_pageant_gen_key();
    exit when not exists (select 1 from scs_pageant_judges where access_key = v_key);
  end loop;
  update scs_pageant_judges set access_key = v_key where id = p_judge;
  delete from scs_pageant_sessions where judge_id = p_judge;  -- kick old sessions
  return v_key;
end $$;

create or replace function public.scs_pageant_admin_update_judge(p_token text, p_judge uuid, p_name text, p_active boolean)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  update scs_pageant_judges set name = trim(p_name), is_active = p_active where id = p_judge;
  if not p_active then delete from scs_pageant_sessions where judge_id = p_judge; end if;
end $$;

create or replace function public.scs_pageant_admin_delete_judge(p_token text, p_judge uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  delete from scs_pageant_judges where id = p_judge;  -- cascades scores/submissions/sessions
end $$;

create or replace function public.scs_pageant_admin_set_setting(p_token text, p_key text, p_value text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  if p_key not in ('round1_open','round2_open','photogenic_open') then
    raise exception 'Setting not allowed: %', p_key;
  end if;
  insert into scs_pageant_settings (key, value) values (p_key, p_value)
  on conflict (key) do update set value = excluded.value;
end $$;

create or replace function public.scs_pageant_admin_set_finalists(p_token text, p_ids uuid[])
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  -- A changed Top 3 (or none) invalidates any Round 2 running order.
  if exists (select 1 from scs_pageant_candidates where is_finalist <> (id = any(coalesce(p_ids, '{}')))) then
    delete from scs_pageant_segment_orders where segment in ('qa','posture');
  end if;
  update scs_pageant_candidates set is_finalist = (id = any(p_ids)) where id is not null;
end $$;

create or replace function public.scs_pageant_admin_set_votes(p_token text, p_cand uuid, p_people int, p_faculty int)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  update scs_pageant_candidates
  set people_choice_votes = greatest(0, coalesce(p_people, 0))  -- p_faculty ignored: Faculty Choice comes from links
  where id = p_cand;
end $$;

create or replace function public.scs_pageant_admin_reopen(p_token text, p_judge uuid, p_round text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  delete from scs_pageant_submissions where judge_id = p_judge and round = p_round;
end $$;

create or replace function public.scs_pageant_admin_change_passcode(p_token text, p_new text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  if length(coalesce(p_new,'')) < 8 then raise exception 'Passcode must be at least 8 characters.'; end if;
  update scs_pageant_settings set value = extensions.crypt(p_new, extensions.gen_salt('bf'))
  where key = 'admin_passcode_hash';
  update scs_pageant_settings set value = 'false' where key = 'passcode_is_default';
end $$;

create or replace function public.scs_pageant_admin_clear_scores(p_token text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  delete from scs_pageant_scores where id is not null;
  delete from scs_pageant_submissions where judge_id is not null;
  update scs_pageant_candidates set is_finalist = false where id is not null;
  delete from scs_pageant_segment_orders where segment in ('qa','posture');
  update scs_pageant_faculty_links set mister_id = null, miss_id = null, used_at = null where id is not null;  -- keep links, reset their votes
end $$;

-- ---------- Photos ----------------------------------------------------
-- Admin: set (or clear with null/empty) a candidate or judge photo.
create or replace function public.scs_pageant_admin_set_photo(p_token text, p_kind text, p_id uuid, p_photo text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_photo text := nullif(p_photo, '');
begin
  perform scs_pageant_require_admin(p_token);
  if v_photo is not null and (v_photo !~ '^data:image/(jpeg|png|webp);base64,' or length(v_photo) > 400000) then
    raise exception 'Invalid or too-large image.';
  end if;
  if p_kind = 'candidate' then
    update scs_pageant_candidates set photo = v_photo, photo_ver = photo_ver + 1 where id = p_id;
  elsif p_kind = 'judge' then
    update scs_pageant_judges set photo = v_photo, photo_ver = photo_ver + 1 where id = p_id;
  else
    raise exception 'Unknown photo target.';
  end if;
end $$;

-- Admin: all photos. Judge: all candidate photos + their own.
create or replace function public.scs_pageant_get_photos(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_judge uuid; v_is_admin boolean;
begin
  select exists (select 1 from scs_pageant_sessions where token = p_token and role = 'admin' and expires_at > now())
    into v_is_admin;
  if not v_is_admin then v_judge := scs_pageant_require_judge(p_token); end if;
  return jsonb_build_object(
    'candidates', coalesce((select jsonb_object_agg(id::text, photo) from scs_pageant_candidates where photo is not null), '{}'::jsonb),
    'judges', coalesce((select jsonb_object_agg(id::text, photo) from scs_pageant_judges
                        where photo is not null and (v_is_admin or id = v_judge)), '{}'::jsonb)
  );
end $$;


-- ---------- Faculty Choice links --------------------------------------
-- Admin: create a link from a faculty name only.
create or replace function public.scs_pageant_admin_create_faculty_link(p_token text, p_name text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_tok text; v_id uuid;
begin
  perform scs_pageant_require_admin(p_token);
  if length(trim(coalesce(p_name,''))) = 0 then raise exception 'Faculty name is required.'; end if;
  v_tok := encode(extensions.gen_random_bytes(24), 'hex');  -- 192-bit, unguessable
  insert into scs_pageant_faculty_links (faculty_name, link_token) values (trim(p_name), v_tok)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'link_token', v_tok);
end $$;

-- Reset: keep the link/key, clear its vote and "used" status so it can be used again.
create or replace function public.scs_pageant_admin_reset_faculty_link(p_token text, p_id uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  perform scs_pageant_require_admin(p_token);
  update scs_pageant_faculty_links set mister_id = null, miss_id = null, used_at = null where id = p_id;
end $$;

-- Keys are never deleted from the app any more (older installs may still have this function).
drop function if exists public.scs_pageant_admin_delete_faculty_link(text, uuid);

-- Public (the link token is the credential): what the faculty member sees.
create or replace function public.scs_pageant_faculty_info(p_link text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v scs_pageant_faculty_links;
begin
  select * into v from scs_pageant_faculty_links where link_token = coalesce(p_link,'');
  if v.id is null then
    perform pg_sleep(1);
    raise exception 'This voting link is not valid.';
  end if;
  if v.used_at is not null then
    return jsonb_build_object('faculty_name', v.faculty_name, 'used', true, 'candidates', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'faculty_name', v.faculty_name, 'used', false,
    'candidates', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'number', c.number, 'name', c.name, 'gender', c.gender,
        'program', c.program, 'year_level', c.year_level, 'photo_ver', c.photo_ver
      ) order by c.sort_order, c.gender, c.number) from scs_pageant_candidates c), '[]'::jsonb),
    'photos', coalesce((select jsonb_object_agg(id::text, photo) from scs_pageant_candidates where photo is not null), '{}'::jsonb)
  );
end $$;

-- Public: cast the one-time vote (1 Mister + 1 Miss). Atomic; a link can never vote twice.
create or replace function public.scs_pageant_faculty_vote(p_link text, p_mister uuid, p_miss uuid)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v scs_pageant_faculty_links;
begin
  select * into v from scs_pageant_faculty_links where link_token = coalesce(p_link,'') for update;
  if v.id is null then
    perform pg_sleep(1);
    raise exception 'This voting link is not valid.';
  end if;
  if v.used_at is not null then raise exception 'This link has already been used.'; end if;
  if not exists (select 1 from scs_pageant_candidates where id = p_mister and gender = 'Mr') then
    raise exception 'Please choose one Mister candidate.';
  end if;
  if not exists (select 1 from scs_pageant_candidates where id = p_miss and gender = 'Ms') then
    raise exception 'Please choose one Miss candidate.';
  end if;
  update scs_pageant_faculty_links
  set mister_id = p_mister, miss_id = p_miss, used_at = now()
  where id = v.id;
  return jsonb_build_object('voted', true, 'faculty_name', v.faculty_name);
end $$;

-- ---------- Expose only the public entry points to the API ----------
grant execute on function public.scs_pageant_login_admin(text)                         to anon, authenticated;
grant execute on function public.scs_pageant_login_judge(text)                         to anon, authenticated;
grant execute on function public.scs_pageant_logout(text)                              to anon, authenticated;
grant execute on function public.scs_pageant_judge_snapshot(text)                      to anon, authenticated;
grant execute on function public.scs_pageant_save_scores(text, jsonb)                  to anon, authenticated;
grant execute on function public.scs_pageant_submit_round(text, text)                  to anon, authenticated;
grant execute on function public.scs_pageant_admin_snapshot(text)                      to anon, authenticated;
grant execute on function public.scs_pageant_admin_save_candidate(text, jsonb)         to anon, authenticated;
grant execute on function public.scs_pageant_admin_delete_candidate(text, uuid)        to anon, authenticated;
grant execute on function public.scs_pageant_admin_create_judge(text, text)            to anon, authenticated;
grant execute on function public.scs_pageant_admin_regen_key(text, uuid)               to anon, authenticated;
grant execute on function public.scs_pageant_admin_update_judge(text, uuid, text, boolean) to anon, authenticated;
grant execute on function public.scs_pageant_admin_delete_judge(text, uuid)            to anon, authenticated;
grant execute on function public.scs_pageant_admin_set_setting(text, text, text)       to anon, authenticated;
grant execute on function public.scs_pageant_admin_set_finalists(text, uuid[])         to anon, authenticated;
grant execute on function public.scs_pageant_admin_set_votes(text, uuid, int, int)     to anon, authenticated;
grant execute on function public.scs_pageant_admin_reopen(text, uuid, text)            to anon, authenticated;
grant execute on function public.scs_pageant_admin_change_passcode(text, text)         to anon, authenticated;
grant execute on function public.scs_pageant_admin_clear_scores(text)                  to anon, authenticated;
grant execute on function public.scs_pageant_admin_set_photo(text, text, uuid, text)   to anon, authenticated;
grant execute on function public.scs_pageant_get_photos(text)                          to anon, authenticated;
grant execute on function public.scs_pageant_admin_create_faculty_link(text, text)     to anon, authenticated;
grant execute on function public.scs_pageant_admin_reset_faculty_link(text, uuid)      to anon, authenticated;
grant execute on function public.scs_pageant_faculty_info(text)                        to anon, authenticated;
grant execute on function public.scs_pageant_faculty_vote(text, uuid, uuid)            to anon, authenticated;
grant execute on function public.scs_pageant_admin_reorder_candidates(text, uuid[]) to anon, authenticated;
grant execute on function public.scs_pageant_admin_set_segment_order(text, text, uuid[]) to anon, authenticated;
