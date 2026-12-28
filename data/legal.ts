import type { ShopInfo } from '@/store/settings';

// Metinlerden biri değişirse sürümü artır. Onay kayıtları bu sürümle saklanır.
export const legalVersion = '1.0';
export const legalDate = '22 Aralık 2026';

export type LegalId = 'kosullar' | 'gizlilik' | 'mezat' | 'on-bilgi' | 'satis' | 'iade' | 'iletisim';

export type LegalSection = { heading: string; text: string };

export const legalTitles: Record<LegalId, string> = {
  kosullar: 'Kullanım Koşulları',
  gizlilik: 'Gizlilik ve KVKK Aydınlatma Metni',
  mezat: 'Mezat Kuralları',
  'on-bilgi': 'Ön Bilgilendirme Formu',
  satis: 'Mesafeli Satış Sözleşmesi',
  iade: 'İptal, İade ve Kargo',
  iletisim: 'İletişim',
};

export const legalIds = Object.keys(legalTitles) as LegalId[];

const required: { key: keyof ShopInfo; label: string }[] = [
  { key: 'company', label: 'unvan' },
  { key: 'address', label: 'adres' },
  { key: 'phone', label: 'telefon' },
  { key: 'email', label: 'e-posta' },
  { key: 'taxOffice', label: 'vergi dairesi' },
  { key: 'taxNumber', label: 'vergi numarası' },
  { key: 'carrier', label: 'kargo firması' },
];

export function missingShopFields(shop: ShopInfo) {
  return required.filter((item) => !shop[item.key]).map((item) => item.label);
}

function money(value: number) {
  return `${value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
}

function sellerText(shop: ShopInfo) {
  const rows: [string, string][] = [
    ['Unvan', shop.company || 'TURKOPAL'],
    ['Adres', shop.address],
    ['Telefon', shop.phone],
    ['E-posta', shop.email],
    ['KEP', shop.kep],
    ['Vergi dairesi ve numarası', [shop.taxOffice, shop.taxNumber].filter(Boolean).join(' · ')],
    ['MERSİS', shop.mersis],
  ];
  return rows
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`)
    .join('\n');
}

function shippingText(shop: ShopInfo) {
  const fee =
    shop.shippingFee > 0
      ? `Kargo ücreti mağaza siparişi başına ${money(shop.shippingFee)} olup ödeme öncesinde sepette ayrıca gösterilir.${
          shop.freeOver != null ? ` ${money(shop.freeOver)} ve üzeri siparişlerde kargo ücretsizdir.` : ''
        }`
      : 'Kargo ücreti alınmaz.';
  return `${fee} Siparişler en geç 30 gün içinde teslim edilir.${
    shop.carrier ? ` Gönderiler ${shop.carrier} ile yapılır.` : ''
  } Kargoya verildiğinde takip numarası sipariş sayfasında görünür.`;
}

const withdrawalText =
  'Ürünü teslim aldığın günden başlayarak 14 gün içinde, sebep göstermeden ve ceza ödemeden sözleşmeden cayabilirsin. ' +
  'Bunun için uygulamada Siparişlerim bölümünden siparişini açıp “İade talebi oluştur” düğmesine basman ya da iletişim ' +
  'bilgilerimizden bize yazman yeterlidir. Cayma bildiriminden sonra ürünü 10 gün içinde geri göndermelisin. ' +
  'Bildirimin bize ulaştığı tarihten itibaren 14 gün içinde ödediğin tutarın tamamı, teslimat gideri dahil, iade edilir. ' +
  'Belirttiğimiz kargo firmasıyla gönderilen iadelerde kargo ücretini biz karşılarız.';

const exceptionText =
  'İsteğin üzerine kişiye özel hazırlanan ürünlerde (özel ölçü, isim veya tasarım) cayma hakkı kullanılamaz. ' +
  'Üründe ayıp varsa bu istisna uygulanmaz; onarım, değişim, bedel indirimi veya iade hakların saklıdır.';

const complaintText =
  'Şikâyet ve itirazların için önce bize ulaşabilirsin. Ticaret Bakanlığının her yıl belirlediği parasal sınırlar içinde ' +
  'yerleşim yerindeki veya işlemi yaptığın yerdeki Tüketici Hakem Heyetine, sınırı aşan uyuşmazlıklarda Tüketici ' +
  'Mahkemesine başvurabilirsin.';

