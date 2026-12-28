// Veritabanı kurallarının testi: `npm test`
// İsteğe bağlı: node tests/db/test.mjs <eski-sema.sql>  → eski veritabanından yükseltmeyi dener.
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { addUser, ADMIN, ALI, as, AYSE, base, sql } from './ortam.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'supabase');
const migrations = ['20261222190000_security_orders.sql', '20261222200000_auctions_catalog.sql', '20261224100000_live_prep_orders.sql'].map((name) =>
  path.join(root, 'migrations', name),
);
const oldSchema = process.argv[2];

let pass = 0;
let bad = 0;
const ok = (name, good, detail = '') => {
  if (good) {
    pass += 1;
    return;
  }
  bad += 1;
  console.log('HATA', name, typeof detail === 'string' ? detail : JSON.stringify(detail));
};
const rej = async (name, promise, pattern) => {
  try {
    ok(name, false, await promise);
  } catch (error) {
    ok(name, !pattern || pattern.test(error.message), error.message);
  }
};

const VELI = '44444444-4444-4444-8444-444444444444';
const db = await base();
await db.exec(sql(oldSchema ?? path.join(root, 'schema.sql')));
await addUser(db, ADMIN, 'yonetici@test.dev', { name: 'Yönetici Bir' });
await addUser(db, ALI, 'ali@test.dev', { name: 'Ali Veli', phone: '0532 111 22 33', address: 'Lale Sokak 5 Kadıköy', terms: '1.0' });
await addUser(db, AYSE, 'ayse@test.dev', { name: 'Ayşe Can', phone: '0533 111 22 33', address: 'Gül Sokak 7 Beşiktaş' });
await addUser(db, VELI, 'veli@test.dev', { name: 'Veli' });
await db.query('update profiles set is_admin=true where id=$1', [ADMIN]);

if (oldSchema) {
  const old = (id, extra = {}) => ({
    id, createdAt: 1765000000000, total: 349.9, address: 'A', status: 'Hazır',
    lines: [{ title: 'x', detail: 'y', qty: 1, price: 349.9 }], ...extra,
  });
  await db.query('update bags set orders=$1 where user_id=$2', [
    JSON.stringify([old('SP111111'), old('SP222222', { status: 'bozuk', total: 'abc', lines: null })]), ALI,
  ]);
  await db.query('update bags set orders=$1 where user_id=$2', [
    JSON.stringify([old('SP111111', { lines: [{ title: 'k', detail: 'Canlı mezat', qty: 1, price: 5 }] })]), AYSE,
  ]);
  for (const file of migrations) {
    await db.exec(sql(file));
  }
  const rows = (await db.query('select id,status,source from orders order by id')).rows;
  ok('eski siparişler taşındı', rows.length === 3 && rows.some((x) => x.id === 'SP111111-2') && rows.some((x) => x.source === 'canli'), rows);
}
// Göç dosyaları ikinci kez çalışınca veri çoğalmaz, hata vermez.
const count = async (table) => (await db.query(`select count(*)::int c from ${table}`)).rows[0].c;
const before = [await count('orders'), await count('lots'), await count('products'), await count('live_shows')];
await db.exec(sql(migrations[1]));
await db.exec(sql(migrations[2]));
ok('ikinci çalıştırma çoğaltmaz', JSON.stringify(before) === JSON.stringify([await count('orders'), await count('lots'), await count('products'), await count('live_shows')]));
await db.query('delete from orders');

const q = (who, text, params = []) => as(db, who, (tx) => tx.query(text, params));
const rpc = async (who, call, params = []) => Object.values((await q(who, `select ${call}`, params)).rows[0])[0];
const noticesOf = async (id) => (await db.query('select notices from bags where user_id=$1', [id])).rows[0].notices;
const relax = () => db.query("update live_pace set bid_at = now() - interval '1 minute', chat_at = now() - interval '1 minute'");

// --- Yetki -----------------------------------------------------------------
await rej('üye kendini yönetici yapamaz', q(ALI, 'update profiles set is_admin=true where id=$1', [ALI]), /permission denied/);
await rej('üye engelini kaldıramaz', q(ALI, 'update profiles set is_blocked=false where id=$1', [ALI]), /permission denied/);
await rej('profil silinemez', q(ALI, 'delete from profiles where id=$1', [ALI]), /permission denied/);
await rej('profil eklenemez', q(ALI, 'insert into profiles(id,name,is_admin) values ($1,$2,true)', [ALI, 'x']), /permission denied/);
await q(ALI, 'update profiles set phone=$1 where id=$2', ['05321112233', ALI]);
ok('üye telefonunu değiştirir', (await q(ALI, 'select phone from profiles')).rows[0].phone === '05321112233');
ok('başkasını göremez', (await q(ALI, 'select * from profiles')).rows.length === 1);
await rej('anon profil okuyamaz', q(null, 'select * from profiles'), /permission denied/);

