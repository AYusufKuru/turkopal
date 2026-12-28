import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';

import { ActionButton, manageStyles, RecordCard } from '@/components/admin/bits';
import { adminCall } from '@/lib/adminCall';
import { formatWhen } from '@/lib/when';
import { colors } from '@/theme/tokens';

type Report = {
  messageId: string;
  body: string;
  reasons: string | null;
  count: number;
  at: number;
  author: string;
  blocked: boolean;
};

export function ReportsPanel() {
  const [rows, setRows] = useState<Report[] | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const { data, message } = await adminCall<Report[]>('admin_list_reports');
    setRows(Array.isArray(data) ? data : []);
    setError(message);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const act = async (id: string, action: 'kapat' | 'sil' | 'engelle') => {
    setBusy(id);
    const { message } = await adminCall('admin_moderate_message', { p_message_id: id, p_action: action });
    setConfirming(null);
    await reload();
    setBusy(null);
    if (message) {
      setError(message);
    }
  };

  if (!rows) {
    return <ActivityIndicator color={colors.primary} />;
  }
  return (
    <>
      {error ? <Text style={manageStyles.error}>{error}</Text> : null}
      {rows.length === 0 && !error ? <Text style={manageStyles.empty}>Açık şikâyet yok.</Text> : null}
      {rows.map((row) => (
        <RecordCard
          key={row.messageId}
          title={`“${row.body}”`}
          meta={`${row.author}${row.blocked ? ' (engelli)' : ''} · ${row.count} şikâyet · ${formatWhen(row.at)}${row.reasons ? `\nSebep: ${row.reasons}` : ''}`}
          editing={false}
          canEdit={false}
          confirming={confirming === row.messageId}
          busy={busy === row.messageId}
          error={null}
          askLabel="Mesajı sil ve üyeyi engelle"
          confirmLabel="Engellensin"
          onEdit={() => undefined}
          onClose={() => undefined}
          onSave={() => undefined}
          onAsk={() => setConfirming(row.messageId)}
          onConfirm={() => void act(row.messageId, 'engelle')}
          onCancelAsk={() => setConfirming(null)}
          extra={
            <>
              <Text />
              <ActionButton label="Yalnız mesajı sil" onPress={() => void act(row.messageId, 'sil')} />
              <Text />
              <ActionButton label="Sorun yok, kapat" onPress={() => void act(row.messageId, 'kapat')} />
            </>
          }
        />
      ))}
    </>
  );
}
