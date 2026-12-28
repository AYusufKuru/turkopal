-- Güvenlik ve sipariş düzeltmeleri. Tekrar çalıştırılabilir.
-- Yönetici yetkisi artık yalnız profiles.is_admin alanından gelir, e-postadan gelmez.

-- 1) Üye kendi is_admin alanını değiştiremez, profil satırını silip yeniden ekleyemez.

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name, phone, address, contacts) on public.profiles to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create or replace function public.now_ms()
returns numeric
language sql
volatile
set search_path = public
as $$
  select floor(extract(epoch from clock_timestamp()) * 1000);
$$;

-- 2) Ürün fiyatları sunucuda durur. Görsel ve kategori uygulamanın içinde kalır.

create table if not exists public.products (
  id text primary key,
  name text not null,
  subtitle text not null,
  description text not null,
  price numeric(12, 2) not null check (price > 0),
  unit text not null default 'adet' check (unit in ('adet', 'kg')),
  min_qty integer not null default 1 check (min_qty > 0),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.products enable row level security;
revoke all on public.products from anon, authenticated;
grant select on public.products to anon, authenticated;

drop policy if exists "products readable" on public.products;
create policy "products readable" on public.products for select using (true);

insert into public.products (id, name, subtitle, description, price, unit, min_qty) values
  ('ametist-bileklik', 'Ametist Enerji Bilekliği', '%100 Doğal Taş • El Yapımı', 'El işçiliği ametist taşlarından hazırlanan bileklik. Gün içinde sakinlik ve denge arayanlar için tasarlandı.', 349.90, 'adet', 1),
  ('opal-kolye', 'Opal Doğal Taş Kolye', 'Doğal Opal • Özel Tasarım', 'Doğal opal taşlı kolye. Işığa göre renk değiştiren yüzeyiyle tek parça bir özel tasarım.', 599.90, 'adet', 1),
  ('cakra-bileklik', 'Çakra Denge Bilekliği', '7 Doğal Taş • El Yapımı', 'Yedi doğal taşın bir araya geldiği çakra bilekliği. Lotus detayı el işçiliğiyle tamamlandı.', 399.90, 'adet', 1),
  ('pembe-yuzuk', 'Pembe Kuvars Yüzük', 'Doğal Taş • Ayarlanabilir', 'Pembe kuvars taşlı, ayarlanabilir yüzük. Çiçek motifli gümüş görünümlü çerçevesiyle tek parça.', 449.90, 'adet', 1),
  ('opal-beyaz', 'Beyaz Opal', 'Ham kaya • Kilogram', 'İşlenmemiş beyaz opal kayası. Satış kilogram üzerinden yapılır, en az 10 kg sipariş edilir.', 1000, 'kg', 10),
  ('opal-siyah', 'Siyah Opal', 'Ham kaya • Kilogram', 'İşlenmemiş siyah opal kayası. Satış kilogram üzerinden yapılır, en az 10 kg sipariş edilir.', 1000, 'kg', 10),
  ('opal-ates', 'Ateş Opal', 'Ham kaya • Kilogram', 'İşlenmemiş ateş opal kayası. Satış kilogram üzerinden yapılır, en az 10 kg sipariş edilir.', 1000, 'kg', 10),
  ('opal-mavi', 'Mavi Opal', 'Ham kaya • Kilogram', 'İşlenmemiş mavi opal kayası. Satış kilogram üzerinden yapılır, en az 10 kg sipariş edilir.', 1000, 'kg', 10)
on conflict (id) do nothing;

create or replace function public.admin_save_product(
  p_id text,
  p_name text,
  p_subtitle text,
  p_price numeric,
  p_description text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if char_length(trim(coalesce(p_name, ''))) < 2
     or char_length(trim(coalesce(p_subtitle, ''))) < 2
     or char_length(trim(coalesce(p_description, ''))) < 2 then
    raise exception 'metin kısa';
  end if;
  if p_price is null or not (p_price > 0 and p_price < 10000000) then
    raise exception 'tutar geçersiz';
  end if;

  update public.products
  set name = trim(p_name),
      subtitle = trim(p_subtitle),
      description = trim(p_description),
      price = round(p_price, 2),
      updated_at = now()
  where id = p_id;
  if not found then
    raise exception 'ürün yok';
  end if;
end;
$$;

create or replace function public.admin_set_product_active(p_id text, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  update public.products
  set active = coalesce(p_active, false), updated_at = now()
  where id = p_id;
  if not found then
    raise exception 'ürün yok';
  end if;
end;
$$;

-- 3) Siparişler ayrı tabloda. Üye yalnız kendi siparişini okur, kimse doğrudan yazamaz.

create table if not exists public.orders (
  id text primary key,
  request_id text unique,
  user_id uuid references auth.users (id) on delete set null,
  source text not null default 'magaza' check (source in ('magaza', 'canli')),
  customer text not null default '',
  phone text not null default '',
  address text not null,
  invoice jsonb not null,
  lines jsonb not null,
  total numeric(14, 2) not null,
  status text not null default 'Hazırlanıyor' check (status in ('Hazırlanıyor', 'Hazır', 'Kargoya verildi')),
  created_at timestamptz not null default now()
);

create index if not exists orders_user_idx on public.orders (user_id, created_at desc);
create index if not exists orders_phone_idx on public.orders (phone, created_at desc);

alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;

drop policy if exists "own orders" on public.orders;
create policy "own orders" on public.orders for select using (auth.uid() = user_id);

-- Eski siparişler bags.orders içinden bir kez taşınır. bags.orders silinmez, artık okunmaz.
do $$
begin
  if not exists (select 1 from public.orders) then
    insert into public.orders (id, user_id, source, customer, address, invoice, lines, total, status, created_at)
    select
      case when old.copy_no = 1 then old.order_id else old.order_id || '-' || old.copy_no end,
      old.user_id,
      case when old.item->'lines'->0->>'detail' = 'Canlı mezat' then 'canli' else 'magaza' end,
      coalesce(old.member_name, ''),
      coalesce(old.item->>'address', ''),
      case when jsonb_typeof(old.item->'invoice') = 'object' then old.item->'invoice' else '{"kind":"bireysel","company":"","taxOffice":"","taxNumber":"","address":""}'::jsonb end,
      case when jsonb_typeof(old.item->'lines') = 'array' then old.item->'lines' else '[]'::jsonb end,
      case when jsonb_typeof(old.item->'total') = 'number' then (old.item->>'total')::numeric else 0 end,
      case when old.item->>'status' in ('Hazırlanıyor', 'Hazır', 'Kargoya verildi') then old.item->>'status' else 'Hazırlanıyor' end,
      case when jsonb_typeof(old.item->'createdAt') = 'number' then to_timestamp((old.item->>'createdAt')::numeric / 1000) else now() end
    from (
      select
        bags.user_id,
        profiles.name as member_name,
        elem as item,
        elem->>'id' as order_id,
        row_number() over (partition by elem->>'id' order by bags.user_id) as copy_no
      from public.bags
      left join public.profiles on profiles.id = bags.user_id
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(bags.orders) = 'array' then bags.orders else '[]'::jsonb end
      ) as elem
      where coalesce(elem->>'id', '') <> ''
    ) old;
  end if;
end $$;

create or replace function public.order_json(o public.orders)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'id', o.id,
    'createdAt', floor(extract(epoch from o.created_at) * 1000),
    'total', o.total,
    'address', o.address,
    'status', o.status,
    'invoice', o.invoice,
    'lines', o.lines
  );
