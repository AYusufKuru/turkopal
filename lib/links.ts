import type { Href } from 'expo-router';

import type { NoticeLink } from '@/lib/account';
import { readAdminSection, type AdminSection } from '@/lib/adminSections';

export function linkHref(link: NoticeLink): Href {
  switch (link.screen) {
    case 'lot':
      return { pathname: '/lot/[id]', params: { id: link.id } };
    case 'yayin':
      return { pathname: '/yayin/[id]', params: { id: link.id } };
    case 'siparis':
      return { pathname: '/siparis/[id]', params: { id: link.id } };
    case 'yonetim':
      return '/yonetim';
    case 'canli':
      return '/canli-mezat';
    default:
      return '/magaza';
  }
}

// Yönetici mağaza sayfalarını açmaz, bildirim onu yönetimdeki ilgili bölüme götürür.
export function linkSection(link: NoticeLink): AdminSection {
  switch (link.screen) {
    case 'yonetim':
      return link.bolum ?? 'siparisler';
    case 'lot':
      return 'mezatlar';
    case 'canli':
    case 'yayin':
      return 'canli';
    case 'magaza':
      return 'urunler';
    default:
      return 'siparisler';
  }
}

const withId = ['lot', 'yayin', 'siparis'];
const plain = ['canli', 'magaza'];

// Anlık bildirimle gelen bağlantı dışarıdan geldiği için biçimi denetlenir.
export function readLink(value: unknown): NoticeLink | null {
  const row = value && typeof value === 'object' ? (value as { screen?: unknown; id?: unknown }) : {};
  if (typeof row.screen !== 'string') {
    return null;
  }
  if (row.screen === 'yonetim') {
    return { screen: 'yonetim', bolum: readAdminSection((value as { bolum?: unknown }).bolum) ?? undefined };
  }
  if (withId.includes(row.screen) && typeof row.id === 'string' && /^[\w-]{1,64}$/.test(row.id)) {
    return { screen: row.screen, id: row.id } as NoticeLink;
  }
  return plain.includes(row.screen) ? ({ screen: row.screen } as NoticeLink) : null;
}
