import { uuid } from 'expo';
import * as ImagePicker from 'expo-image-picker';
import type { ImageSourcePropType } from 'react-native';

import { products as seedProducts } from '@/data/products';
import { supabase } from '@/lib/supabase';

const bucket = 'katalog';
const maxBytes = 8 * 1024 * 1024;

const localImages: Record<string, ImageSourcePropType> = {
  ametist: require('../assets/images/cat-ametist.jpg'),
  pembe: require('../assets/images/cat-pembe.jpg'),
  sitrin: require('../assets/images/cat-sitrin.jpg'),
  lapis: require('../assets/images/cat-lapis.jpg'),
  aventurin: require('../assets/images/cat-aventurin.jpg'),
  kuvars: require('../assets/images/cat-kuvars.jpg'),
  bileklik: require('../assets/images/urun-bileklik.jpg'),
  cakra: require('../assets/images/urun-cakra.jpg'),
  kolye: require('../assets/images/urun-kolye.jpg'),
  yuzuk: require('../assets/images/urun-yuzuk.jpg'),
  hero: require('../assets/images/hero-amethyst.jpg'),
  stones: require('../assets/images/welcome-stones.jpg'),
};

export function catalogImage(path: unknown, key: unknown, fallback?: ImageSourcePropType): ImageSourcePropType {
  if (typeof path === 'string' && path && supabase) {
    return { uri: supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl };
  }
  // Fotoğrafı yüklenmemiş hazır ürün: "urun:opal-kolye" uygulamadaki ürün resmidir.
  const name = String(key);
  const seed = name.startsWith('urun:') ? seedProducts.find((item) => item.id === name.slice(5)) : null;
  return fallback ?? seed?.image ?? localImages[name] ?? localImages.stones;
}

export type PickedImage = { uri: string; mimeType: string };

export async function pickCatalogImage(): Promise<PickedImage | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
  const asset = picked.canceled ? null : picked.assets[0];
  return asset ? { uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg' } : null;
}

export async function uploadCatalogImage(
  image: PickedImage,
): Promise<{ path: string; message: null } | { path: null; message: string }> {
  const failed = { path: null, message: 'Fotoğraf yüklenemedi. İnternetini kontrol edip tekrar dene.' };
  if (!supabase) {
    return failed;
  }
  try {
    const bytes = await (await fetch(image.uri)).arrayBuffer();
    if (bytes.byteLength > maxBytes) {
      return { path: null, message: 'Fotoğraf çok büyük. En fazla 8 MB olabilir.' };
    }
    const path = uuid.v4();
    const { error } = await supabase.storage.from(bucket).upload(path, bytes, { contentType: image.mimeType });
    if (error) {
      return /mime/i.test(error.message)
        ? { path: null, message: 'Bu fotoğraf türü desteklenmiyor. JPG veya PNG seç.' }
        : failed;
    }
    return { path, message: null };
  } catch {
    return failed;
  }
}