$$;

create or replace function public.new_order_id()
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  candidate text;
begin
  loop
    candidate := 'SP' || lpad((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 7))::bit(28)::int % 100000000)::text, 8, '0');
    exit when not exists (select 1 from public.orders where id = candidate);
  end loop;
  return candidate;
end;
$$;

create or replace function public.clean_phone(raw text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  digits text := regexp_replace(coalesce(raw, ''), '\D', '', 'g');
begin
  if char_length(digits) = 12 and left(digits, 2) = '90' then
    digits := substr(digits, 3);
  elsif char_length(digits) = 11 and left(digits, 1) = '0' then
    digits := substr(digits, 2);
  end if;
  if digits !~ '^[2-5][0-9]{9}$' or digits ~ '^(\d)\1{9}$' then
    return null;
  end if;
  return '0' || digits;
end;
$$;

create or replace function public.notify_admins(p_id text, p_title text, p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.bags (user_id)
  select id from public.profiles where is_admin
  on conflict (user_id) do nothing;

  update public.bags
  set notices = jsonb_build_array(jsonb_build_object(
        'id', p_id,
        'title', p_title,
        'body', p_body,
        'at', public.now_ms(),
        'read', false,
        'link', jsonb_build_object('screen', 'yonetim')
      )) || coalesce(notices, '[]'::jsonb)
  where user_id in (select id from public.profiles where is_admin);
end;
$$;

-- Fiyatı ve toplamı sunucu hesaplar. Aynı request_id iki kez gelirse ikinci sipariş açılmaz.
create or replace function public.place_order(
  p_request_id text,
  p_items jsonb,
  p_delivery jsonb,
  p_invoice jsonb,
  p_expected_total numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  existing public.orders;
  created public.orders;
  item record;
  product public.products;
  order_lines jsonb := '[]'::jsonb;
  order_total numeric := 0;
  corporate boolean := p_invoice->>'kind' = 'kurumsal';
  v_name text;
  v_phone text;
  v_address text;
  v_company text := left(trim(coalesce(p_invoice->>'company', '')), 160);
  v_office text := left(trim(coalesce(p_invoice->>'taxOffice', '')), 80);
  v_tax text := regexp_replace(coalesce(p_invoice->>'taxNumber', ''), '\D', '', 'g');
  v_invoice jsonb;
begin
  if p_request_id is null or p_request_id !~ '^[A-Za-z0-9-]{16,64}$' then
    return jsonb_build_object('ok', false, 'message', 'Sipariş gönderilemedi. Tekrar dene.');
  end if;

  perform pg_advisory_xact_lock(hashtext('order:' || p_request_id));
  select * into existing from public.orders where request_id = p_request_id;
  if found then
    if existing.user_id is distinct from caller then
      return jsonb_build_object('ok', false, 'message', 'Sipariş gönderilemedi. Tekrar dene.');
    end if;
    return jsonb_build_object('ok', true, 'order', public.order_json(existing));
  end if;

  if corporate then
    if char_length(v_company) < 2 then
      return jsonb_build_object('ok', false, 'message', 'Firma unvanı gerekli.');
    end if;
    if char_length(v_office) < 2 then
      return jsonb_build_object('ok', false, 'message', 'Vergi dairesi gerekli.');
    end if;
    if char_length(v_tax) not in (10, 11) then
      return jsonb_build_object('ok', false, 'message', 'Vergi numarası 10 veya 11 hane olmalı.');
    end if;
  end if;

  v_name := left(trim(coalesce(case when corporate then v_company else p_delivery->>'name' end, '')), 160);
  v_address := left(trim(coalesce(case when corporate then p_invoice->>'address' else p_delivery->>'address' end, '')), 500);
  v_phone := public.clean_phone(p_delivery->>'phone');

  if char_length(v_name) < 2 then
    return jsonb_build_object('ok', false, 'message', 'Ad soyad en az 2 karakter olmalı.');
  end if;
  if v_phone is null then
    return jsonb_build_object('ok', false, 'message', 'Geçerli bir telefon numarası gir.');
  end if;
  if char_length(v_address) < 10 or v_address !~ '\s' then
    return jsonb_build_object('ok', false, 'message', 'Adres daha ayrıntılı olmalı.');
  end if;

  if jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 50 then
    return jsonb_build_object('ok', false, 'message', 'Sepetin boş.');
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) as elem
    where coalesce(elem->>'qty', '') !~ '^[1-9][0-9]{0,3}$'
  ) then
    return jsonb_build_object('ok', false, 'message', 'Sepetteki adet geçersiz.');
  end if;

  -- Aynı telefondan ve aynı üyeden art arda sipariş yağmasını durdurur.
  perform pg_advisory_xact_lock(hashtext('phone:' || v_phone));
  if (
    select count(*) from public.orders
    where source = 'magaza'
      and created_at > now() - interval '1 hour'
      and (phone = v_phone or (caller is not null and user_id = caller))
  ) >= 5 then
    return jsonb_build_object('ok', false, 'message', 'Kısa sürede çok fazla sipariş verildi. Bir saat sonra tekrar dene.');
  end if;
  if caller is null and (
    select count(*) from public.orders
    where source = 'magaza' and user_id is null and created_at > now() - interval '1 hour'
  ) >= 60 then
    return jsonb_build_object('ok', false, 'message', 'Misafir siparişi şu an alınamıyor. Üye girişiyle tekrar dene.');
  end if;

  for item in
    select elem->>'productId' as product_id, sum((elem->>'qty')::int)::int as qty
    from jsonb_array_elements(p_items) as elem
    group by elem->>'productId'
    order by min(elem->>'productId')
  loop
    select * into product from public.products where id = item.product_id and active for share;
    if not found then
      return jsonb_build_object('ok', false, 'reason', 'catalog', 'message', 'Sepetindeki bir ürün artık satışta değil. Sepetini kontrol et.');
    end if;
    if item.qty < product.min_qty then
      return jsonb_build_object('ok', false, 'message', product.name || ' için en az ' || product.min_qty || ' ' || product.unit || ' sipariş verilebilir.');
    end if;
    order_total := order_total + product.price * item.qty;
    order_lines := order_lines || jsonb_build_array(jsonb_build_object(
      'title', product.name,
      'detail', case when product.unit = 'kg' then item.qty || ' kg' else product.subtitle end,
      'qty', item.qty,
      'price', product.price * item.qty
    ));
  end loop;

  if p_expected_total is null or abs(p_expected_total - order_total) > 0.009 then
    return jsonb_build_object('ok', false, 'reason', 'catalog', 'message', 'Fiyatlar güncellendi. Yeni toplamı kontrol edip tekrar onayla.');
  end if;

  v_invoice := jsonb_build_object(
    'kind', case when corporate then 'kurumsal' else 'bireysel' end,
    'company', case when corporate then v_company else '' end,
    'taxOffice', case when corporate then v_office else '' end,
    'taxNumber', case when corporate then v_tax else '' end,
    'address', case when corporate then v_address else '' end
  );

  insert into public.orders (id, request_id, user_id, source, customer, phone, address, invoice, lines, total)
  values (
    public.new_order_id(), p_request_id, caller, 'magaza', v_name, v_phone,
    v_name || ' · ' || v_phone || E'\n' || v_address, v_invoice, order_lines, order_total
  )
  returning * into created;

  perform public.notify_admins(
    'yeni-' || created.id,
    'Yeni sipariş',
    created.id || ' · ' || v_name || case when caller is null then ' (misafir)' else '' end
  );

  return jsonb_build_object('ok', true, 'order', public.order_json(created));
end;
$$;

-- Misafir siparişinin durumunu, yalnız siparişi veren cihazın bildiği anahtarla okur.
create or replace function public.track_orders(p_request_ids text[])
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'status', status)), '[]'::jsonb)
  from public.orders
  where request_id = any (p_request_ids[1:50]);
