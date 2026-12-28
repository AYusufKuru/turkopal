# TURKOPAL yayın öncesi test raporu

Tarih: 22 Aralık 2026 · Sürüm: 1.0.0 · Expo SDK 58

## Bugünkü durum

**Kod tarafında açık engel kalmadı; mağazaya göndermeden önce senin yapman gereken kurulum adımları ve gerçek telefon testi var.** Hiçbir özellik çıkarılmadı. Veritabanı ve yayın fonksiyonu canlıya yüklendi. Kalan adımlar [KURULUM.md](KURULUM.md) içinde.

### Engeller

| Madde | Durum |
|---|---|
| E1, E2, E3 güvenlik | Düzeltildi. Yönetici yetkisi yalnız `is_admin` ile verilir, fiyatı ve toplamı sunucu hesaplar |
| E4, E6, E9 sipariş ve talep | Düzeltildi. Misafir siparişi ve tasarım talebi yönetime ulaşıyor, durum geri dönmüyor |
| E5 süreli mezat | Tamamlandı. Teklifler ortak, süre sunucuda, son 2 dakikadaki teklif süreyi uzatır, geçilen üyeye bildirim gider, kazanana sipariş açılır |
| E7 oturumun kalıcılığı | Kodda düzeltildi. Gerçek telefonda denenmedi |
| E8 yönetim | Tamamlandı. Ürün, stok, fotoğraf, lot, yayın ve bölüm düzeni herkese yansıyor |
| E10 hesap silme | Tamamlandı. Uygulamada ve web'de `/hesap-sil` |
| E11 yasal metinler | Yazıldı, onay kutuları ve onay kaydı eklendi. Mağaza bilgilerini doldurman ve avukat onayı gerekiyor |
| E12 sohbet denetimi | Tamamlandı. Şikâyet, gizleme, mesaj silme, üye engelleme |
| E13 iOS kimliği | Düzeltildi: `com.turkopal.app` |

### Yüksek öncelikliler

| Madde | Durum |
|---|---|
| Y1, Y3, Y5, Y6, Y7, Y9, Y10, Y11, Y12, Y13 | Düzeltildi |
| Y2 sunucu ayarı | Hazır yönetici hesabı kaldırıldı. EAS değişkenlerini senin girmen gerekiyor |
| Y4 e-posta onayı | Uygulama hazır. Supabase panelinden açman gerekiyor |
| Y8 anlık bildirim | Kod hazır, uygulama içi bildirim çalışıyor. Telefona gitmesi için Firebase ve Apple ayarı gerekiyor |
| Y14 git kaydı | Bekliyor. Onayınla yapılacak |

### Orta ve düşük öncelikliler

Görünüm, işlev ve teknik maddelerin hepsi ele alındı. Kalanlar:
- Küpe, Tesbih ve Set kategorileri hâlâ boş. Ürün ekleme ekranı hazır, ürünleri senin girmen gerekiyor.
- `npm audit` 15 açık gösteriyor (12 yüksek, 3 orta; kritik yok). Hepsi Expo derleme araçlarında. Zorla düzeltmek Expo sürümünü bozacağı için bırakıldı.

### Nasıl test edildi

| Test | Sonuç |
|---|---|
| Veritabanı testleri | 298 geçti, 0 hata; eski veritabanından yükseltme 299 geçti, 0 hata |
| Tür denetimi ve kod denetimi | Hatasız |
| Android, iOS ve web paketleri | Üretiliyor (imzalı mağaza yapısı değil) |
| Uçtan uca, sahte sunucuyla | Aşağıdaki akışlar çalıştı |

Denenen akışlar: kayıt ve e-posta kodu, şifre yenileme, sepet, kargo ücreti, üye ve misafir siparişi, paket oluşturma, iptal talebi ve cevabı, kargo takibi, hesap silme; fotoğraflı ürün ekleme, stok bitince "Tükendi", lot yayınlama ve iptali, süreli ve canlı mezatta teklif, satış ve sipariş, teklif geri alma, şikâyet, üye engelleme. Ekranlar 320, 390 ve 1024 piksel genişlikte kontrol edildi.

Bu testte ayrıca şunlar bulunup düzeltildi: tarayıcıda canlı yayının sesi hiç açılmıyordu, mobil tarayıcıda alt menü bazı sayfalarda ekran dışında kalıyordu, dar ekranda teklif artış düğmeleri okunmuyordu, canlı sohbet teklif çubuğunun üstüne biniyordu.

