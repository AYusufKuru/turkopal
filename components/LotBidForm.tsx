import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ConsentCheck } from '@/components/ConsentCheck';
import { chosenRaise, manualRaise, RaiseChoices } from '@/components/RaiseChoices';
import { formatBid, raisePresets, type AuctionLot } from '@/data/auctions';
import { useAuctionStore } from '@/store/auctions';
import { useConsentStore } from '@/store/consents';
import { colors, fonts } from '@/theme/tokens';

export const auctionConsentText =
  '18 yaşından büyüğüm. Mezat kurallarını okudum, verdiğim teklifin bağlayıcı olduğunu kabul ediyorum.';

export function LotBidForm({ lot, onDone }: { lot: AuctionLot; onDone?: () => void }) {
  const router = useRouter();
  const placeBid = useAuctionStore((state) => state.placeBid);
  const accepted = useConsentStore((state) => state.auction);
  const refreshConsent = useConsentStore((state) => state.refresh);
  const acceptAuction = useConsentStore((state) => state.acceptAuction);
  const first = lot.bidCount === 0;
  const presets = first ? [0, ...raisePresets(lot.minRaise).slice(0, 2)] : raisePresets(lot.minRaise);
  const [preset, setPreset] = useState<number | null>(first ? 0 : presets[0]);
  const [custom, setCustom] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void refreshConsent();
  }, [refreshConsent]);

  // Biz bakarken ilk teklif gelirse "Açılış" seçeneği geçersiz kalır.
  const chosen = preset != null && !presets.includes(preset) ? presets[0] : preset;
  const raise = chosenRaise(chosen, custom, lot.minRaise);
  const next = lot.price + ((custom.length > 0 ? manualRaise(custom) : chosen) ?? 0);

  if (lot.mine) {
    return <Text style={styles.leading}>En yüksek teklif sende: {formatBid(lot.price)}</Text>;
  }

  const submit = async () => {
    if (busy) {
      return;
    }
    if (raise == null) {
      setError(`Artış en az ${formatBid(lot.minRaise)} olmalı.`);
      return;
    }
    if (!accepted && !checked) {
      setError('Teklif vermek için kuralları onayla.');
      return;
    }
    setBusy(true);
    setError(null);
    const allowed = accepted || (await acceptAuction());
    const message = allowed
      ? await placeBid(lot.id, next)
      : 'Onay kaydedilemedi. İnternetini kontrol edip tekrar dene.';
    setBusy(false);
    setError(message);
    if (!message) {
      setCustom('');
      setPreset(raisePresets(lot.minRaise)[0]);
      onDone?.();
    }
  };

  return (
    <View>
      <RaiseChoices
        preset={chosen}
        custom={custom}
        presets={presets}
        minRaise={lot.minRaise}
        onPreset={(amount) => {
          setPreset(amount);
          setCustom('');
          setError(null);
        }}
        onCustom={(text) => {
          setCustom(text);
          setPreset(text ? null : presets[0]);
          setError(null);
        }}
      />
      <Text style={styles.label}>Senin teklifin</Text>
      <Text style={styles.value}>{formatBid(next)}</Text>
      {accepted ? null : (
        <ConsentCheck
          checked={checked}
          onChange={(value) => {
            setChecked(value);
            setError(null);
          }}
          label={auctionConsentText}
          links={[{ id: 'mezat', label: 'Mezat kuralları' }]}
        />
      )}
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      {error?.includes('profilinden') ? (
        <Pressable onPress={() => router.push('/profil')} accessibilityRole="link">
          <Text style={styles.link}>Profile git</Text>
        </Pressable>
      ) : null}
      <Pressable
        style={[styles.confirm, busy && styles.busy]}
        onPress={() => void submit()}
        disabled={busy}
        accessibilityRole="button">
        {busy ? (
          <ActivityIndicator color={colors.white} />
        ) : (
          <>
            <MaterialCommunityIcons name="gavel" size={16} color={colors.white} />
            <Text style={styles.confirmText}>Teklifi Onayla</Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  leading: {
    marginTop: 14,
    padding: 14,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#E8F4EC',
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: '#1B5E34',
  },
  label: {
    marginTop: 16,
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.muted,
  },
  value: {
    marginTop: 2,
    fontFamily: fonts.bold,
    fontSize: 28,
    color: colors.primary,
  },
  error: {
    marginTop: 10,
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primary,
  },
  link: {
    marginTop: 6,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.primary,
    textDecorationLine: 'underline',
  },
  confirm: {
    marginTop: 16,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  busy: {
    opacity: 0.7,
  },
  confirmText: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.white,
  },
});
