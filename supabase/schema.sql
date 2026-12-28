-- TURKOPAL hesap verisi.
-- Supabase SQL Editor'da bir kez çalıştır.
-- Authentication ayarında "Confirm email" kapalı olsun ki kayıt hemen oturum açsın.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null
);

create table if not exists public.bags (
  user_id uuid primary key references auth.users (id) on delete cascade,
  favorites jsonb not null default '[]'::jsonb,
  cart jsonb not null default '[]'::jsonb,
  packages jsonb not null default '[]'::jsonb,
  orders jsonb not null default '[]'::jsonb,
  notices jsonb not null default '[]'::jsonb,
  auction_prices jsonb not null default '{}'::jsonb,
  auction_watched jsonb not null default '[]'::jsonb,
  auction_reminded jsonb not null default '[]'::jsonb,
  live_price numeric,
  live_messages jsonb not null default '[]'::jsonb,
  live_reminded jsonb not null default '[]'::jsonb,
  bid_log jsonb not null default '[]'::jsonb
);

alter table public.bags add column if not exists auction_prices jsonb not null default '{}'::jsonb;
alter table public.bags add column if not exists auction_watched jsonb not null default '[]'::jsonb;
alter table public.bags add column if not exists auction_reminded jsonb not null default '[]'::jsonb;
alter table public.bags add column if not exists live_price numeric;
alter table public.bags add column if not exists live_messages jsonb not null default '[]'::jsonb;
alter table public.bags add column if not exists live_reminded jsonb not null default '[]'::jsonb;
alter table public.bags add column if not exists bid_log jsonb not null default '[]'::jsonb;
alter table public.bags add column if not exists saved_packages jsonb not null default '[]'::jsonb;