Son kontrolde üç açık daha bulunup kapatıldı:
- Eski kayıt fonksiyonu (`register-member`), e-posta onayını atlayarak hesap açabiliyordu. Canlıda yüklü olmadığı görüldü, dosyası da kapatıldı.
- Canlı yayında üyenin hesap numarası diğer izleyicilere görünüyordu.
- Hesap silinince özel tasarım için yüklenen görseller depoda kalıyordu. Yönetici artık tasarım talebini de görseliyle silebiliyor.

### Denenmeyenler

- Gerçek telefon veya emülatör: kamera, canlı yayının görüntü ve sesi, telefona gelen bildirim, klavye, paylaşım menüsü.
- iOS cihaz.
- Gerçek Supabase sunucusunda üye girişi, sipariş, teklif ve e-posta gönderimi. Misafir olarak okuma ve anlık veri bağlantısı canlıda denendi, çalışıyor.

### Senin karar vermen gerekenler

Metinlere ben yazdım, işine uymuyorsa değiştirelim:
- 14 günlük iade hakkı mezat ürünlerinde de geçerli.
- Belirttiğin kargo firmasıyla gelen iadenin kargosunu mağaza öder.
- Mezatta kazanılan üründen ayrıca kargo ücreti alınmaz.
- Sohbet şikâyetleri 24 saat içinde incelenir.

Avukata sorulacaklar: yasal metinlerin tamamı, "Enerji" ve "Çakra" geçen ürün adları ile "eşsiz enerji" ifadesi, marka tescilli değilse ® işareti, yurt dışındaki sunuculara veri aktarımı. Hesap silinince siparişler sunucuda kalır; süresini de sor.

---

# İlk test: düzeltmelerden önceki hali

Buradan aşağısı ilk testin kaydıdır, bugünkü durumu anlatmaz.

## Sonuç

**Uygulama yayına hazır değildi.** Tasarım büyük ölçüde oturmuş ve kod hatasız derleniyor. Ancak siparişlerin bir kısmı sana hiç ulaşmıyor, süreli mezat gerçek bir mezat gibi çalışmıyor ve veritabanı kuralları herhangi bir üyenin kendini yönetici yapmasına izin veriyor.

| Önem | Adet | Anlamı |
|---|---|---|
| Engel | 13 | Düzelmeden yayınlama |
| Yüksek | 14 | Yayından önce düzeltilmeli |
| Orta / düşük | 16 | İlk güncellemeye kalabilir |

Her bulgunun yanında nasıl anlaşıldığı yazıyor:
- **Test edildi:** çalıştırıp gördüm.
- **Koddan:** kod veya veritabanı dosyası açıkça böyle; canlıda denemedim.
- **Teyit et:** kesin cevap için senin bir yere bakman gerekiyor.

---

## 1. Engeller

### Güvenlik

**E1. Her üye kendini yönetici yapabilir.** (Koddan)
`supabase/schema.sql` içindeki "own profile" kuralı, üyeye kendi profil satırının tamamını değiştirme izni veriyor. `is_admin` alanı da bu satırda. Kendini yönetici yapan biri bütün üyelerin adını, e-postasını, siparişlerini ve adreslerini görebilir, şifrelerini değiştirebilir, hesapları silebilir.

Düzeltmesi hazır: [KURULUM.md](KURULUM.md), 1. ve 2. adım.

**E2. `ahmet@turkopal.com` adresi otomatik olarak yönetici sayılıyor.** (E-posta onayının kapalı olduğu canlıda test edildi; hesabın durumunu teyit et)
Bu adres kodda ve sunucu fonksiyonlarında yayın açma, ürün açma ve satma yetkisine sahip. Canlı sunucuda e-posta onayı kapalı, yani adres henüz kayıtlı değilse ilk kaydeden kişi bu yetkileri alır. Kayıtlıysa ve şifresi `123456` ise durum daha kötü, çünkü bu şifre uygulama paketinin içinde duruyor.
Yapılacak: hesabı kontrol et, şifresini hemen değiştir, e-postaya dayalı yetkiyi kaldırıp yalnızca `is_admin` kullan.

**E3. Üye kendi siparişinin tutarını ve durumunu değiştirebilir.** (Koddan)
Siparişler üyenin serbestçe yazabildiği `bags` tablosunda. 10.000 TL'lik sipariş 1 TL yapılabilir. Fiyat da telefonda hesaplanıyor, sunucu kontrol etmiyor.
Yapılacak: siparişler ayrı bir tabloda, sunucu fonksiyonuyla oluşturulmalı.

### Çalışmayan temel işlevler