$$;

-- Eski yönetici sipariş fonksiyonları bags.orders üstünde çalışıyordu.
drop function if exists public.admin_set_order_status(uuid, text, text);
drop function if exists public.admin_update_order(uuid, text, text);
drop function if exists public.admin_delete_order(uuid, text);

create or replace function public.admin_list_orders()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'userId', o.user_id,
      'name', coalesce(nullif(o.customer, ''), profiles.name, 'Misafir'),
      'order', public.order_json(o)
    ) order by o.created_at desc), '[]'::jsonb)
    from public.orders o
    left join public.profiles on profiles.id = o.user_id
  );
end;
$$;

create or replace function public.admin_set_order_status(p_order_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if p_status is null or p_status not in ('Hazırlanıyor', 'Hazır', 'Kargoya verildi') then
    raise exception 'geçersiz durum';
  end if;
  if not exists (select 1 from public.orders where id = p_order_id) then
    raise exception 'sipariş yok';
  end if;

  update public.orders set status = p_status
  where id = p_order_id and status <> p_status
  returning user_id into owner;

  if owner is null then
    return;
  end if;

  insert into public.bags (user_id) values (owner) on conflict (user_id) do nothing;
  update public.bags
  set notices = jsonb_build_array(jsonb_build_object(
        'id', 'durum-' || p_order_id || '-' || public.now_ms(),
        'title', 'Siparişin güncellendi',
        'body', p_order_id || ' durumu: ' || p_status || '.',
        'at', public.now_ms(),
        'read', false,
        'link', jsonb_build_object('screen', 'siparis', 'id', p_order_id)
      )) || coalesce(notices, '[]'::jsonb)
  where user_id = owner;
end;
$$;

create or replace function public.admin_update_order(p_order_id text, p_address text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if char_length(trim(coalesce(p_address, ''))) < 3 then
    raise exception 'adres kısa';
  end if;
  update public.orders set address = trim(p_address) where id = p_order_id;
  if not found then
    raise exception 'sipariş yok';
  end if;
end;
$$;

create or replace function public.admin_delete_order(p_order_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  delete from public.orders where id = p_order_id;
end;
$$;

create or replace function public.admin_list_directory()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'userId', profiles.id,
      'name', profiles.name,
      'email', users.email,
      'isAdmin', profiles.is_admin,
      'orderCount', (select count(*) from public.orders o where o.user_id = profiles.id),
      'packages', coalesce(bags.packages, '[]'::jsonb),
      'cart', coalesce(bags.cart, '[]'::jsonb),
      'favorites', coalesce(bags.favorites, '[]'::jsonb)
    ) order by profiles.name), '[]'::jsonb)
    from public.profiles
    join auth.users as users on users.id = profiles.id
    left join public.bags as bags on bags.user_id = profiles.id
  );
