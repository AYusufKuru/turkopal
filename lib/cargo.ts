import { orderSteps, type BagOrder, type OrderStatus } from '@/lib/account';

type Carrier = { name: string; match: RegExp; page: (code: string) => string };

// Takip sayfası numarayı adresten almıyorsa firmanın sorgu sayfası açılır, müşteri numarayı yapıştırır.
const known: Carrier[] = [
  {
    name: 'Yurtiçi Kargo',
    match: /yurt/,
    page: (code) => `https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=${code}`,
  },
  { name: 'Aras Kargo', match: /aras/, page: (code) => `https://kargotakip.araskargo.com.tr/mainpage.aspx?code=${code}` },
  {
    name: 'Sürat Kargo',
    match: /s[uü]rat/,
    page: (code) => `https://www.suratkargo.com.tr/KargoTakip/?kargotakipno=${code}`,
  },
  { name: 'PTT Kargo', match: /ptt/, page: () => 'https://gonderitakip.ptt.gov.tr/' },
  { name: 'DHL eCommerce (MNG)', match: /mng|dhl/, page: () => 'https://www.dhlecommerce.com.tr/gonderitakip' },
  { name: 'HepsiJET', match: /hepsi/, page: () => 'https://www.hepsijet.com/gonderi-takibi' },
];

export const carrierNames = known.map((item) => item.name);

export function trackingUrl(carrier: string | undefined, code: string | undefined) {
  if (!carrier || !code) {
    return null;
  }
  const name = carrier.toLocaleLowerCase('tr');
  return known.find((item) => item.match.test(name))?.page(encodeURIComponent(code.replace(/\s/g, ''))) ?? null;
}

// Bir adımın zamanı: geri alınıp yeniden yapılan adımda son yapıldığı an geçerlidir.
export function stepTime(order: BagOrder, status: OrderStatus) {
  const at = order.history?.findLast((item) => item.status === status)?.at;
  if (at != null) {
    return at;
  }
  if (status === 'Hazırlanıyor') {
    return order.createdAt;
  }
  return status === 'Teslim edildi' ? (order.deliveredAt ?? null) : null;
}

export function stepIndex(status: OrderStatus) {
  return status === 'İade edildi' ? orderSteps.length - 1 : orderSteps.findIndex((item) => item === status);
}
