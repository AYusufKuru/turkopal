import type { StoredSession } from '@/lib/account';

// Yetki yalnız sunucudaki profiles.is_admin alanından gelir. Buradaki kontrol sadece menüyü gösterir,
// asıl denetimi veritabanı yapar.
export function isAdminSession(session: StoredSession | null) {
  return Boolean(session && !session.isGuest && session.userId && session.isAdmin);
}
