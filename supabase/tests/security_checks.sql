-- Run in Supabase SQL Editor after applying migrations. Read-only assertions; raises on unsafe grants/policies.
do $$
begin
  if (select column_default from information_schema.columns where table_schema='public' and table_name='schedule' and column_name='coach_name') not like '%Уточняется%' then raise exception 'schedule.coach_name default is missing/corrupt'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass) then raise exception 'profiles RLS is disabled'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.applications'::regclass) then raise exception 'applications RLS is disabled'; end if;
  if has_table_privilege('anon', 'public.applications', 'select') or has_table_privilege('anon', 'public.applications', 'insert') then raise exception 'anon has applications table privilege'; end if;
  if has_table_privilege('authenticated', 'public.applications', 'insert') then raise exception 'authenticated can insert applications directly'; end if;
  if exists (select 1 from pg_policies where schemaname='public' and tablename='applications' and roles && array['anon']::name[]) then raise exception 'anon has an applications policy'; end if;
  if exists (select 1 from pg_policies where schemaname='public' and tablename='profiles' and cmd='INSERT' and roles && array['authenticated']::name[]) then raise exception 'authenticated can insert profiles'; end if;
  if has_table_privilege('authenticated', 'public.profiles', 'insert') then raise exception 'authenticated has direct INSERT privilege on profiles'; end if;
  if has_function_privilege('anon', 'public.consume_application_rate_limit(text,integer)', 'execute') then raise exception 'anon can consume/tamper with application rate limit'; end if;
  if has_function_privilege('authenticated', 'public.consume_application_rate_limit(text,integer)', 'execute') then raise exception 'authenticated can consume/tamper with application rate limit'; end if;
  if (select prosecdef from pg_proc where oid = 'public.guard_profile_role()'::regprocedure) then raise exception 'role guard must run as invoker, not definer'; end if;
  if not (select prosecdef from pg_proc where oid = 'public.is_admin()'::regprocedure) then raise exception 'is_admin must be security definer to read profile under RLS'; end if;
  if not exists (select 1 from pg_proc where oid = 'public.bootstrap_confirmed_admin(uuid,text)'::regprocedure and prosecdef) then raise exception 'trusted bootstrap RPC is missing or not SECURITY DEFINER'; end if;
  if has_table_privilege('service_role', 'public.profiles', 'update') then raise exception 'service_role has broad direct UPDATE on profiles'; end if;
  if has_function_privilege('anon', 'public.bootstrap_confirmed_admin(uuid,text)', 'execute') then raise exception 'anon can execute ADMIN bootstrap RPC'; end if;
  if has_function_privilege('authenticated', 'public.bootstrap_confirmed_admin(uuid,text)', 'execute') then raise exception 'authenticated can execute ADMIN bootstrap RPC'; end if;
  if not has_function_privilege('service_role', 'public.bootstrap_confirmed_admin(uuid,text)', 'execute') then raise exception 'service_role cannot execute ADMIN bootstrap RPC'; end if;
  if position('app_metadata' in pg_get_functiondef('public.is_admin()'::regprocedure)) = 0 then raise exception 'is_admin must require protected app_metadata role'; end if;
  if position('ADMIN' in pg_get_functiondef('public.is_admin()'::regprocedure)) = 0 or position('profiles' in pg_get_functiondef('public.is_admin()'::regprocedure)) = 0 then raise exception 'is_admin must also require ADMIN in profiles'; end if;
  if not exists (select 1 from pg_trigger where tgrelid='public.profiles'::regclass and tgname='guard_profile_role' and not tgisinternal) then raise exception 'profiles ADMIN role guard trigger is missing'; end if;
  if exists (select 1 from information_schema.role_table_grants where table_schema='auth' and table_name='users' and grantee in ('anon','authenticated') and privilege_type in ('UPDATE','INSERT')) then raise exception 'browser roles may modify auth.users app metadata'; end if;
  if has_table_privilege('service_role', 'public.profiles', 'update') then raise exception 'service_role has broad direct UPDATE on profiles; use bootstrap RPC'; end if;
  if has_function_privilege('anon', 'public.bootstrap_confirmed_admin(uuid,text)', 'execute') then raise exception 'anon can execute ADMIN bootstrap RPC'; end if;
  if has_function_privilege('authenticated', 'public.bootstrap_confirmed_admin(uuid,text)', 'execute') then raise exception 'authenticated can execute ADMIN bootstrap RPC'; end if;
  if not has_function_privilege('service_role', 'public.bootstrap_confirmed_admin(uuid,text)', 'execute') then raise exception 'service_role cannot execute ADMIN bootstrap RPC'; end if;
  if not (select prosecdef from pg_proc where oid = 'public.bootstrap_confirmed_admin(uuid,text)'::regprocedure) then raise exception 'ADMIN bootstrap RPC must be SECURITY DEFINER'; end if;
  raise notice 'Security privilege/policy assertions passed, including the two-factor ADMIN predicate and profile role guard. Test USER/ADMIN JWT behavior separately using the checklist in supabase/README.md.';
end $$;