alter table public.profiles enable row level security;
alter table public.bags enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own bag" on public.bags;
create policy "own bag" on public.bags
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', 'Üye'))
  on conflict (id) do nothing;

  insert into public.bags (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles add column if not exists is_admin boolean not null default false;
alter table public.profiles add column if not exists phone text not null default '';
alter table public.profiles add column if not exists address text not null default '';
alter table public.profiles add column if not exists contacts jsonb not null default '[]'::jsonb;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  member_name text;
  member_phone text;
  member_address text;
  member_contacts jsonb;
begin
  member_name := coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), 'Üye');
  member_phone := coalesce(new.raw_user_meta_data->>'phone', '');
  member_address := coalesce(new.raw_user_meta_data->>'address', '');
  if char_length(regexp_replace(member_phone, '\D', '', 'g')) >= 10
     and char_length(trim(member_address)) >= 8 then
    member_contacts := jsonb_build_array(
      jsonb_build_object(
        'id', 'adres-' || floor(extract(epoch from clock_timestamp()) * 1000)::text,
        'name', member_name,
        'phone', trim(member_phone),
        'address', trim(member_address)
      )
    );
  else
    member_contacts := '[]'::jsonb;
  end if;

  insert into public.profiles (id, name, phone, address, contacts)
  values (new.id, member_name, member_phone, member_address, member_contacts)
  on conflict (id) do nothing;

  insert into public.bags (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

-- Yönetici yapmak için SQL Editor'da bir kez:
-- update public.profiles set is_admin = true where id = '<kullanıcı uuid>';

-- Canlı mezat: tek satır, herkes aynı fiyatı ve sohbeti görür.
create table if not exists public.live_room (
  lot_id text primary key,
  price numeric not null,
  messages jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.live_room replica identity full;

insert into public.live_room (lot_id, price, messages)
values ('042', 0, '[]'::jsonb)
on conflict (lot_id) do nothing;

alter table public.live_room enable row level security;

drop policy if exists "live room readable" on public.live_room;
create policy "live room readable" on public.live_room
  for select using (true);

grant select on public.live_room to anon, authenticated;

alter table public.live_room add column if not exists on_air boolean not null default false;
alter table public.live_room add column if not exists item_name text not null default '';
alter table public.live_room add column if not exists high_bidder uuid;
alter table public.live_room add column if not exists sold_to uuid;
alter table public.live_room add column if not exists sold_id text not null default '';

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'live_room'
     ) then
    alter publication supabase_realtime add table public.live_room;
  end if;
end $$;

-- Yönetim: üyeler, siparişler, paketler, sepet ve favoriler.

create or replace function public.admin_update_member(
  target_user uuid,
  next_name text,
  next_email text,
  next_password text
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'yetkisiz';
  end if;

  next_name := trim(coalesce(next_name, ''));
  next_email := lower(trim(coalesce(next_email, '')));

  if char_length(next_name) < 2 then
    raise exception 'ad kısa';
  end if;

  if next_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'e-posta geçersiz';
  end if;

  if exists (
    select 1 from auth.users
    where lower(email) = next_email and id <> target_user
  ) then
    raise exception 'e-posta kayıtlı';
  end if;

  if next_password is not null and char_length(next_password) > 0 and char_length(next_password) < 6 then
    raise exception 'şifre kısa';
  end if;

  update public.profiles set name = next_name where id = target_user;

  update auth.users
  set email = next_email,
      raw_user_meta_data = jsonb_set(coalesce(raw_user_meta_data, '{}'::jsonb), '{name}', to_jsonb(next_name))
  where id = target_user;

  update auth.identities
  set identity_data = jsonb_set(coalesce(identity_data, '{}'::jsonb), '{email}', to_jsonb(next_email)),
      provider_id = next_email
  where user_id = target_user and provider = 'email';

  if next_password is not null and char_length(next_password) > 0 then
    update auth.users
    set encrypted_password = crypt(next_password, gen_salt('bf'))
    where id = target_user;
  end if;
end;
$$;

create or replace function public.admin_delete_member(target_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'yetkisiz';
  end if;

  if target_user = auth.uid() then
    raise exception 'kendi hesabın';
  end if;

  delete from auth.users where id = target_user;
end;
$$;

create or replace function public.admin_update_package(
  target_user uuid,
  package_id text,
  next_name text,
  next_note text,
  next_price numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  updated jsonb;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'yetkisiz';
  end if;

  next_name := trim(coalesce(next_name, ''));
  next_note := trim(coalesce(next_note, ''));
  if char_length(next_name) < 2 then
    raise exception 'ad kısa';
  end if;
  if next_price is null or next_price < 0 then
    raise exception 'tutar geçersiz';
  end if;

  select coalesce(
    jsonb_agg(
      case
        when elem->>'id' = package_id then elem || jsonb_build_object(
          'name', next_name,
          'note', next_note,
          'price', next_price
        )
        else elem
      end
    ),
    '[]'::jsonb
  )
  into updated
  from public.bags, jsonb_array_elements(bags.packages) as elem
  where bags.user_id = target_user;

  update public.bags set packages = coalesce(updated, '[]'::jsonb) where user_id = target_user;
end;
$$;

create or replace function public.admin_delete_package(target_user uuid, package_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  updated jsonb;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'yetkisiz';
  end if;

  select coalesce(jsonb_agg(elem), '[]'::jsonb)
  into updated
  from public.bags, jsonb_array_elements(bags.packages) as elem
  where bags.user_id = target_user
    and elem->>'id' is distinct from package_id;

  update public.bags set packages = coalesce(updated, '[]'::jsonb) where user_id = target_user;
end;
$$;

create or replace function public.admin_clear_member_list(target_user uuid, list_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'yetkisiz';
  end if;

  if list_name = 'cart' then
    update public.bags set cart = '[]'::jsonb where user_id = target_user;
  elsif list_name = 'favorites' then
    update public.bags set favorites = '[]'::jsonb where user_id = target_user;
  else
    raise exception 'geçersiz';
  end if;
end;
$$;

revoke all on function public.admin_update_member(uuid, text, text, text) from public;
revoke all on function public.admin_delete_member(uuid) from public;
revoke all on function public.admin_update_package(uuid, text, text, text, numeric) from public;
revoke all on function public.admin_delete_package(uuid, text) from public;
revoke all on function public.admin_clear_member_list(uuid, text) from public;

grant execute on function public.admin_update_member(uuid, text, text, text) to authenticated;
grant execute on function public.admin_delete_member(uuid) to authenticated;
grant execute on function public.admin_update_package(uuid, text, text, text, numeric) to authenticated;
grant execute on function public.admin_delete_package(uuid, text) to authenticated;
grant execute on function public.admin_clear_member_list(uuid, text) to authenticated;

-- ---------------------------------------------------------------
-- migrations/20261222190000_security_orders.sql ile aynı içerik
-- ---------------------------------------------------------------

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

-- ---------------------------------------------------------------
-- migrations/20261222200000_auctions_catalog.sql ile aynı içerik
-- ---------------------------------------------------------------

-- Süreli mezat, ürün ve yayın yönetimi, iptal/iade, sohbet denetimi, bildirim ve hesap silme.
-- 20261222190000_security_orders.sql dosyasından SONRA çalıştırılır. Tekrar çalıştırılabilir.

-- 1) Ortak yardımcılar

alter table public.profiles add column if not exists is_blocked boolean not null default false;

-- "Ali Veli" yerine herkese "Ali V." görünür.
create or replace function public.mask_name(p_name text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  clean text := regexp_replace(coalesce(nullif(trim(p_name), ''), 'Üye'), '\s+', ' ', 'g');
begin
  if position(' ' in clean) > 0 then
    return left(split_part(clean, ' ', 1), 40) || ' ' || left(split_part(clean, ' ', 2), 1) || '.';
  end if;
  return left(clean, 40);
end;
$$;

create or replace function public.money_text(p_value numeric)
returns text
language sql
immutable
set search_path = public
as $$
  select '₺' || reverse(regexp_replace(reverse(trunc(p_value)::bigint::text), '(\d{3})(?=\d)', '\1.', 'g'));
$$;

create or replace function public.from_ms(p_value jsonb)
returns timestamptz
language sql
immutable
set search_path = public
as $$
  select case
    when jsonb_typeof(p_value) = 'number' and p_value::text::numeric between 0 and 4102444800000
      then to_timestamp(p_value::text::numeric / 1000)
  end;
$$;

create or replace function public.to_ms(p_value timestamptz)
returns numeric
language sql
immutable
set search_path = public
as $$
  select floor(extract(epoch from p_value) * 1000);
$$;

-- Telefonlara anlık bildirim. pg_net kapalıysa sessizce atlanır, bildirim yine uygulama içinde görünür.
create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null default '',
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;

create or replace function public.push_send(p_users uuid[], p_title text, p_body text, p_link jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  messages jsonb;
begin
  if not exists (
    select 1 from pg_proc join pg_namespace on pg_namespace.oid = pg_proc.pronamespace
    where nspname = 'net' and proname = 'http_post'
  ) then
    return;
  end if;
  for messages in
    select jsonb_agg(jsonb_build_object(
      'to', token, 'title', p_title, 'body', p_body, 'sound', 'default',
      'channelId', 'hatirlatma', 'data', jsonb_build_object('link', p_link)
    ))
    from (
      select token, (row_number() over (order by token) - 1) / 100 as batch
      from public.push_tokens where user_id = any (p_users)
    ) as rows
    group by batch
  loop
    execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://exp.host/--/api/v2/push/send', messages, '{"Content-Type": "application/json"}'::jsonb;
  end loop;
exception when others then
  -- Bildirim gitmese de sipariş veya teklif geri alınmaz.
  raise warning 'anlık bildirim gönderilemedi: %', sqlerrm;
end;
$$;

create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'yetkisiz';
  end if;
  if coalesce(p_token, '') !~ '^Expo(nent)?PushToken\[[^\]]{1,200}\]$' then
    raise exception 'geçersiz cihaz';
  end if;
  insert into public.push_tokens (token, user_id, platform)
  values (p_token, auth.uid(), left(coalesce(p_platform, ''), 20))
  on conflict (token) do update
  set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
  -- Bir üyenin en çok 10 cihazı tutulur.
  delete from public.push_tokens
  where user_id = auth.uid() and token not in (
    select token from public.push_tokens where user_id = auth.uid() order by updated_at desc limit 10
  );
end;
$$;

create or replace function public.remove_push_token(p_token text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;

create or replace function public.notify_user(p_user uuid, p_id text, p_title text, p_body text, p_link jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user is null or not exists (select 1 from public.profiles where id = p_user) then
    return;
  end if;
  insert into public.bags (user_id) values (p_user) on conflict (user_id) do nothing;
  update public.bags
  set notices = jsonb_build_array(jsonb_build_object(
        'id', p_id, 'title', p_title, 'body', p_body, 'at', public.now_ms(), 'read', false, 'link', p_link
      )) || coalesce(notices, '[]'::jsonb)
  where user_id = p_user;
  perform public.push_send(array[p_user], p_title, p_body, p_link);
end;
$$;

create or replace function public.notify_admins(p_id text, p_title text, p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  manager uuid;
begin
  for manager in select id from public.profiles where is_admin loop
    perform public.notify_user(manager, p_id, p_title, p_body, jsonb_build_object('screen', 'yonetim'));
  end loop;
end;
$$;

-- Cihazdaki bildirimleri sunucudakilerle tek adımda birleştirir, araya giren bildirim kaybolmaz.
create or replace function public.sync_notices(p_notices jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_rows jsonb;
  merged jsonb;
begin
  if auth.uid() is null then
    raise exception 'yetkisiz';
  end if;
  insert into public.bags (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select notices into current_rows from public.bags where user_id = auth.uid() for update;

  with incoming as (
    select elem from jsonb_array_elements(case when jsonb_typeof(p_notices) = 'array' then p_notices else '[]'::jsonb end) elem
    where jsonb_typeof(elem) = 'object' and jsonb_typeof(elem->'at') = 'number'
      and char_length(coalesce(elem->>'id', '')) between 1 and 120
      and char_length(elem::text) < 4000
    limit 200
  ), stored as (
    select elem from jsonb_array_elements(case when jsonb_typeof(current_rows) = 'array' then current_rows else '[]'::jsonb end) elem
    where jsonb_typeof(elem->'at') = 'number'
  ), every_row as (
    select elem, 0 as rank from stored union all select elem, 1 from incoming
  ), unique_rows as (
    select distinct on (elem->>'id')
      elem || jsonb_build_object('read', bool_or(elem->>'read' = 'true') over (partition by elem->>'id')) as elem
    from every_row order by elem->>'id', rank
  )
  select coalesce(jsonb_agg(elem order by (elem->>'at')::numeric desc), '[]'::jsonb) into merged
  from (select elem from unique_rows order by (elem->>'at')::numeric desc limit 100) newest;

  update public.bags set notices = merged where user_id = auth.uid();
  return merged;
end;
$$;

-- 2) Yasal onaylar

create table if not exists public.legal_consents (
  user_id uuid not null references auth.users (id) on delete cascade,
  doc text not null check (doc in ('kosullar', 'mezat')),
  version text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, doc, version)
);
alter table public.legal_consents enable row level security;
revoke all on public.legal_consents from anon, authenticated;
grant select on public.legal_consents to authenticated;
drop policy if exists "own consents" on public.legal_consents;
create policy "own consents" on public.legal_consents for select using (auth.uid() = user_id);

create or replace function public.accept_terms(p_doc text, p_version text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'yetkisiz';
  end if;
  if p_doc not in ('kosullar', 'mezat') or coalesce(p_version, '') !~ '^[0-9.-]{1,20}$' then
    raise exception 'geçersiz belge';
  end if;
  insert into public.legal_consents (user_id, doc, version) values (auth.uid(), p_doc, p_version)
  on conflict do nothing;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  member_name text := left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), 'Üye'), 160);
  member_phone text := left(coalesce(new.raw_user_meta_data->>'phone', ''), 40);
  member_address text := left(coalesce(new.raw_user_meta_data->>'address', ''), 500);
  terms text := coalesce(new.raw_user_meta_data->>'terms', '');
  member_contacts jsonb := '[]'::jsonb;
begin
  if char_length(regexp_replace(member_phone, '\D', '', 'g')) >= 10 and char_length(trim(member_address)) >= 8 then
    member_contacts := jsonb_build_array(jsonb_build_object(
      'id', 'adres-' || public.now_ms()::text, 'name', member_name,
      'phone', trim(member_phone), 'address', trim(member_address)
    ));
  end if;

  insert into public.profiles (id, name, phone, address, contacts)
  values (new.id, member_name, member_phone, member_address, member_contacts)
  on conflict (id) do nothing;
  insert into public.bags (user_id) values (new.id) on conflict (user_id) do nothing;
  if terms ~ '^[0-9.-]{1,20}$' then
    insert into public.legal_consents (user_id, doc, version) values (new.id, 'kosullar', terms)
    on conflict do nothing;
  end if;
  return new;
end;
$$;

-- 3) Ayarlar: satıcı bilgileri, kargo, ana sayfa bölümleri, sıradaki canlı ürün. Herkes okur, yönetici yazar.

create table if not exists public.app_settings (
  key text primary key check (key in ('sections', 'shop', 'live_lot')),
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;
drop policy if exists "settings readable" on public.app_settings;
create policy "settings readable" on public.app_settings for select using (true);

create or replace function public.admin_save_setting(p_key text, p_value jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if jsonb_typeof(p_value) is distinct from 'object' or char_length(p_value::text) > 100000 then
    raise exception 'Ayar kaydedilemedi.';
  end if;
  if p_key = 'shop' and (
    (jsonb_typeof(p_value->'shippingFee') = 'number' and not ((p_value->>'shippingFee')::numeric between 0 and 100000))
    or (jsonb_typeof(p_value->'freeOver') = 'number' and not ((p_value->>'freeOver')::numeric between 0 and 100000000))
  ) then
    raise exception 'Kargo tutarı geçersiz.';
  end if;
  insert into public.app_settings (key, value) values (p_key, p_value)
  on conflict (key) do update set value = excluded.value, updated_at = now();
end;
$$;

create or replace function public.shipping_fee(p_subtotal numeric)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select case
      when jsonb_typeof(value->'shippingFee') is distinct from 'number' then 0
      when jsonb_typeof(value->'freeOver') = 'number' and p_subtotal >= (value->>'freeOver')::numeric then 0
      else round(greatest((value->>'shippingFee')::numeric, 0), 2)
    end
    from public.app_settings where key = 'shop'
  ), 0);
$$;

-- 4) Ürünler: kategori, fotoğraf ve stok artık sunucuda. Yönetici yeni ürün ekleyebilir.

alter table public.products add column if not exists collection text not null default 'tasarim';
alter table public.products add column if not exists category text not null default '';
alter table public.products add column if not exists image_path text;
alter table public.products add column if not exists stock integer;
alter table public.products add column if not exists created_at timestamptz not null default now();
alter table public.products drop constraint if exists products_collection_check;
alter table public.products add constraint products_collection_check check (collection in ('tasarim', 'tas'));
alter table public.products drop constraint if exists products_stock_check;
alter table public.products add constraint products_stock_check check (stock is null or stock >= 0);

update public.products p
set collection = seed.collection, category = seed.category
from (values
  ('ametist-bileklik', 'tasarim', 'bileklik'), ('opal-kolye', 'tasarim', 'kolye'),
  ('cakra-bileklik', 'tasarim', 'bileklik'), ('pembe-yuzuk', 'tasarim', 'yuzuk'),
  ('opal-beyaz', 'tas', 'beyaz'), ('opal-siyah', 'tas', 'siyah'),
  ('opal-ates', 'tas', 'ates'), ('opal-mavi', 'tas', 'mavi')
) as seed (id, collection, category)
where p.id = seed.id and p.category = '';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('katalog', 'katalog', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "katalog yonetici yazar" on storage.objects;
create policy "katalog yonetici yazar" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'katalog' and name ~ '^[A-Za-z0-9-]{16,64}$' and public.is_admin());

drop policy if exists "katalog yonetici okur" on storage.objects;
create policy "katalog yonetici okur" on storage.objects
  for select to authenticated
  using (bucket_id = 'katalog' and public.is_admin());

create or replace function public.valid_image(p_path text)
returns text
language sql
immutable
set search_path = public
as $$
  select case when p_path ~ '^[A-Za-z0-9-]{16,64}$' then p_path end;
$$;

drop function if exists public.admin_save_product(text, text, text, numeric, text);

-- p_id boşsa yeni ürün açılır. Dönen değer ürünün kimliğidir.
create or replace function public.admin_save_product(p_id text, p_fields jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text := nullif(trim(coalesce(p_id, '')), '');
  v_name text := left(trim(coalesce(p_fields->>'name', '')), 120);
  v_subtitle text := left(trim(coalesce(p_fields->>'subtitle', '')), 160);
  v_description text := left(trim(coalesce(p_fields->>'description', '')), 4000);
  v_unit text := coalesce(p_fields->>'unit', 'adet');
  v_collection text := coalesce(p_fields->>'collection', 'tasarim');
  v_category text := left(trim(coalesce(p_fields->>'category', '')), 60);
  v_price numeric;
  v_min integer;
  v_stock integer;
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if char_length(v_name) < 2 or char_length(v_subtitle) < 2 or char_length(v_description) < 2 then
    raise exception 'Ad, kısa açıklama ve açıklama en az 2 karakter olmalı.';
  end if;
  if jsonb_typeof(p_fields->'price') is distinct from 'number'
     or not ((p_fields->>'price')::numeric > 0 and (p_fields->>'price')::numeric < 10000000) then
    raise exception 'Fiyat 0’dan büyük olmalı.';
  end if;
  v_price := round((p_fields->>'price')::numeric, 2);
  if v_unit not in ('adet', 'kg') or v_collection not in ('tasarim', 'tas') or v_category = '' then
    raise exception 'Kategori ve satış birimi seç.';
  end if;
  v_min := case when coalesce(p_fields->>'minQty', '1') ~ '^[1-9][0-9]{0,3}$' then coalesce(p_fields->>'minQty', '1')::int end;
  if v_min is null then
    raise exception 'En az sipariş miktarı 1 veya daha büyük olmalı.';
  end if;
  if coalesce(p_fields->>'stock', '') <> '' then
    if p_fields->>'stock' !~ '^[0-9]{1,6}$' then
      raise exception 'Stok 0 veya daha büyük tam sayı olmalı.';
    end if;
    v_stock := (p_fields->>'stock')::int;
  end if;

  if v_id is null then
    if public.valid_image(p_fields->>'imagePath') is null then
      raise exception 'Yeni ürün için fotoğraf seç.';
    end if;
    v_id := 'urun-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
    insert into public.products (id, name, subtitle, description, price, unit, min_qty, collection, category, image_path, stock)
    values (v_id, v_name, v_subtitle, v_description, v_price, v_unit, v_min, v_collection, v_category,
            public.valid_image(p_fields->>'imagePath'), v_stock);
    return v_id;
  end if;

  update public.products
  set name = v_name, subtitle = v_subtitle, description = v_description, price = v_price, unit = v_unit,
      min_qty = v_min, collection = v_collection, category = v_category, stock = v_stock,
      image_path = coalesce(public.valid_image(p_fields->>'imagePath'), image_path), updated_at = now()
  where id = v_id;
  if not found then
    raise exception 'Ürün bulunamadı.';
  end if;
  return v_id;
end;
$$;

-- 5) Siparişler: kargo, paket, stok, sözleşme onayı, takip numarası, iptal ve iade talebi

alter table public.orders add column if not exists shipping numeric(12, 2) not null default 0;
alter table public.orders add column if not exists consent jsonb;
alter table public.orders add column if not exists carrier text not null default '';
alter table public.orders add column if not exists tracking_no text not null default '';
alter table public.orders add column if not exists delivered_at timestamptz;
alter table public.orders add column if not exists request jsonb;
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check check (
  status in ('Hazırlanıyor', 'Hazır', 'Kargoya verildi', 'Teslim edildi', 'İptal edildi', 'İade edildi')
);
alter table public.orders drop constraint if exists orders_source_check;
alter table public.orders add constraint orders_source_check check (source in ('magaza', 'canli', 'sureli'));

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
    'request', o.request
  );
$$;

create or replace function public.box_price(p_box text)
returns numeric
language sql
immutable
set search_path = public
as $$
  select case p_box when 'standart' then 0 when 'kurdele' then 29.90 when 'ahsap' then 49.90 end;
$$;

create or replace function public.box_label(p_box text)
returns text
language sql
immutable
set search_path = public
as $$
  select case p_box when 'standart' then 'Standart Kutu' when 'kurdele' then 'Kurdeleli Kutu' when 'ahsap' then 'Ahşap Kutu' end;
$$;

drop function if exists public.place_order(text, jsonb, jsonb, jsonb, numeric);

-- Fiyatı, kargoyu ve toplamı sunucu hesaplar. Aynı request_id iki kez gelirse ikinci sipariş açılmaz.
create or replace function public.place_order(
  p_request_id text,
  p_items jsonb,
  p_packages jsonb,
  p_delivery jsonb,
  p_invoice jsonb,
  p_consent text,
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
  pack record;
  product public.products;
  pack_total numeric;
  pack_text text;
  order_lines jsonb := '[]'::jsonb;
  order_total numeric := 0;
  shipping_total numeric;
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

  if coalesce(p_consent, '') !~ '^[0-9.-]{1,20}$' then
    return jsonb_build_object('ok', false, 'message', 'Ön bilgilendirme formunu ve satış sözleşmesini onayla.');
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

  p_items := coalesce(p_items, '[]'::jsonb);
  p_packages := coalesce(p_packages, '[]'::jsonb);
  if jsonb_typeof(p_items) <> 'array' or jsonb_typeof(p_packages) <> 'array'
     or jsonb_array_length(p_items) + jsonb_array_length(p_packages) = 0
     or jsonb_array_length(p_items) > 50 or jsonb_array_length(p_packages) > 10 then
    return jsonb_build_object('ok', false, 'message', 'Sepetin boş.');
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) as elem where coalesce(elem->>'qty', '') !~ '^[1-9][0-9]{0,3}$'
  ) then
    return jsonb_build_object('ok', false, 'message', 'Sepetteki adet geçersiz.');
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_packages) as elem
    where public.box_price(elem->>'box') is null
       or case when jsonb_typeof(elem->'items') = 'array' then jsonb_array_length(elem->'items') not between 1 and 50 else true end
  ) or exists (
    select 1
    from jsonb_array_elements(p_packages) as elem
    cross join lateral jsonb_array_elements(case when jsonb_typeof(elem->'items') = 'array' then elem->'items' else '[]'::jsonb end) as part
    where coalesce(part->>'qty', '') !~ '^[1-9][0-9]?$'
  ) then
    return jsonb_build_object('ok', false, 'message', 'Sepetteki paket geçersiz. Paketi yeniden oluştur.');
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

  -- Önce bütün ürünler kilitlenip satışta mı, stok yeterli mi diye bakılır. Buraya kadar hiçbir şey değişmez.
  for item in
    select product_id, sum(qty)::int as qty
    from (
      select elem->>'productId' as product_id, (elem->>'qty')::int as qty from jsonb_array_elements(p_items) as elem
      union all
      select part->>'productId', (part->>'qty')::int
      from jsonb_array_elements(p_packages) as elem cross join lateral jsonb_array_elements(elem->'items') as part
    ) as wanted
    group by product_id order by product_id
  loop
    select * into product from public.products where id = item.product_id and active for update;
    if not found then
      return jsonb_build_object('ok', false, 'reason', 'catalog', 'message', 'Sepetindeki bir ürün artık satışta değil. Sepetini kontrol et.');
    end if;
    if product.stock is not null and product.stock < item.qty then
      return jsonb_build_object('ok', false, 'reason', 'catalog', 'message',
        case when product.stock = 0 then product.name || ' tükendi.' else product.name || ' için kalan stok: ' || product.stock || '.' end);
    end if;
  end loop;

  for item in
    select elem->>'productId' as product_id, sum((elem->>'qty')::int)::int as qty
    from jsonb_array_elements(p_items) as elem group by elem->>'productId' order by elem->>'productId'
  loop
    select * into product from public.products where id = item.product_id;
    if item.qty < product.min_qty then
      return jsonb_build_object('ok', false, 'message', product.name || ' için en az ' || product.min_qty || ' ' || product.unit || ' sipariş verilebilir.');
    end if;
    order_total := order_total + product.price * item.qty;
    order_lines := order_lines || jsonb_build_array(jsonb_build_object(
      'title', product.name,
      'detail', case when product.unit = 'kg' then item.qty || ' kg' else product.subtitle end,
      'qty', item.qty,
      'price', product.price * item.qty,
      'productId', product.id
    ));
  end loop;

  for pack in select elem, ord from jsonb_array_elements(p_packages) with ordinality as t(elem, ord) order by ord loop
    if exists (
      select 1 from jsonb_array_elements(pack.elem->'items') as part
      join public.products on products.id = part->>'productId' where products.unit <> 'adet'
    ) then
      return jsonb_build_object('ok', false, 'message', 'Kilogramla satılan ürün pakete eklenemez.');
    end if;
    select sum(products.price * wanted.qty), string_agg(wanted.qty || '× ' || products.name, ', ' order by products.name)
    into pack_total, pack_text
    from (
      select part->>'productId' as product_id, sum((part->>'qty')::int)::int as qty
      from jsonb_array_elements(pack.elem->'items') as part group by 1
    ) as wanted join public.products on products.id = wanted.product_id;
    pack_total := pack_total + public.box_price(pack.elem->>'box');
    order_total := order_total + pack_total;
    order_lines := order_lines || jsonb_build_array(jsonb_build_object(
      'title', coalesce(nullif(left(trim(pack.elem->>'name'), 80), ''), 'Özel Paket'),
      'detail', public.box_label(pack.elem->>'box') || ' · ' || pack_text
        || coalesce(' · Not: ' || nullif(left(trim(pack.elem->>'note'), 300), ''), ''),
      'qty', 1,
      'price', pack_total,
      'items', pack.elem->'items'
    ));
  end loop;

  shipping_total := public.shipping_fee(order_total);
  order_total := order_total + shipping_total;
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

  insert into public.orders (id, request_id, user_id, source, customer, phone, address, invoice, lines, total, shipping, consent)
  values (
    public.new_order_id(), p_request_id, caller, 'magaza', v_name, v_phone,
    v_name || ' · ' || v_phone || E'\n' || v_address, v_invoice, order_lines, order_total, shipping_total,
    jsonb_build_object('version', p_consent, 'at', public.now_ms())
  )
  returning * into created;
  perform public.move_stock(created.lines, -1);

  perform public.notify_admins(
    'yeni-' || created.id,
    'Yeni sipariş',
    created.id || ' · ' || v_name || case when caller is null then ' (misafir)' else '' end
  );
  return jsonb_build_object('ok', true, 'order', public.order_json(created));
end;
$$;

-- Sipariş satırlarındaki ürünlerin stoğunu düşer (-1) veya geri koyar (+1).
create or replace function public.move_stock(p_lines jsonb, p_sign integer)
returns void
language sql
security definer
set search_path = public
as $$
  update public.products
  set stock = greatest(stock + p_sign * moved.qty, 0)
  from (
    select product_id, sum(qty)::int as qty
    from (
      select line->>'productId' as product_id, (line->>'qty')::int as qty
      from jsonb_array_elements(p_lines) as line where line ? 'productId'
      union all
      select part->>'productId', (part->>'qty')::int
      from jsonb_array_elements(p_lines) as line
      cross join lateral jsonb_array_elements(case when jsonb_typeof(line->'items') = 'array' then line->'items' else '[]'::jsonb end) as part
    ) as rows group by product_id
  ) as moved
  where products.id = moved.product_id and products.stock is not null;
$$;

-- Misafir siparişinin durumunu, yalnız siparişi veren cihazın bildiği anahtarla okur.
create or replace function public.track_orders(p_request_ids text[])
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(public.order_json(o)), '[]'::jsonb)
  from public.orders o
  where o.request_id = any (p_request_ids[1:50]);
$$;

-- Müşteri kargodan önce iptal, kargodan sonra iade ister. Misafir, siparişin gizli anahtarını gönderir.
create or replace function public.request_order_change(p_order_id text, p_request_id text, p_kind text, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.orders;
begin
  select * into target from public.orders
  where id = p_order_id
    and ((auth.uid() is not null and user_id = auth.uid())
      or (user_id is null and p_request_id is not null and request_id = p_request_id))
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Sipariş bulunamadı.');
  end if;
  if target.request->>'status' = 'bekliyor' then
    return jsonb_build_object('ok', false, 'message', 'Bu sipariş için bekleyen bir talebin var.');
  end if;
  if p_kind = 'iptal' then
    if target.status not in ('Hazırlanıyor', 'Hazır') then
      return jsonb_build_object('ok', false, 'message', 'Kargoya verilen sipariş iptal edilemez. Teslim alınca iade isteyebilirsin.');
    end if;
  elsif p_kind = 'iade' then
    if target.status not in ('Kargoya verildi', 'Teslim edildi') then
      return jsonb_build_object('ok', false, 'message', 'Bu sipariş için iade istenemez.');
    end if;
    if target.delivered_at < now() - interval '15 days' then
      return jsonb_build_object('ok', false, 'message', 'İade süresi doldu. İletişim sayfasından bize ulaşabilirsin.');
    end if;
  else
    return jsonb_build_object('ok', false, 'message', 'Talep gönderilemedi.');
  end if;

  update public.orders
  set request = jsonb_build_object(
    'kind', p_kind, 'note', left(trim(coalesce(p_note, '')), 1000), 'status', 'bekliyor', 'at', public.now_ms(), 'reply', ''
  )
  where id = target.id returning * into target;
  perform public.notify_admins(
    'istek-' || target.id || '-' || public.now_ms(),
    case when p_kind = 'iptal' then 'İptal talebi' else 'İade talebi' end,
    target.id || ' · ' || target.customer
  );
  return jsonb_build_object('ok', true, 'order', public.order_json(target));
end;
$$;

create or replace function public.admin_answer_order_request(p_order_id text, p_approve boolean, p_reply text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.orders;
  cancelled boolean;
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  select * into target from public.orders where id = p_order_id for update;
  if not found or target.request->>'status' is distinct from 'bekliyor' then
    raise exception 'Bekleyen talep yok.';
  end if;
  cancelled := coalesce(p_approve, false) and target.request->>'kind' = 'iptal' and target.status <> 'İptal edildi';
  if cancelled and target.status not in ('Hazırlanıyor', 'Hazır') then
    raise exception 'Kargoya verilen sipariş iptal edilemez.';
  end if;
  update public.orders
  set request = request || jsonb_build_object(
        'status', case when coalesce(p_approve, false) then 'onaylandı' else 'reddedildi' end,
        'reply', left(trim(coalesce(p_reply, '')), 1000), 'answeredAt', public.now_ms()
      ),
      status = case when cancelled then 'İptal edildi' else status end
  where id = p_order_id;
  if cancelled then
    perform public.move_stock(target.lines, 1);
  end if;
  perform public.notify_user(
    target.user_id, 'cevap-' || p_order_id || '-' || public.now_ms(),
    case when target.request->>'kind' = 'iptal' then 'İptal talebin yanıtlandı' else 'İade talebin yanıtlandı' end,
    p_order_id || case when coalesce(p_approve, false) then ' için talebin onaylandı.' else ' için talebin reddedildi.' end,
    jsonb_build_object('screen', 'siparis', 'id', p_order_id)
  );
end;
$$;

drop function if exists public.admin_set_order_status(text, text);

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
  perform public.notify_user(
    target.user_id, 'durum-' || p_order_id || '-' || public.now_ms(), 'Siparişin güncellendi',
    p_order_id || ' durumu: ' || p_status || '.'
      || case when v_tracking <> '' then ' Takip no: ' || trim(v_carrier || ' ' || v_tracking) || '.' else '' end,
    jsonb_build_object('screen', 'siparis', 'id', p_order_id)
  );
end;
$$;

-- 6) Süreli mezat

create table if not exists public.lots (
  id text primary key,
  lot_no text not null,
  name text not null,
  weight text not null default '',
  category text not null check (category in ('ham', 'bileklik', 'koleksiyon', 'nadir')),
  description text not null default '',
  image_key text not null default 'stones',
  image_path text,
  opening numeric(12, 0) not null check (opening > 0),
  min_raise numeric(12, 0) not null default 101 check (min_raise > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  price numeric(14, 0) not null,
  bid_count integer not null default 0,
  high_bidder uuid references auth.users (id) on delete set null,
  status text not null default 'taslak' check (status in ('taslak', 'acik', 'satildi', 'satilmadi', 'iptal')),
  order_id text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (status = 'taslak' or (starts_at is not null and ends_at > starts_at))
);
create index if not exists lots_open_idx on public.lots (ends_at) where status = 'acik';

create table if not exists public.lot_bids (
  id bigint generated always as identity primary key,
  lot_id text not null references public.lots (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(14, 0) not null,
  cancelled boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists lot_bids_lot_idx on public.lot_bids (lot_id, amount desc);
create index if not exists lot_bids_user_idx on public.lot_bids (user_id, lot_id);

alter table public.lots enable row level security;
alter table public.lot_bids enable row level security;
revoke all on public.lots from anon, authenticated;
revoke all on public.lot_bids from anon, authenticated;

-- Uygulamadaki örnek lotlar taslak olarak gelir. Yönetici tarih verip yayınlamadan kimse görmez.
insert into public.lots (id, lot_no, name, weight, category, image_key, opening, price)
select id, lot_no, name, weight, category, image_key, opening, opening from (values
  ('a102', 'A102', 'Ametist Doğal Kristal', '1.240 g', 'ham', 'ametist', 10500),
  ('l087', 'L087', 'Labradorit Doğal Taş', '830 g', 'ham', 'aventurin', 7250),
  ('p056', 'P056', 'Pembe Kuvars Ham Taş', '2.180 g', 'ham', 'pembe', 4800),
  ('s033', 'S033', 'Sitrin Doğal Kristal', '760 g', 'ham', 'sitrin', 6000),
  ('l019', 'L019', 'Lapis Lazuli Parça', '1.000 g', 'ham', 'lapis', 12750),
  ('k014', 'K014', 'Kristal Kuvars Kütle', '640 g', 'ham', 'kuvars', 3200),
  ('v008', 'V008', 'Aventurin Ham Parça', '540 g', 'ham', 'stones', 2100),
  ('b221', 'B221', 'Ametist Enerji Bilekliği', '42 g', 'bileklik', 'bileklik', 8900),
  ('b118', 'B118', 'Çakra Denge Bilekliği', '38 g', 'bileklik', 'cakra', 5400),
  ('c077', 'C077', 'Opal Doğal Taş Kolye', '28 g', 'koleksiyon', 'kolye', 15000),
  ('n044', 'N044', 'Nadir Pembe Kuvars Yüzük', '12 g', 'nadir', 'yuzuk', 18500),
  ('n061', 'N061', 'Nadir Ametist Küme', '1.860 g', 'nadir', 'hero', 22000),
  ('y201', 'Y201', 'Ametist Geode', '3.400 g', 'ham', 'hero', 9000),
  ('y118', 'Y118', 'Sitrin Bileklik', '36 g', 'bileklik', 'bileklik', 4500),
  ('y090', 'Y090', 'Lapis Koleksiyon Kolye', '31 g', 'koleksiyon', 'kolye', 11200),
  ('y033', 'Y033', 'Nadir Opal Parça', '180 g', 'nadir', 'stones', 26000),
  ('y012', 'Y012', 'Pembe Kuvars Set', '96 g', 'koleksiyon', 'pembe', 7800),
  ('t441', 'T441', 'Aventurin Parça', '410 g', 'ham', 'aventurin', 3500),
  ('t228', 'T228', 'Ametist Kolye', '24 g', 'koleksiyon', 'kolye', 9800),
  ('t190', 'T190', 'Kuvars Bileklik', '40 g', 'bileklik', 'kuvars', 4200),
  ('t102', 'T102', 'Nadir Lapis Parça', '890 g', 'nadir', 'lapis', 16000)
) as seed (id, lot_no, name, weight, category, image_key, opening)
on conflict (id) do nothing;

-- Teklif vermeye engel bir durum varsa kısa kodunu döner.
create or replace function public.bidder_problem(p_user uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  member public.profiles;
begin
  select * into member from public.profiles where id = p_user;
  if not found then
    return 'uye';
  end if;
  if member.is_blocked then
    return 'engelli';
  end if;
  if member.is_admin then
    return 'yonetici';
  end if;
  if not exists (select 1 from public.legal_consents where user_id = p_user and doc = 'mezat') then
    return 'kural';
  end if;
  if public.clean_phone(member.phone) is null or char_length(trim(member.address)) < 10 then
    return 'adres';
  end if;
  return null;
end;
$$;

-- Teklifler silinince veya geri alınınca lotun fiyatını ve sahibini yeniden hesaplar.
create or replace function public.recalc_lot(p_lot_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  best public.lot_bids;
begin
  perform 1 from public.lots where id = p_lot_id and status = 'acik' for update;
  if not found then
    return;
  end if;
  select * into best from public.lot_bids
  where lot_id = p_lot_id and not cancelled order by amount desc, id limit 1;
  update public.lots
  set high_bidder = best.user_id,
      price = coalesce(best.amount, opening),
      bid_count = (select count(*) from public.lot_bids where lot_id = p_lot_id and not cancelled)
  where id = p_lot_id;
end;
$$;

create or replace function public.lot_bids_removed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.recalc_lot(old.lot_id);
  return null;
end;
$$;
drop trigger if exists lot_bids_removed on public.lot_bids;
create trigger lot_bids_removed after delete on public.lot_bids
  for each row execute function public.lot_bids_removed();

-- Süresi dolan lotları kapatır, kazanana sipariş açar. Her okumada ve pg_cron ile dakikada bir çalışır.
create or replace function public.settle_lots()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  lot public.lots;
  winner public.profiles;
  created_id text;
  winner_name text;
  closed integer := 0;
begin
  for lot in
    select * from public.lots where status = 'acik' and ends_at <= clock_timestamp()
    order by ends_at for update skip locked
  loop
    closed := closed + 1;
    select * into winner from public.profiles where id = lot.high_bidder;
    if lot.high_bidder is null or not found then
      update public.lots set status = 'satilmadi' where id = lot.id;
      perform public.notify_admins('lot-' || lot.id || '-bitti', 'Süreli mezat bitti', lot.name || ' teklif almadan kapandı.');
      continue;
    end if;

    winner_name := coalesce(nullif(trim(winner.name), ''), 'Üye');
    created_id := public.new_order_id();
    insert into public.orders (id, user_id, source, customer, phone, address, invoice, lines, total)
    values (
      created_id, winner.id, 'sureli', winner_name, coalesce(public.clean_phone(winner.phone), winner.phone),
      winner_name || ' · ' || winner.phone || E'\n' || winner.address,
      '{"kind":"bireysel","company":"","taxOffice":"","taxNumber":"","address":""}'::jsonb,
      jsonb_build_array(jsonb_build_object('title', lot.name, 'detail', 'Süreli mezat · Lot #' || lot.lot_no, 'qty', 1, 'price', lot.price)),
      lot.price
    );
    update public.lots set status = 'satildi', order_id = created_id where id = lot.id;
    perform public.notify_user(
      winner.id, 'kazandin-' || lot.id, 'Mezatı kazandın',
      lot.name || ' ' || public.money_text(lot.price) || ' teklifinle senin oldu. Siparişin açıldı.',
      jsonb_build_object('screen', 'siparis', 'id', created_id)
    );
    perform public.notify_admins(
      'lot-' || lot.id || '-bitti', 'Süreli mezat satışı',
      created_id || ' · ' || lot.name || ' · ' || public.money_text(lot.price) || ' · ' || winner_name
    );
  end loop;
  return closed;
end;
$$;

create or replace function public.lot_json(l public.lots, p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', l.id, 'lotNo', l.lot_no, 'name', l.name, 'weight', l.weight, 'category', l.category,
    'description', l.description, 'imageKey', l.image_key, 'imagePath', l.image_path,
    'opening', l.opening, 'price', l.price, 'minRaise', l.min_raise, 'bidCount', l.bid_count,
    'startsAt', public.to_ms(l.starts_at), 'endsAt', public.to_ms(l.ends_at), 'status', l.status,
    'mine', p_user is not null and l.high_bidder is not distinct from p_user,
    'myBid', (select max(amount) from public.lot_bids where lot_id = l.id and user_id = p_user and not cancelled),
    'orderId', case when p_user is not null and l.high_bidder is not distinct from p_user then l.order_id end
  );
$$;

create or replace function public.list_lots()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.lots where status = 'acik' and ends_at <= clock_timestamp()) then
    perform public.settle_lots();
  end if;
  return jsonb_build_object(
    'now', public.now_ms(),
    'lots', (
      select coalesce(jsonb_agg(public.lot_json(l, auth.uid()) order by l.ends_at, l.id), '[]'::jsonb)
      from public.lots l
      where l.active and l.status <> 'taslak' and (l.status = 'acik' or l.ends_at > now() - interval '60 days')
    )
  );
end;
$$;

create or replace function public.lot_bid_list(p_lot_id text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'name', public.mask_name(recent.name), 'amount', recent.amount, 'at', public.to_ms(recent.created_at),
    'mine', recent.user_id is not distinct from auth.uid()
  ) order by recent.amount desc), '[]'::jsonb)
  from (
    select lot_bids.*, profiles.name
    from public.lot_bids
    join public.lots on lots.id = lot_bids.lot_id and lots.active and lots.status <> 'taslak'
    left join public.profiles on profiles.id = lot_bids.user_id
    where lot_bids.lot_id = p_lot_id and not lot_bids.cancelled
    order by lot_bids.amount desc limit 20
  ) as recent;
$$;

create or replace function public.place_lot_bid(p_lot_id text, p_amount numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  caller uuid := auth.uid();
  lot public.lots;
  previous uuid;
  problem text;
  last_bid timestamptz;
begin
  if caller is null then
    raise exception 'yetkisiz';
  end if;
  problem := public.bidder_problem(caller);

  select * into lot from public.lots where id = p_lot_id and active and status <> 'taslak' for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'yok');
  end if;
  if problem is null then
    problem := case
      when lot.status <> 'acik' or clock_timestamp() >= lot.ends_at then 'bitti'
      when clock_timestamp() < lot.starts_at then 'baslamadi'
      when lot.high_bidder = caller then 'seninki'
      when p_amount is null or p_amount = 'NaN'::numeric or p_amount <> trunc(p_amount)
        or p_amount < case when lot.bid_count = 0 then lot.opening else lot.price + lot.min_raise end then 'dusuk'
      when p_amount > lot.price + greatest(50000, lot.price) then 'yuksek'
    end;
  end if;
  if problem is not null then
    return jsonb_build_object('ok', false, 'reason', problem, 'lot', public.lot_json(lot, caller));
  end if;

  select bid_at into last_bid from public.live_pace where user_id = caller;
  if last_bid > clock_timestamp() - interval '1 second' then
    return jsonb_build_object('ok', false, 'reason', 'hizli', 'lot', public.lot_json(lot, caller));
  end if;
  insert into public.live_pace (user_id, bid_at) values (caller, clock_timestamp())
  on conflict (user_id) do update set bid_at = excluded.bid_at;

  previous := lot.high_bidder;
  insert into public.lot_bids (lot_id, user_id, amount) values (lot.id, caller, p_amount);
  -- Son 2 dakikada gelen teklif süreyi teklif anından 2 dakika sonrasına uzatır.
  update public.lots
  set price = p_amount, high_bidder = caller, bid_count = bid_count + 1,
      ends_at = greatest(ends_at, clock_timestamp() + interval '2 minutes')
  where id = lot.id returning * into lot;

  if previous is not null then
    perform public.notify_user(
      previous, 'gecildi-' || lot.id || '-' || public.now_ms(), 'Teklifin geçildi',
      lot.name || ' için yeni teklif ' || public.money_text(p_amount) || '.',
      jsonb_build_object('screen', 'lot', 'id', lot.id)
    );
  end if;
  return jsonb_build_object('ok', true, 'lot', public.lot_json(lot, caller));
end;
$$;

create or replace function public.admin_list_lots()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  perform public.settle_lots();
  return (
    select coalesce(jsonb_agg(public.lot_json(l, null) || jsonb_build_object(
      'active', l.active, 'orderId', l.order_id,
      'bids', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', b.id, 'name', coalesce(p.name, 'Üye'), 'amount', b.amount, 'at', public.to_ms(b.created_at), 'cancelled', b.cancelled
        ) order by b.amount desc, b.id desc), '[]'::jsonb)
        from (select * from public.lot_bids where lot_id = l.id order by amount desc, id desc limit 30) b
        left join public.profiles p on p.id = b.user_id
      )
    ) order by array_position(array['acik', 'taslak', 'satildi', 'satilmadi', 'iptal'], l.status), l.ends_at desc nulls last, l.id), '[]'::jsonb)
    from public.lots l
  );
