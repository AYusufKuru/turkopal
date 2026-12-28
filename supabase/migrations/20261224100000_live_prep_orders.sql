-- Yayın hazırlığı, başlangıç fiyatı, sipariş durum geçmişi ve ürün seçerek yayın planlama.
-- İkinci kez çalıştırılabilir, var olan veriyi silmez.

-- 1) Sipariş durum geçmişi: müşteri hangi adımın ne zaman olduğunu görür.

alter table public.orders add column if not exists history jsonb not null default '[]'::jsonb;

-- Eski siparişlerde yalnız bilinen zamanlar yazılır, uydurma saat eklenmez.
update public.orders
set history = jsonb_build_array(jsonb_build_object('status', 'Hazırlanıyor', 'at', public.to_ms(created_at)))
  || case
       when status = 'Teslim edildi' and delivered_at is not null
         then jsonb_build_array(jsonb_build_object('status', status, 'at', public.to_ms(delivered_at)))
       else '[]'::jsonb
     end
where history = '[]'::jsonb;

create or replace function public.order_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.history := jsonb_build_array(jsonb_build_object('status', new.status, 'at', public.to_ms(new.created_at)));
  elsif new.status is distinct from old.status then
    new.history := old.history || jsonb_build_array(jsonb_build_object('status', new.status, 'at', public.now_ms()));
  end if;
  return new;
end;
$$;
drop trigger if exists order_history on public.orders;
create trigger order_history before insert or update of status on public.orders
  for each row execute function public.order_history();

create or replace function public.order_json(o public.orders)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', o.id, 'createdAt', public.to_ms(o.created_at), 'total', o.total, 'shipping', o.shipping,
    'address', o.address, 'status', o.status, 'invoice', o.invoice, 'lines', o.lines, 'source', o.source,
    'carrier', o.carrier, 'trackingNo', o.tracking_no, 'deliveredAt', public.to_ms(o.delivered_at),
    'request', o.request, 'history', o.history
  );
$$;

