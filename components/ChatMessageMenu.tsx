import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text } from 'react-native';

import type { LiveChatMessage } from '@/data/live';
import { adminCall } from '@/lib/adminCall';
import { reportLiveMessage } from '@/lib/liveRoom';
import { useMutedStore } from '@/store/muted';
import { useToastStore } from '@/store/toast';
import { frameWidth } from '@/theme/layout';
import { colors, fonts } from '@/theme/tokens';

const reasons = ['Hakaret veya tehdit', 'Dolandırıcılık veya reklam', 'Müstehcen içerik', 'Kişisel bilgi paylaşımı'];

export function ChatMessageMenu({
  message,
  isAdmin,
  onClose,
}: {
  message: LiveChatMessage;
  isAdmin: boolean;
  onClose: () => void;
}) {
  const mute = useMutedStore((state) => state.mute);
  const show = useToastStore((state) => state.show);
  const [step, setStep] = useState<'menu' | 'reason' | 'block'>('menu');
  const [busy, setBusy] = useState(false);

  const report = async (reason: string) => {
    if (busy) {
      return;
    }
    setBusy(true);
    const ok = await reportLiveMessage(message.id, reason);
    onClose();
    show(ok ? 'Şikâyetin alındı. 24 saat içinde incelenir.' : 'Şikâyet gönderilemedi. Tekrar dene.');
  };

  const moderate = async (action: 'sil' | 'engelle') => {
    if (busy) {
      return;
    }
    setBusy(true);
    const { message: failed } = await adminCall('admin_moderate_message', {
      p_message_id: message.id,
      p_action: action,
    });
    onClose();
    show(failed ?? (action === 'sil' ? 'Mesaj silindi.' : 'Mesaj silindi, üye engellendi.'));
  };

  const option = (label: string, onPress: () => void) => (
    <Pressable key={label} style={styles.option} onPress={onPress} disabled={busy} accessibilityRole="button">
      <Text style={styles.optionText}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.shade} onPress={onClose} accessibilityLabel="Kapat" accessibilityRole="button">
        <Pressable style={styles.sheet} accessible={false}>
          <Text style={styles.quote} numberOfLines={3}>
            {message.name}: {message.body}
          </Text>
          {step === 'menu' ? (
            <>
              {isAdmin ? (
                <>
                  {option('Mesajı sil', () => void moderate('sil'))}
                  {option('Mesajı sil ve üyeyi engelle', () => setStep('block'))}
                </>
              ) : (
                option('Şikâyet et', () => setStep('reason'))
              )}
              {option('Bu kişiyi gizle', () => {
                mute(message.by);
                onClose();
                show('Bu kişinin mesajları gizlendi.');
              })}
            </>
          ) : null}
          {step === 'reason' ? reasons.map((reason) => option(reason, () => void report(reason))) : null}
          {step === 'block'
            ? option('Eminim, sohbet ve teklif hakkı kapansın', () => void moderate('engelle'))
            : null}
          {option('Vazgeç', onClose)}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'rgba(18,6,10,0.55)',
  },
  sheet: {
    width: '100%',
    maxWidth: frameWidth,
    padding: 16,
    paddingBottom: 32,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: colors.surface,
  },
  quote: {
    marginBottom: 8,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  option: {
    minHeight: 48,
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  optionText: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.text,
  },
});