const adminCalls = [
  'admin_list_orders()', 'admin_list_directory()', 'admin_list_design_requests()', 'admin_list_lots()', 'admin_list_reports()',
  'set_live_broadcast(true)', "open_live_item('x')", "start_live('{}')", 'sell_live_item()', 'undo_live_bid()',
  "admin_save_product('opal-kolye','{}')", "admin_set_product_active('opal-kolye',false)", "admin_set_order_status('x','Hazır')",
  "admin_update_order('x','yeni adres')", "admin_delete_order('x')", "admin_answer_order_request('x',true,'')",
  "admin_save_lot('a102','{}')", "admin_cancel_lot('a102')", "admin_set_lot_active('a102',false)", 'admin_cancel_bid(1)',
  "admin_save_show('y-pembe','{}')", "admin_save_sale('h-opal','{}')", "admin_set_live_record_active('yayin','y-pembe',false)",
  "admin_save_setting('shop','{}')", "admin_moderate_message('x','sil')", `admin_set_blocked('${AYSE}',true)`, `admin_delete_member('${AYSE}')`,
  "admin_delete_design_request('x')",
];
for (const call of adminCalls) {
  await rej(`üye ${call}`, rpc(ALI, call), /yetkisiz/);
  await rej(`misafir ${call}`, rpc(null, call), /permission denied/);
}
for (const call of [
  "notify_admins('a','b','c')", `notify_user('${ADMIN}','a','b','c','{}')`, 'new_order_id()', "live_push_message('a','b')", 'live_state(true)',
  'settle_lots()', "recalc_lot('a102')", 'recalc_live()', "live_image('{}')", `push_send(array['${ADMIN}'::uuid],'a','b','{}')`, "move_stock('[]',1)", `bidder_problem('${ADMIN}')`,
  `erase_member_traces('${ADMIN}')`,
]) {
  await rej(`iç işlev üyeye kapalı ${call}`, rpc(ALI, call), /permission denied/);
  await rej(`iç işlev misafire kapalı ${call}`, rpc(null, call), /permission denied/);
}
for (const table of ['lots', 'lot_bids', 'live_bids', 'chat_log', 'chat_reports', 'chat_words', 'push_tokens', 'design_requests', 'live_pace']) {
  await rej(`${table} doğrudan okunamaz`, q(ALI, `select * from ${table}`), /permission denied/);
}
await rej('ürün yazılamaz', q(ALI, 'update products set price=1'), /permission denied/);
await rej('sipariş yazılamaz', q(ALI, "update orders set status='Hazır'"), /permission denied/);
await rej('sipariş eklenemez', q(ALI, "insert into orders(id,address,invoice,lines,total) values('a','b','{}','[]',1)"), /permission denied/);
await rej('misafir sipariş okuyamaz', q(null, 'select * from orders'), /permission denied/);
await rej('ayar yazılamaz', q(ALI, "insert into app_settings values('shop','{}')"), /permission denied/);
await rej('onay elle yazılamaz', q(ALI, "insert into legal_consents(user_id,doc,version) values($1,'mezat','1')", [ALI]), /permission denied/);
ok('ürünler herkese açık', (await q(null, 'select * from products')).rows.length === 8);

// --- Sipariş ---------------------------------------------------------------
const delivery = { name: 'Ali Veli', phone: '0532 111 22 33', address: 'Lale Sokak 5 Kadıköy' };
const order = (who, items, total, o = {}) =>
  rpc(who, 'place_order($1,$2,$3,$4,$5,$6,$7)', [
    o.id ?? randomUUID(), JSON.stringify(items), JSON.stringify(o.packages ?? []), JSON.stringify({ ...delivery, ...o.del }),
    JSON.stringify(o.inv ?? { kind: 'bireysel' }), o.consent === undefined ? '1.0' : o.consent, total,
  ]);
const kolye = (qty = 1) => [{ productId: 'opal-kolye', qty }];
let r = await order(ALI, kolye(2), 1);
ok('ucuz toplam reddedilir', !r.ok && r.reason === 'catalog', r);
ok('sözleşme onayı şart', /onayla/.test((await order(ALI, kolye(), 599.9, { consent: null })).message));
const id = randomUUID();
r = await order(ALI, [...kolye(2), { productId: 'opal-mavi', qty: 10 }], 11199.8, { id });
ok('sipariş', r.ok && r.order.total === 11199.8 && r.order.lines.length === 2 && /^SP\d{8}$/.test(r.order.id), r);
const again = await order(ALI, kolye(2), 1199.8, { id });
ok('aynı istek tek sipariş', again.ok && again.order.id === r.order.id, again);
ok('başkası aynı istekle okuyamaz', !(await order(AYSE, kolye(), 599.9, { id })).ok);
ok('10 kg altı', !(await order(ALI, [{ productId: 'opal-mavi', qty: 9 }], 9000)).ok);
for (const qty of [0, -1, 1.5, 'abc', 99999, null]) {
  ok(`adet ${qty}`, !(await order(ALI, [{ productId: 'opal-kolye', qty }], 1)).ok);
}
for (const items of [[], {}, [1, 'a'], [{ productId: 'yok', qty: 1 }]]) {
  ok(`sepet ${JSON.stringify(items)}`, !(await order(ALI, items, 0)).ok);
}
for (const phone of ['0000000000', '123', '0532111223', '5555555555', 'abc', '05321112233999']) {
  ok(`telefon ${phone}`, !(await order(ALI, kolye(), 599.9, { del: { phone } })).ok);
}
for (const address of ['', 'aaaaaaaaaaaaaa', 'kısa ad']) {
  ok(`adres ${address}`, !(await order(ALI, kolye(), 599.9, { del: { address } })).ok);
}
const corporate = (taxNumber) => ({ kind: 'kurumsal', company: 'Abc Ltd', taxOffice: 'Kadıköy', taxNumber, address: 'Lale Sokak 5 Kadıköy' });
ok('vergi no', !(await order(ALI, kolye(), 599.9, { inv: corporate('123456789') })).ok);
const guestKey = randomUUID();
const guest = await order(null, kolye(), 599.9, { id: guestKey, del: { phone: '+90 533 222 33 44' }, inv: corporate('1234567890') });
ok('misafir kurumsal', guest.ok && guest.order.invoice.company === 'Abc Ltd' && guest.order.address.includes('05332223344'), guest);
ok('üye yalnız kendininkini görür', (await q(ALI, 'select * from orders')).rows.length === 1 && (await q(AYSE, 'select * from orders')).rows.length === 0);
for (let i = 0; i < 4; i += 1) {
  await order(ALI, kolye(), 599.9);
}
ok('saatlik sınır', /çok fazla/.test((await order(ALI, kolye(), 599.9)).message));
const list = await rpc(ADMIN, 'admin_list_orders()');
ok('yönetici hepsini görür', list.length === 6 && list.some((x) => x.userId === null && x.name === 'Abc Ltd'), list);
ok('yöneticiye bildirim', (await noticesOf(ADMIN)).length === 6);
await db.query("update orders set created_at = now() - interval '2 hours'");

