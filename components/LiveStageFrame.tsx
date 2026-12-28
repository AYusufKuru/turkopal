import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { fonts } from '@/theme/tokens';

export type LiveStageProps = {
  // Yöneticinin OBS önizlemesinde ses kapalıdır, yoksa kendi sesi yankılanır.
  silent?: boolean;
  onViewers?: (count: number) => void;
  onPicture?: (shown: boolean) => void;
};

export function LiveStageFrame({ status, children }: { status: string; children?: ReactNode }) {
  return (
    <View style={styles.fill}>
      {children}
      {status ? (
        <View style={styles.note} pointerEvents="none">
          <Text style={styles.noteText}>{status}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#14080C',
  },
  note: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: 52,
    alignItems: 'center',
  },
  noteText: {
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: 'rgba(20,10,12,0.62)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    color: '#FFFFFF',
  },
});