end;
$$;

-- 4) Canlı mezat: e-postaya bağlı yetki kalktı, teklif ve mesaj hızı sınırlandı,
--    kazananın kimliği dışarı kapandı.

revoke all on public.live_room from anon, authenticated;
grant select (lot_id, price, messages, updated_at, on_air, item_name, sold_id)
  on public.live_room to anon, authenticated;

create table if not exists public.live_pace (
  user_id uuid primary key references auth.users (id) on delete cascade,
  bid_at timestamptz,
  chat_at timestamptz
);
alter table public.live_pace enable row level security;
revoke all on public.live_pace from anon, authenticated;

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
    'sold_id', sold_id
  )
  from public.live_room where lot_id = '042';
$$;

create or replace function public.live_push_message(p_prefix text, p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  member_name text;
  shown_name text;
  next_messages jsonb;
begin
  select trim(name) into member_name from public.profiles where id = auth.uid();
  member_name := regexp_replace(coalesce(nullif(member_name, ''), 'Üye'), '\s+', ' ', 'g');
  if position(' ' in member_name) > 0 then
    shown_name := left(split_part(member_name, ' ', 1), 40) || ' ' || left(split_part(member_name, ' ', 2), 1) || '.';
  else
    shown_name := left(member_name, 40);
  end if;

  select messages || jsonb_build_array(jsonb_build_object(
    'id', p_prefix || replace(gen_random_uuid()::text, '-', ''),
    'name', shown_name,
    'body', p_body
  ))
  into next_messages
  from public.live_room where lot_id = '042';

  update public.live_room
  set messages = (
        select coalesce(jsonb_agg(elem order by ord), '[]'::jsonb)
        from jsonb_array_elements(next_messages) with ordinality as t(elem, ord)
        where ord > jsonb_array_length(next_messages) - 8
      ),
      updated_at = now()
  where lot_id = '042';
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
  last_bid timestamptz;
begin
  if auth.uid() is null then
    raise exception 'yetkisiz';
  end if;
  if lot is distinct from '042' then
    raise exception 'geçersiz lot';
  end if;

  select * into room from public.live_room where lot_id = '042' for update;

  if not found or not room.on_air or trim(room.item_name) = '' then
    return public.live_state(false, 'kapali');
  end if;
  if next_price is null or next_price = 'NaN'::numeric or next_price <> trunc(next_price)
     or next_price < room.price + 101 then
    return public.live_state(false, 'dusuk');
  end if;
  -- Tek seferde en çok 50.000 TL ya da güncel fiyat kadar artırılabilir.
  if next_price > room.price + greatest(50000, room.price) then
    return public.live_state(false, 'yuksek');
  end if;

  select bid_at into last_bid from public.live_pace where user_id = auth.uid();
  if last_bid > clock_timestamp() - interval '1 second' then
    return public.live_state(false, 'hizli');
  end if;
  insert into public.live_pace (user_id, bid_at) values (auth.uid(), clock_timestamp())
  on conflict (user_id) do update set bid_at = excluded.bid_at;

  update public.live_room
  set price = next_price, high_bidder = auth.uid(), updated_at = now()
  where lot_id = '042';

  perform public.live_push_message(
    'c-',
    '₺' || reverse(regexp_replace(reverse(next_price::bigint::text), '(\d{3})(?=\d)', '\1.', 'g')) || ' teklif verdi.'
  );
  return public.live_state(true);
end;
$$;

create or replace function public.send_live_message(note text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  room public.live_room;
  trimmed text := left(regexp_replace(trim(coalesce(note, '')), '\s+', ' ', 'g'), 120);
  last_chat timestamptz;
begin
  if auth.uid() is null then
    raise exception 'yetkisiz';
  end if;

  select * into room from public.live_room where lot_id = '042' for update;
  if not found or not room.on_air then
    return public.live_state(false, 'kapali');
  end if;
  if trimmed = '' then
    return public.live_state(false, 'bos');
  end if;

  select chat_at into last_chat from public.live_pace where user_id = auth.uid();
  if last_chat > clock_timestamp() - interval '2 seconds' then
    return public.live_state(false, 'hizli');
  end if;
  insert into public.live_pace (user_id, chat_at) values (auth.uid(), clock_timestamp())
  on conflict (user_id) do update set chat_at = excluded.chat_at;

  perform public.live_push_message('m-', trimmed);
  return public.live_state(true);
end;
$$;

create or replace function public.set_live_broadcast(next_on boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;

  if coalesce(next_on, false) then
    update public.live_room
    set on_air = true, price = 0, item_name = '', high_bidder = null, sold_to = null,
        sold_id = '', messages = '[]'::jsonb, updated_at = now()
    where lot_id = '042';
  else
    update public.live_room set on_air = false, updated_at = now() where lot_id = '042';
  end if;
end;
$$;

create or replace function public.open_live_item(label text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  trimmed text := left(regexp_replace(trim(coalesce(label, '')), '\s+', ' ', 'g'), 80);
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;

  update public.live_room
  set item_name = trimmed, price = 0, high_bidder = null, sold_to = null,
      sold_id = '', messages = '[]'::jsonb, updated_at = now()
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
  if room.high_bidder is null or room.price < 101 or trim(room.item_name) = '' then
    return public.live_state(false, 'nobid');
  end if;

  select * into winner from public.profiles where id = room.high_bidder;
  if not found then
    return public.live_state(false, 'nobid');
  end if;
  winner_name := coalesce(nullif(trim(winner.name), ''), 'Üye');
  created_id := public.new_order_id();

  insert into public.orders (id, user_id, source, customer, phone, address, invoice, lines, total)
  values (
    created_id, winner.id, 'canli', winner_name, winner.phone,
    winner_name || ' · ' || winner.phone || E'\n' || winner.address,
    '{"kind":"bireysel","company":"","taxOffice":"","taxNumber":"","address":""}'::jsonb,
    jsonb_build_array(jsonb_build_object('title', room.item_name, 'detail', 'Canlı mezat', 'qty', 1, 'price', room.price)),
    room.price
  );

  insert into public.bags (user_id) values (winner.id) on conflict (user_id) do nothing;
  update public.bags
  set notices = jsonb_build_array(jsonb_build_object(
        'id', 'satis-' || created_id,
        'title', 'Canlı mezatı kazandın',
        'body', room.item_name || ' sana ' || trunc(room.price)::text || ' TL tutarla satıldı.',
        'at', public.now_ms(),
        'read', false,
        'link', jsonb_build_object('screen', 'siparis', 'id', created_id)
      )) || coalesce(notices, '[]'::jsonb)
  where user_id = winner.id;

  update public.live_room
  set item_name = '', price = 0, high_bidder = null, sold_to = winner.id,
      sold_id = created_id, messages = '[]'::jsonb, updated_at = now()
  where lot_id = '042';
  return public.live_state(true);
end;
$$;

-- 5) Tasarım talepleri ve görselleri.

create table if not exists public.design_requests (
  id text primary key,
  request_id text not null unique,
  user_id uuid references auth.users (id) on delete set null,
  image_path text not null,
  color text not null,
  qty integer not null check (qty >= 500),
  note text not null default '',
  name text not null,
  phone text not null,
  created_at timestamptz not null default now()
);

alter table public.design_requests enable row level security;
revoke all on public.design_requests from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tasarim', 'tasarim', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Depoyu doldurmayı zorlaştırır: saatte en çok 100 görsel yüklenir.
create or replace function public.design_upload_open()
returns boolean
language sql
volatile
security definer
set search_path = public
as $$
  select count(*) < 100 from storage.objects
  where bucket_id = 'tasarim' and created_at > now() - interval '1 hour';
$$;

drop policy if exists "tasarim yukle" on storage.objects;
create policy "tasarim yukle" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'tasarim' and name ~ '^[A-Za-z0-9-]{16,64}$' and public.design_upload_open());

drop policy if exists "tasarim yonetici okur" on storage.objects;
create policy "tasarim yonetici okur" on storage.objects
  for select to authenticated
  using (bucket_id = 'tasarim' and public.is_admin());

create or replace function public.submit_design_request(
  p_request_id text,
  p_color text,
  p_qty integer,
  p_note text,
  p_name text,
  p_phone text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text;
  v_name text := left(trim(coalesce(p_name, '')), 160);
  v_phone text := public.clean_phone(p_phone);
begin
  if p_request_id is null or p_request_id !~ '^[A-Za-z0-9-]{16,64}$' then
    return jsonb_build_object('ok', false, 'message', 'Talep gönderilemedi. Tekrar dene.');
  end if;
  perform pg_advisory_xact_lock(hashtext('design:' || p_request_id));
  select id into v_id from public.design_requests
  where request_id = p_request_id and user_id is not distinct from auth.uid();
  if found then
    return jsonb_build_object('ok', true, 'id', v_id);
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'tasarim' and name = p_request_id) then
    return jsonb_build_object('ok', false, 'message', 'Görsel yüklenemedi. Tekrar dene.');
  end if;
  if p_qty is null or p_qty < 500 or p_qty > 1000000 then
    return jsonb_build_object('ok', false, 'message', 'En az 500 adet sipariş verilebilir.');
  end if;
  if char_length(v_name) < 2 then
    return jsonb_build_object('ok', false, 'message', 'Ad soyad en az 2 karakter olmalı.');
  end if;
  if v_phone is null then
    return jsonb_build_object('ok', false, 'message', 'Geçerli bir telefon numarası gir.');
  end if;
  perform pg_advisory_xact_lock(hashtext('phone:' || v_phone));
  if (
    select count(*) from public.design_requests
    where created_at > now() - interval '1 day'
      and (phone = v_phone or (auth.uid() is not null and user_id = auth.uid()))
  ) >= 5 then
    return jsonb_build_object('ok', false, 'message', 'Bugün çok fazla talep gönderildi. Yarın tekrar dene.');
  end if;

  v_id := 'TS' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.design_requests (id, request_id, user_id, image_path, color, qty, note, name, phone)
  values (v_id, p_request_id, auth.uid(), p_request_id, left(trim(coalesce(p_color, 'Opal')), 40), p_qty,
          left(trim(coalesce(p_note, '')), 1000), v_name, v_phone);
  perform public.notify_admins('talep-' || v_id, 'Yeni tasarım talebi', v_id || ' · ' || v_name);
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.admin_list_design_requests()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'imagePath', image_path, 'color', color, 'qty', qty, 'note', note,
      'name', name, 'phone', phone, 'createdAt', floor(extract(epoch from created_at) * 1000)
    ) order by created_at desc), '[]'::jsonb)
    from public.design_requests
  );
