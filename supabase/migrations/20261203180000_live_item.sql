alter table public.live_room add column if not exists item_name text not null default '';
alter table public.live_room add column if not exists high_bidder uuid;
alter table public.live_room add column if not exists sold_to uuid;
alter table public.live_room add column if not exists sold_id text not null default '';

update public.live_room
set price = 0,
    item_name = '',
    high_bidder = null,
    sold_to = null,
    sold_id = '',
    messages = '[]'::jsonb,
    updated_at = now()
where lot_id = '042';

create or replace function public.place_live_bid(lot text, next_price numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_price numeric;
  current_messages jsonb;
  room_on boolean;
  room_item text;
  room_sold uuid;
  room_sale text;
  bidder_name text;
  shown_name text;
  v_body text;
  v_id text;
begin
  if auth.uid() is null then
    raise exception 'yetkisiz';
  end if;

  if lot is distinct from '042' then
    raise exception 'geçersiz lot';
  end if;

  select price, messages, on_air, item_name, sold_to, sold_id
  into current_price, current_messages, room_on, room_item, room_sold, room_sale
  from public.live_room
  where lot_id = lot
  for update;

  if current_price is null
     or coalesce(room_on, false) is not true
     or coalesce(trim(room_item), '') = '' then
    return jsonb_build_object(
      'accepted', false,
      'price', coalesce(current_price, 0),
      'messages', coalesce(current_messages, '[]'::jsonb),
      'item_name', coalesce(room_item, ''),
      'sold_to', room_sold,
      'sold_id', coalesce(room_sale, '')
    );
  end if;

  if next_price is null or next_price < current_price + 101 then
    return jsonb_build_object(
      'accepted', false,
      'price', current_price,
      'messages', current_messages,
      'item_name', room_item,
      'sold_to', room_sold,
      'sold_id', coalesce(room_sale, '')
    );
  end if;

  select name into bidder_name from public.profiles where id = auth.uid();
  bidder_name := coalesce(nullif(trim(bidder_name), ''), 'Üye');
  if position(' ' in bidder_name) > 0 then
    shown_name := split_part(bidder_name, ' ', 1) || ' ' || left(split_part(bidder_name, ' ', 2), 1) || '.';
  else
    shown_name := left(bidder_name, 40);
  end if;

  v_body := '₺' || reverse(regexp_replace(reverse(trunc(next_price)::bigint::text), '(\d{3})(?=\d)', '\1.', 'g')) || ' teklif verdi.';
  v_id := 'c-' || floor(extract(epoch from clock_timestamp()) * 1000)::text;

  current_messages := coalesce(current_messages, '[]'::jsonb) || jsonb_build_array(
    jsonb_build_object('id', v_id, 'name', shown_name, 'body', v_body)
  );

  select coalesce(jsonb_agg(elem order by ord), '[]'::jsonb)
  into current_messages
  from (
    select elem, ord
    from jsonb_array_elements(current_messages) with ordinality as t(elem, ord)
    where ord > jsonb_array_length(current_messages) - 8
  ) kept;

  update public.live_room
  set price = next_price,
      messages = current_messages,
      high_bidder = auth.uid(),
      updated_at = now()
  where lot_id = lot;

  return jsonb_build_object(
    'accepted', true,
    'price', next_price,
    'messages', current_messages,
    'item_name', room_item,
    'sold_to', room_sold,
    'sold_id', coalesce(room_sale, '')
  );
end;
$$;

revoke all on function public.place_live_bid(text, numeric) from public;
grant execute on function public.place_live_bid(text, numeric) to authenticated;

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

  if coalesce(next_on, false) then
    update public.live_room
    set on_air = true,
        price = 0,
        item_name = '',
        high_bidder = null,
        sold_to = null,
        sold_id = '',
        messages = '[]'::jsonb,
        updated_at = now()
    where lot_id = '042';
  else
    update public.live_room
    set on_air = false,
        updated_at = now()
    where lot_id = '042';
  end if;
end;
$$;

revoke all on function public.set_live_broadcast(boolean) from public;
grant execute on function public.set_live_broadcast(boolean) to authenticated;

create or replace function public.open_live_item(label text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_email text;
  caller_admin boolean;
  trimmed text;
  room_on boolean;
begin
  if auth.uid() is null then
    raise exception 'yetkisiz';
  end if;

  select lower(email) into caller_email from auth.users where id = auth.uid();
  select is_admin into caller_admin from public.profiles where id = auth.uid();

  if coalesce(caller_admin, false) is not true and caller_email is distinct from 'ahmet@turkopal.com' then
    raise exception 'yetkisiz';
  end if;

  trimmed := left(regexp_replace(coalesce(trim(label), ''), '\s+', ' ', 'g'), 80);
  select on_air into room_on from public.live_room where lot_id = '042' for update;

  if coalesce(room_on, false) is not true or trimmed = '' then
    return jsonb_build_object('accepted', false, 'price', 0, 'messages', '[]'::jsonb, 'item_name', '', 'sold_to', null, 'sold_id', '');
  end if;

  update public.live_room
  set item_name = trimmed,
      price = 0,
      high_bidder = null,
      sold_to = null,
      sold_id = '',
      messages = '[]'::jsonb,
      updated_at = now()
  where lot_id = '042';

  return jsonb_build_object(
    'accepted', true,
    'price', 0,
    'messages', '[]'::jsonb,
    'item_name', trimmed,
    'sold_to', null,
    'sold_id', ''
  );
end;
$$;

revoke all on function public.open_live_item(text) from public;
grant execute on function public.open_live_item(text) to authenticated;

create or replace function public.sell_live_item()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_email text;
  caller_admin boolean;
  room_price numeric;
  room_item text;
  winner uuid;
  winner_name text;
  winner_phone text;
  winner_address text;
  order_id text;
  order_row jsonb;
  notice_row jsonb;
  shown_address text;
begin
  if auth.uid() is null then
    raise exception 'yetkisiz';
  end if;

  select lower(email) into caller_email from auth.users where id = auth.uid();
  select is_admin into caller_admin from public.profiles where id = auth.uid();

  if coalesce(caller_admin, false) is not true and caller_email is distinct from 'ahmet@turkopal.com' then
    raise exception 'yetkisiz';
  end if;

  select price, item_name, high_bidder
  into room_price, room_item, winner
  from public.live_room
  where lot_id = '042'
  for update;

  if winner is null or coalesce(room_price, 0) < 101 or coalesce(trim(room_item), '') = '' then
    return jsonb_build_object(
      'accepted', false,
      'reason', 'nobid',
      'price', coalesce(room_price, 0),
      'messages', '[]'::jsonb,
      'item_name', coalesce(room_item, ''),
      'sold_to', null,
      'sold_id', ''
    );
  end if;

  select name, phone, address
  into winner_name, winner_phone, winner_address
  from public.profiles
  where id = winner;

  winner_name := coalesce(nullif(trim(winner_name), ''), 'Üye');
  shown_address := trim(both from winner_name || ' · ' || coalesce(winner_phone, '')) || E'\n' || coalesce(winner_address, '');
  order_id := 'SP' || right(floor(extract(epoch from clock_timestamp()) * 1000)::text, 6);

  order_row := jsonb_build_object(
    'id', order_id,
    'createdAt', floor(extract(epoch from clock_timestamp()) * 1000),
    'total', room_price,
    'address', shown_address,
    'status', 'Hazırlanıyor',
    'invoice', jsonb_build_object(
      'kind', 'bireysel',
      'company', '',
      'taxOffice', '',
      'taxNumber', '',
      'address', ''
    ),
    'lines', jsonb_build_array(jsonb_build_object(
      'title', room_item,
      'detail', 'Canlı mezat',
      'qty', 1,
      'price', room_price
    ))
  );

  notice_row := jsonb_build_object(
    'id', 'satis-' || order_id,
    'title', 'Canlı mezatı kazandın',
    'body', room_item || ' sana ' || trunc(room_price)::text || ' TL tutarla satıldı.',
    'at', floor(extract(epoch from clock_timestamp()) * 1000),
    'read', false,
    'link', jsonb_build_object('screen', 'siparis', 'id', order_id)
  );

  insert into public.bags (user_id)
  values (winner)
  on conflict (user_id) do nothing;

  update public.bags
  set orders = jsonb_build_array(order_row) || coalesce(orders, '[]'::jsonb),
      notices = jsonb_build_array(notice_row) || coalesce(notices, '[]'::jsonb)
  where user_id = winner;

  update public.live_room
  set item_name = '',
      price = 0,
      high_bidder = null,
      sold_to = winner,
      sold_id = order_id,
      messages = '[]'::jsonb,
      updated_at = now()
  where lot_id = '042';

  return jsonb_build_object(
    'accepted', true,
    'price', 0,
    'messages', '[]'::jsonb,
    'item_name', '',
    'sold_to', winner,
    'sold_id', order_id
  );
end;
$$;

revoke all on function public.sell_live_item() from public;
grant execute on function public.sell_live_item() to authenticated;
