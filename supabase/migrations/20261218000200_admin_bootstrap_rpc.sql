-- Fixes first-ADMIN bootstrap for already-deployed initial_schema installations.
-- The service_role gets EXECUTE on one narrow SECURITY DEFINER RPC, not table UPDATE rights.
create or replace function public.bootstrap_confirmed_admin(p_user_id uuid, p_expected_email text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  actual_email text;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'service_role required';
  end if;
  if p_user_id is null or p_expected_email is null or length(trim(p_expected_email)) = 0 then
    raise exception 'User id and expected email are required';
  end if;

  select lower(u.email) into actual_email
  from auth.users as u
  where u.id = p_user_id
    and u.email_confirmed_at is not null
  for update;

  if actual_email is null or actual_email <> lower(trim(p_expected_email)) then
    raise exception 'User must have the expected confirmed email';
  end if;

  update public.profiles as p
  set role = 'ADMIN'::public.app_role
  where p.id = p_user_id;
  if not found then raise exception 'Profile row not found'; end if;

  update auth.users as u
  set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'ADMIN')
  where u.id = p_user_id
    and u.email_confirmed_at is not null
    and lower(u.email) = lower(trim(p_expected_email));
  if not found then raise exception 'Confirmed Auth user not found during metadata update'; end if;

  -- Confirm both records within the same transaction before reporting success.
  if not exists (
    select 1 from public.profiles p
    where p.id = p_user_id and p.role = 'ADMIN'::public.app_role
  ) then raise exception 'Profile ADMIN role verification failed'; end if;
  if not exists (
    select 1 from auth.users u
    where u.id = p_user_id
      and u.email_confirmed_at is not null
      and lower(u.email) = lower(trim(p_expected_email))
      and u.raw_app_meta_data ->> 'role' = 'ADMIN'
  ) then raise exception 'Protected Auth ADMIN role verification failed'; end if;

  return true;
end;
$$;

-- Remove any broad direct profile privileges from service_role; role changes go through this RPC only.
revoke all on public.profiles from service_role;
revoke all on function public.bootstrap_confirmed_admin(uuid, text) from public, anon, authenticated;
grant execute on function public.bootstrap_confirmed_admin(uuid, text) to service_role;
