# TURKOPAL'i canlıya alma

**22 Aralık 2026 itibarıyla canlıda yapılanlar:** 1. adım (veritabanı), 4. adım (yayın fonksiyonu) ve en kısa şifre kuralı (8). Kalan adımları sırayla yap.

## 1. Veritabanı (yapıldı)

İki dosya canlıda çalıştırıldı: `20261222190000_security_orders.sql` ve `20261222200000_auctions_catalog.sql`. 6 üye ve 3 sipariş yerinde. Süresi dolan mezatları kapatan görev ve bildirim eklentisi açık.

24 Aralık'ta `20261224100000_live_prep_orders.sql` da çalıştırıldı (yayın hazırlığı, başlangıç fiyatı, sipariş adımları). Öncesinin yedeği `yedek_20261224` şemasında.

Değişiklikten önceki tablolar veritabanında `yedek_20261222` şemasında duruyor. İçinde üye bilgisi var ama dışarıya kapalı. Her şeyin çalıştığından emin olunca silebilirsin:

```sql
drop schema yedek_20261222 cascade;
```

## 2. Yöneticiler

Listeye bak:

```sql
select p.id, p.name, u.email, p.is_admin, u.created_at
from public.profiles p join auth.users u on u.id = p.id
where p.is_admin or lower(u.email) = 'ahmet@turkopal.com';
```

Tanımadığın bir yönetici varsa yetkisini al:

```sql
update public.profiles set is_admin = false where id = 'BURAYA-ID';
```

Kendi hesabını yönetici yap:

```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where lower(email) = 'BURAYA-E-POSTAN');
```

Uygulamadan çıkıp yeniden gir. `ahmet@turkopal.com` hesabının şifresi `123456` ise hemen değiştir. Yönetici hesabı mezatlarda teklif veremez; denemek için ayrı bir üye hesabı aç.

## 3. E-posta onayı ve şifre yenileme

Supabase panelinde **Authentication**:

1. **SMTP**: kendi e-posta gönderim hizmetini bağla. Supabase'in hazır gönderimi yalnız deneme içindir, müşterilere ulaşmaz.
2. **Email Templates**: "Confirm signup" ve "Reset password" şablonlarına kodu ekle: `{{ .Token }}`. Supabase şablonları SMTP bağlanmadan düzenletmiyor. Uygulama bağlantı değil kod bekler. Örnek: `TURKOPAL kodun: {{ .Token }}`
3. **Providers > Email**: "Confirm email" ayarını aç. Bunu ancak 1. ve 2. madde bittikten sonra yap, yoksa kimse üye olamaz. (En kısa şifre 8 yapıldı.)

## 4. Sunucu fonksiyonu (yapıldı)

`live-token` güncellendi (OBS bağlantısı dahil). Eski `register-member` fonksiyonu canlıda zaten yüklü değil; yükleme.

## 5. Expo (projesi bağlandı)

Proje Expo'da `sarfea` hesabındaki `turkopal` projesine bağlı. Supabase adresi ve herkese açık anahtar `eas.json` içinde, bütün sürümlere kendiliğinden girer. Gizli LiveKit anahtarlarını oraya yazma; onlar yalnız Supabase fonksiyonunda durur.

Web sayfan hazır olunca `eas.json` içindeki `env` bölümüne `EXPO_PUBLIC_SITE_URL` satırını ekle, örneğin `https://turkopal.com`.

Eski proje `morphase` hesabında duruyor. Oradan alınan deneme sürümü telefonda yüklüyse yenisini kurmadan önce sil; imzaları farklı.

## 6. Telefona bildirim

- **Android:** Firebase'de `com.turkopal.app` paketi için proje aç. `google-services.json` dosyasını proje klasörüne koy ve bana haber ver, `app.json` ayarını ekleyeyim. FCM V1 hizmet anahtarını `npx eas credentials` ile yükle.
- **iOS:** İlk `eas build` sırasında bildirim anahtarını oluşturmasına izin ver.

Bu adım yapılmazsa uygulama çalışır, bildirimler yalnız uygulama içinde görünür.

## 7. Web sayfası

İki mağaza da gizlilik adresini, Google ayrıca web'de hesap silme sayfasını ister.

```powershell
npx expo export -p web
```

Oluşan `dist` klasörünü bir barındırma hizmetine yükle. Bulunamayan adresleri `index.html` dosyasına yönlendir (tek sayfa ayarı), yoksa aşağıdaki bağlantılar açılmaz.

- Gizlilik: `/yasal/gizlilik`
- Hesap silme: `/hesap-sil`
- Koşullar: `/yasal/kosullar`

## 8. Mağaza bilgileri ve ürünler

Uygulamada **Yönetim**:

1. **Mağaza bilgileri**: unvan, adres, telefon, e-posta, vergi bilgileri, kargo firması ve ücreti. Yasal metinler ve sepet bunları kullanır.
2. **Ürünler**: fiyatları kontrol et. Önceden panelden değiştirdiğin fiyatlar yalnız senin cihazındaydı; sunucu koddaki ilk fiyatlarla başlar. Boş kategorilere ürün ekle.
3. **Mezatlar**: örnek lotlar taslak durumda, üyeler görmez. Gerçek ürünlerinle doldurup yayınla ya da sil.

## 9. Gerçek telefonda test

```powershell
npx eas build --profile preview --platform android
```

1. Üye ol, e-postadaki kodla onayla. Uygulamayı kapatıp aç, giriş açık kalmalı.
2. Bir üyeyle ve bir misafirle sipariş ver. Yönetim > Siparişler ekranında görünmeli.
3. 10 dakikalık bir lot yayınla, iki ayrı telefondan teklif ver. Süre bitince kazanana sipariş açılmalı.
4. Kameradan canlı yayın aç. Diğer telefonda görüntü ve ses gelmeli. Teklif ver, "Satıldı" yap.
5. Sohbette bir mesajı şikâyet et, Yönetim > Şikâyetler ekranında gör.
6. Bildirim geldiğini, paylaş düğmesini ve klavyenin yazı alanlarını kapatmadığını kontrol et.
7. Deneme hesabını uygulamadan sil.

Eski uygulama sürümünü artık kullanma; siparişi eski yere yazar.

## 10. Mağazalar

- Yasal metinleri avukata onaylat, ETBİS kaydını yap.
- Apple Developer ve Google Play Console hesaplarını aç. Google kişisel hesabın 13 Kasım 2023'ten sonra açıldıysa 12 kişiyle 14 gün kapalı test ister.
- Gizlilik formlarında ad, e-posta, telefon, adres, sipariş, sohbet mesajı ve yüklenen fotoğrafların toplandığını belirt.
- İnceleme ekibine hazır bir üye hesabı ver ve canlı yayının her zaman açık olmadığını yaz.
- Ekran görüntüsü, tanıtım metni ve yaş derecelendirmesini hazırla.

```powershell
npx eas build --profile production --platform all
```