const paymentText =
  'Ödeme, teslimat sırasında kapıda yapılır. Uygulama kart veya banka bilgisi istemez. Fiyatlara vergiler dahildir.';

const documents: Record<LegalId, (shop: ShopInfo) => LegalSection[]> = {
  kosullar: (shop) => [
    {
      heading: 'Kapsam',
      text: `Bu koşullar TURKOPAL uygulamasının ve web sayfasının kullanımını düzenler. Hizmeti sunan:\n${sellerText(shop)}`,
    },
    {
      heading: 'Üyelik',
      text: 'Kayıt olurken doğru ad, e-posta, telefon ve adres vermelisin. Şifreni kimseyle paylaşma; hesabınla yapılan işlemlerden sen sorumlusun. Alışveriş yapmak ve mezatlara katılmak için 18 yaşını doldurmuş olman gerekir.',
    },
    {
      heading: 'Ürünler',
      text: 'Doğal taşlar benzersizdir; renk, desen ve ölçüde fotoğrafa göre küçük farklar olabilir. Ürünler süs ve koleksiyon amaçlıdır. Tedavi edici bir etkileri olduğu ileri sürülmez, tıbbi tavsiye yerine geçmezler.',
    },
    {
      heading: 'Canlı yayın sohbeti',
      text: 'Hakaret, tehdit, nefret söylemi, müstehcen içerik, dolandırıcılık, reklam ve başkasının kişisel bilgisini paylaşmak yasaktır. Bir mesaja dokunarak şikâyet edebilir veya yazan kişiyi gizleyebilirsin. Şikâyetler 24 saat içinde incelenir; kurala uymayan mesaj silinir, yazan üyenin sohbet ve teklif hakkı kapatılır.',
    },
    {
      heading: 'Mezatlar',
      text: 'Verilen teklifler bağlayıcıdır. Ayrıntılar Mezat Kuralları sayfasındadır.',
    },
    {
      heading: 'Yasak kullanım',
      text: 'Sahte sipariş veya teklif vermek, başkasının hesabını kullanmak, fiyatı yapay biçimde yükseltmek ve sistemi bozmaya çalışmak yasaktır. Bu durumda hesap mezatlara kapatılabilir ve sipariş iptal edilebilir.',
    },
    {
      heading: 'Hesabın sonlanması',
      text: 'Hesabını Profil bölümündeki “Hesabımı sil” satırından istediğin an silebilirsin.',
    },
    { heading: 'Uyuşmazlıklar', text: `Türkiye Cumhuriyeti hukuku uygulanır. ${complaintText}` },
  ],
  gizlilik: (shop) => [
    {
      heading: 'Veri sorumlusu',
      text: `6698 sayılı Kişisel Verilerin Korunması Kanunu uyarınca veri sorumlusu:\n${sellerText(shop)}`,
    },
    {
      heading: 'Topladığımız veriler',
      text: 'Hesap: ad soyad, e-posta, telefon, teslimat adresi. Şifren yalnız geri döndürülemez biçimde şifrelenmiş olarak saklanır.\nSipariş: ürünler, tutar, teslimat ve fatura bilgileri, iptal ve iade talepleri.\nMezat: verdiğin teklifler, takip ettiğin lotlar, kurdurduğun hatırlatmalar.\nCanlı yayın: sohbete yazdığın mesajlar ve şikâyetler.\nÖzel tasarım: gönderdiğin görsel ve açıklama.\nBildirim: izin verirsen telefonunun bildirim adresi.\nKonum, rehber ve reklam kimliği toplanmaz. Kart bilgisi istenmez.',
    },
    {
      heading: 'Neden kullanıyoruz',
      text: 'Üyelik ve satış sözleşmesini kurmak ve yerine getirmek, siparişi teslim etmek, fatura düzenlemek, mezatları yürütmek, sahte teklif ve kötüye kullanımı önlemek, haklarımızı korumak ve yasal yükümlülükleri yerine getirmek için kullanırız. Hukuki sebepler KVKK madde 5/2’deki sözleşmenin kurulması ve ifası, hukuki yükümlülük, bir hakkın korunması ve meşru menfaattir. Verileri uygulama ve web sayfası üzerinden elektronik yolla toplarız. Reklam amacıyla kullanmaz ve satmayız.',
    },
    {
      heading: 'Kimlerle paylaşıyoruz',
      text: `Teslimat için kargo firmasıyla${shop.carrier ? ` (${shop.carrier})` : ''}, fatura için mali müşavirimizle, yasal talep olursa yetkili kurumlarla. Uygulamanın çalışması için veri tabanı ve üyelik hizmeti (Supabase), canlı yayın hizmeti (LiveKit) ve bildirim hizmeti (Expo, Google, Apple) kullanılır. Bu hizmetlerin sunucuları yurt dışında bulunabilir; aktarım KVKK madde 9’daki şartlara göre yapılır.\nMezatta adın diğer üyelere kısaltılmış olarak (örneğin A*** K***) gösterilir. Sohbet mesajların yayını izleyenlere açıktır.`,
    },
    {
      heading: 'Kamera, mikrofon ve fotoğraflar',
      text: 'Kamera ve mikrofonu yalnız canlı yayını açan mağaza yetkilisi kullanır. Fotoğraflarına, özel tasarım için görsel seçtiğinde ve yalnız seçtiğin görsel için erişilir.',
    },
    {
      heading: 'Saklama süresi',
      text: 'Hesap bilgilerin hesabın açık olduğu sürece saklanır. Hesabını silince profilin, adreslerin, tekliflerin, mesajların, özel tasarım için yüklediğin görseller ve bildirim adresin silinir. Sipariş ve fatura kayıtları vergi ve ticaret mevzuatı gereği 10 yıla kadar saklanır.',
    },
    {
      heading: 'Hakların',
      text: `KVKK madde 11 uyarınca verilerinin işlenip işlenmediğini öğrenme, bilgi isteme, düzeltme, silme, aktarıldığı kişileri öğrenme, itiraz etme ve zararın giderilmesini isteme hakkın vardır. Başvurunu${
        shop.email ? ` ${shop.email} adresine` : ' iletişim sayfasındaki adrese'
      } gönderebilirsin; en geç 30 gün içinde cevaplarız. Sonuçtan memnun kalmazsan Kişisel Verileri Koruma Kuruluna şikâyet edebilirsin.`,
    },
    {
      heading: 'Hesap ve veri silme',
      text: 'Uygulamada Profil → Hesabımı sil adımını izle. Uygulama yüklü değilse web sayfamızdaki /hesap-sil adresinden aynı işlemi yapabilirsin.',
    },
    {
      heading: 'Çocuklar',
      text: 'Uygulama 18 yaşından küçükler için değildir. Bir çocuğun verisini topladığımızı öğrenirsek sileriz.',
    },
  ],
  mezat: (shop) => [
    {
      heading: 'Kimler katılabilir',
      text: 'Kayıtlı, 18 yaşını doldurmuş, profilinde telefon ve teslimat adresi bulunan üyeler katılabilir. Mağaza yetkilileri kendi mezatlarına teklif veremez.',
    },
    {
      heading: 'Teklif bağlayıcıdır',
      text: 'Verdiğin teklif geri alınamaz ve kazanırsan ürünü o fiyattan satın almayı kabul etmiş olursun. Yanlış tutar girdiysen hemen bize ulaş; açık bir hata varsa teklifi mağaza iptal edebilir.',
    },
    {
      heading: 'Süreli mezat',
      text: 'Her lotun açılış fiyatı, en az artışı, başlangıç ve bitiş zamanı sayfasında yazar. Son 2 dakika içinde teklif gelirse süre, o tekliften sonra 2 dakika kalacak biçimde uzar. Süre dolduğunda en yüksek teklifi veren üye kazanır, siparişi kendiliğinden açılır ve bildirim gönderilir.',
    },
    {
      heading: 'Canlı mezat',
      text: 'Teklifler yayın sırasında, yetkili ürünü açtıktan sonra verilir. Her teklif bir öncekinden en az 101 TL yüksek olmalıdır. Yetkili “Satıldı” dediğinde en yüksek teklif sahibi kazanır.',
    },
    {
      heading: 'Ödeme ve teslimat',
      text: `${paymentText} Mezatta kazanılan üründen ayrıca kargo ücreti alınmaz, ödeyeceğin tutar kazanan teklifindir. Ürün en geç 30 gün içinde teslim edilir${shop.carrier ? ` ve ${shop.carrier} ile gönderilir` : ''}.`,
    },
    { heading: 'Cayma ve iade', text: `${withdrawalText} ${exceptionText}` },
    {
      heading: 'İptal ve engelleme',
      text: 'Teknik arıza, hatalı ürün bilgisi veya kötüye kullanım hâlinde mağaza mezadı iptal edebilir; katılanlara bildirim gönderilir. Kazandığı ürünü haklı sebep olmadan teslim almayan üyenin mezatlara katılımı kapatılabilir.',
    },
  ],
  'on-bilgi': (shop) => [
    { heading: 'Satıcı', text: sellerText(shop) },
    {
      heading: 'Ürün ve fiyat',
      text: 'Ürünün adı, temel özellikleri, adedi ve vergiler dahil fiyatı ürün sayfasında ve sepette yazar. Ödeyeceğin toplam tutar, kargo ücretiyle birlikte sipariş düğmesinin üstünde gösterilir.',
    },
    { heading: 'Ödeme', text: paymentText },
    { heading: 'Teslimat', text: shippingText(shop) },
    { heading: 'Cayma hakkı', text: withdrawalText },
    { heading: 'Cayma hakkının olmadığı durumlar', text: exceptionText },
    { heading: 'Şikâyet ve itiraz', text: complaintText },
    {
      heading: 'Onay',
      text: 'Siparişi tamamladığında bu bilgileri okuduğunu ve siparişin ödeme yükümlülüğü doğurduğunu kabul etmiş olursun.',
    },
  ],
  satis: (shop) => [
    {
      heading: '1. Taraflar',
      text: `Satıcı:\n${sellerText(shop)}\n\nAlıcı: Siparişte adı, telefonu ve teslimat adresi yazılı kişi.`,
    },
    {
      heading: '2. Konu',
      text: 'Bu sözleşme, alıcının uygulama üzerinden sipariş verdiği ürünlerin satışı ve teslimi konusunda 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği uyarınca tarafların hak ve yükümlülüklerini düzenler.',
    },
    {
      heading: '3. Ürün ve bedel',
      text: 'Ürünlerin adı, adedi, birim fiyatı, kargo ücreti ve toplam tutar siparişte yazar ve bu sözleşmenin parçasıdır.',
    },
    { heading: '4. Ödeme', text: paymentText },
    {
      heading: '5. Teslimat',
      text: `${shippingText(shop)} Ürün, siparişte yazan adrese teslim edilir. Teslime kadar oluşan kayıp ve hasardan satıcı sorumludur. Paket hasarlıysa kargo görevlisine tutanak tutturman işlemi hızlandırır.`,
    },
    { heading: '6. Cayma hakkı', text: `${withdrawalText} ${exceptionText}` },
    {
      heading: '7. Ayıplı ürün',
      text: 'Ürün ayıplıysa alıcı; sözleşmeden dönme, bedel indirimi, ücretsiz onarım veya ayıpsız benzeriyle değişim haklarından birini kullanabilir. Satıcının sorumluluğu teslimden itibaren 2 yıldır.',
    },
    {
      heading: '8. Siparişin yerine getirilememesi',
      text: 'Ürünün temini imkânsızlaşırsa satıcı bunu öğrendiği tarihten itibaren 3 gün içinde alıcıya bildirir ve alınmış ödeme varsa 14 gün içinde iade eder.',
    },
    { heading: '9. Uyuşmazlık', text: complaintText },
    {
      heading: '10. Yürürlük',
      text: 'Alıcı, sipariş vermeden önce bu sözleşmeyi ve ön bilgilendirme formunu okuyup onaylar. Onay tarihi ve metnin sürümü siparişle birlikte saklanır.',
    },
  ],
  iade: (shop) => [
    {
      heading: 'Siparişi iptal etme',
      text: 'Sipariş kargoya verilmeden önce Siparişlerim bölümünden siparişini açıp “Siparişi iptal et” düğmesine basabilirsin. Talebin sonucu bildirim olarak gelir.',
    },
    { heading: 'İade', text: withdrawalText },
    { heading: 'İade edilemeyen ürünler', text: exceptionText },
    {
      heading: 'İade adresi',
      text: shop.returnAddress || shop.address || 'İade adresi, talebin onaylandığında sana bildirilir.',
    },
    { heading: 'Kargo', text: shippingText(shop) },
  ],
  iletisim: (shop) => [
    { heading: 'Satıcı bilgileri', text: sellerText(shop) },
    {
      heading: 'Şikâyet',
      text: 'Canlı yayın sohbetindeki bir mesajı, mesaja dokunarak şikâyet edebilirsin. Diğer konularda yukarıdaki telefon veya e-postadan bize ulaş.',
    },
  ],
};

export function legalSections(id: LegalId, shop: ShopInfo) {
  return documents[id](shop);
}