// Paket, stok ve kargo
const packOf = (extra = {}) => ({ name: 'Hediye', box: 'kurdele', note: 'Mutlu yıllar', items: [{ productId: 'opal-kolye', qty: 1 }, { productId: 'pembe-yuzuk', qty: 2 }], ...extra });
r = await order(AYSE, [], 1529.6, { packages: [packOf()] });
ok('paket siparişi', r.ok && r.order.total === 1529.6 && /Kurdeleli Kutu/.test(r.order.lines[0].detail) && /Not: Mutlu/.test(r.order.lines[0].detail), r);
ok('paketin ucuz fiyatı reddedilir', (await order(AYSE, [], 1, { packages: [packOf()] })).reason === 'catalog');
ok('bilinmeyen kutu', !(await order(AYSE, [], 1, { packages: [packOf({ box: 'altın' })] })).ok);
ok('boş paket', !(await order(AYSE, [], 1, { packages: [packOf({ items: [] })] })).ok);
ok('bozuk paket', !(await order(AYSE, [], 1, { packages: [1, 'a', { box: 'standart', items: 5 }] })).ok);
ok('kg ürün pakete girmez', /pakete eklenemez/.test((await order(AYSE, [], 10000, { packages: [packOf({ box: 'standart', items: [{ productId: 'opal-mavi', qty: 10 }] })] })).message));
await db.query("update products set stock=3 where id='pembe-yuzuk'");
r = await order(AYSE, [{ productId: 'pembe-yuzuk', qty: 2 }], 1529.6 + 899.8, { packages: [packOf()] });
ok('sepet ve paket toplamı stoğu aşamaz', !r.ok && /kalan stok: 3/.test(r.message), r);
r = await order(AYSE, [{ productId: 'pembe-yuzuk', qty: 1 }], 1529.6 + 449.9, { packages: [packOf()] });
const stockOf = async () => (await db.query("select stock from products where id='pembe-yuzuk'")).rows[0].stock;
ok('stok düşer', r.ok && (await stockOf()) === 0, r);
ok('tükendi', /tükendi/.test((await order(AYSE, [{ productId: 'pembe-yuzuk', qty: 1 }], 449.9)).message));
await rpc(ADMIN, 'admin_set_order_status($1,$2)', [r.order.id, 'İptal edildi']);
ok('iptal stoğu geri koyar', (await stockOf()) === 3);
await rpc(ADMIN, 'admin_set_order_status($1,$2)', [r.order.id, 'İptal edildi']);
ok('ikinci iptal stoğu artırmaz', (await stockOf()) === 3);
await rej('iptal geri açılmaz', rpc(ADMIN, 'admin_set_order_status($1,$2)', [r.order.id, 'Hazır']), /açılamaz/);
await db.query("update products set stock=null where id='pembe-yuzuk'");
await rej('eksi kargo', rpc(ADMIN, 'admin_save_setting($1,$2)', ['shop', '{"shippingFee":-5}']), /Kargo/);
await rej('bilinmeyen ayar', rpc(ADMIN, 'admin_save_setting($1,$2)', ['x', '{}']), /check/);
await rpc(ADMIN, 'admin_save_setting($1,$2)', ['shop', '{"shippingFee":89.9,"freeOver":1000}']);
ok('kargo eklenmezse reddedilir', !(await order(AYSE, kolye(), 599.9)).ok);
r = await order(AYSE, kolye(), 689.8);
ok('kargo eklenir', r.ok && r.order.shipping === 89.9, r);
ok('sınır üstü ücretsiz', (await order(AYSE, kolye(2), 1199.8)).ok);
ok('ayar herkese açık', (await q(null, 'select value from app_settings')).rows[0].value.freeOver === 1000);
await rpc(ADMIN, 'admin_save_setting($1,$2)', ['shop', '{}']);