**E4. Misafir siparişleri sana ulaşmıyor.** (Koddan; akış yerelde test edildi)
Misafir "Siparişi Tamamla" deyince "Siparişin alındı" yazıyor, ama sipariş sunucuya hiç gönderilmiyor. Üye siparişinde de internet koparsa hata gösterilmiyor ve sipariş kaybolabiliyor.

**E5. Süreli mezat gerçek değil.** (Test edildi)
- Teklifler yalnızca teklif verenin kendi hesabında kalıyor. Bir üye 999.999.999 TL verdi, ikinci üye fiyatı hâlâ 10.500 TL gördü.
- Geri sayım her açılışta başa dönüyor. Aynı lot her seferinde 11 saat 26 dakikadan başlıyor.
- Süre dolunca birden fazla kişi "Kazandın" yazısı görebilir ve kazanana sipariş oluşmuyor.
- "Satıldı" görünen lotlar ve yayın geçmişindeki satışlar koda elle yazılmış örnek veriler.

Bu, tüketiciyi yanıltma ve mağazadan ret sebebidir. Sunucuya taşınmalı.

**E6. "Kendi Tasarımını Oluştur" talebi kimseye gitmiyor.** (Koddan)
"Talep alındı, teklif iletilecek" deniyor, ama talep yalnızca telefonda tutuluyor.

**E7. Telefonda oturum ve veriler kalıcı değil.** (Koddan, gerçek cihazda teyit et)
Kayıt sistemi `localStorage` kullanıyor. Bu, tarayıcıda var ama React Native'de yok. Uygulama kapanınca oturum, misafir sepeti ve ayarlar silinir; kullanıcı her açılışta yeniden giriş yapar. (`lib/kv.ts`, `lib/supabase.ts`)

**E8. Yönetim panelindeki ürün ve mezat değişiklikleri müşteriye yansımıyor.** (Koddan)
Fiyat, ad, silme ve bölüm düzeni yalnızca senin cihazına kaydediliyor. Yeni ürün veya fotoğraf eklemek de mümkün değil.

**E9. Sipariş durumu geri alınıyor.** (Test edildi)
Siparişi "Kargoya verildi" yaptım. Müşteri bir ürünü favoriye ekleyince durum yeniden "Hazırlanıyor" oldu. Sildiğim sipariş de aynı şekilde geri geldi. (`lib/account.ts`, `syncRemote`)

### Yasal zorunluluklar ve mağaza kuralları

**E10. Uygulama içinde hesap silme yok.** (Test edildi)
Apple (5.1.1(v)) ve Google zorunlu tutuyor. Google ayrıca web'de çalışan bir silme sayfası istiyor.

**E11. Hiçbir yasal metin yok.** (Test edildi)
Kayıtta telefon ve adres alınıyor, ama şunların hiçbiri yok:
- Gizlilik politikası (iki mağaza da bağlantısını ister) ve KVKK aydınlatma metni
- Kullanım koşulları ve mezat katılım kuralları
- Ön bilgilendirme formu ve mesafeli satış sözleşmesi onayı
- Cayma hakkı, iade ve kargo koşulları
- Satıcı bilgileri: unvan, MERSİS, adres, KEP, telefon, e-posta

Ayrıca satışa başlamadan ETBİS kaydı gerekiyor.

**E12. Canlı sohbette şikâyet ve engelleme yok.** (Koddan)
Apple 1.2; şikâyet etme, kullanıcı engelleme, uygunsuz içerik filtresi ve iletişim bilgisi istiyor. Yöneticinin mesaj silme aracı da yok.

**E13. iOS için `bundleIdentifier` tanımlı değil.** (Test edildi)
`app.json` içinde yok, bu yüzden App Store yapısı için eksik. Örnek: `com.turkopal.app`.

---

## 2. Yüksek öncelikli

