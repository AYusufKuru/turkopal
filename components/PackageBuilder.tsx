import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { giftBoxes, type GiftBoxId } from '@/data/packages';
import { formatPrice, isKgProduct, isSoldOut, maxOrderQty, type Product, type StoneOption } from '@/data/products';
import { useDirectoryStore } from '@/store/directory';
import { useSectionsStore } from '@/store/sections';
import { useShopStore } from '@/store/shop';
import { colors, fonts } from '@/theme/tokens';

type ChosenLine = {
  key: string;
  stone: Product;
  option: StoneOption | undefined;
  qty: number;
};

function chosenLines(stone: Product, counts: Record<string, number>): ChosenLine[] {
  const options = stone.options ?? [];
  if (options.length === 0) {
    const qty = counts[stone.id] ?? 0;
    return qty > 0 ? [{ key: stone.id, stone, option: undefined, qty }] : [];
  }
  return options.flatMap((option) => {
    const key = `${stone.id}:${option.id}`;
    const qty = counts[key] ?? 0;
    return qty > 0 ? [{ key, stone, option, qty }] : [];
  });
}

const banner = require('../assets/images/hero-paket.jpg');
const steps = ['Ürünleri Seç', 'Paketini Özelleştir', 'Tamamla'];

export function PackageBuilder() {
  const router = useRouter();
  const favorites = useShopStore((state) => state.favorites);
  const toggleFavorite = useShopStore((state) => state.toggleFavorite);
  const addPackage = useShopStore((state) => state.addPackage);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [category, setCategory] = useState('all');
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [name, setName] = useState('Özel Paketim');
  const [note, setNote] = useState('');
  const [boxId, setBoxId] = useState<GiftBoxId>('standart');
  const [done, setDone] = useState(false);

  const products = useDirectoryStore((state) => state.products);
  const stones = useMemo(
    // Kilogramla satılan ham taşlar kutuya girmez.
    () => products.filter((item) => !isKgProduct(item) && !isSoldOut(item)),
    [products],
  );
  const designs = useSectionsStore((state) => state.designs);
  const filters = [
    { id: 'all', name: 'Tümü', icon: 'grid-outline' as const },
    ...designs.filter((item) => stones.some((stone) => stone.category === item.id)),
  ];
  const visible = stones.filter(
    (stone) => category === 'all' || stone.category === category,
  );
  const chosen = stones.flatMap((stone) => chosenLines(stone, counts));
  const pieceCount = chosen.reduce((sum, line) => sum + line.qty, 0);
  const box = giftBoxes.find((item) => item.id === boxId) ?? giftBoxes[0];
  const stoneTotal = chosen.reduce((sum, line) => sum + (line.option?.price ?? line.stone.price) * line.qty, 0);
  const total = stoneTotal + box.price;
  const canContinue = pieceCount > 0 && name.trim().length >= 2;

  const changeQty = (id: string, delta: number) => {
    const stone = stones.find((item) => item.id === id.split(':')[0]);
    const top = Math.min(20, stone ? maxOrderQty(stone) : 20);
    setCounts((current) => {
      const next = Math.min(top, Math.max(0, (current[id] ?? 0) + delta));
      if (next === 0) {
        const rest = { ...current };
        delete rest[id];
        return rest;
      }
      return { ...current, [id]: next };
    });
  };

  const reset = () => {
    setStep(1);
    setCategory('all');
    setCounts({});
    setPicked({});
    setName('Özel Paketim');
    setNote('');
    setBoxId('standart');
    setDone(false);
  };

  const finish = () => {
    if (!canContinue) {
      return;
    }
    addPackage({
      name: name.trim(),
      stoneIds: chosen.flatMap((line) => Array.from({ length: line.qty }, () => line.key)),
      note: note.trim(),
      boxLabel: box.label,
      price: total,
    });
    setDone(true);
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <View style={styles.banner}>
          <Image source={banner} style={styles.bannerImage} resizeMode="cover" />
          <LinearGradient
            colors={['rgba(28,6,12,0.94)', 'rgba(28,6,12,0.55)', 'rgba(28,6,12,0.05)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.bannerShade}
          />
          <View style={styles.bannerCopy}>
            <View style={styles.bannerIcon}>
              <Ionicons name="cube-outline" size={18} color={colors.white} />
            </View>
            <Text style={styles.bannerTitle}>Kendi Paketini{'\n'}Oluştur</Text>
            <Text style={styles.bannerSubtitle}>
              İstediğin ürünleri seç, kutusunu ve notunu ekle.
            </Text>
          </View>
        </View>

        <View style={styles.stepper}>
          <View style={styles.stepLine} />
          <View style={styles.stepRow}>
            {steps.map((label, index) => {
              const number = (index + 1) as 1 | 2 | 3;
              const reached = number <= step;
              const current = number === step;
              return (
                <Pressable
                  key={label}
                  style={styles.step}
                  disabled={done || number > step}
                  onPress={() => setStep(number)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: current }}>
                  <View style={[styles.stepDot, reached && styles.stepDotOn]}>
                    <Text style={[styles.stepNum, reached && styles.stepNumOn]}>{number}</Text>
                  </View>
                  <Text style={[styles.stepLabel, current && styles.stepLabelOn]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {step === 1 ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}>
              {filters.map((item) => {
                const active = category === item.id;
                return (
                  <Pressable
                    key={item.id}
                    style={[styles.chip, active && styles.chipOn]}
                    onPress={() => setCategory(item.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}>
                    <Ionicons
                      name={item.icon}
                      size={16}
                      color={active ? colors.white : colors.primary}
                    />
                    <Text style={[styles.chipText, active && styles.chipTextOn]}>{item.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {visible.length === 0 ? (
              <Text style={styles.empty}>Pakete eklenebilecek ürün yok.</Text>
            ) : (
              <View style={styles.grid}>
                {visible.map((stone) => {
                  const options = stone.options ?? [];
                  const selected = options.find((item) => item.id === picked[stone.id]) ?? options[0];
                  const key = selected ? `${stone.id}:${selected.id}` : stone.id;
                  const qty = counts[key] ?? 0;
                  const any =
                    options.some((option) => (counts[`${stone.id}:${option.id}`] ?? 0) > 0) ||
                    (counts[stone.id] ?? 0) > 0;
                  const unit = selected?.price ?? stone.price;
                  const favorite = favorites.includes(stone.id);
                  return (
                    <View key={stone.id} style={styles.cell}>
                      <View style={[styles.card, any && styles.cardOn]}>
                        <Pressable
                          onPress={() => changeQty(key, 1)}
                          accessibilityRole="button"
                          accessibilityLabel={qty > 0 ? `${stone.name}, ${qty} adet` : stone.name}>
                          <View style={styles.photo}>
                            <Image source={stone.image} style={styles.image} resizeMode="cover" />
                            <Pressable
                              style={styles.heart}
                              onPress={() => toggleFavorite(stone.id)}
                              accessibilityLabel={favorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                              accessibilityRole="button">
                              <Ionicons
                                name={favorite ? 'heart' : 'heart-outline'}
                                size={18}
                                color={favorite ? colors.primary : colors.text}
                              />
                            </Pressable>
                          </View>
                          <Text style={styles.name}>{stone.name}</Text>
                          <Text style={styles.subtitle} numberOfLines={1}>
                            {stone.subtitle}
                          </Text>
                        </Pressable>
                        {options.length > 0 ? (
                          <View style={styles.cuts}>
                            {options.map((option) => {
                              const active = option.id === selected?.id;
                              return (
                                <Pressable
                                  key={option.id}
                                  style={[styles.cut, active && styles.cutOn]}
                                  onPress={() => setPicked((current) => ({ ...current, [stone.id]: option.id }))}
                                  accessibilityRole="button"
                                  accessibilityState={{ selected: active }}>
                                  <Text style={[styles.cutText, active && styles.cutTextOn]}>
                                    {option.size} · {option.weight}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        ) : null}
                        <View style={styles.cardFooter}>
                          <Text style={styles.price}>{formatPrice(unit)}</Text>
                          {qty === 0 ? (
                            <Pressable
                              style={styles.plus}
                              onPress={() => changeQty(key, 1)}
                              accessibilityRole="button"
                              accessibilityLabel={`${stone.name} ekle`}>
                              <Ionicons name="add" size={18} color={colors.white} />
                            </Pressable>
                          ) : (
                            <View style={styles.qtyRow}>
                              <Pressable
                                style={styles.plus}
                                onPress={() => changeQty(key, -1)}
                                accessibilityRole="button"
                                accessibilityLabel={`${stone.name} adedini azalt`}>
                                <Ionicons name="remove" size={18} color={colors.white} />
                              </Pressable>
                              <Text style={styles.qty}>{qty}</Text>
                              <Pressable
                                style={styles.plus}
                                onPress={() => changeQty(key, 1)}
                                accessibilityRole="button"
                                accessibilityLabel={`${stone.name} adedini artır`}>
                                <Ionicons name="add" size={18} color={colors.white} />
                              </Pressable>
                            </View>
                          )}
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        ) : null}

        {step === 2 ? (
          <View style={styles.form}>
            <Text style={styles.section}>Paketindeki ürünler</Text>
            {chosen.length === 0 ? (
              <Text style={styles.empty}>Pakete ürün eklemeden devam edemezsin.</Text>
            ) : (
              chosen.map(({ key, stone, option, qty }) => (
                <View key={key} style={styles.stoneRow}>
                  <Image source={stone.image} style={styles.thumb} resizeMode="cover" />
                  <View style={styles.stoneInfo}>
                    <Text style={styles.rowName}>{stone.name}</Text>
                    <Text style={styles.price}>
                      {option ? `${option.size} · ${option.weight} · ` : ''}
                      {qty} adet · {formatPrice((option?.price ?? stone.price) * qty)}
                    </Text>
                  </View>
                  <View style={styles.qtyRow}>
                    <Pressable
                      style={styles.plus}
                      onPress={() => changeQty(key, -1)}
                      accessibilityRole="button"
                      accessibilityLabel={`${stone.name} adedini azalt`}>
                      <Ionicons name="remove" size={18} color={colors.white} />
                    </Pressable>
                    <Text style={styles.qty}>{qty}</Text>
                    <Pressable
                      style={styles.plus}
                      onPress={() => changeQty(key, 1)}
                      accessibilityRole="button"
                      accessibilityLabel={`${stone.name} adedini artır`}>
                      <Ionicons name="add" size={18} color={colors.white} />
                    </Pressable>
                  </View>
                </View>
              ))
            )}

            <Text style={styles.section}>Paket adı</Text>
            <TextInput
              value={name}
              onChangeText={(value) => setName(value.slice(0, 80))}
              style={styles.input}
              placeholder="Özel Paketim"
              placeholderTextColor={colors.muted}
              accessibilityLabel="Paket adı"
            />

            <Text style={styles.section}>Hediye notu</Text>
            <TextInput
              value={note}
              onChangeText={(value) => setNote(value.slice(0, 300))}
              style={[styles.input, styles.note]}
              placeholder="İstersen kutunun içine bir not yaz"
              placeholderTextColor={colors.muted}
              multiline
              accessibilityLabel="Hediye notu"
            />

            <Text style={styles.section}>Kutu</Text>
            {giftBoxes.map((item) => {
              const active = boxId === item.id;
              return (
                <Pressable
                  key={item.id}
                  style={[styles.box, active && styles.boxOn]}
                  onPress={() => setBoxId(item.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}>
                  <Ionicons
                    name={active ? 'radio-button-on' : 'radio-button-off'}
                    size={20}
                    color={active ? colors.primary : colors.muted}
                  />
                  <View style={styles.stoneInfo}>
                    <Text style={styles.rowName}>{item.label}</Text>
                    <Text style={styles.rowHint}>{item.hint}</Text>
                  </View>
                  <Text style={styles.price}>{item.price === 0 ? 'Ücretsiz' : `+${formatPrice(item.price)}`}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {step === 3 ? (
          <View style={styles.form}>
            {done ? (
              <View style={styles.success}>
                <View style={styles.successIcon}>
                  <Ionicons name="checkmark" size={28} color={colors.white} />
                </View>
                <Text style={styles.successTitle}>Paketin kaydedildi</Text>
                <Text style={styles.subtitle}>
                  {name.trim()} • {pieceCount} ürün • {formatPrice(total)}
                </Text>
                <Text style={styles.subtitle}>Paketlerim bölümünden aynı paketi yeniden sipariş edebilirsin.</Text>
                <Pressable
                  style={styles.savedLink}
                  onPress={() => router.push('/paketlerim')}
                  accessibilityRole="button">
                  <Text style={styles.savedLinkText}>Paketlerim</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <Text style={styles.section}>{name.trim() || 'Özel Paketim'}</Text>
                {chosen.map(({ key, stone, option, qty }) => (
                  <View key={key} style={styles.reviewRow}>
                    <Text style={styles.rowName}>
                      {stone.name}
                      {option ? ` · ${option.size} · ${option.weight}` : ''} × {qty}
                    </Text>
                    <Text style={styles.price}>{formatPrice((option?.price ?? stone.price) * qty)}</Text>
                  </View>
                ))}
                <View style={styles.reviewRow}>
                  <Text style={styles.rowName}>{box.label}</Text>
                  <Text style={styles.price}>{box.price === 0 ? 'Ücretsiz' : formatPrice(box.price)}</Text>
                </View>
                {note.trim() ? <Text style={styles.notePreview}>Not: {note.trim()}</Text> : null}
                <View style={styles.reviewTotal}>
                  <Text style={styles.section}>Toplam</Text>
                  <Text style={styles.totalPrice}>{formatPrice(total)}</Text>
                </View>
              </>
            )}
          </View>
        ) : null}
      </ScrollView>

      {step === 1 ? (
        <View style={styles.summary}>
          <Image source={banner} style={styles.summaryImage} resizeMode="cover" />
          <View style={styles.summaryCopy}>
            <Text style={styles.summaryTitle}>Seçtiğin Paket</Text>
            <Text style={styles.summaryCount}>{pieceCount} Ürün Seçildi</Text>
          </View>
          <View style={styles.summaryTotal}>
            <Text style={styles.summaryMuted}>Toplam Tutar</Text>
            <Text style={styles.summaryPrice}>{formatPrice(stoneTotal)}</Text>
          </View>
          <Pressable
            style={[styles.cta, pieceCount === 0 && styles.ctaOff]}
            disabled={pieceCount === 0}
            onPress={() => setStep(2)}
            accessibilityRole="button">
            <Text style={styles.ctaText}>Paketi Oluştur</Text>
            <Ionicons name="arrow-forward" size={14} color={colors.white} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.footer}>
          {done ? (
            <>
              <Pressable style={styles.secondary} onPress={reset} accessibilityRole="button">
                <Text style={styles.secondaryText}>Yeni Paket</Text>
              </Pressable>
              <Pressable
                style={styles.primary}
                onPress={() => router.push('/sepet')}
                accessibilityRole="button">
                <Text style={styles.primaryText}>Sepete Git</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                style={styles.secondary}
                onPress={() => setStep(step === 3 ? 2 : 1)}
                accessibilityRole="button">
                <Text style={styles.secondaryText}>Geri</Text>
              </Pressable>
              <Pressable
                style={[styles.primary, step === 2 && !canContinue && styles.ctaOff]}
                disabled={step === 2 && !canContinue}
                onPress={() => (step === 2 ? setStep(3) : finish())}
                accessibilityRole="button">
                <Text style={styles.primaryText}>{step === 2 ? 'Devam Et' : 'Sepete Ekle'}</Text>
              </Pressable>
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  content: {
    padding: 16,
    paddingBottom: 24,
  },
  banner: {
    minHeight: 168,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#2A0A10',
  },
  bannerImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  bannerShade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  bannerCopy: {
    flex: 1,
    width: '68%',
    padding: 16,
    justifyContent: 'center',
  },
  bannerIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  bannerTitle: {
    fontFamily: fonts.bold,
    fontSize: 22,
    lineHeight: 26,
    color: colors.white,
  },
  bannerSubtitle: {
    marginTop: 6,
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.88)',
  },
  stepper: {
    marginTop: 18,
  },
  stepLine: {
    position: 'absolute',
    top: 13,
    left: '16%',
    right: '16%',
    height: 2,
    backgroundColor: colors.line,
  },
  stepRow: {
    flexDirection: 'row',
  },
  step: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E4DCDA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotOn: {
    backgroundColor: colors.primary,
  },
  stepNum: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.muted,
  },
  stepNumOn: {
    color: colors.white,
  },
  stepLabel: {
    fontFamily: fonts.medium,
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
    color: colors.muted,
    paddingHorizontal: 4,
  },
  stepLabelOn: {
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  chips: {
    gap: 8,
    paddingVertical: 16,
  },
  chip: {
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipOn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.text,
  },
  chipTextOn: {
    color: colors.white,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  cell: {
    width: '50%',
    padding: 6,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
    paddingBottom: 10,
  },
  cardOn: {
    borderColor: colors.primary,
  },
  photo: {
    height: 124,
    backgroundColor: '#EFE8E4',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  heart: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    marginTop: 8,
    marginHorizontal: 10,
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.text,
  },
  subtitle: {
    marginTop: 2,
    marginHorizontal: 10,
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.muted,
  },
  cuts: {
    marginTop: 8,
    marginHorizontal: 10,
    gap: 4,
  },
  cut: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  cutOn: {
    borderColor: colors.primary,
    backgroundColor: '#FDF2F3',
  },
  cutText: {
    fontFamily: fonts.medium,
    fontSize: 11,
    lineHeight: 14,
    color: colors.text,
  },
  cutTextOn: {
    color: colors.primary,
  },
  cardFooter: {
    marginTop: 8,
    marginHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  price: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primary,
  },
  plus: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  qty: {
    minWidth: 16,
    fontFamily: fonts.bold,
    fontSize: 14,
    textAlign: 'center',
    color: colors.text,
  },
  empty: {
    marginTop: 8,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.muted,
  },
  form: {
    marginTop: 16,
    gap: 8,
  },
  section: {
    marginTop: 8,
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.text,
  },
  stoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 8,
  },
  thumb: {
    width: 54,
    height: 54,
    borderRadius: 10,
    backgroundColor: '#EFE8E4',
  },
  stoneInfo: {
    flex: 1,
  },
  rowName: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.text,
  },
  rowHint: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.muted,
  },
  remove: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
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
  note: {
    height: 88,
    paddingTop: 12,
    textAlignVertical: 'top',
  },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  boxOn: {
    borderColor: colors.primary,
  },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  notePreview: {
    marginTop: 6,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  reviewTotal: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalPrice: {
    fontFamily: fonts.bold,
    fontSize: 22,
    color: colors.primary,
  },
  success: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 8,
  },
  successIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  successTitle: {
    fontFamily: fonts.bold,
    fontSize: 20,
    color: colors.text,
    textAlign: 'center',
  },
  savedLink: {
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  savedLinkText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.primary,
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  summaryImage: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: '#EFE8E4',
  },
  summaryCopy: {
    flex: 1,
  },
  summaryTitle: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.text,
  },
  summaryCount: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.muted,
  },
  summaryTotal: {
    alignItems: 'flex-end',
  },
  summaryMuted: {
    fontFamily: fonts.regular,
    fontSize: 10,
    color: colors.muted,
  },
  summaryPrice: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primary,
  },
  cta: {
    height: 40,
    paddingHorizontal: 10,
    borderRadius: 20,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ctaOff: {
    opacity: 0.45,
  },
  ctaText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.white,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  secondary: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  secondaryText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.text,
  },
  primary: {
    flex: 1.4,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.white,
  },
});