// Durum, takip, iptal ve iade
await rpc(ADMIN, 'admin_set_order_status($1,$2,$3,$4)', [guest.order.id, 'Kargoya verildi', 'Yurtiçi', 'TK123']);
let track = await rpc(null, 'track_orders($1)', [[guestKey]]);
ok('misafir takip numarasını görür', track[0].trackingNo === 'TK123' && track[0].status === 'Kargoya verildi', track);
ok('bilinmeyen anahtar boş döner', (await rpc(null, 'track_orders($1)', [[randomUUID()]])).length === 0);
const change = (who, orderId, key, kind, note = 'sebep') => rpc(who, 'request_order_change($1,$2,$3,$4)', [orderId, key, kind, note]);
ok('anahtarsız misafir iade isteyemez', !(await change(null, guest.order.id, null, 'iade')).ok);
ok('üye başkasının siparişine dokunamaz', !(await change(ALI, r.order.id, null, 'iptal')).ok);
ok('kargodaki sipariş iptal edilmez', !(await change(null, guest.order.id, guestKey, 'iptal')).ok);
ok('misafir iade ister', (await change(null, guest.order.id, guestKey, 'iade')).order.request.status === 'bekliyor');
ok('ikinci talep beklemede', /bekleyen/.test((await change(null, guest.order.id, guestKey, 'iade')).message));
await rpc(ADMIN, 'admin_answer_order_request($1,$2,$3)', [guest.order.id, true, 'Geri gönder']);
track = await rpc(null, 'track_orders($1)', [[guestKey]]);
ok('iade cevabı', track[0].request.status === 'onaylandı' && track[0].request.reply === 'Geri gönder' && track[0].status === 'Kargoya verildi', track);
ok('üye iptal ister', (await change(AYSE, r.order.id, null, 'iptal')).ok);
await rpc(ADMIN, 'admin_answer_order_request($1,$2,$3)', [r.order.id, true, '']);
const mine = (await q(AYSE, 'select status,request from orders where id=$1', [r.order.id])).rows[0];
ok('iptal onaylanınca durum değişir', mine.status === 'İptal edildi', mine);
ok('üyeye cevap bildirimi', (await noticesOf(AYSE))[0].title === 'İptal talebin yanıtlandı');
await rej('bekleyen yokken cevap', rpc(ADMIN, 'admin_answer_order_request($1,$2,$3)', [r.order.id, true, '']), /Bekleyen/);
await rpc(ADMIN, 'admin_set_order_status($1,$2)', [guest.order.id, 'Teslim edildi']);
await db.query("update orders set delivered_at = now() - interval '20 days' where id=$1", [guest.order.id]);
ok('iade süresi', /süresi doldu/.test((await change(null, guest.order.id, guestKey, 'iade')).message));
const track1 = async () => (await rpc(null, 'track_orders($1)', [[guestKey]]))[0];
const steps = (await track1()).history;
ok('durum geçmişi tutulur', steps.map((x) => x.status).join('>') === 'Hazırlanıyor>Kargoya verildi>Teslim edildi' && steps.every((x) => x.at > 1e12), steps);
await rpc(ADMIN, 'admin_set_order_status($1,$2)', [guest.order.id, 'Teslim edildi']);
ok('aynı durum iki kez yazılmaz', (await track1()).history.length === 3);
await rej('geçersiz durum', rpc(ADMIN, 'admin_set_order_status($1,$2)', [guest.order.id, 'xx']), /geçersiz/);
await rpc(ADMIN, 'admin_update_order($1,$2)', [guest.order.id, 'Yeni adres 1']);
await rpc(ADMIN, 'admin_delete_order($1)', [guest.order.id]);

// --- Ürün yönetimi ---------------------------------------------------------
const product = (extra = {}) => JSON.stringify({ name: 'Kolye', subtitle: 'kısa', description: 'açıklama', price: 700, unit: 'adet', minQty: 1, collection: 'tasarim', category: 'kolye', ...extra });
await rpc(ADMIN, "admin_save_product('opal-kolye',$1)", [product()]);
ok('yeni fiyat herkese', Number((await q(null, "select price from products where id='opal-kolye'")).rows[0].price) === 700);
await db.query("update orders set created_at = now() - interval '2 hours'");
ok('eski fiyatla sipariş olmaz', (await order(AYSE, kolye(), 599.9)).reason === 'catalog');
await rpc(ADMIN, "admin_set_product_active('opal-kolye',false)");
ok('kaldırılan ürün', (await order(AYSE, kolye(), 700)).reason === 'catalog');
for (const extra of [{ price: 0 }, { price: -5 }, { price: 'abc' }, { name: 'x' }, { category: '' }, { unit: 'ton' }, { minQty: 0 }, { stock: '-1' }]) {
  await rej(`ürün ${JSON.stringify(extra)}`, rpc(ADMIN, "admin_save_product('opal-mavi',$1)", [product(extra)]));
}
await rej('fotoğrafsız yeni ürün', rpc(ADMIN, 'admin_save_product(null,$1)', [product()]), /fotoğraf/);
const photo = randomUUID();
const newProduct = await rpc(ADMIN, 'admin_save_product(null,$1)', [product({ name: 'Küpe', category: 'kupe', price: 250, stock: 4, imagePath: photo })]);
const made = (await q(null, 'select * from products where id=$1', [newProduct])).rows[0];
ok('yeni ürün herkese görünür', made?.category === 'kupe' && made.image_path === photo && made.stock === 4, made);
ok('yeni ürün satılır', (await order(AYSE, [{ productId: newProduct, qty: 1 }], 250)).ok);
const upload = (who, bucket, name) => q(who, 'insert into storage.objects(bucket_id,name) values($1,$2)', [bucket, name]);
await upload(ADMIN, 'katalog', randomUUID());
await rej('üye katalog görseli yükleyemez', upload(ALI, 'katalog', randomUUID()), /row-level/);
await rej('misafir katalog görseli yükleyemez', upload(null, 'katalog', randomUUID()), /row-level/);

