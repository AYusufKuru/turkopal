alter table public.live_room add column if not exists on_air boolean not null default false;

create or replace function public.set_live_broadcast(next_on boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_email text;
  caller_admin boolean;
begin
  if auth.uid() is null then
    raise exception 'yetkisiz';
  end if;

  select lower(email) into caller_email from auth.users where id = auth.uid();
  select is_admin into caller_admin from public.profiles where id = auth.uid();

  if coalesce(caller_admin, false) is not true and caller_email is distinct from 'ahmet@turkopal.com' then
    raise exception 'yetkisiz';
  end if;

  update public.live_room
  set on_air = coalesce(next_on, false),
      updated_at = now()
  where lot_id = '042';
end;
$$;

revoke all on function public.set_live_broadcast(boolean) from public;
grant execute on function public.set_live_broadcast(boolean) to authenticated;