end;
$$;

-- p_id boşsa yeni lot açılır. publish true ise lot yayına girer.
create or replace function public.admin_save_lot(p_id text, p_fields jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  current_lot public.lots;
  v_id text := nullif(trim(coalesce(p_id, '')), '');
  v_no text := left(trim(coalesce(p_fields->>'lotNo', '')), 20);
  v_name text := left(trim(coalesce(p_fields->>'name', '')), 120);
  v_weight text := left(trim(coalesce(p_fields->>'weight', '')), 40);
  v_category text := p_fields->>'category';
  v_description text := left(trim(coalesce(p_fields->>'description', '')), 4000);
  v_opening numeric;
  v_raise numeric;
  v_starts timestamptz := public.from_ms(p_fields->'startsAt');
  v_ends timestamptz := public.from_ms(p_fields->'endsAt');
  v_publish boolean := p_fields->>'publish' = 'true';
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if char_length(v_name) < 2 or v_no = '' or v_weight = '' then
    raise exception 'Lot adı, numarası ve ağırlığı gerekli.';
  end if;
  if v_category is null or v_category not in ('ham', 'bileklik', 'koleksiyon', 'nadir') then
    raise exception 'Kategori seç.';
  end if;
  if coalesce(p_fields->>'opening', '') !~ '^[1-9][0-9]{0,8}$' then
    raise exception 'Açılış fiyatı 0’dan büyük tam sayı olmalı.';
  end if;
  if coalesce(p_fields->>'minRaise', '') !~ '^[1-9][0-9]{0,6}$' then
    raise exception 'En az artış 0’dan büyük tam sayı olmalı.';
  end if;
  v_opening := (p_fields->>'opening')::numeric;
  v_raise := (p_fields->>'minRaise')::numeric;

  if v_id is not null then
    select * into current_lot from public.lots where id = v_id for update;
    if not found then
      raise exception 'Lot bulunamadı.';
    end if;
    if current_lot.status not in ('taslak', 'acik') then
      raise exception 'Biten mezat değiştirilemez. Yeni lot aç.';
    end if;
    v_publish := v_publish or current_lot.status = 'acik';
    if current_lot.bid_count > 0 then
      if v_opening <> current_lot.opening or v_raise <> current_lot.min_raise
         or abs(extract(epoch from (v_starts - current_lot.starts_at))) >= 60 or v_starts is null then
        raise exception 'Teklif gelen lotun açılışı, artışı ve başlangıcı değişmez.';
      end if;
      if v_ends < current_lot.ends_at - interval '1 minute' then
        raise exception 'Teklif gelen lotun süresi kısaltılamaz.';
      end if;
    end if;
  end if;

  if v_publish then
    if v_starts is null or v_ends is null then
      raise exception 'Başlangıç ve bitiş zamanını gir.';
    end if;
    if v_ends <= v_starts or v_ends <= now() then
      raise exception 'Bitiş zamanı başlangıçtan ve şu andan sonra olmalı.';
    end if;
    if v_ends > now() + interval '90 days' then
      raise exception 'Bitiş zamanı en çok 90 gün sonrası olabilir.';
    end if;
  end if;

  if v_id is null then
    v_id := 'lot-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
    insert into public.lots (id, lot_no, name, weight, category, description, image_key, image_path, opening, min_raise,
                             starts_at, ends_at, price, status)
    values (v_id, v_no, v_name, v_weight, v_category, v_description, left(coalesce(p_fields->>'imageKey', 'stones'), 30),
            public.valid_image(p_fields->>'imagePath'), v_opening, v_raise, v_starts, v_ends, v_opening,
            case when v_publish then 'acik' else 'taslak' end);
    return v_id;
  end if;

  update public.lots
  set lot_no = v_no, name = v_name, weight = v_weight, category = v_category, description = v_description,
      image_path = coalesce(public.valid_image(p_fields->>'imagePath'), image_path),
      opening = v_opening, min_raise = v_raise, starts_at = v_starts, ends_at = v_ends,
      price = case when bid_count = 0 then v_opening else price end,
      status = case when v_publish then 'acik' else 'taslak' end
  where id = v_id;
  return v_id;
end;
$$;

create or replace function public.admin_cancel_lot(p_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  lot public.lots;
  member uuid;
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  update public.lots set status = 'iptal' where id = p_id and status = 'acik' returning * into lot;
  if not found then
    raise exception 'Bu lot açık değil.';
  end if;
  for member in select distinct user_id from public.lot_bids where lot_id = p_id and not cancelled loop
    perform public.notify_user(
      member, 'iptal-' || p_id, 'Mezat iptal edildi', lot.name || ' mezatı iptal edildi. Teklifin geçersiz.',
      jsonb_build_object('screen', 'lot', 'id', p_id)
    );
  end loop;
end;
$$;

create or replace function public.admin_set_lot_active(p_id text, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  update public.lots set active = coalesce(p_active, false) where id = p_id and status <> 'acik';
  if not found then
    raise exception 'Açık mezat silinemez. Önce iptal et.';
  end if;
end;
$$;

create or replace function public.admin_cancel_bid(p_bid_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  removed public.lot_bids;
  before_top uuid;
  lot public.lots;
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  select lots.* into lot from public.lots join public.lot_bids on lot_bids.lot_id = lots.id
  where lot_bids.id = p_bid_id and lots.status = 'acik' for update of lots;
  if not found then
    raise exception 'Yalnız açık mezattaki teklif geri alınır.';
  end if;
  before_top := lot.high_bidder;
  update public.lot_bids set cancelled = true where id = p_bid_id and not cancelled returning * into removed;
  if not found then
    raise exception 'Bu teklif zaten geri alınmış.';
  end if;
  perform public.recalc_lot(lot.id);
  select * into lot from public.lots where id = lot.id;
  perform public.notify_user(
    removed.user_id, 'geri-' || p_bid_id, 'Teklifin geri alındı',
    lot.name || ' için ' || public.money_text(removed.amount) || ' teklifin yönetim tarafından geri alındı.',
    jsonb_build_object('screen', 'lot', 'id', lot.id)
  );
  if lot.high_bidder is not null and lot.high_bidder is distinct from before_top then
    perform public.notify_user(
      lot.high_bidder, 'yeniden-' || p_bid_id, 'En yüksek teklif sende',
      lot.name || ' için ' || public.money_text(lot.price) || ' teklifin yeniden en yüksek teklif oldu.',
      jsonb_build_object('screen', 'lot', 'id', lot.id)
    );
  end if;
end;
$$;

-- 7) Yayın takvimi ve gerçek satış geçmişi

create table if not exists public.live_shows (
  id text primary key,
  name text not null,
  image_key text not null default 'stones',
  image_path text,
  opening numeric(12, 0) not null check (opening > 0),
  starts_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.live_sales (
  id text primary key,
  name text not null,
  image_key text not null default 'stones',
  image_path text,
  price numeric(14, 0) not null check (price > 0),
  sold_at timestamptz not null default now(),
  active boolean not null default true
);
alter table public.live_shows enable row level security;
alter table public.live_sales enable row level security;
revoke all on public.live_shows from anon, authenticated;
revoke all on public.live_sales from anon, authenticated;
grant select on public.live_shows to anon, authenticated;
grant select on public.live_sales to anon, authenticated;
drop policy if exists "shows readable" on public.live_shows;
create policy "shows readable" on public.live_shows for select using ((active and starts_at is not null) or public.is_admin());
drop policy if exists "sales readable" on public.live_sales;
create policy "sales readable" on public.live_sales for select using (active or public.is_admin());

-- Örnek yayınların tarihi yoktu ("Bugün, 20:30"). Yönetici tarih verince görünür olurlar.
insert into public.live_shows (id, name, image_key, opening) values
  ('y-pembe', 'Pembe Kuvars Özel Parça', 'pembe', 2500),
  ('y-labradorit', 'Labradorit Doğal Parça', 'aventurin', 3000),
  ('y-sitrin', 'Sitrin Doğal Kristal', 'sitrin', 4500),
  ('y-lapis', 'Lapis Lazuli Parça', 'lapis', 6000)
on conflict (id) do nothing;
-- Örnek satış kayıtları gerçek satış olmadığı için gizli gelir.
insert into public.live_sales (id, name, image_key, price, sold_at, active) values
  ('h-kuvars', 'Kristal Kuvars Kütle', 'kuvars', 2800, '2026-11-20 18:40+03', false),
  ('h-opal', 'Opal Doğal Taş Kolye', 'kolye', 14500, '2026-11-20 21:10+03', false),
  ('h-yuzuk', 'Pembe Kuvars Yüzük', 'yuzuk', 9200, '2026-11-19 20:00+03', false)
on conflict (id) do nothing;

create or replace function public.admin_save_show(p_id text, p_fields jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text := nullif(trim(coalesce(p_id, '')), '');
  v_name text := left(trim(coalesce(p_fields->>'name', '')), 120);
  v_starts timestamptz := public.from_ms(p_fields->'startsAt');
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
  if v_id is null then
    v_id := 'yayin-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
    insert into public.live_shows (id, name, image_path, opening, starts_at)
    values (v_id, v_name, public.valid_image(p_fields->>'imagePath'), (p_fields->>'opening')::numeric, v_starts);
    return v_id;
  end if;
  update public.live_shows
  set name = v_name, opening = (p_fields->>'opening')::numeric, starts_at = v_starts,
      image_path = coalesce(public.valid_image(p_fields->>'imagePath'), image_path)
  where id = v_id;
  if not found then
    raise exception 'Yayın bulunamadı.';
  end if;
  return v_id;
end;
$$;

create or replace function public.admin_save_sale(p_id text, p_fields jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := left(trim(coalesce(p_fields->>'name', '')), 120);
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if char_length(v_name) < 2 or coalesce(p_fields->>'price', '') !~ '^[1-9][0-9]{0,10}$' then
    raise exception 'Kayıt adı ve fiyatı gerekli.';
  end if;
  update public.live_sales
  set name = v_name, price = (p_fields->>'price')::numeric,
      sold_at = coalesce(public.from_ms(p_fields->'soldAt'), sold_at),
      image_path = coalesce(public.valid_image(p_fields->>'imagePath'), image_path)
  where id = p_id;
  if not found then
    raise exception 'Kayıt bulunamadı.';
  end if;
end;
$$;

create or replace function public.admin_set_live_record_active(p_kind text, p_id text, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if p_kind = 'yayin' then
    update public.live_shows set active = coalesce(p_active, false) where id = p_id;
  elsif p_kind = 'satis' then
    update public.live_sales set active = coalesce(p_active, false) where id = p_id;
  else
    raise exception 'Kayıt bulunamadı.';
  end if;
  if not found then
    raise exception 'Kayıt bulunamadı.';
  end if;
end;
$$;

-- 8) Canlı mezat: teklif geçmişi, teklif geri alma, sohbet denetimi

alter table public.live_room add column if not exists round uuid not null default gen_random_uuid();

create table if not exists public.live_bids (
  id bigint generated always as identity primary key,
  round uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(14, 0) not null,
  cancelled boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists live_bids_round_idx on public.live_bids (round, amount desc);
alter table public.live_bids enable row level security;
revoke all on public.live_bids from anon, authenticated;

create table if not exists public.chat_log (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists chat_log_user_idx on public.chat_log (user_id);
alter table public.chat_log enable row level security;
revoke all on public.chat_log from anon, authenticated;

create table if not exists public.chat_reports (
  id bigint generated always as identity primary key,
  message_id text not null,
  author_id uuid references auth.users (id) on delete cascade,
  reporter_id uuid references auth.users (id) on delete set null,
  body text not null,
  reason text not null,
  closed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists chat_reports_open_idx on public.chat_reports (created_at) where not closed;
alter table public.chat_reports enable row level security;
revoke all on public.chat_reports from anon, authenticated;

create table if not exists public.chat_words (word text primary key);
alter table public.chat_words enable row level security;
revoke all on public.chat_words from anon, authenticated;
insert into public.chat_words (word) values
  ('amk'), ('aq'), ('amq'), ('amına'), ('amina'), ('amcık'), ('orospu'), ('oruspu'), ('piç'), ('pic'), ('siktir'), ('sikerim'),
  ('sikeyim'), ('sikik'), ('sik'), ('yarrak'), ('yarak'), ('göt'), ('götveren'), ('ibne'), ('kahpe'), ('pezevenk'), ('puşt'),
  ('gavat'), ('kaltak'), ('şerefsiz'), ('serefsiz'), ('oç'), ('fuck'), ('bitch')
on conflict do nothing;

-- Yalnız tam sözcükler elenir ("klasik" gibi sözcükler takılmaz). Bağlantı paylaşımı da kapalıdır.
create or replace function public.chat_allowed(p_text text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_text !~* '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|io|xyz|link)\M)'
    and not exists (
      select 1 from public.chat_words
      where word = any (regexp_split_to_array(lower(translate(p_text, 'İIŞĞÜÖÇ', 'iışğüöç')), '[^a-zçğıöşü]+'))
    );
$$;

create or replace function public.live_push_message(p_prefix text, p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  message_id text := p_prefix || replace(gen_random_uuid()::text, '-', '');
  shown_name text := (select public.mask_name(name) from public.profiles where id = auth.uid());
  next_messages jsonb;
begin
  insert into public.chat_log (id, user_id, body) values (message_id, auth.uid(), p_body);
  -- "by" kişinin kimliğini açmadan aynı kişinin mesajlarını gizlemeye yarar.
  select messages || jsonb_build_array(jsonb_build_object(
    'id', message_id, 'name', coalesce(shown_name, 'Üye'), 'body', p_body,
    'by', substr(md5('turkopal:' || auth.uid()::text), 1, 12)
  ))
  into next_messages
  from public.live_room where lot_id = '042';

  update public.live_room
  set messages = (
        select coalesce(jsonb_agg(elem order by ord), '[]'::jsonb)
        from jsonb_array_elements(next_messages) with ordinality as t(elem, ord)
        where ord > jsonb_array_length(next_messages) - 30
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
  problem text;
  last_bid timestamptz;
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

  insert into public.live_bids (round, user_id, amount) values (room.round, auth.uid(), next_price);
  update public.live_room
  set price = next_price, high_bidder = auth.uid(), updated_at = now()
  where lot_id = '042';
  perform public.live_push_message('c-', public.money_text(next_price) || ' teklif verdi.');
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
  if exists (select 1 from public.profiles where id = auth.uid() and is_blocked) then
    return public.live_state(false, 'engelli');
  end if;

  select * into room from public.live_room where lot_id = '042' for update;
  if not found or not room.on_air then
    return public.live_state(false, 'kapali');
  end if;
  if trimmed = '' then
    return public.live_state(false, 'bos');
  end if;
  if not public.chat_allowed(trimmed) then
    return public.live_state(false, 'uygunsuz');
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
  set on_air = true, price = 0, item_name = '', high_bidder = null, sold_to = null,
      sold_id = '', messages = '[]'::jsonb, round = gen_random_uuid(), updated_at = now()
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
      sold_id = '', messages = '[]'::jsonb, round = gen_random_uuid(), updated_at = now()
  where lot_id = '042' and on_air and trimmed <> '';
  return public.live_state(found);
end;
$$;

-- Canlı fiyatı geçerli en yüksek teklife göre yeniden kurar.
create or replace function public.recalc_live()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  best public.live_bids;
begin
  select live_bids.* into best from public.live_bids
  join public.live_room on live_room.round = live_bids.round and live_room.lot_id = '042'
  where not live_bids.cancelled order by live_bids.amount desc, live_bids.id desc limit 1;
  update public.live_room
  set price = coalesce(best.amount, 0), high_bidder = best.user_id, updated_at = now()
  where lot_id = '042' and trim(item_name) <> '';
end;
$$;

-- Üye hesabını silince teklifleri de silinir, fiyat kalan en yüksek teklife iner.
create or replace function public.live_bids_removed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.live_room where round = old.round and high_bidder = old.user_id) then
    perform public.recalc_live();
  end if;
  return null;
end;
$$;
drop trigger if exists live_bids_removed on public.live_bids;
create trigger live_bids_removed after delete on public.live_bids
  for each row execute function public.live_bids_removed();

-- En yüksek teklifi geri alır, bir önceki geçerli teklife döner.
create or replace function public.undo_live_bid()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  room public.live_room;
  removed public.live_bids;
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  select * into room from public.live_room where lot_id = '042' for update;
  update public.live_bids set cancelled = true
  where id = (select id from public.live_bids where round = room.round and not cancelled order by amount desc, id desc limit 1)
  returning * into removed;
  if not found then
    return public.live_state(false, 'nobid');
  end if;
  perform public.recalc_live();
  update public.live_room
  set messages = messages || jsonb_build_array(jsonb_build_object(
        'id', 's-' || removed.id, 'name', 'TURKOPAL', 'body', public.money_text(removed.amount) || ' teklifi geri alındı.', 'by', ''
      ))
  where lot_id = '042';
  return public.live_state(true);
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
    created_id, winner.id, 'canli', winner_name, coalesce(public.clean_phone(winner.phone), winner.phone),
    winner_name || ' · ' || winner.phone || E'\n' || winner.address,
    '{"kind":"bireysel","company":"","taxOffice":"","taxNumber":"","address":""}'::jsonb,
    jsonb_build_array(jsonb_build_object('title', room.item_name, 'detail', 'Canlı mezat', 'qty', 1, 'price', room.price)),
    room.price
  );
  insert into public.live_sales (id, name, price) values ('satis-' || created_id, room.item_name, room.price);
  perform public.notify_user(
    winner.id, 'satis-' || created_id, 'Canlı mezatı kazandın',
    room.item_name || ' sana ' || public.money_text(room.price) || ' tutarla satıldı.',
    jsonb_build_object('screen', 'siparis', 'id', created_id)
  );

  update public.live_room
  set item_name = '', price = 0, high_bidder = null, sold_to = winner.id,
      sold_id = created_id, messages = '[]'::jsonb, round = gen_random_uuid(), updated_at = now()
  where lot_id = '042';
  return public.live_state(true);
end;
$$;

create or replace function public.report_live_message(p_message_id text, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  message public.chat_log;
begin
  select * into message from public.chat_log where id = p_message_id;
  if not found then
    return false;
  end if;
  if auth.uid() is not null and exists (
    select 1 from public.chat_reports where message_id = p_message_id and reporter_id = auth.uid()
  ) then
    return true;
  end if;
  if (
    select count(*) from public.chat_reports
    where created_at > now() - interval '1 hour' and reporter_id is not distinct from auth.uid()
  ) >= (case when auth.uid() is null then 60 else 20 end) then
    return false;
  end if;
  if not exists (select 1 from public.chat_reports where message_id = p_message_id) then
    perform public.notify_admins('sikayet-' || p_message_id, 'Sohbet şikâyeti', left(message.body, 120));
  end if;
  insert into public.chat_reports (message_id, author_id, reporter_id, body, reason)
  values (p_message_id, message.user_id, auth.uid(), message.body, left(trim(coalesce(p_reason, '')), 200));
  return true;
end;
$$;

create or replace function public.admin_list_reports()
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
      'messageId', r.message_id, 'body', r.body, 'reasons', r.reasons, 'count', r.total,
      'at', public.to_ms(r.first_at), 'author', coalesce(p.name, 'Üye'), 'blocked', coalesce(p.is_blocked, false)
    ) order by r.first_at desc), '[]'::jsonb)
    from (
      select message_id, (array_agg(author_id))[1] as author_id, min(body) as body, count(*) as total, min(created_at) as first_at,
             string_agg(distinct nullif(reason, ''), ', ') as reasons
      from public.chat_reports where not closed group by message_id
    ) r left join public.profiles p on p.id = r.author_id
  );
end;
$$;

-- p_action: 'kapat' yalnız şikâyeti kapatır, 'sil' mesajı siler, 'engelle' mesajı siler ve yazanı engeller.
create or replace function public.admin_moderate_message(p_message_id text, p_action text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  author uuid;
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if p_action not in ('kapat', 'sil', 'engelle') then
    raise exception 'geçersiz işlem';
  end if;
  select user_id into author from public.chat_log where id = p_message_id;
  update public.chat_reports set closed = true where message_id = p_message_id;
  if p_action = 'kapat' then
    return;
  end if;
  if p_action = 'engelle' then
    if author is null or exists (select 1 from public.profiles where id = author and is_admin) then
      raise exception 'Bu üye engellenemez.';
    end if;
    update public.profiles set is_blocked = true where id = author;
  end if;
  update public.live_room
  set messages = (
        select coalesce(jsonb_agg(elem order by ord), '[]'::jsonb)
        from jsonb_array_elements(messages) with ordinality as t(elem, ord)
        where elem->>'id' <> p_message_id
          and (p_action <> 'engelle' or elem->>'by' is distinct from substr(md5('turkopal:' || author::text), 1, 12))
      ),
      updated_at = now()
  where lot_id = '042';
end;
$$;

create or replace function public.admin_set_blocked(target_user uuid, p_blocked boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  update public.profiles set is_blocked = coalesce(p_blocked, false) where id = target_user and not is_admin;
  if not found then
    raise exception 'Bu üye engellenemez.';
  end if;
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
      'isBlocked', profiles.is_blocked,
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

-- 9) Üye kendi hesabını siler. Sipariş kaydı yasal saklama süresi için kalır, hesapla bağı kopar.

-- Üyeden geriye kalan kişisel izler: talep bilgileri ve ekrandaki sohbet mesajları.
create or replace function public.erase_member_traces(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.design_requests set name = 'Silinen üye', phone = '', note = '' where user_id = p_user;
  update public.live_room
  set messages = (
    select coalesce(jsonb_agg(elem order by ord), '[]'::jsonb)
    from jsonb_array_elements(messages) with ordinality as t(elem, ord)
    where elem->>'by' is distinct from substr(md5('turkopal:' || p_user::text), 1, 12)
  )
  where lot_id = '042';
end;
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'yetkisiz';
  end if;
  if public.is_admin() then
    raise exception 'Yönetici hesabı uygulamadan silinemez.';
  end if;
  perform public.erase_member_traces(auth.uid());
  delete from auth.users where id = auth.uid();
end;
$$;

create or replace function public.admin_delete_member(target_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  if target_user = auth.uid() then
    raise exception 'kendi hesabın';
  end if;
  perform public.erase_member_traces(target_user);
  delete from auth.users where id = target_user;
end;
$$;

-- Tasarım görselleri. Dosya veritabanından silinemez; uygulama bu listeyle depodan siler,
-- izni aşağıdaki kurallar verir.
create or replace function public.design_files(p_user uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  owner uuid := coalesce(p_user, auth.uid());
begin
  if auth.uid() is null or (owner <> auth.uid() and not public.is_admin()) then
    raise exception 'yetkisiz';
  end if;
  return (
    select coalesce(jsonb_agg(image_path), '[]'::jsonb) from public.design_requests where user_id = owner
  );
end;
$$;

create or replace function public.design_file_open(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or exists (
    select 1 from public.design_requests where image_path = p_name and user_id = auth.uid()
  );
$$;

drop policy if exists "tasarim sahibi okur" on storage.objects;
create policy "tasarim sahibi okur" on storage.objects
  for select to authenticated
  using (bucket_id = 'tasarim' and public.design_file_open(name));

drop policy if exists "tasarim sahibi siler" on storage.objects;
create policy "tasarim sahibi siler" on storage.objects
  for delete to authenticated
  using (bucket_id = 'tasarim' and public.design_file_open(name));

create or replace function public.admin_delete_design_request(p_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'yetkisiz';
  end if;
  delete from public.design_requests where id = p_id;
end;
$$;

-- 10) İzinler. Önce hepsi kapanır, sonra yalnız gerekenler açılır.

do $$
declare
  signature text;
begin
  foreach signature in array array[
    'mask_name(text)', 'money_text(numeric)', 'from_ms(jsonb)', 'to_ms(timestamptz)', 'valid_image(text)',
    'push_send(uuid[], text, text, jsonb)', 'notify_user(uuid, text, text, text, jsonb)', 'notify_admins(text, text, text)',
    'handle_new_user()', 'shipping_fee(numeric)', 'order_json(public.orders)', 'box_price(text)', 'box_label(text)',
    'move_stock(jsonb, integer)', 'bidder_problem(uuid)', 'recalc_lot(text)', 'lot_bids_removed()', 'settle_lots()',
    'lot_json(public.lots, uuid)', 'recalc_live()', 'live_bids_removed()', 'chat_allowed(text)', 'live_push_message(text, text)',
    'erase_member_traces(uuid)'
  ] loop
    execute 'revoke all on function public.' || signature || ' from public, anon, authenticated';
  end loop;

  -- Misafire de açık olanlar
  foreach signature in array array[
    'place_order(text, jsonb, jsonb, jsonb, jsonb, text, numeric)', 'track_orders(text[])',
    'request_order_change(text, text, text, text)', 'list_lots()', 'lot_bid_list(text)', 'report_live_message(text, text)'
  ] loop
    execute 'revoke all on function public.' || signature || ' from public';
    execute 'grant execute on function public.' || signature || ' to anon, authenticated';
  end loop;

  -- Yalnız giriş yapmış üye (yönetici işlemleri ayrıca is_admin denetler)
  foreach signature in array array[
    'register_push_token(text, text)', 'remove_push_token(text)', 'sync_notices(jsonb)', 'accept_terms(text, text)',
    'place_lot_bid(text, numeric)', 'delete_my_account()', 'place_live_bid(text, numeric)', 'send_live_message(text)',
    'set_live_broadcast(boolean)', 'open_live_item(text)', 'sell_live_item()', 'undo_live_bid()',
    'admin_save_setting(text, jsonb)', 'admin_save_product(text, jsonb)', 'admin_answer_order_request(text, boolean, text)',
    'admin_set_order_status(text, text, text, text)', 'admin_list_lots()', 'admin_save_lot(text, jsonb)', 'admin_cancel_lot(text)',
    'admin_set_lot_active(text, boolean)', 'admin_cancel_bid(bigint)', 'admin_save_show(text, jsonb)', 'admin_save_sale(text, jsonb)',
    'admin_set_live_record_active(text, text, boolean)', 'admin_list_reports()', 'admin_moderate_message(text, text)',
    'admin_set_blocked(uuid, boolean)', 'admin_list_directory()', 'admin_delete_member(uuid)',
    'design_files(uuid)', 'design_file_open(text)', 'admin_delete_design_request(text)'
  ] loop
    execute 'revoke all on function public.' || signature || ' from public, anon';
    execute 'grant execute on function public.' || signature || ' to authenticated';
  end loop;
end $$;

-- 11) Supabase eklentileri. Olmazsa kurulum yine tamamlanır: mezat her açılışta kapanır,
--     bildirimler uygulama içinde kalır.

do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net açılamadı, telefona anlık bildirim gitmez: %', sqlerrm;
end $$;

do $$
begin
  create extension if not exists pg_cron;
  execute $cron$ select cron.schedule('sureli-mezat-kapat', '* * * * *', 'select public.settle_lots()') $cron$;
exception when others then
  raise notice 'pg_cron açılamadı, mezat ilk açılan uygulamada kapanır: %', sqlerrm;
end $$;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------
-- migrations/20261224100000_live_prep_orders.sql ile aynı içerik
-- ---------------------------------------------------------------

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