| No | Sorun | Nasıl anlaşıldı |
|---|---|---|
| Y1 | Kilogramlık ürün sepetten çıkarılamıyor. 10 kg'ın altına inmiyor, silme düğmesi de yok; 10.000 TL'lik ürün sepette kalıyor | Test edildi |
| Y2 | `.env` dosyası git dışında. Değişkenler EAS panelinde tanımlı değilse mağaza sürümü sunucusuz açılır ve `ahmet@turkopal.com / 123456` ile yönetici girişi yapılır | Yerel sürümde girişi yaptım; EAS panelini teyit et |
| Y3 | "Şifremi unuttum" yok. Şifresini unutan üye hesabına dönemez | Test edildi |
| Y4 | E-posta onayı kapalı; başkasının e-postasıyla hesap açılabilir | Canlıda test edildi |
| Y5 | Canlı mezatta yayın kanalı herkese açık. Uygulama anahtarını bilen biri sahte fiyat veya "satıldı" mesajı yollayabilir; ekran yaklaşık 2 saniye sonra düzelir | Koddan |
| Y6 | Canlı teklifte üst sınır ve hız sınırı yok. Şaka amaçlı dev bir teklif mezadı bozar; geri alma aracı da yok | Koddan |
| Y7 | Kazanan üyenin kimlik numarası (`sold_to`) giriş yapmadan okunabiliyor | Canlıda test edildi |
| Y8 | Yeni sipariş gelince sana bildirim veya e-posta gitmiyor | Koddan |
| Y9 | Paylaş düğmesi telefonda çalışmaz; paylaşım menüsü yerine `/lot/a102` gibi eksik bir bağlantı gösterir | Koddan |
| Y10 | "Bugün, 20:30" yayınları sabit yazılmış, her gün aynı görünür. Ana sayfada yayın yokken de "CANLI" etiketi var | Test edildi |
| Y11 | `0000000000` telefon, `aaaaaaaa` adres ve 17 haneli vergi numarası kabul ediliyor | Test edildi |
| Y12 | Sipariş numarası saatin son 6 hanesinden üretiliyor; yaklaşık 17 dakikada bir başa döner, iki müşteri aynı numarayı alabilir | Koddan |
| Y13 | Sipariş iptali, iade talebi, kargo takip numarası ve kargo ücreti bilgisi yok | Koddan |
| Y14 | Projede hiç git kaydı (commit) ve uzak yedek yok; bilgisayar bozulursa proje kaybolur | Test edildi |

---

## 3. Orta ve düşük öncelikli

**Görünüm** (320, 375, 430 ve 768 piksel genişlikte 23 sayfa tarandı; ekran dışına taşma yok)
1. Ana sayfa afişinde 375 pikselde "TURKOPAL" yazısı üstten kesik, noktalar "Keşfet" düğmesinin üstüne biniyor. 320 pikselde düğme de alttan kesiliyor. "Özel Tasarımlar" afişi de aynı durumda.
2. 320 pikselde kart başlıkları bozuluyor ("TURKOP / AL"), süreli mezat sayacı "Teklif Ver" düğmesinin altında kalıyor.
3. Uygulama simgesinin köşelerinde beyaz pürüzler ve çizilmiş yuvarlak çerçeve var. Mağazalar köşeyi kendisi yuvarlar; düz kare görsel gerekir.
4. iPad'de uygulama ortada dar bir şerit. iPad desteğini kapat (`supportsTablet: false`) ya da ekranı uyarla.
5. Fiyatlar `₺10000,00` yazıyor, doğrusu `₺10.000,00`. Mezatta doğru yazılıyor.
6. Alt menü ve açıklama yazıları soluk: kontrast 2,74 ve 3,49; önerilen en az 4,5.

**İşlev**

7. Küpe, Tesbih ve Set kategorileri boş; Yüzük, Kolye ve Bileklik'te 1–2 ürün var.
8. "Paketlerim" ekranına ürün eklenemiyor; paket oluşturma ekranı uygulamadan çıkarılmış.
9. Lot açıklaması "₺500 ve katlarıyla artar" diyor, ama en az artış 101 TL.
10. Bir üye kendi en yüksek teklifinin üstüne tekrar teklif verebiliyor.
11. Tekliflerim ekranı canlı teklif için gerçek ürünü değil, sabit "Ametist Doğal Kristal" kaydını gösteriyor.

**Teknik**

12. 9 paket Expo'nun önerdiği sürümün gerisinde: `npx expo install --fix`.
13. `npm audit` 17 açık gösteriyor (1 kritik, 12 yüksek). İncelediğim kritik ve yüksek kayıtlar derleme araçlarında, kullanıcıya giden kodda değil.
14. Android'de gereksiz `SYSTEM_ALERT_WINDOW` izni ve `allowBackup` açık.
15. iOS şifreleme beyanı (`ITSAppUsesNonExemptEncryption`) eksik; her yüklemede sorulur.
16. Otomatik test ve lint ayarı yok.

---

## 4. Yasal riskler (avukata sor)

