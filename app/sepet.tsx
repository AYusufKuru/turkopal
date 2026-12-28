import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ConsentCheck } from '@/components/ConsentCheck';
import { OverlayFrame } from '@/components/OverlayFrame';
import { packagePrice } from '@/data/packages';
import { activeStoneOption, formatPrice, getProduct, isKgProduct, maxOrderQty, readStoneRef, unitPrice } from '@/data/products';
import { ownerOf } from '@/lib/account';
import { pullContacts, readContacts, type DeliveryContact } from '@/lib/contacts';
import { useAuthStore } from '@/store/auth';
import { useDirectoryStore } from '@/store/directory';
import { shippingFor, useSettingsStore } from '@/store/settings';
import { selectCartCount, useShopStore } from '@/store/shop';
import { colors, fonts } from '@/theme/tokens';

export default function CartScreen() {
  const router = useRouter();
  const session = useAuthStore((state) => state.session);
  const cart = useShopStore((state) => state.cart);
  const packages = useShopStore((state) => state.packages);
  const count = useShopStore(selectCartCount);
  const changeQty = useShopStore((state) => state.changeQty);
  const removeLine = useShopStore((state) => state.removeLine);
  const refreshProducts = useDirectoryStore((state) => state.refreshProducts);
  useDirectoryStore((state) => state.revision);
  const removePackage = useShopStore((state) => state.removePackage);
  const placeOrder = useShopStore((state) => state.placeOrder);
  const saved = session ? readContacts(ownerOf(session)) : [];
  const first = saved[0];
  const [contacts, setContacts] = useState<DeliveryContact[]>(saved);
  const [selectedId, setSelectedId] = useState(first?.id ?? 'new');
  const [name, setName] = useState(first?.name ?? (session && !session.isGuest ? session.name : ''));
  const [phone, setPhone] = useState(first?.phone ?? '');
  const [address, setAddress] = useState(first?.address ?? '');
  const [buyer, setBuyer] = useState<'bireysel' | 'kurumsal'>('bireysel');
  const [company, setCompany] = useState('');
  const [taxOffice, setTaxOffice] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [invoiceAddress, setInvoiceAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [consent, setConsent] = useState(false);
  const shop = useSettingsStore((state) => state.shop);
  const refreshSettings = useSettingsStore((state) => state.refresh);
  const edited = useRef(false);
  const phoneRef = useRef(first?.phone ?? '');
  const addressRef = useRef(first?.address ?? '');

  useEffect(() => {
    void refreshProducts();
    void refreshSettings();
  }, [refreshProducts, refreshSettings]);

  useEffect(() => {
    if (!session) {
      return;
    }
    let cancel = false;
    void pullContacts(ownerOf(session)).then((rows) => {
      if (cancel) {
        return;
      }
      setContacts(rows);
      if (edited.current || !rows[0] || phoneRef.current.trim() || addressRef.current.trim()) {
        return;
      }
      setSelectedId(rows[0].id);
      setName(rows[0].name);
      setPhone(rows[0].phone);
      setAddress(rows[0].address);
      phoneRef.current = rows[0].phone;
      addressRef.current = rows[0].address;
    });
    return () => {
      cancel = true;
    };
  }, [session]);

  const choose = (contact: DeliveryContact) => {
    edited.current = false;
    setSelectedId(contact.id);
    setName(contact.name);
    setPhone(contact.phone);
    setAddress(contact.address);
    phoneRef.current = contact.phone;
    addressRef.current = contact.address;
    setError(null);
  };

  const startNew = () => {
    edited.current = true;
    setSelectedId('new');
    setPhone('');
    setAddress('');
    phoneRef.current = '';
    addressRef.current = '';
    if (session && !session.isGuest) {
      setName(session.name);
    }
    setError(null);
  };

  const editField = (setter: (value: string) => void, value: string, kind: 'phone' | 'address' | 'name') => {
    edited.current = true;
    setSelectedId('custom');
    setter(value);
    if (kind === 'phone') {
      phoneRef.current = value;
    }
    if (kind === 'address') {
      addressRef.current = value;
    }
  };
  const lines = cart
    .map((line) => ({ ...line, product: getProduct(line.productId) }))
    .filter((line) => line.product);
  const subtotal =
    lines.reduce((sum, line) => sum + (line.product ? unitPrice(line.product, line.optionId) : 0) * line.qty, 0) +
    packages.reduce((sum, item) => sum + (packagePrice(item) ?? 0), 0);
  const shipping = shippingFor(Math.round(subtotal * 100) / 100, shop);
  const total = subtotal + shipping;
  const hasItems = lines.length > 0 || packages.length > 0;

  const submit = async () => {
    if (sending) {
      return;
    }
    setSending(true);
    setError(null);
    const result = await placeOrder({
      consent,
      name,
      phone,
      address,
      invoice: {
        kind: buyer,
        company,
        taxOffice,
        taxNumber,
        address: invoiceAddress,
      },
    });
    if (!result.ok) {
      if (result.stale) {
        await Promise.all([refreshProducts(), refreshSettings()]);
      }
      setError(result.message);
      setSending(false);
      return;
    }
    setSending(false);
    router.replace({ pathname: '/siparis/[id]', params: { id: result.id } });
  };

  return (
    <OverlayFrame>
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Sepetim</Text>
      {!hasItems ? (
        <Text style={styles.empty}>Sepetin boş. Beğendiğin ürünü sepete ekleyebilirsin.</Text>
      ) : (
        <>
          {packages.map((item) => {
            const cover = item.stoneIds[0] ? getProduct(readStoneRef(item.stoneIds[0]).productId) : undefined;
            const price = packagePrice(item);
            return (
              <View key={item.id} style={styles.line}>
                {cover ? <Image source={cover.image} style={styles.image} resizeMode="cover" /> : null}
                <View style={styles.info}>
                  <Text style={styles.name} numberOfLines={2}>
                    {item.name}
                  </Text>
                  <Text style={styles.meta}>
                    {item.stoneIds.length} ürün • {item.boxLabel}
                  </Text>
                  <Text style={styles.price}>{price == null ? 'İçindeki ürün satışta değil' : formatPrice(price)}</Text>
                </View>
                <Pressable
                  style={styles.step}
                  onPress={() => removePackage(item.id)}
                  accessibilityLabel="Paketi çıkar"
                  accessibilityRole="button">
                  <Ionicons name="trash-outline" size={16} color={colors.text} />
                </Pressable>
              </View>
            );
          })}
          {lines.map((line) => {
            const option = activeStoneOption(line.product!, line.optionId);
            const kg = isKgProduct(line.product!);
            const unit = unitPrice(line.product!, line.optionId);
            return (
            <View key={`${line.productId}:${line.optionId ?? ''}`} style={styles.line}>
              <Image source={line.product!.image} style={styles.image} resizeMode="cover" />
              <View style={styles.info}>
                <Text style={styles.name} numberOfLines={2}>
                  {line.product!.name}
                </Text>
                {line.product!.stock != null && line.qty >= maxOrderQty(line.product!) ? (
                  <Text style={styles.meta}>
                    {line.product!.stock === 0 ? 'Tükendi, sepetten çıkar.' : `Kalan stok ${line.product!.stock}`}
                  </Text>
                ) : null}
                {kg ? (
                  <Text style={styles.meta}>
                    {line.qty} kg · {formatPrice(unit * line.qty)}
                  </Text>
                ) : option ? (
                  <Text style={styles.meta}>
                    {option.label} · {option.size} · {option.weight}
                  </Text>
                ) : null}
                <Text style={styles.price}>{kg ? `${formatPrice(unit)} / kg` : formatPrice(unit)}</Text>
                <View style={styles.stepper}>
                  <Pressable
                    style={styles.step}
                    onPress={() => changeQty(line.productId, -1, line.optionId)}
                    accessibilityLabel="Azalt"
                    accessibilityRole="button">
                    <Ionicons name="remove" size={16} color={colors.text} />
                  </Pressable>
                  <Text style={styles.qty}>{kg ? `${line.qty} kg` : line.qty}</Text>
                  <Pressable
                    style={styles.step}
                    onPress={() => changeQty(line.productId, 1, line.optionId)}
                    accessibilityLabel="Artır"
                    accessibilityRole="button">
                    <Ionicons name="add" size={16} color={colors.text} />
                  </Pressable>
                  <Pressable
                    style={[styles.step, styles.remove]}
                    onPress={() => removeLine(line.productId, line.optionId)}
                    accessibilityRole="button"
                    accessibilityLabel={`${line.product!.name} ürününü sepetten çıkar`}>
                    <Ionicons name="trash-outline" size={16} color={colors.text} />
                  </Pressable>
                </View>
              </View>
            </View>
            );
          })}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Kargo</Text>
            <Text style={styles.name}>{shipping > 0 ? formatPrice(shipping) : 'Ücretsiz'}</Text>
          </View>
          {shipping > 0 && shop.freeOver != null ? (
            <Text style={styles.meta}>{formatPrice(shop.freeOver)} ve üzeri siparişte kargo ücretsiz.</Text>
          ) : null}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Toplam · {count} ürün</Text>
            <Text style={styles.total}>{formatPrice(total)}</Text>
          </View>

          <Text style={styles.section}>Fatura</Text>
          <View style={styles.choices}>
            <Pressable
              style={[styles.choice, buyer === 'bireysel' && styles.choiceOn]}
              onPress={() => setBuyer('bireysel')}
              accessibilityRole="button"
              accessibilityState={{ selected: buyer === 'bireysel' }}>
              <Text style={[styles.choiceName, buyer === 'bireysel' && styles.choiceTextOn]}>Bireysel</Text>
            </Pressable>
            <Pressable
              style={[styles.choice, buyer === 'kurumsal' && styles.choiceOn]}
              onPress={() => setBuyer('kurumsal')}
              accessibilityRole="button"
              accessibilityState={{ selected: buyer === 'kurumsal' }}>
              <Text style={[styles.choiceName, buyer === 'kurumsal' && styles.choiceTextOn]}>Kurumsal</Text>
            </Pressable>
          </View>
          <Text style={styles.section}>Teslimat</Text>
          {contacts.length > 0 ? (
            <View style={styles.choices}>
              {contacts.map((item) => {
                const selected = selectedId === item.id;
                return (
                  <Pressable
                    key={item.id}
                    style={[styles.choice, selected && styles.choiceOn]}
                    onPress={() => choose(item)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}>
                    <Text style={[styles.choiceName, selected && styles.choiceTextOn]} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={[styles.choiceMeta, selected && styles.choiceTextOn]} numberOfLines={1}>
                      {item.phone} · {item.address}
                    </Text>
                  </Pressable>
                );
              })}
              <Pressable
                style={[styles.choice, selectedId === 'new' && styles.choiceOn]}
                onPress={startNew}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedId === 'new' }}>
                <Text style={[styles.choiceName, selectedId === 'new' && styles.choiceTextOn]}>Yeni adres</Text>
              </Pressable>
            </View>
          ) : null}
          {buyer === 'bireysel' ? (
            <>
              <Text style={styles.label}>Ad soyad</Text>
              <TextInput
                value={name}
                onChangeText={(value) => editField(setName, value, 'name')}
                style={styles.input}
                placeholder="Adın ve soyadın"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Ad soyad"
              />
              <Text style={styles.label}>Telefon</Text>
              <TextInput
                value={phone}
                onChangeText={(value) => editField(setPhone, value, 'phone')}
                style={styles.input}
                placeholder="05xx xxx xx xx"
                placeholderTextColor={colors.muted}
                keyboardType="phone-pad"
                accessibilityLabel="Telefon"
              />
              <Text style={styles.label}>Adres</Text>
              <TextInput
                value={address}
                onChangeText={(value) => editField(setAddress, value, 'address')}
                style={[styles.input, styles.address]}
                placeholder="Mahalle, sokak, ilçe, il"
                placeholderTextColor={colors.muted}
                multiline
                accessibilityLabel="Adres"
              />
            </>
          ) : (
            <>
              <Text style={styles.label}>Firma unvanı</Text>
              <TextInput
                value={company}
                onChangeText={setCompany}
                style={styles.input}
                placeholder="Şirket unvanı"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Firma unvanı"
              />
              <Text style={styles.label}>Vergi dairesi</Text>
              <TextInput
                value={taxOffice}
                onChangeText={setTaxOffice}
                style={styles.input}
                placeholder="Vergi dairesi"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Vergi dairesi"
              />
              <Text style={styles.label}>Vergi numarası</Text>
              <TextInput
                value={taxNumber}
                onChangeText={setTaxNumber}
                style={styles.input}
                placeholder="10 veya 11 hane"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                accessibilityLabel="Vergi numarası"
              />
              <Text style={styles.label}>Telefon</Text>
              <TextInput
                value={phone}
                onChangeText={(value) => editField(setPhone, value, 'phone')}
                style={styles.input}
                placeholder="05xx xxx xx xx"
                placeholderTextColor={colors.muted}
                keyboardType="phone-pad"
                accessibilityLabel="Telefon"
              />
              <Text style={styles.label}>Fatura adresi</Text>
              <TextInput
                value={invoiceAddress}
                onChangeText={setInvoiceAddress}
                style={[styles.input, styles.address]}
                placeholder="Mahalle, sokak, ilçe, il"
                placeholderTextColor={colors.muted}
                multiline
                accessibilityLabel="Fatura adresi"
              />
            </>
          )}
          <View style={styles.pay}>
            <Ionicons name="cash-outline" size={20} color={colors.primary} />
            <View style={styles.info}>
              <Text style={styles.name}>Kapıda ödeme</Text>
              <Text style={styles.meta}>Ödemeyi teslimatta yaparsın, kart bilgisi istenmez.</Text>
            </View>
          </View>
          <ConsentCheck
            checked={consent}
            onChange={(value) => {
              setConsent(value);
              setError(null);
            }}
            label="Ön bilgilendirme formunu ve mesafeli satış sözleşmesini okudum, onaylıyorum. Siparişin ödeme yükümlülüğü doğurduğunu biliyorum."
            links={[
              { id: 'on-bilgi', label: 'Ön bilgilendirme' },
              { id: 'satis', label: 'Satış sözleşmesi' },
              { id: 'iade', label: 'İade ve kargo' },
            ]}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Pressable
            style={[styles.checkout, sending && styles.checkoutBusy]}
            onPress={() => void submit()}
            disabled={sending}
            accessibilityRole="button"
            accessibilityState={{ disabled: sending, busy: sending }}>
            <Text style={styles.checkoutText}>{sending ? 'Gönderiliyor…' : 'Siparişi Tamamla'}</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
    </OverlayFrame>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    color: colors.text,
    marginBottom: 16,
  },
  empty: {
    marginTop: 24,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
  },
  line: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 10,
    marginBottom: 10,
  },
  image: {
    width: 84,
    height: 84,
    borderRadius: 12,
    backgroundColor: '#EFE8E4',
  },
  info: {
    flex: 1,
  },
  name: {
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.text,
  },
  meta: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.muted,
  },
  price: {
    marginTop: 4,
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.primary,
  },
  stepper: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  step: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remove: {
    marginLeft: 'auto',
  },
  checkoutBusy: {
    opacity: 0.6,
  },
  qty: {
    minWidth: 16,
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontSize: 15,
    color: colors.text,
  },
  totalRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.muted,
  },
  total: {
    fontFamily: fonts.bold,
    fontSize: 22,
    color: colors.primary,
  },
  section: {
    marginTop: 22,
    marginBottom: 4,
    fontFamily: fonts.bold,
    fontSize: 18,
    color: colors.text,
  },
  choices: {
    marginTop: 8,
    gap: 8,
  },
  choice: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  choiceOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  choiceName: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.text,
  },
  choiceMeta: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.muted,
  },
  choiceTextOn: {
    color: colors.white,
  },
  label: {
    marginTop: 10,
    marginBottom: 6,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.text,
  },
  input: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  address: {
    height: 88,
    paddingTop: 12,
    textAlignVertical: 'top',
  },
  pay: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.primary,
    padding: 12,
  },
  error: {
    marginTop: 10,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.primary,
  },
  checkout: {
    marginTop: 16,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkoutText: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.white,
  },
});