create or replace function public.admin_set_order_status(
  p_order_id text,
  p_status text,
  p_carrier text default null,
  p_tracking text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.orders;
  v_carrier text := left(trim(coalesce(p_carrier, '')), 60);
  v_tracking text := left(trim(coalesce(p_tracking, '')), 60);
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if p_status is null or p_status not in ('Hazırlanıyor', 'Hazır', 'Kargoya verildi', 'Teslim edildi', 'İptal edildi', 'İade edildi') then
    raise exception 'geçersiz durum';
  end if;
  select * into target from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Sipariş bulunamadı.';
  end if;
  if target.status = 'İptal edildi' and p_status <> 'İptal edildi' then
    raise exception 'İptal edilen sipariş yeniden açılamaz.';
  end if;

  update public.orders
  set status = p_status,
      carrier = coalesce(nullif(v_carrier, ''), carrier),
      tracking_no = coalesce(nullif(v_tracking, ''), tracking_no),
      delivered_at = case
        when p_status = 'Teslim edildi' then coalesce(delivered_at, now())
        when p_status = 'İade edildi' then delivered_at
      end,
      request = case
        when p_status = 'İptal edildi' and request->>'status' = 'bekliyor' then request || '{"status": "onaylandı"}'::jsonb
        else request
      end
  where id = p_order_id;
  if p_status = 'İptal edildi' and target.status <> 'İptal edildi' then
    perform public.move_stock(target.lines, 1);
  end if;
  if target.status = p_status and v_tracking in ('', target.tracking_no) then
    return;
  end if;
  -- "Kargoya verildi" kayıtta aynı kalır, müşteriye "Yola çıktı" diye gösterilir.
  perform public.notify_user(
    target.user_id, 'durum-' || p_order_id || '-' || public.now_ms(), 'Siparişin güncellendi',
    p_order_id || ' durumu: ' || case when p_status = 'Kargoya verildi' then 'Yola çıktı' else p_status end || '.'
      || case when v_tracking <> '' then ' Takip no: ' || trim(v_carrier || ' ' || v_tracking) || '.' else '' end,
    jsonb_build_object('screen', 'siparis', 'id', p_order_id)
  );
end;
$$;

-- Yöneticiye giden bildirim, yönetim ekranındaki ilgili bölümü açar.
create or replace function public.notify_admins(p_id text, p_title text, p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  manager uuid;
  v_section text := case split_part(p_id, '-', 1)
    when 'lot' then 'mezatlar'
    when 'talep' then 'talepler'
    when 'sikayet' then 'sikayetler'
    else 'siparisler'
  end;
begin
  for manager in select id from public.profiles where is_admin loop
    perform public.notify_user(
      manager, p_id, p_title, p_body, jsonb_build_object('screen', 'yonetim', 'bolum', v_section)
    );
  end loop;
end;
$$;

-- 2) Canlı yayındaki ürünün başlangıç fiyatı, açıklaması ve görseli

alter table public.live_room add column if not exists opening numeric(14, 0) not null default 0;
alter table public.live_room add column if not exists item_about text not null default '';
alter table public.live_room add column if not exists image_path text;
alter table public.live_room add column if not exists image_key text not null default '';
grant select (opening, item_about, image_path, image_key) on public.live_room to anon, authenticated;

alter table public.live_shows add column if not exists about text not null default '';

create or replace function public.live_state(p_accepted boolean, p_reason text default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'accepted', p_accepted,
    'reason', p_reason,
    'price', price,
    'messages', messages,
    'item_name', item_name,
    'sold_id', sold_id,
    'opening', opening,
    'item_about', item_about,
    'image_path', image_path,
    'image_key', image_key
  )
  from public.live_room where lot_id = '042';
$$;

-- Görsel sırayla yeni yüklenen fotoğraftan, seçilen üründen veya planlanan yayından alınır.
-- Fotoğrafı yüklenmemiş hazır ürünler uygulamadaki resmiyle ("urun:..." anahtarı) gösterilir.
create or replace function public.live_image(p_fields jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_path text := public.valid_image(p_fields->>'imagePath');
  found_image jsonb;
begin
  if v_path is not null then
    return jsonb_build_object('path', v_path, 'key', '');
  end if;
  if coalesce(p_fields->>'productId', '') <> '' then
    select jsonb_build_object('path', image_path, 'key', case when image_path is null then 'urun:' || id else '' end)
    into found_image from public.products where id = p_fields->>'productId';
    if found_image is null then
      raise exception 'Seçilen ürün bulunamadı.';
    end if;
    return found_image;
  end if;
  if coalesce(p_fields->>'showId', '') <> '' then
    select jsonb_build_object('path', image_path, 'key', case when image_path is null then image_key else '' end)
    into found_image from public.live_shows where id = p_fields->>'showId';
  end if;
  return found_image;
end;
$$;

create or replace function public.place_live_bid(lot text, next_price numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  room public.live_room;
  problem text;
  last_bid timestamptz;
  v_least numeric;
  base numeric;
begin
  if auth.uid() is null then
    raise exception 'yetkisiz';
  end if;
  if lot is distinct from '042' then
    raise exception 'geçersiz lot';
  end if;
  problem := public.bidder_problem(auth.uid());
  if problem is not null then
    return public.live_state(false, problem);
  end if;

  select * into room from public.live_room where lot_id = '042' for update;
  if not found or not room.on_air or trim(room.item_name) = '' then
    return public.live_state(false, 'kapali');
  end if;
  if room.high_bidder = auth.uid() then
    return public.live_state(false, 'seninki');
  end if;
  -- İlk teklif başlangıç fiyatından verilebilir, sonrakiler en az 101 TL artırır.
  v_least := case when room.price = 0 and room.opening > 0 then room.opening else room.price + 101 end;
  if next_price is null or next_price = 'NaN'::numeric or next_price <> trunc(next_price) or next_price < v_least then
    return public.live_state(false, 'dusuk');
  end if;
  -- Tek seferde en çok 50.000 TL ya da güncel fiyat kadar artırılabilir.
  base := greatest(room.price, room.opening);
  if next_price > base + greatest(50000, base) then
    return public.live_state(false, 'yuksek');
  end if;

  select bid_at into last_bid from public.live_pace where user_id = auth.uid();
  if last_bid > clock_timestamp() - interval '1 second' then
    return public.live_state(false, 'hizli');
  end if;
  insert into public.live_pace (user_id, bid_at) values (auth.uid(), clock_timestamp())
  on conflict (user_id) do update set bid_at = excluded.bid_at;

  insert into public.live_bids (round, user_id, amount) values (room.round, auth.uid(), next_price);
  update public.live_room
  set price = next_price, high_bidder = auth.uid(), updated_at = now()
  where lot_id = '042';
  perform public.live_push_message('c-', public.money_text(next_price) || ' teklif verdi.');
  return public.live_state(true);
end;
$$;

create or replace function public.set_live_broadcast(next_on boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  member uuid;
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if not coalesce(next_on, false) then
    update public.live_room set on_air = false, updated_at = now() where lot_id = '042';
    return;
  end if;

  update public.live_room
  set on_air = true, price = 0, opening = 0, item_name = '', item_about = '', image_path = null, image_key = '',
      high_bidder = null, sold_to = null, sold_id = '', messages = '[]'::jsonb, round = gen_random_uuid(), updated_at = now()
  where lot_id = '042';
  -- Bu saatteki yayına hatırlatma kuranlara haber gider.
  for member in
    select user_id from public.bags
    where exists (
      select 1 from public.live_shows
      where active and starts_at between now() - interval '3 hours' and now() + interval '3 hours'
        and jsonb_typeof(bags.live_reminded) = 'array' and bags.live_reminded ? live_shows.id
    )
  loop
    perform public.notify_user(
      member, 'yayin-' || to_char(now(), 'YYYYMMDDHH24MI'), 'Canlı mezat başladı', 'TURKOPAL yayında. Hemen katıl.',
      jsonb_build_object('screen', 'canli')
    );
  end loop;
end;
$$;

-- Yayını, hazırlanan ürünün başlığı, görseli, içeriği ve başlangıç fiyatıyla açar.
create or replace function public.start_live(p_fields jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := left(regexp_replace(trim(coalesce(p_fields->>'name', '')), '\s+', ' ', 'g'), 80);
  v_image jsonb;
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if char_length(v_name) < 2 then
    raise exception 'Yayın başlığı gerekli.';
  end if;
  if coalesce(p_fields->>'opening', '') !~ '^[1-9][0-9]{0,8}$' then
    raise exception 'Başlangıç fiyatı 0’dan büyük tam sayı olmalı.';
  end if;
  v_image := public.live_image(p_fields);
  perform public.set_live_broadcast(true);
  update public.live_room
  set item_name = v_name, item_about = left(trim(coalesce(p_fields->>'about', '')), 1000),
      opening = (p_fields->>'opening')::numeric,
      image_path = v_image->>'path', image_key = coalesce(v_image->>'key', ''), updated_at = now()
  where lot_id = '042';
  return public.live_state(true);
end;
$$;

-- Yayın sırasında elle açılan sonraki ürün. Başlangıç fiyatı boş bırakılabilir.
drop function if exists public.open_live_item(text);
create or replace function public.open_live_item(label text, p_opening numeric default 0)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  trimmed text := left(regexp_replace(trim(coalesce(label, '')), '\s+', ' ', 'g'), 80);
  v_opening numeric := coalesce(p_opening, 0);
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if v_opening = 'NaN'::numeric or v_opening <> trunc(v_opening) or v_opening < 0 or v_opening > 999999999 then
    raise exception 'Başlangıç fiyatı tam sayı olmalı.';
  end if;
  update public.live_room
  set item_name = trimmed, item_about = '', image_path = null, image_key = '', opening = v_opening,
      price = 0, high_bidder = null, sold_to = null,
      sold_id = '', messages = '[]'::jsonb, round = gen_random_uuid(), updated_at = now()
  where lot_id = '042' and on_air and trimmed <> '';
  return public.live_state(found);
end;
$$;

create or replace function public.sell_live_item()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  room public.live_room;
  winner public.profiles;
  created_id text;
  winner_name text;
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;

  select * into room from public.live_room where lot_id = '042' for update;
  if room.high_bidder is null or room.price <= 0 or trim(room.item_name) = '' then
    return public.live_state(false, 'nobid');
  end if;
  select * into winner from public.profiles where id = room.high_bidder;
  if not found then
    return public.live_state(false, 'nobid');
  end if;
  winner_name := coalesce(nullif(trim(winner.name), ''), 'Üye');
  created_id := public.new_order_id();

  -- Mağaza stoğu değişmez: canlı mezat satışı stoktan bağımsızdır.
  insert into public.orders (id, user_id, source, customer, phone, address, invoice, lines, total)
  values (
    created_id, winner.id, 'canli', winner_name, coalesce(public.clean_phone(winner.phone), winner.phone),
    winner_name || ' · ' || winner.phone || E'\n' || winner.address,
    '{"kind":"bireysel","company":"","taxOffice":"","taxNumber":"","address":""}'::jsonb,
    jsonb_build_array(jsonb_build_object('title', room.item_name, 'detail', 'Canlı mezat', 'qty', 1, 'price', room.price)),
    room.price
  );
  insert into public.live_sales (id, name, price, image_path, image_key)
  values ('satis-' || created_id, room.item_name, room.price, room.image_path, coalesce(nullif(room.image_key, ''), 'stones'));
  perform public.notify_user(
    winner.id, 'satis-' || created_id, 'Canlı mezatı kazandın',
    room.item_name || ' sana ' || public.money_text(room.price) || ' tutarla satıldı.',
    jsonb_build_object('screen', 'siparis', 'id', created_id)
  );

  update public.live_room
  set item_name = '', item_about = '', image_path = null, image_key = '', opening = 0, price = 0,
      high_bidder = null, sold_to = winner.id,
      sold_id = created_id, messages = '[]'::jsonb, round = gen_random_uuid(), updated_at = now()
  where lot_id = '042';
  return public.live_state(true);
end;
$$;

-- 3) Tarihli yayın: ürün seçilebilir, fotoğraf eklenebilir ya da ikisi birden yapılabilir.

create or replace function public.admin_save_show(p_id text, p_fields jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text := nullif(trim(coalesce(p_id, '')), '');
  v_name text := left(trim(coalesce(p_fields->>'name', '')), 120);
  v_about text := left(trim(coalesce(p_fields->>'about', '')), 1000);
  v_starts timestamptz := public.from_ms(p_fields->'startsAt');
  v_image jsonb;
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if char_length(v_name) < 2 or v_starts is null then
    raise exception 'Yayın adı ve zamanı gerekli.';
  end if;
  if coalesce(p_fields->>'opening', '') !~ '^[1-9][0-9]{0,8}$' then
    raise exception 'Açılış fiyatı 0’dan büyük tam sayı olmalı.';
  end if;
  v_image := public.live_image(p_fields - 'showId');
  if v_id is null then
    v_id := 'yayin-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
    insert into public.live_shows (id, name, about, image_path, image_key, opening, starts_at)
    values (
      v_id, v_name, v_about, v_image->>'path', coalesce(nullif(v_image->>'key', ''), 'stones'),
      (p_fields->>'opening')::numeric, v_starts
    );
    return v_id;
  end if;
  update public.live_shows
  set name = v_name, opening = (p_fields->>'opening')::numeric, starts_at = v_starts,
      about = case when p_fields ? 'about' then v_about else about end,
      image_path = case when v_image is null then image_path else v_image->>'path' end,
      image_key = coalesce(nullif(v_image->>'key', ''), image_key)
  where id = v_id;
  if not found then
    raise exception 'Yayın bulunamadı.';
  end if;
  return v_id;
end;
$$;

-- 4) İzinler

do $$
declare
  signature text;
begin
  foreach signature in array array['order_history()', 'notify_admins(text, text, text)', 'live_image(jsonb)', 'live_state(boolean, text)'] loop
    execute 'revoke all on function public.' || signature || ' from public, anon, authenticated';
  end loop;
  foreach signature in array array[
    'start_live(jsonb)', 'open_live_item(text, numeric)', 'place_live_bid(text, numeric)', 'set_live_broadcast(boolean)',
    'sell_live_item()', 'admin_save_show(text, jsonb)', 'admin_set_order_status(text, text, text, text)'
  ] loop
    execute 'revoke all on function public.' || signature || ' from public, anon';
    execute 'grant execute on function public.' || signature || ' to authenticated';
  end loop;
end $$;

notify pgrst, 'reload schema';