- **Cayma hakkı:** Mağaza ürünlerinde 14 gün. İnternetten yapılan mezatta geçerli olup olmadığı tartışmalı; kaynaklar çelişiyor. Bilgilendirme yapılmazsa süre bir yıl uzuyor.
- **Sağlık ve enerji ifadeleri:** "Eşsiz enerji", "Enerji Bilekliği", "çakra denge", "sakinlik ve denge" ifadeleri riskli. Taşlara özel bir ceza örneği bulamadım; ancak sağlık vaadi içeren tanıtımlara ağır cezalar kesiliyor.
- **"%100 Doğal", "El Yapımı", "Doğal opal":** Belgeleyebiliyor olmalısın. Ürün fotoğrafları gerçek ürünü göstermeli ve kullanım hakkı sende olmalı.
- **® işareti:** TURKOPAL markası tescilli değilse kaldır.
- **KVKK:** Veriler Supabase ve LiveKit'te tutuluyor. Sunucular yurt dışındaysa yurt dışı aktarım kuralları geçerli. VERBİS yükümlülüğünü de sor.
- **Mezat:** Teklifin bağlayıcılığı, 18 yaş şartı ve satıcının kendi mezadına teklif vermemesi yazılı kurala bağlanmalı.

---

## 5. Mağaza listesi

| Konu | Durum |
|---|---|
| Android hedef sürümü 36 (31 Ağustos 2026'dan beri zorunlu) | Uygun |
| Android ve iOS paketi derleniyor mu | JavaScript paketi evet; imzalı mağaza yapısı alınmadı |
| Fiziksel ürün için mağaza içi satın alma | Gerekmiyor, kapıda ödeme sorun değil |
| Google kişisel hesap: 12 kişiyle 14 gün kapalı test | Hesabın 13 Kasım 2023'ten sonra açıldıysa gerekli |
| Gizlilik politikası ve hesap silme web adresi | Eksik |
| Apple gizlilik etiketleri, Google Veri Güvenliği formu | Doldurulacak |
| İnceleme ekibi için deneme hesabı ve canlı yayın açıklaması | Hazırlanacak |
| Ekran görüntüleri, tanıtım metni, yaş derecelendirmesi | Hazırlanacak |

---

## 6. Sorunsuz çıkanlar

- TypeScript denetimi hatasız; Android, iOS ve web paketleri hatasız üretildi.
- LiveKit gizli anahtarları Android ve iOS paketine girmiyor, `.env` git'e eklenmemiş.
- Giriş yapmamış biri canlı sunucuda üye ve sepet verisi göremiyor, yönetici listesini açamıyor.
- Canlı mezat teklifi sunucuda doğru sıralanıyor; geç kalan düşük teklif reddediliyor (koddan).
- Bozuk bağlantı "Sayfa bulunamadı" ekranına düşüyor.

## 7. Test edemediklerim

- Gerçek telefon: bağlı cihaz ve emülatör yoktu. Kamera, canlı yayın, bildirim ve klavye davranışı denenmedi.
- Canlı sunucuda üye veya yönetici olarak işlem: gerçek veriyi bozmamak için hesap açmadım, giriş yapmadım.
- iOS cihaz ve simülatör: Windows'ta çalışmıyor.

---

## Kaynaklar

- Android hedef sürümü: [Google Play Console Yardım](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en-HK)
- Hesap silme ve sohbet kuralları: [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/#5.1.1v)
- Google hesap silme (ikincil kaynak): [OnTesters](https://ontesters.com/blog/google-play-account-deletion-in-app-path-and-web-link)
- Google 12 kişi, 14 gün (ikincil kaynak): [TwelveTesters](https://twelvetesters.com/resources/google-play-12-testers-14-days-requirement)
- [Mesafeli Sözleşmeler Yönetmeliği](https://www.mevzuat.gov.tr/MevzuatMetin/yonetmelik/7.5.20237.pdf) ve [cayma hakkı 2026](https://cimensurerhukuk.com/mesafeli-sozlesme-ve-cayma-hakki/)
- İnternet mezadında cayma hakkı tartışması: [DergiPark](https://dergipark.org.tr/en/download/article-file/1861647)
- [ETBİS Tebliği](https://www.mevzuat.gov.tr/File/GeneratePdf?mevzuatNo=23842&amp=&mevzuatTur=Teblig&amp=&mevzuatTertip=5) ve [satıcı bilgileri](https://ornekfirma.com.tr/e-ticaret/yasal-yukumlulukler/etbis-kaydi)
- Sağlık beyanı cezaları: [Enes Sencer](https://www.enessencer.av.tr/2025/10/03/e-ticarette-saglik-beyani-nedeniyle-idari-para-cezasi-titck-ve-il-saglik-mudurlugu-kararlarinin-ayrintili-analizi/)