// --- Süreli mezat ----------------------------------------------------------
const listed = async (who) => (await rpc(who, 'list_lots()')).lots;
ok('örnek lotlar taslak', (await listed(null)).length === 0 && (await rpc(ADMIN, 'admin_list_lots()')).length === 21);
const minute = 60000;
const lotFields = (extra = {}) => JSON.stringify({ lotNo: 'A102', name: 'Ametist', weight: '1 kg', category: 'ham', opening: 1000, minRaise: 101, startsAt: Date.now() - minute, endsAt: Date.now() + 60 * minute, publish: true, ...extra });
for (const extra of [{ endsAt: null }, { endsAt: Date.now() - 5 * minute }, { endsAt: Date.now() + 200 * 24 * 60 * minute }, { opening: 0 }, { opening: 10.5 }, { minRaise: 0 }, { category: 'x' }, { name: 'a' }, { startsAt: 'dün' }]) {
  await rej(`lot ${JSON.stringify(extra)}`, rpc(ADMIN, "admin_save_lot('a102',$1)", [lotFields(extra)]));
}
await rpc(ADMIN, "admin_save_lot('a102',$1)", [lotFields()]);
let lot = (await listed(null))[0];
ok('yayınlanan lot görünür', lot.id === 'a102' && lot.status === 'acik' && lot.price === 1000 && lot.mine === false && !('high_bidder' in lot), lot);
const bidLot = (who, amount, lotId = 'a102') => rpc(who, 'place_lot_bid($1,$2)', [lotId, amount]);
await rej('misafir teklif veremez', bidLot(null, 1000), /permission denied/);
ok('kural onayı gerekir', (await bidLot(ALI, 1000)).reason === 'kural');
await rej('uydurma belge', rpc(ALI, "accept_terms('x','1.0')"), /geçersiz/);
for (const member of [ALI, AYSE, VELI]) {
  await rpc(member, "accept_terms('mezat','1.0')");
}
ok('adressiz üye teklif veremez', (await bidLot(VELI, 1000)).reason === 'adres');
ok('yönetici kendi mezadına giremez', (await bidLot(ADMIN, 1000)).reason === 'yonetici');
for (const amount of [999, 1000.5, 'NaN', -5, null]) {
  ok(`teklif ${amount}`, (await bidLot(ALI, amount)).reason === 'dusuk');
}
ok('uçuk teklif', (await bidLot(ALI, 999999999)).reason === 'yuksek');
r = await bidLot(ALI, 1000);
ok('açılış fiyatından ilk teklif', r.ok && r.lot.mine && r.lot.price === 1000 && r.lot.bidCount === 1, r);
ok('kendi teklifinin üstüne veremez', (await bidLot(ALI, 5000)).reason === 'seninki');
ok('en az artış', (await bidLot(AYSE, 1100)).reason === 'dusuk');
ok('ikinci üye geçer', (await bidLot(AYSE, 1101)).ok);
ok('geçilene bildirim', (await noticesOf(ALI))[0].title === 'Teklifin geçildi' && (await noticesOf(ALI))[0].link.id === 'a102');
ok('hız sınırı', (await bidLot(ALI, 2000)).reason === 'hizli');
await relax();
ok('herkes aynı fiyatı görür', (await listed(null))[0].price === 1101 && (await listed(ALI))[0].myBid === 1000 && (await listed(ALI))[0].mine === false);
const bids = await rpc(null, "lot_bid_list('a102')");
ok('teklif geçmişi maskeli', bids.length === 2 && bids[0].name === 'Ayşe C.' && !JSON.stringify(bids).includes(AYSE), bids);
await rej('teklifli lotun açılışı değişmez', rpc(ADMIN, "admin_save_lot('a102',$1)", [lotFields({ opening: 5 })]), /değişmez/);
await rej('teklifli lot kısaltılamaz', rpc(ADMIN, "admin_save_lot('a102',$1)", [lotFields({ endsAt: Date.now() + 2 * minute })]), /kısaltılamaz/);
await rej('açık lot silinemez', rpc(ADMIN, "admin_set_lot_active('a102',false)"), /iptal/);

await bidLot(ALI, 9000);
let adminLot = (await rpc(ADMIN, 'admin_list_lots()')).find((x) => x.id === 'a102');
ok('yönetici teklif sahiplerini görür', adminLot.bids[0].name === 'Ali Veli' && adminLot.bids[0].amount === 9000, adminLot);
await rpc(ADMIN, 'admin_cancel_bid($1)', [adminLot.bids[0].id]);
lot = (await listed(AYSE))[0];
ok('geri alınan teklif düşer', lot.price === 1101 && lot.mine && lot.bidCount === 2, lot);
ok('eski lidere bildirim', (await noticesOf(AYSE))[0].title === 'En yüksek teklif sende');
await rej('aynı teklif iki kez geri alınmaz', rpc(ADMIN, 'admin_cancel_bid($1)', [adminLot.bids[0].id]), /zaten/);

// Son 2 dakika uzatması
await db.query("update lots set ends_at = now() + interval '30 seconds' where id='a102'");
await relax();
r = await bidLot(ALI, 1500);
ok('son dakika teklifi süreyi uzatır', r.ok && r.lot.endsAt - Date.now() > 110000 && r.lot.endsAt - Date.now() < 125000, r);
// Kapanış
await db.query("update lots set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 second' where id='a102'");
ok('süre dolunca teklif yok', (await bidLot(AYSE, 3000)).reason === 'bitti');
lot = (await listed(ALI))[0];
ok('kazanan tek kişi', lot.status === 'satildi' && lot.mine && lot.orderId, lot);
ok('kaybeden kazanmaz', (await listed(AYSE))[0].mine === false && (await listed(AYSE))[0].orderId === null);
const won = (await q(ALI, "select * from orders where source='sureli'")).rows;
ok('kazanana sipariş', won.length === 1 && Number(won[0].total) === 1500 && won[0].id === lot.orderId && won[0].phone === '05321112233', won);
await listed(null);
await listed(null);
ok('tekrar okumak ikinci sipariş açmaz', (await db.query("select count(*)::int c from orders where source='sureli'")).rows[0].c === 1);
ok('kazanana bildirim', (await noticesOf(ALI))[0].title === 'Mezatı kazandın');
ok('yöneticiye satış bildirimi', (await noticesOf(ADMIN))[0].title === 'Süreli mezat satışı');
await rej('biten lot değişmez', rpc(ADMIN, "admin_save_lot('a102',$1)", [lotFields()]), /Biten/);
await rpc(ADMIN, "admin_set_lot_active('a102',false)");
ok('silinen lot görünmez', (await listed(null)).length === 0);
// Teklifsiz kapanış, başlamamış lot, iptal
const fresh = await rpc(ADMIN, 'admin_save_lot(null,$1)', [lotFields({ lotNo: 'N1', name: 'Yeni' })]);
await db.query("update lots set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 second' where id=$1", [fresh]);
ok('teklifsiz lot satılmaz', (await listed(null))[0].status === 'satilmadi');
const later = await rpc(ADMIN, 'admin_save_lot(null,$1)', [lotFields({ startsAt: Date.now() + 10 * minute })]);
ok('başlamadan teklif yok', (await bidLot(ALI, 1000, later)).reason === 'baslamadi');
ok('taslağa teklif yok', (await bidLot(ALI, 90000, 'l087')).reason === 'yok');
const doomed = await rpc(ADMIN, 'admin_save_lot(null,$1)', [lotFields({ name: 'İptallik' })]);
await relax();
await bidLot(ALI, 1000, doomed);
await rpc(ADMIN, 'admin_cancel_lot($1)', [doomed]);
ok('iptal bildirimi', (await noticesOf(ALI))[0].title === 'Mezat iptal edildi');
await relax();
ok('iptal edilen lota teklif yok', (await bidLot(AYSE, 5000, doomed)).reason === 'bitti');

