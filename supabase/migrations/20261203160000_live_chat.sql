create or replace function public.send_live_message(note text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_price numeric;
  current_messages jsonb;
  bidder_name text;
  shown_name text;
  trimmed text;
  v_id text;
begin
  if auth.uid() is null then
    raise exception 'yetkisiz';
  end if;

  select price, messages into current_price, current_messages
  from public.live_room
  where lot_id = '042'
  for update;

  if current_price is null then
    raise exception 'yayın yok';
  end if;

  trimmed := left(regexp_replace(coalesce(trim(note), ''), '\s+', ' ', 'g'), 120);
  if trimmed = '' then
    return jsonb_build_object('accepted', false, 'price', current_price, 'messages', current_messages);
  end if;

  select name into bidder_name from public.profiles where id = auth.uid();
  bidder_name := coalesce(nullif(trim(bidder_name), ''), 'Üye');
  if position(' ' in bidder_name) > 0 then
    shown_name := split_part(bidder_name, ' ', 1) || ' ' || left(split_part(bidder_name, ' ', 2), 1) || '.';
  else
    shown_name := left(bidder_name, 40);
  end if;

  v_id := 'm-' || floor(extract(epoch from clock_timestamp()) * 1000)::text;
  current_messages := coalesce(current_messages, '[]'::jsonb) || jsonb_build_array(
    jsonb_build_object('id', v_id, 'name', shown_name, 'body', trimmed)
  );

  select coalesce(jsonb_agg(elem order by ord), '[]'::jsonb)
  into current_messages
  from (
    select elem, ord
    from jsonb_array_elements(current_messages) with ordinality as t(elem, ord)
    where ord > jsonb_array_length(current_messages) - 8
  ) kept;

  update public.live_room
  set messages = current_messages,
      updated_at = now()
  where lot_id = '042';

  return jsonb_build_object('accepted', true, 'price', current_price, 'messages', current_messages);
end;
$$;

revoke all on function public.send_live_message(text) from public;
grant execute on function public.send_live_message(text) to authenticated;

update public.live_room
set messages = coalesce((
  select jsonb_agg(elem order by ord)
  from jsonb_array_elements(messages) with ordinality as t(elem, ord)
  where coalesce(elem->>'id', '') not in ('c1', 'c2', 'c3', 'c4')
), '[]'::jsonb),
    updated_at = now()
where lot_id = '042';
