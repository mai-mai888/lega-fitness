-- LEGA FITNESS initial schema. Apply with Supabase CLI after linking to the intended project.
-- No user-facing policy can grant ADMIN; role is assigned by the auth.users trigger.

create extension if not exists pgcrypto with schema extensions;

do $$ begin
  create type public.app_role as enum ('USER', 'ADMIN');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.application_status as enum ('NEW', 'PROCESSING', 'DONE', 'CANCELLED');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 100),
  role public.app_role not null default 'USER',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Roles in user-controlled auth metadata are intentionally ignored.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, role)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 100),
    'USER'::public.app_role
  ) on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users for each row execute function public.handle_new_user();

-- Prevent role changes from client-authenticated requests, including direct REST calls.
create or replace function public.guard_profile_role()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
       and current_user not in ('postgres', 'supabase_admin') then
      new.role := 'USER'::public.app_role;
    end if;
  elsif new.role is distinct from old.role
       and coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
       and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Profile role can only be changed by a trusted operator';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.guard_profile_role() from public, anon, authenticated;
drop trigger if exists guard_profile_role on public.profiles;
create trigger guard_profile_role before insert or update on public.profiles
for each row execute function public.guard_profile_role();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt() -> 'app_metadata' ->> 'role') = 'ADMIN', false)
     and exists (
       select 1 from public.profiles p
       where p.id = (select auth.uid()) and p.role = 'ADMIN'::public.app_role
     );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

create table if not exists public.directions (
  id uuid primary key default extensions.gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,80}$'),
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  duration_minutes smallint check (duration_minutes between 1 and 600),
  image_path text,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.schedule (
  id uuid primary key default extensions.gen_random_uuid(),
  direction_id uuid references public.directions(id) on delete set null,
  direction_name text not null check (char_length(direction_name) between 1 and 120),
  coach_name text not null default 'Уточняется'::text check (char_length(coach_name) <= 120),
  notes text not null default '' check (char_length(notes) <= 1000),
  starts_at timestamptz not null,
  duration_minutes smallint check (duration_minutes between 1 and 600),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pricing (
  id uuid primary key default extensions.gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  price_amount numeric(10,2) check (price_amount >= 0),
  currency text not null default 'RUB' check (currency ~ '^[A-Z]{3}$'),
  duration_label text not null default '' check (char_length(duration_label) <= 120),
  features jsonb not null default '[]'::jsonb check (jsonb_typeof(features) = 'array'),
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.applications (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  name text not null check (char_length(name) between 2 and 100),
  phone text not null check (char_length(phone) between 7 and 32),
  direction_id uuid references public.directions(id) on delete set null,
  direction_name text not null check (char_length(direction_name) between 1 and 120),
  preferred_contact_time text not null check (char_length(preferred_contact_time) between 1 and 80),
  consent_given boolean not null default false check (consent_given),
  consent_at timestamptz not null default now(),
  consent_version text not null default '2026-12-18',
  status public.application_status not null default 'NEW',
  created_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  key text primary key check (key ~ '^[a-z][a-z0-9_.-]{0,99}$'),
  value jsonb not null default '{}'::jsonb,
  is_public boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);

create index if not exists schedule_published_starts_idx on public.schedule (starts_at) where is_published;
create index if not exists pricing_published_sort_idx on public.pricing (sort_order) where is_published;
create index if not exists directions_published_sort_idx on public.directions (sort_order) where is_published;
create index if not exists applications_created_at_idx on public.applications (created_at desc);
create index if not exists applications_user_id_idx on public.applications (user_id) where user_id is not null;

-- The request IP itself is never stored; only a keyed digest is retained briefly.
create table if not exists public.application_rate_limits (
  id bigint generated always as identity primary key,
  key_digest text not null,
  created_at timestamptz not null default now()
);
create index if not exists application_rate_limits_key_time_idx on public.application_rate_limits (key_digest, created_at desc);
alter table public.application_rate_limits enable row level security;
revoke all on public.application_rate_limits from public, anon, authenticated;

create or replace function public.consume_application_rate_limit(p_key_digest text, p_limit integer default 5)
returns boolean language plpgsql security definer set search_path = '' as $$
declare recent_count integer;
begin
  if p_key_digest is null or p_key_digest !~ '^[a-f0-9]{64}$' or p_limit < 1 or p_limit > 20 then
    return false;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_key_digest, 0));
  delete from public.application_rate_limits where created_at < now() - interval '2 days';
  select count(*)::integer into recent_count from public.application_rate_limits
    where key_digest = p_key_digest and created_at > now() - interval '1 hour';
  if recent_count >= p_limit then return false; end if;
  insert into public.application_rate_limits(key_digest) values (p_key_digest);
  return true;