// --- Yayın takvimi ---------------------------------------------------------
ok('tarihsiz yayın gizli', (await q(null, 'select * from live_shows')).rows.length === 0 && (await q(ADMIN, 'select * from live_shows')).rows.length === 4);
ok('örnek satışlar gizli', (await q(null, 'select * from live_sales')).rows.length === 0);
await rej('tarihsiz kaydedilmez', rpc(ADMIN, "admin_save_show('y-pembe',$1)", ['{"name":"Yayın","opening":500}']), /zamanı/);
await rpc(ADMIN, "admin_save_show('y-pembe',$1)", [JSON.stringify({ name: 'Yayın', opening: 500, startsAt: Date.now() + minute })]);
ok('tarih verilen yayın görünür', (await q(null, 'select * from live_shows')).rows[0].name === 'Yayın');
await rpc(ADMIN, "admin_save_show('y-pembe',$1)", [JSON.stringify({ name: 'Yayın', opening: 500, startsAt: Date.now() + minute, about: 'Bilgi', productId: 'opal-kolye' })]);
let liveShow = (await q(null, 'select * from live_shows')).rows[0];
ok('yayına ürün seçilir', liveShow.image_key === 'urun:opal-kolye' && liveShow.image_path === null && liveShow.about === 'Bilgi', liveShow);
await rej('olmayan ürün seçilemez', rpc(ADMIN, "admin_save_show('y-pembe',$1)", [JSON.stringify({ name: 'Yayın', opening: 500, startsAt: 1, productId: 'yok' })]), /ürün bulunamadı/);
const coverPhoto = randomUUID();
await upload(ADMIN, 'katalog', coverPhoto);
await rpc(ADMIN, "admin_save_show('y-pembe',$1)", [JSON.stringify({ name: 'Yayın', opening: 500, startsAt: Date.now() + minute, productId: 'opal-kolye', imagePath: coverPhoto })]);
liveShow = (await q(null, 'select * from live_shows')).rows[0];
ok('ürünle birlikte fotoğraf eklenir', liveShow.image_path === coverPhoto && liveShow.about === 'Bilgi', liveShow);
await rpc(ADMIN, "admin_save_show('y-pembe',$1)", [JSON.stringify({ name: 'Yayın', opening: 500, startsAt: Date.now() + minute })]);
ok('kayıtta fotoğraf korunur', (await q(null, 'select * from live_shows')).rows[0].image_path === coverPhoto);
await rej('yayın elle yazılamaz', q(ALI, 'update live_shows set opening=1'), /permission denied/);

