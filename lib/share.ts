import { Platform, Share } from 'react-native';

const siteUrl = (process.env.EXPO_PUBLIC_SITE_URL ?? '').replace(/\/+$/, '');

export async function sharePage(title: string, path: string) {
  if (Platform.OS !== 'web') {
    const url = siteUrl ? `${siteUrl}${path}` : '';
    try {
      const result = await Share.share({ title, message: [`${title} – TURKOPAL`, url].filter(Boolean).join('\n') });
      return result.action === Share.dismissedAction
        ? null
        : { title: 'Paylaşıldı', body: `${title} paylaşıldı.` };
    } catch {
      return null;
    }
  }

  const url = `${siteUrl || window.location.origin}${path}`;
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return { title: 'Paylaşıldı', body: `${title} bağlantısı gönderildi.` };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        return null;
      }
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return { title: 'Bağlantı kopyalandı', body: url };
  } catch {
    // Kopyalama izni yoksa bağlantının kendisini göster.
    return { title: 'Bağlantı', body: url };
  }
}