end;
$$;

-- 6) Fonksiyon izinleri. Supabase yeni fonksiyonları varsayılan olarak anon'a da açabildiği için
--    izinler tek tek kapatılıp yalnız gerekenlere verilir.

revoke all on function public.now_ms() from public, anon, authenticated;
revoke all on function public.order_json(public.orders) from public, anon, authenticated;
revoke all on function public.new_order_id() from public, anon, authenticated;
revoke all on function public.clean_phone(text) from public, anon, authenticated;
revoke all on function public.notify_admins(text, text, text) from public, anon, authenticated;
revoke all on function public.live_state(boolean, text) from public, anon, authenticated;
revoke all on function public.live_push_message(text, text) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

revoke all on function public.place_order(text, jsonb, jsonb, jsonb, numeric) from public;
grant execute on function public.place_order(text, jsonb, jsonb, jsonb, numeric) to anon, authenticated;
revoke all on function public.track_orders(text[]) from public;
grant execute on function public.track_orders(text[]) to anon, authenticated;
revoke all on function public.design_upload_open() from public;
grant execute on function public.design_upload_open() to anon, authenticated;
revoke all on function public.submit_design_request(text, text, integer, text, text, text) from public;
grant execute on function public.submit_design_request(text, text, integer, text, text, text) to anon, authenticated;

do $$
declare
  signature text;
begin
  foreach signature in array array[
    'public.place_live_bid(text, numeric)',
    'public.send_live_message(text)',
    'public.set_live_broadcast(boolean)',
    'public.open_live_item(text)',
    'public.sell_live_item()',
    'public.admin_save_product(text, text, text, numeric, text)',
    'public.admin_set_product_active(text, boolean)',
    'public.admin_list_orders()',
    'public.admin_set_order_status(text, text)',
    'public.admin_update_order(text, text)',
    'public.admin_delete_order(text)',
    'public.admin_list_design_requests()',
    'public.admin_list_directory()',
    'public.admin_update_member(uuid, text, text, text)',
    'public.admin_delete_member(uuid)',
    'public.admin_update_package(uuid, text, text, text, numeric)',
    'public.admin_delete_package(uuid, text)',
    'public.admin_clear_member_list(uuid, text)'
  ] loop
    execute 'revoke all on function ' || signature || ' from public, anon';
    execute 'grant execute on function ' || signature || ' to authenticated';
  end loop;
end $$;

-- Uygulamanın yeni fonksiyonları hemen görmesi için.
notify pgrst, 'reload schema';