// --- Canlı mezat ve sohbet -------------------------------------------------
await db.query("update bags set live_reminded='[\"y-pembe\"]' where user_id=$1", [VELI]);
const bid = (who, amount) => rpc(who, "place_live_bid('042',$1)", [amount]);
ok('kapalıyken teklif', (await bid(ALI, 500)).reason === 'kapali');
await rpc(ADMIN, 'set_live_broadcast(true)');
ok('hatırlatma kurana haber', (await noticesOf(VELI))[0].title === 'Canlı mezat başladı');
await rpc(ADMIN, "open_live_item('Büyük Opal')");
await relax();
for (const amount of [100, 500.5, 'NaN']) {
  ok(`canlı teklif ${amount}`, (await bid(ALI, amount)).reason === 'dusuk');
}
ok('canlı uçuk teklif', (await bid(ALI, 999999999)).reason === 'yuksek');
let b = await bid(ALI, 500);
ok('canlı teklif', b.accepted && b.price === 500 && b.messages.length === 1 && b.messages[0].name === 'Ali V.' && b.messages[0].body === '₺500 teklif verdi.' && !('sold_to' in b), b);
ok('canlıda kendi üstüne veremez', (await bid(ALI, 900)).reason === 'seninki');
ok('canlı ikinci üye', (await bid(AYSE, 1500)).accepted);
ok('yönetici canlıda teklif veremez', (await bid(ADMIN, 5000)).reason === 'yonetici');
await rej('misafir canlı teklif', bid(null, 9000), /permission denied/);
b = await rpc(ADMIN, 'undo_live_bid()');
ok('canlı teklif geri alınır', b.accepted && b.price === 500 && /geri alındı/.test(b.messages.at(-1).body), b);
await relax();
ok('geri alınan üye yeniden verebilir', (await bid(AYSE, 1500)).accepted);
const say = (who, text) => rpc(who, 'send_live_message($1)', [text]);
b = await say(ALI, '  klasik   opal ');
ok('mesaj', b.accepted && b.messages.at(-1).body === 'klasik opal' && /^[0-9a-f]{12}$/.test(b.messages.at(-1).by), b);
ok('mesaj hızı', (await say(ALI, 'b')).reason === 'hizli');
for (const text of ['SİKTİR git', 'şerefsiz herif', 'bak www.dolandir.com', 'https://x.y']) {
  await relax();
  ok(`uygunsuz ${text}`, (await say(ALI, text)).reason === 'uygunsuz');
}
await relax();
b = await say(ALI, 'can sıkıcı mesaj');
const messageId = b.messages.at(-1).id;
ok('şikâyet', (await rpc(AYSE, 'report_live_message($1,$2)', [messageId, 'Hakaret'])) && (await rpc(AYSE, 'report_live_message($1,$2)', [messageId, 'Hakaret'])));
ok('misafir şikâyeti', await rpc(null, 'report_live_message($1,$2)', [messageId, 'Spam']));
ok('olmayan mesaj', !(await rpc(AYSE, "report_live_message('yok','x')")));
const reports = await rpc(ADMIN, 'admin_list_reports()');
ok('şikâyet listesi', reports.length === 1 && reports[0].count === 2 && reports[0].author === 'Ali Veli', reports);
await rpc(ADMIN, 'admin_moderate_message($1,$2)', [messageId, 'engelle']);
const room = (await q(null, 'select price,messages,on_air,item_name,sold_id from live_room')).rows[0];
ok('engellenen kişinin mesajları silinir', room.on_air && !JSON.stringify(room.messages).includes('sıkıcı') && !JSON.stringify(room.messages).includes('klasik'), room);
ok('şikâyet kapanır', (await rpc(ADMIN, 'admin_list_reports()')).length === 0);
await relax();
ok('engelli yazamaz', (await say(ALI, 'merhaba')).reason === 'engelli');
ok('engelli teklif veremez', (await bid(ALI, 9000)).reason === 'engelli' && (await bidLot(ALI, 9000, later)).reason === 'engelli');
await rpc(ADMIN, 'admin_set_blocked($1,false)', [ALI]);
ok('engel kalkar', (await say(ALI, 'merhaba')).accepted);
await rej('yönetici engellenemez', rpc(ADMIN, 'admin_set_blocked($1,true)', [ADMIN]), /engellenemez/);
await rej('kazanan gizli', q(ALI, 'select sold_to from live_room'), /permission denied/);
await rej('teklif sahibi gizli', q(null, 'select high_bidder from live_room'), /permission denied/);
b = await rpc(ADMIN, 'sell_live_item()');
ok('canlı satış', b.accepted && b.sold_id, b);
const liveWon = (await q(AYSE, "select * from orders where source='canli'")).rows;
ok('canlı kazanana sipariş', liveWon.length === 1 && liveWon[0].id === b.sold_id && Number(liveWon[0].total) === 1500, liveWon);
ok('ikinci satış yok', (await rpc(ADMIN, 'sell_live_item()')).reason === 'nobid');
const sales = (await q(null, 'select * from live_sales')).rows;
ok('gerçek satış geçmişe düşer', sales.length === 1 && sales[0].name === 'Büyük Opal' && Number(sales[0].price) === 1500, sales);

// --- Hazırlanan yayın ------------------------------------------------------
await rpc(ADMIN, 'set_live_broadcast(false)');
await rej('başlıksız yayın', rpc(ADMIN, 'start_live($1)', ['{"opening":500}']), /başlığı/);
await rej('fiyatsız yayın', rpc(ADMIN, 'start_live($1)', ['{"name":"Opal"}']), /Başlangıç/);
ok('hatalı hazırlık yayını açmaz', (await q(null, 'select on_air from live_room')).rows[0].on_air === false);
b = await rpc(ADMIN, 'start_live($1)', [JSON.stringify({ name: 'Özel  Opal', about: 'Elde işlendi', opening: 2000, showId: 'y-pembe' })]);
ok('yayın bilgileriyle açılır', b.item_name === 'Özel Opal' && b.item_about === 'Elde işlendi' && Number(b.opening) === 2000 && b.image_path === coverPhoto && b.price === 0, b);
const open = (await q(null, 'select on_air,opening,item_about,image_path,image_key from live_room')).rows[0];
ok('misafir yayın bilgisini görür', open.on_air && Number(open.opening) === 2000, open);
await relax();
ok('başlangıcın altında teklif yok', (await bid(ALI, 1999)).reason === 'dusuk');
ok('başlangıç fiyatından ilk teklif', (await bid(ALI, 2000)).accepted);
ok('sonraki teklif 101 artırır', (await bid(AYSE, 2100)).reason === 'dusuk' && (await bid(AYSE, 2101)).accepted);
b = await rpc(ADMIN, 'undo_live_bid()');
b = await rpc(ADMIN, 'undo_live_bid()');
await relax();
ok('teklifler geri alınınca başlangıca döner', b.price === 0 && (await bid(ALI, 1000)).reason === 'dusuk' && (await bid(ALI, 2000)).accepted, b);
const stockBefore = JSON.stringify((await db.query('select id,stock from products order by id')).rows);
b = await rpc(ADMIN, 'sell_live_item()');
ok('satış geçmişine görsel düşer', b.accepted && b.item_about === '' && Number(b.opening) === 0 && (await db.query('select image_path from live_sales where id=$1', ['satis-' + b.sold_id])).rows[0].image_path === coverPhoto, b);
ok('canlı satış stoğu değiştirmez', stockBefore === JSON.stringify((await db.query('select id,stock from products order by id')).rows));
b = await rpc(ADMIN, "open_live_item('Sıradaki',50)");
await relax();
ok('sonraki ürün kendi başlangıcıyla açılır', Number(b.opening) === 50 && b.image_path === null && (await bid(AYSE, 49)).reason === 'dusuk' && (await bid(AYSE, 50)).accepted, b);
await rej('kuruşlu başlangıç', rpc(ADMIN, "open_live_item('Sıradaki',50.5)"), /tam sayı/);
await rpc(ADMIN, 'set_live_broadcast(false)');
await rpc(ADMIN, 'set_live_broadcast(true)');

