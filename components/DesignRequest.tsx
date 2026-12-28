import { Ionicons } from '@expo/vector-icons';
import { uuid } from 'expo';
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { products } from '@/data/products';
import { ownerOf } from '@/lib/account';
import { readContacts } from '@/lib/contacts';
import { sendDesignRequest, type DesignImage } from '@/lib/designRequests';
import { cleanPhone } from '@/lib/validate';
import { useAuthStore } from '@/store/auth';
import { colors, fonts } from '@/theme/tokens';

const minPieces = 500;

const colorsOfStone = products.filter((item) => item.collection === 'tas');

type SavedRequest = {
  id: string;
  imageUri: string;
  colorName: string;
  qty: number;
  note: string;
  name: string;
  phone: string;
};

export function DesignRequest() {
  const session = useAuthStore((state) => state.session);
  const savedContact = session ? readContacts(ownerOf(session))[0] : undefined;
  const [image, setImage] = useState<DesignImage | null>(null);
  const requestId = useRef('');
  const [sending, setSending] = useState(false);
  const [colorId, setColorId] = useState(colorsOfStone[0]?.id ?? '');
  const [qty, setQty] = useState(String(minPieces));
  const [note, setNote] = useState('');
  const [name, setName] = useState(savedContact?.name ?? (session && !session.isGuest ? session.name : ''));
  const [phone, setPhone] = useState(savedContact?.phone ?? '');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<SavedRequest | null>(null);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) {
      return;
    }
    const asset = result.assets[0];
    setImage({ uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg' });
    requestId.current = uuid.v4();
    setError(null);
  };

  const submit = async () => {
    if (sending) {
      return;
    }
    const pieces = Number(qty.replace(/\D/g, ''));
    const trimmedName = name.trim();
    const cleanedPhone = cleanPhone(phone);
    if (!image) {
      setError('Üretilecek ürünün görselini yükle.');
      return;
    }
    if (!colorId) {
      setError('Taş rengini seç.');
      return;
    }
    if (!Number.isFinite(pieces) || pieces < minPieces) {
      setError(`En az ${minPieces} adet sipariş verilebilir.`);
      return;
    }
    if (trimmedName.length < 2) {
      setError('Ad soyad en az 2 karakter olmalı.');
      return;
    }
    if (!cleanedPhone) {
      setError('Geçerli bir telefon numarası gir.');
      return;
    }
    const color = colorsOfStone.find((item) => item.id === colorId);
    const colorName = color?.name ?? 'Opal';
    setSending(true);
    setError(null);
    const result = await sendDesignRequest({
      requestId: requestId.current,
      image,
      colorName,
      qty: pieces,
      note: note.trim(),
      name: trimmedName,
      phone: cleanedPhone,
    });
    setSending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone({
      id: result.id,
      imageUri: image.uri,
      colorName,
      qty: pieces,
      note: note.trim(),
      name: trimmedName,
      phone: cleanedPhone,
    });
    setImage(null);
    setNote('');
  };

  if (done) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.kicker}>Talep alındı</Text>
        <Text style={styles.title}>Teklif hazırlanacak</Text>
        <Image source={{ uri: done.imageUri }} style={styles.preview} resizeMode="cover" />
        <Text style={styles.summary}>
          {done.id} · {done.colorName} · {done.qty} adet
        </Text>
        {done.note ? <Text style={styles.note}>{done.note}</Text> : null}
        <Text style={styles.body}>
          Talebin değerlendirilecek. Ödeme bu aşamada alınmaz. Fiyat teklifi {done.name} · {done.phone} bilgisine iletilecek.
        </Text>
        <Pressable style={styles.button} onPress={() => setDone(null)} accessibilityRole="button">
          <Text style={styles.buttonText}>Yeni talep</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Kendi Tasarımını{'\n'}Oluştur</Text>
      <Text style={styles.lead}>
        Opal taştan üretilmesini istediğin yüzük, küpe, kolye, bileklik, küllük veya dekoratif ürünün görselini yükle.
      </Text>

      <Pressable style={styles.upload} onPress={() => void pickImage()} accessibilityRole="button">
        {image ? (
          <Image source={{ uri: image.uri }} style={styles.uploadImage} resizeMode="cover" />
        ) : (
          <>
            <Ionicons name="image-outline" size={28} color={colors.primary} />
            <Text style={styles.uploadText}>Ürün görseli yükle</Text>
          </>
        )}
      </Pressable>

      <Text style={styles.label}>Taş rengi</Text>
      <View style={styles.colors}>
        {colorsOfStone.map((item) => {
          const selected = item.id === colorId;
          return (
            <Pressable
              key={item.id}
              style={[styles.color, selected && styles.colorOn]}
              onPress={() => setColorId(item.id)}
              accessibilityRole="button"
              accessibilityState={{ selected }}>
              <Image source={item.image} style={styles.colorImage} resizeMode="cover" />
              <Text style={[styles.colorName, selected && styles.colorNameOn]}>{item.name}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>Adet</Text>
      <TextInput
        value={qty}
        onChangeText={setQty}
        style={styles.input}
        keyboardType="number-pad"
        placeholder={`${minPieces}`}
        placeholderTextColor={colors.muted}
        accessibilityLabel="Adet"
      />
      <Text style={styles.hint}>En az {minPieces} adet.</Text>

      <Text style={styles.label}>Özel istek</Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        style={[styles.input, styles.noteInput]}
        placeholder="Ölçü, taş dizilimi veya başka bir not"
        placeholderTextColor={colors.muted}
        multiline
        accessibilityLabel="Özel istek"
      />

      <Text style={styles.label}>Ad soyad</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        style={styles.input}
        placeholder="Adın ve soyadın"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Ad soyad"
      />
      <Text style={styles.label}>Telefon</Text>
      <TextInput
        value={phone}
        onChangeText={setPhone}
        style={styles.input}
        placeholder="05xx xxx xx xx"
        placeholderTextColor={colors.muted}
        keyboardType="phone-pad"
        accessibilityLabel="Telefon"
      />

      <Text style={styles.notice}>
        Talebin değerlendirilir ve fiyat teklifi buraya yazdığın telefona iletilir. Bu ekranda ödeme çıkmaz.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable
        style={[styles.button, sending && styles.buttonBusy]}
        onPress={() => void submit()}
        disabled={sending}
        accessibilityRole="button"
        accessibilityState={{ disabled: sending, busy: sending }}>
        <Text style={styles.buttonText}>{sending ? 'Gönderiliyor…' : 'Talebi gönder'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  kicker: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.primary,
    marginBottom: 6,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 38,
    color: colors.text,
  },
  lead: {
    marginTop: 10,
    marginBottom: 16,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
  },
  upload: {
    height: 180,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    gap: 8,
  },
  uploadImage: {
    width: '100%',
    height: '100%',
  },
  uploadText: {
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.text,
  },
  label: {
    marginTop: 16,
    marginBottom: 8,
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.text,
  },
  colors: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  color: {
    width: '48%',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  colorOn: {
    borderColor: colors.primary,
  },
  colorImage: {
    height: 72,
    width: '100%',
  },
  colorName: {
    padding: 8,
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.text,
  },
  colorNameOn: {
    color: colors.primary,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  noteInput: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  hint: {
    marginTop: 6,
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.muted,
  },
  notice: {
    marginTop: 16,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.text,
  },
  error: {
    marginTop: 12,
    fontFamily: fonts.medium,
    fontSize: 14,
    color: colors.primary,
  },
  button: {
    marginTop: 16,
    backgroundColor: colors.primary,
    borderRadius: 14,
    alignItems: 'center',
    paddingVertical: 14,
  },
  buttonText: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.white,
  },
  preview: {
    marginTop: 16,
    height: 180,
    borderRadius: 16,
    backgroundColor: '#EFE8E4',
  },
  summary: {
    marginTop: 12,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  note: {
    marginTop: 6,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  body: {
    marginTop: 12,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.text,
  },
  buttonBusy: {
    opacity: 0.6,
  },
});
