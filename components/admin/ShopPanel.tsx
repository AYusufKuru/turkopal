import { useState } from 'react';
import { Text, View } from 'react-native';

import { ActionButton, ManageField, manageStyles, parseAmount } from '@/components/admin/bits';
import { missingShopFields } from '@/data/legal';
import { useSettingsStore, type ShopInfo } from '@/store/settings';

type TextKey = Exclude<keyof ShopInfo, 'shippingFee' | 'freeOver'>;

const fields: { key: TextKey; label: string; multiline?: boolean }[] = [
  { key: 'company', label: 'Satıcının unvanı veya adı soyadı' },
  { key: 'address', label: 'Açık adres', multiline: true },
  { key: 'phone', label: 'Telefon' },
  { key: 'email', label: 'E-posta' },
  { key: 'kep', label: 'KEP adresi (varsa)' },
  { key: 'taxOffice', label: 'Vergi dairesi' },
  { key: 'taxNumber', label: 'Vergi numarası' },
  { key: 'mersis', label: 'MERSİS numarası (varsa)' },
  { key: 'returnAddress', label: 'İade adresi (açık adresten farklıysa)', multiline: true },
  { key: 'carrier', label: 'Kargo firması' },
];

export function ShopPanel() {
  const shop = useSettingsStore((state) => state.shop);
  const saveShop = useSettingsStore((state) => state.saveShop);
  const [draft, setDraft] = useState(shop);
  const [fee, setFee] = useState(shop.shippingFee ? String(shop.shippingFee).replace('.', ',') : '');
  const [free, setFree] = useState(shop.freeOver == null ? '' : String(shop.freeOver).replace('.', ','));
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const missing = missingShopFields(shop);

  const save = async () => {
    const shippingFee = fee.trim() ? parseAmount(fee) : 0;
    const freeOver = free.trim() ? parseAmount(free) : null;
    if (shippingFee == null || shippingFee < 0 || (free.trim() && (freeOver == null || freeOver < 0))) {
      setNote('Kargo tutarları sayı olmalı.');
      return;
    }
    const next = { ...draft, shippingFee, freeOver };
    for (const item of fields) {
      next[item.key] = next[item.key].trim();
    }
    setBusy(true);
    const message = await saveShop(next);
    setBusy(false);
    setNote(message ?? 'Kaydedildi.');
  };

  return (
    <View>
      <Text style={manageStyles.empty}>
        Bu bilgiler sözleşmelerde, gizlilik metninde ve iletişim sayfasında görünür. Kargo ücreti siparişe eklenir.
      </Text>
      {missing.length > 0 ? (
        <Text style={manageStyles.error}>Yayından önce doldurman gerekenler: {missing.join(', ')}.</Text>
      ) : null}
      {fields.map((item) => (
        <ManageField
          key={item.key}
          label={item.label}
          value={draft[item.key]}
          onChange={(value) => setDraft({ ...draft, [item.key]: value })}
          multiline={item.multiline}
        />
      ))}
      <ManageField label="Kargo ücreti (TL, boşsa ücretsiz)" value={fee} onChange={setFee} keyboard="decimal-pad" />
      <ManageField
        label="Şu tutarın üstünde kargo ücretsiz (TL, isteğe bağlı)"
        value={free}
        onChange={setFree}
        keyboard="decimal-pad"
      />
      {note ? <Text style={manageStyles.error}>{note}</Text> : null}
      <View style={[manageStyles.bar, { marginTop: 12 }]}>
        <ActionButton label={busy ? 'Kaydediliyor…' : 'Kaydet'} strong disabled={busy} onPress={() => void save()} />
      </View>
    </View>
  );
}
