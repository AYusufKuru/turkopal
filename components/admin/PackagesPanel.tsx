import { useState } from 'react';
import { Text } from 'react-native';

import { ManageField, RecordCard, manageStyles } from '@/components/admin/bits';
import { packagePrice } from '@/data/packages';
import { formatPrice } from '@/data/products';
import { deleteManagedPackage, updateManagedPackage, type ManagedPackage } from '@/lib/manage';

export function PackagesPanel({
  packages,
  onReload,
}: {
  packages: ManagedPackage[];
  onReload: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorFor, setErrorFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const keyOf = (row: ManagedPackage) => `${row.owner}:${row.item.id}`;

  const save = async (row: ManagedPackage) => {
    if (busy) {
      return;
    }
    setBusy(true);
    const message = await updateManagedPackage(row, { name, note, price: packagePrice(row.item) ?? row.item.price });
    setBusy(false);
    if (message) {
      setError(message);
      setErrorFor(keyOf(row));
      return;
    }
    setEditing(null);
    await onReload();
  };

  const remove = async (row: ManagedPackage) => {
    if (busy) {
      return;
    }
    setBusy(true);
    const message = await deleteManagedPackage(row);
    setBusy(false);
    if (message) {
      setError(message);
      setErrorFor(keyOf(row));
      setConfirming(null);
      return;
    }
    setConfirming(null);
    await onReload();
  };

  if (packages.length === 0) {
    return <Text style={manageStyles.empty}>Kayıtlı paket yok.</Text>;
  }

  return (
    <>
      <Text style={manageStyles.empty}>
        Üyelerin sepetindeki paketler. Tutar, içindeki ürünlerin güncel fiyatından kendiliğinden hesaplanır.
      </Text>
      {packages.map((row) => {
        const key = keyOf(row);
        return (
          <RecordCard
            key={key}
            title={row.item.name}
            meta={`${row.customer} · ${row.item.stoneIds.length} ürün · ${formatPrice(packagePrice(row.item) ?? row.item.price)}`}
            editing={editing === key}
            confirming={confirming === key}
            error={errorFor === key ? error : null}
            onEdit={() => {
              setConfirming(null);
              setEditing(key);
              setName(row.item.name);
              setNote(row.item.note);
              setError(null);
              setErrorFor(null);
            }}
            onClose={() => setEditing(null)}
            onSave={() => void save(row)}
            onAsk={() => {
              setEditing(null);
              setError(null);
              setErrorFor(null);
              setConfirming(key);
            }}
            onConfirm={() => void remove(row)}
            onCancelAsk={() => setConfirming(null)}>
            <ManageField label="Paket adı" value={name} onChange={setName} />
            <ManageField label="Not" value={note} onChange={setNote} multiline />
          </RecordCard>
        );
      })}
    </>
  );
}