end;
$$;
revoke all on function public.consume_application_rate_limit(text, integer) from public, anon, authenticated;
grant execute on function public.consume_application_rate_limit(text, integer) to service_role;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;
revoke all on function public.touch_updated_at() from public, anon, authenticated;

do $$ declare t text; begin
  foreach t in array array['directions','schedule','pricing','site_settings'] loop
    execute format('drop trigger if exists touch_updated_at on public.%I', t);
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- RLS is enabled on every application-owned table; access is allow-listed.
alter table public.profiles enable row level security;
alter table public.directions enable row level security;
alter table public.schedule enable row level security;
alter table public.pricing enable row level security;
alter table public.applications enable row level security;
alter table public.site_settings enable row level security;

-- Remove any earlier policies before establishing the explicit allow-list.
do $$ declare r record; begin
  for r in select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public' and tablename in ('profiles','directions','schedule','pricing','applications','site_settings')
  loop execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename); end loop;
end $$;

create policy "profiles select self or admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
-- Auth trigger creates profiles; browser roles cannot insert profile rows directly.
-- This closes API paths that attempt an ADMIN insert despite user metadata/claims.

create policy "profiles update self or admin" on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));

create policy "published directions readable" on public.directions for select to anon, authenticated
  using (is_published or (select public.is_admin()));
create policy "admin manages directions" on public.directions for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "published schedule readable" on public.schedule for select to anon, authenticated
  using (is_published or (select public.is_admin()));
create policy "admin manages schedule" on public.schedule for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "published pricing readable" on public.pricing for select to anon, authenticated
  using (is_published or (select public.is_admin()));
create policy "admin manages pricing" on public.pricing for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Deliberately no anon/authenticated policies for applications. Edge Function service role only.
-- Admin can read/update requests; ordinary users cannot read or mutate any application rows.
create policy "admin reads applications" on public.applications for select to authenticated
  using ((select public.is_admin()));
create policy "admin updates applications" on public.applications for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "public settings readable" on public.site_settings for select to anon, authenticated
  using (is_public or (select public.is_admin()));
create policy "admin manages settings" on public.site_settings for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Table privileges complement RLS; never grant application insert to browser roles.
revoke all on public.profiles, public.directions, public.schedule, public.pricing,
  public.applications, public.site_settings from anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.directions, public.schedule, public.pricing, public.site_settings to anon, authenticated;
grant insert, update, delete on public.directions, public.schedule, public.pricing, public.site_settings to authenticated;
grant select, update on public.applications to authenticated;

-- Private media bucket. Public can read objects; only an ADMIN can upload/update/delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('direction-images', 'direction-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "published direction images readable" on storage.objects;
create policy "published direction images readable" on storage.objects for select to anon, authenticated
  using (bucket_id = 'direction-images');
drop policy if exists "admin uploads direction images" on storage.objects;
create policy "admin uploads direction images" on storage.objects for insert to authenticated
  with check (bucket_id = 'direction-images' and (select public.is_admin()));
drop policy if exists "admin updates direction images" on storage.objects;
create policy "admin updates direction images" on storage.objects for update to authenticated
  using (bucket_id = 'direction-images' and (select public.is_admin()))
  with check (bucket_id = 'direction-images' and (select public.is_admin()));
drop policy if exists "admin deletes direction images" on storage.objects;
create policy "admin deletes direction images" on storage.objects for delete to authenticated
  using (bucket_id = 'direction-images' and (select public.is_admin()));

-- First ADMIN bootstrap (trusted operator only; no public signup/role endpoint).
-- Run this block manually in Supabase SQL Editor after the confirmed account exists.
-- Replace the placeholder with the exact confirmed email. Both changes are atomic:
-- if either update fails, the transaction rolls back.
-- begin;
-- do $$
-- declare
--   target_user_id uuid;
--   target_email text := lower('confirmed-admin@example.com');
-- begin
--   select u.id into strict target_user_id
--   from auth.users as u
--   where lower(u.email) = target_email
--     and u.email_confirmed_at is not null;
--
--   update public.profiles as p
--   set role = 'ADMIN'::public.app_role
--   where p.id = target_user_id;
--   if not found then raise exception 'Confirmed account has no profile row'; end if;
--
--   update auth.users as u
--   set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'ADMIN')
--   where u.id = target_user_id
--     and u.email_confirmed_at is not null;
--   if not found then raise exception 'Confirmed Auth user disappeared during bootstrap'; end if;
-- end;
-- $$;
-- commit;
-- Run only as the trusted project owner. Never expose SQL Editor. User-controlled
-- raw_user_meta_data is not used for authorization; only raw_app_meta_data is checked.
