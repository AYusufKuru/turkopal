import { useState } from 'react';
import { Text, View } from 'react-native';

import {
  ActionButton,
  ChoiceField,
  ImageField,
  ManageField,
  manageStyles,
  parseAmount,
  RecordCard,
  RemovedRow,
  saveWithImage,
} from '@/components/admin/bits';
import { formatPrice, isKgProduct, minOrderQty, type Product } from '@/data/products';
import type { PickedImage } from '@/lib/catalogImage';
import { useDirectoryStore, type ProductFields } from '@/store/directory';
import { useSectionsStore } from '@/store/sections';

type Draft = Omit<ProductFields, 'price'> & { price: string };

const blank: Draft = {
  name: '',
  subtitle: '',
  description: '',
  price: '',
  unit: 'adet',
  minQty: '1',
  stock: '',
  collection: 'tasarim',
  category: '',
};

function draftOf(product: Product): Draft {
  return {
    name: product.name,
    subtitle: product.subtitle,
    description: product.description,
    price: String(product.price).replace('.', ','),
    unit: isKgProduct(product) ? 'kg' : 'adet',
    minQty: String(minOrderQty(product)),
    stock: product.stock == null ? '' : String(product.stock),
    collection: product.collection,
    category: product.category,
  };
}

export function ProductsPanel() {
  const products = useDirectoryStore((state) => state.products);
  const removed = useDirectoryStore((state) => state.removed.products);
  const saveProduct = useDirectoryStore((state) => state.saveProduct);
  const setProductActive = useDirectoryStore((state) => state.setProductActive);
  const stones = useSectionsStore((state) => state.stones);
  const designs = useSectionsStore((state) => state.designs);

  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(blank);
  const [image, setImage] = useState<PickedImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const change = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }));

  const open = (id: string, next: Draft) => {
    setConfirming(null);
    setEditing(id);
    setDraft(next);
    setImage(null);
    setError(null);
  };

  const save = async (id: string | null) => {
    const price = parseAmount(draft.price);
    if (price == null) {
      setError('Fiyat sayı olmalı.');
      return;
    }
    if (!id && !image) {
      setError('Yeni ürün için fotoğraf seç.');
      return;
    }
    setBusy(true);
    const message = await saveWithImage(image, (imagePath) =>
      saveProduct(id, { ...draft, price, minQty: draft.minQty.trim(), stock: draft.stock.trim(), imagePath }),
    );
    setBusy(false);
    setError(message);
    if (!message) {
      setEditing(null);
    }
  };

  const setActive = async (id: string, active: boolean) => {
    setBusy(true);
    const message = await setProductActive(id, active);
    setBusy(false);
    setError(message);
    if (!message) {
      setConfirming(null);
    }
  };

  const form = (current: Product | null) => (
    <View>
      <ImageField current={current?.image ?? null} picked={image} onPick={setImage} />
      <ManageField label="Ad" value={draft.name} onChange={(name) => change({ name })} />
      <ManageField label="Kısa açıklama" value={draft.subtitle} onChange={(subtitle) => change({ subtitle })} />
      <ManageField
        label="Açıklama"
        value={draft.description}
        onChange={(description) => change({ description })}
        multiline
      />
      <ManageField label="Fiyat" value={draft.price} onChange={(price) => change({ price })} keyboard="decimal-pad" />
      <ChoiceField
        label="Bölüm"
        choices={[
          { id: 'tasarim', label: 'Özel tasarım' },
          { id: 'tas', label: 'Doğal taş' },
        ]}
        value={draft.collection}
        onChange={(collection) =>
          change({
            collection,
            category: '',
            unit: collection === 'tas' ? 'kg' : 'adet',
            minQty: collection === 'tas' ? '10' : '1',
          })
        }
      />
      <ChoiceField
        label="Kategori"
        choices={(draft.collection === 'tas' ? stones : designs).map((item) => ({ id: item.id, label: item.name }))}
        value={draft.category}
        onChange={(category) => change({ category })}
      />
      <ChoiceField
        label="Satış birimi"
        choices={[
          { id: 'adet', label: 'Adet' },
          { id: 'kg', label: 'Kilogram' },
        ]}
        value={draft.unit}
        onChange={(unit) => change({ unit })}
      />
      <ManageField
        label="En az sipariş"
        value={draft.minQty}
        onChange={(minQty) => change({ minQty })}
        keyboard="number-pad"
      />
      <ManageField
        label="Stok (boşsa sınırsız)"
        value={draft.stock}
        onChange={(stock) => change({ stock })}
        keyboard="number-pad"
      />
    </View>
  );

  return (
    <>
      {editing === 'yeni' ? (
        <RecordCard
          title="Yeni ürün"
          editing
          confirming={false}
          error={error}
          busy={busy}
          onEdit={() => undefined}
          onClose={() => setEditing(null)}
          onSave={() => void save(null)}>
          {form(null)}
        </RecordCard>
      ) : (
        <View style={manageStyles.bar}>
          <ActionButton label="Yeni ürün ekle" strong onPress={() => open('yeni', blank)} />
        </View>
      )}
      {products.map((product) => (
        <RecordCard
          key={product.id}
          title={product.name}
          meta={[
            product.subtitle,
            formatPrice(product.price),
            product.stock == null ? 'stok sınırsız' : `stok ${product.stock}`,
          ].join(' · ')}
          editing={editing === product.id}
          confirming={confirming === product.id}
          error={editing === product.id || confirming === product.id ? error : null}
          busy={busy && (editing === product.id || confirming === product.id)}
          onEdit={() => open(product.id, draftOf(product))}
          onClose={() => setEditing(null)}
          onSave={() => void save(product.id)}
          onAsk={() => {
            setEditing(null);
            setError(null);
            setConfirming(product.id);
          }}
          onConfirm={() => void setActive(product.id, false)}
          onCancelAsk={() => setConfirming(null)}>
          {form(product)}
        </RecordCard>
      ))}
      {error && !editing && !confirming ? <Text style={manageStyles.error}>{error}</Text> : null}
      {removed.length > 0 ? <Text style={manageStyles.group}>Silinen ürünler</Text> : null}
      {removed.map((item) => (
        <RemovedRow key={item.id} name={item.name} onRestore={() => void setActive(item.id, true)} />
      ))}
    </>
  );
}
