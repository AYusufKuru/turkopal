import { adminCall } from '@/lib/adminCall';
import { supabase } from '@/lib/supabase';

const bucket = 'tasarim';
const maxBytes = 8 * 1024 * 1024;

export type DesignImage = { uri: string; mimeType: string };

export type AdminDesignRequest = {
  id: string;
  color: string;
  qty: number;
  note: string;
  name: string;
  phone: string;
  createdAt: number;
  imagePath: string;
  imageUrl: string | null;
};

export async function sendDesignRequest(input: {
  requestId: string;
  image: DesignImage;
  colorName: string;
  qty: number;
  note: string;
  name: string;
  phone: string;
}): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  if (!supabase) {
    return { ok: false, message: 'Sunucuya ulaşılamıyor. Daha sonra tekrar dene.' };
  }
  try {
    const bytes = await (await fetch(input.image.uri)).arrayBuffer();
    if (bytes.byteLength > maxBytes) {
      return { ok: false, message: 'Görsel çok büyük. En fazla 8 MB olabilir.' };
    }
    const { error } = await supabase.storage
      .from(bucket)
      .upload(input.requestId, bytes, { contentType: input.image.mimeType });
    // Önceki denemede yüklenmişse aynı görselle devam edilir.
    if (error && !/already exists|duplicate/i.test(error.message)) {
      return {
        ok: false,
        message: /mime/i.test(error.message)
          ? 'Bu görsel türü desteklenmiyor. JPG veya PNG seç.'
          : 'Görsel yüklenemedi. İnternetini kontrol edip tekrar dene.',
      };
    }
  } catch {
    return { ok: false, message: 'Görsel yüklenemedi. İnternetini kontrol edip tekrar dene.' };
  }
  const { data, error } = await supabase.rpc('submit_design_request', {
    p_request_id: input.requestId,
    p_color: input.colorName,
    p_qty: input.qty,
    p_note: input.note,
    p_name: input.name,
    p_phone: input.phone,
  });
  const result = data as { ok?: boolean; id?: string; message?: string } | null;
  if (error || !result?.ok || !result.id) {
    return { ok: false, message: result?.message ?? 'Talep gönderilemedi. İnternetini kontrol edip tekrar dene.' };
  }
  return { ok: true, id: result.id };
}

export async function listDesignRequests(): Promise<AdminDesignRequest[] | null> {
  if (!supabase) {
    return null;
  }
  const { data, error } = await supabase.rpc('admin_list_design_requests');
  if (error || !Array.isArray(data)) {
    return null;
  }
  const rows = data as Omit<AdminDesignRequest, 'imageUrl'>[];
  if (rows.length === 0) {
    return [];
  }
  const signed = await supabase.storage.from(bucket).createSignedUrls(
    rows.map((row) => row.imagePath),
    3600,
  );
  const urls = new Map((signed.data ?? []).map((item) => [item.path, item.signedUrl]));
  return rows.map((row) => ({ ...row, imageUrl: urls.get(row.imagePath) || null }));
}

// Önce görsel, sonra kayıt silinir; yarıda kalırsa yeniden denenebilir.
export async function deleteDesignRequest(row: AdminDesignRequest): Promise<string | null> {
  if (!supabase) {
    return 'Sunucu bağlantısı yok.';
  }
  const { error } = await supabase.storage.from(bucket).remove([row.imagePath]);
  if (error) {
    return 'Görsel silinemedi. Tekrar dene.';
  }
  return (await adminCall('admin_delete_design_request', { p_id: row.id })).message;
}

// Üyenin yüklediği görselleri depodan siler. Üye verilmezse giriş yapan kişininkiler silinir.
export async function removeDesignFiles(userId?: string): Promise<string | null> {
  if (!supabase) {
    return 'Sunucu bağlantısı yok.';
  }
  const { data, message } = await adminCall<string[]>('design_files', userId ? { p_user: userId } : {});
  if (message) {
    return message;
  }
  if (!data?.length) {
    return null;
  }
  const { error } = await supabase.storage.from(bucket).remove(data);
  return error ? 'Yüklenen görseller silinemedi. Tekrar dene.' : null;
}