// --- Tasarım talebi --------------------------------------------------------
const designId = randomUUID();
const design = (who, key, qty = 500, phone = '05551112233') => rpc(who, 'submit_design_request($1,$2,$3,$4,$5,$6)', [key, 'Mavi Opal', qty, 'not', 'Can Er', phone]);
await rej('kötü dosya adı', upload(null, 'tasarim', '../a'), /row-level/);
ok('görselsiz talep', !(await design(null, designId)).ok);
await upload(null, 'tasarim', designId);
ok('görseli yalnız yönetici görür', (await q(null, "select * from storage.objects where bucket_id='tasarim'")).rows.length === 0 && (await q(ALI, "select * from storage.objects where bucket_id='tasarim'")).rows.length === 0 && (await q(ADMIN, "select * from storage.objects where bucket_id='tasarim'")).rows.length === 1);
ok('az adet', !(await design(ALI, designId, 499)).ok);
r = await design(ALI, designId);
ok('talep', r.ok && (await design(ALI, designId)).id === r.id && (await rpc(ADMIN, 'admin_list_design_requests()')).length === 1, r);

// --- Bildirim ve cihaz -----------------------------------------------------
await rej('geçersiz cihaz', rpc(ALI, "register_push_token('abc','ios')"), /geçersiz/);
await rpc(ALI, "register_push_token('ExponentPushToken[abc]','ios')");
await rpc(AYSE, "register_push_token('ExponentPushToken[abc]','ios')");
ok('cihaz son giriş yapana geçer', (await db.query('select user_id from push_tokens')).rows[0].user_id === AYSE);
await rpc(ALI, "remove_push_token('ExponentPushToken[abc]')");
ok('başkasının cihazı silinmez', (await count('push_tokens')) === 1);
await db.exec(`create schema net; create table net.sent(url text, body jsonb);
  create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
  returns bigint language sql security definer as $$ insert into net.sent values (url, body); select 1::bigint $$;`);
await rpc(ADMIN, 'admin_set_order_status($1,$2)', [liveWon[0].id, 'Hazır']);
const sent = (await db.query('select * from net.sent')).rows;
ok('telefona bildirim gider', sent.length === 1 && sent[0].body[0].to === 'ExponentPushToken[abc]' && sent[0].body[0].data.link.id === liveWon[0].id, sent);
await db.exec('drop schema net cascade');
const synced = await rpc(ALI, 'sync_notices($1)', [JSON.stringify([{ id: 'yerel', title: 'a', body: 'b', at: Date.now(), read: true }, { bozuk: 1 }, 5])]);
ok('bildirimler birleşir', synced[0].id === 'yerel' && synced.length > 3 && !synced.some((x) => x.bozuk), synced);
const firstServer = synced.find((x) => x.id !== 'yerel');
const marked = await rpc(ALI, 'sync_notices($1)', [JSON.stringify([{ ...firstServer, read: true }])]);
ok('okundu kalır', marked.find((x) => x.id === firstServer.id).read === true && marked.length === synced.length);

// --- Hesap silme -----------------------------------------------------------
await rej('yönetici kendini silemez', rpc(ADMIN, 'delete_my_account()'), /silinemez/);
await rej('misafir silemez', rpc(null, 'delete_my_account()'), /permission denied/);
await relax();
const shared = await rpc(ADMIN, 'admin_save_lot(null,$1)', [lotFields({ name: 'Ortak' })]);
await bidLot(AYSE, 1000, shared);
await bidLot(ALI, 2000, shared);
await rpc(ADMIN, "open_live_item('Son Ürün')");
await relax();
await bid(AYSE, 300);
await bid(ALI, 800);
const files = (who) => q(who, "delete from storage.objects where bucket_id='tasarim' returning name");
ok('başkasının görseli silinemez', (await files(AYSE)).rows.length === 0 && (await files(null)).rows.length === 0);
await rej('başkasının görsel listesi alınamaz', rpc(AYSE, 'design_files($1)', [ALI]), /yetkisiz/);
ok('görseli olmayana boş liste', (await rpc(AYSE, 'design_files()')).length === 0);
ok('yönetici üyenin görsellerini listeler', (await rpc(ADMIN, 'design_files($1)', [ALI]))[0] === designId);
ok('üye kendi görselini siler', (await rpc(ALI, 'design_files()'))[0] === designId && (await files(ALI)).rows.length === 1);
await rpc(ALI, 'delete_my_account()');
ok('hesap silinir', (await db.query('select 1 from auth.users where id=$1', [ALI])).rows.length === 0 && (await db.query('select 1 from bags where user_id=$1', [ALI])).rows.length === 0);
ok('sipariş kaydı kalır', (await db.query("select count(*)::int c from orders where user_id is null and customer='Ali Veli'")).rows[0].c > 0);
ok('talepteki kimlik silinir', (await db.query('select name,phone from design_requests')).rows[0].phone === '');
await rpc(ADMIN, 'admin_delete_design_request($1)', [(await rpc(ADMIN, 'admin_list_design_requests()'))[0].id]);
ok('yönetici talebi siler', (await rpc(ADMIN, 'admin_list_design_requests()')).length === 0);
lot = (await listed(AYSE)).find((x) => x.id === shared);
ok('silinen üyenin teklifi düşer', lot.price === 1000 && lot.mine && lot.bidCount === 1, lot);
ok('canlı fiyat da düşer', Number((await q(null, 'select price from live_room')).rows[0].price) === 300);
b = await rpc(ADMIN, 'sell_live_item()');
ok('kalan en yüksek teklif kazanır', b.accepted && (await q(AYSE, 'select id from orders where id=$1', [b.sold_id])).rows.length === 1);

console.log(`${pass} geçti, ${bad} hatalı`);
process.exit(bad ? 1 : 0);
