import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ManageField, RecordCard, manageStyles } from '@/components/admin/bits';
import { chipIcons, ionIcons, type ChipIcon, type IonIcon } from '@/data/sections';
import { useSectionsStore, type SectionGroup } from '@/store/sections';
import { colors, fonts } from '@/theme/tokens';

type Draft = {
  title: string;
  subtitle: string;
  icon: string;
  chip: string;
};

export function SectionsPanel() {
  const banners = useSectionsStore((state) => state.banners);
  const shop = useSectionsStore((state) => state.shop);
  const auction = useSectionsStore((state) => state.auction);
  const stones = useSectionsStore((state) => state.stones);
  const designs = useSectionsStore((state) => state.designs);
  const saveBanner = useSectionsStore((state) => state.saveBanner);
  const saveCard = useSectionsStore((state) => state.saveCard);
  const saveStone = useSectionsStore((state) => state.saveStone);
  const saveDesign = useSectionsStore((state) => state.saveDesign);
  const move = useSectionsStore((state) => state.move);

  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({ title: '', subtitle: '', icon: '', chip: '' });
  const [error, setError] = useState<string | null>(null);

  const open = (key: string, next: Draft) => {
    setEditing(key);
    setDraft(next);
    setError(null);
  };

  const finish = async (saving: Promise<string | null>) => {
    const message = await saving;
    setError(message);
    if (!message) {
      setEditing(null);
    }
  };

  const moveItem = (group: SectionGroup, id: string, direction: -1 | 1) => {
    void move(group, id, direction).then((message) => {
      if (message) {
        setEditing(null);
        setError(message);
      }
    });
  };

  return (
    <>
      <Text style={manageStyles.empty}>
        Vitrin, kart ve kategori yazıları ile simgeleri buradan değişir. Yukarı ve aşağı sırayı değiştirir.
        Değişiklik bütün üyelerin ekranına yansır.
      </Text>
      {error && !editing ? <Text style={manageStyles.error}>{error}</Text> : null}

      <Text style={manageStyles.group}>Vitrin</Text>
      {banners.map((item, index) => {
        const key = `banners:${item.id}`;
        return (
          <RecordCard
            key={key}
            title={item.title.replace(/\n/g, ' ')}
            meta={item.subtitle}
            editing={editing === key}
            confirming={false}
            error={editing === key ? error : null}
            onEdit={() => open(key, { title: item.title, subtitle: item.subtitle, icon: '', chip: '' })}
            onClose={() => setEditing(null)}
            onSave={() => void finish(saveBanner(item.id, { title: draft.title, subtitle: draft.subtitle }))}
            extra={
              <OrderButtons
                group="banners"
                id={item.id}
                index={index}
                total={banners.length}
                onMove={moveItem}
              />
            }>
            <ManageField label="Başlık" value={draft.title} onChange={(title) => setDraft({ ...draft, title })} multiline />
            <ManageField
              label="Alt yazı"
              value={draft.subtitle}
              onChange={(subtitle) => setDraft({ ...draft, subtitle })}
              multiline
            />
          </RecordCard>
        );
      })}

      <Text style={manageStyles.group}>Mağaza kartları</Text>
      {shop.map((item, index) => (
        <CardEditor
          key={item.id}
          group="shop"
          id={item.id}
          title={item.title}
          subtitle={item.subtitle}
          icon={item.icon}
          index={index}
          total={shop.length}
          editing={editing}
          draft={draft}
          error={error}
          onOpen={open}
          onClose={() => setEditing(null)}
          onDraft={setDraft}
          onSave={() => void finish(saveCard('shop', item.id, draft))}
          onMove={moveItem}
        />
      ))}

      <Text style={manageStyles.group}>Mezat kartları</Text>
      {auction.map((item, index) => (
        <CardEditor
          key={item.id}
          group="auction"
          id={item.id}
          title={item.title}
          subtitle={item.subtitle}
          icon={item.icon}
          index={index}
          total={auction.length}
          editing={editing}
          draft={draft}
          error={error}
          onOpen={open}
          onClose={() => setEditing(null)}
          onDraft={setDraft}
          onSave={() => void finish(saveCard('auction', item.id, draft))}
          onMove={moveItem}
        />
      ))}

      <Text style={manageStyles.group}>Doğal taşlar</Text>
      {stones.map((item, index) => {
        const key = `stones:${item.id}`;
        return (
          <RecordCard
            key={key}
            title={item.name}
            editing={editing === key}
            confirming={false}
            error={editing === key ? error : null}
            onEdit={() => open(key, { title: item.name, subtitle: '', icon: item.icon, chip: '' })}
            onClose={() => setEditing(null)}
            onSave={() => void finish(saveStone(item.id, { name: draft.title, icon: draft.icon }))}
            extra={
              <>
                <Preview>
                  <MaterialCommunityIcons name={item.icon} size={18} color={colors.primary} />
                </Preview>
                <OrderButtons group="stones" id={item.id} index={index} total={stones.length} onMove={moveItem} />
              </>
            }>
            <ManageField label="Ad" value={draft.title} onChange={(title) => setDraft({ ...draft, title })} />
            <IconPicker
              label="Simge"
              choices={chipIcons}
              value={draft.icon}
              set="mci"
              onChange={(icon) => setDraft({ ...draft, icon })}
            />
          </RecordCard>
        );
      })}

      <Text style={manageStyles.group}>Özel tasarımlar</Text>
      {designs.map((item, index) => {
        const key = `designs:${item.id}`;
        return (
          <RecordCard
            key={key}
            title={item.name}
            editing={editing === key}
            confirming={false}
            error={editing === key ? error : null}
            onEdit={() => open(key, { title: item.name, subtitle: '', icon: item.icon, chip: item.chip })}
            onClose={() => setEditing(null)}
            onSave={() => void finish(saveDesign(item.id, { name: draft.title, icon: draft.icon, chip: draft.chip }))}
            extra={
              <>
                <Preview>
                  <Ionicons name={item.icon} size={18} color={colors.primary} />
                  <MaterialCommunityIcons name={item.chip} size={18} color={colors.primary} />
                </Preview>
                <OrderButtons group="designs" id={item.id} index={index} total={designs.length} onMove={moveItem} />
              </>
            }>
            <ManageField label="Ad" value={draft.title} onChange={(title) => setDraft({ ...draft, title })} />
            <IconPicker
              label="Liste simgesi"
              choices={ionIcons}
              value={draft.icon}
              set="ion"
              onChange={(icon) => setDraft({ ...draft, icon })}
            />
            <IconPicker
              label="Mağaza simgesi"
              choices={chipIcons}
              value={draft.chip}
              set="mci"
              onChange={(chip) => setDraft({ ...draft, chip })}
            />
          </RecordCard>
        );
      })}
    </>
  );
}

function CardEditor({
  group,
  id,
  title,
  subtitle,
  icon,
  index,
  total,
  editing,
  draft,
  error,
  onOpen,
  onClose,
  onDraft,
  onSave,
  onMove,
}: {
  group: 'shop' | 'auction';
  id: string;
  title: string;
  subtitle: string;
  icon: IonIcon | HomeIcon;
  index: number;
  total: number;
  editing: string | null;
  draft: Draft;
  error: string | null;
  onOpen: (key: string, next: Draft) => void;
  onClose: () => void;
  onDraft: (next: Draft) => void;
  onSave: () => void;
  onMove: (group: SectionGroup, id: string, direction: -1 | 1) => void;
}) {
  const key = `${group}:${id}`;
  const ion = (ionIcons as readonly string[]).includes(icon) ? (icon as IonIcon) : 'diamond-outline';
  return (
    <RecordCard
      title={title}
      meta={subtitle}
      editing={editing === key}
      confirming={false}
      error={editing === key ? error : null}
      onEdit={() => onOpen(key, { title, subtitle, icon: ion, chip: '' })}
      onClose={onClose}
      onSave={onSave}
      extra={
        <>
          <Preview>
            <Ionicons name={ion} size={18} color={colors.primary} />
          </Preview>
          <OrderButtons group={group} id={id} index={index} total={total} onMove={onMove} />
        </>
      }>
      <ManageField label="Başlık" value={draft.title} onChange={(value) => onDraft({ ...draft, title: value })} />
      <ManageField
        label="Açıklama"
        value={draft.subtitle}
        onChange={(value) => onDraft({ ...draft, subtitle: value })}
        multiline
      />
      <IconPicker
        label="Simge"
        choices={ionIcons}
        value={draft.icon}
        set="ion"
        onChange={(next) => onDraft({ ...draft, icon: next })}
      />
    </RecordCard>
  );
}

type HomeIcon = string;

function OrderButtons({
  group,
  id,
  index,
  total,
  onMove,
}: {
  group: SectionGroup;
  id: string;
  index: number;
  total: number;
  onMove: (group: SectionGroup, id: string, direction: -1 | 1) => void;
}) {
  return (
    <View style={styles.order}>
      <Pressable
        style={[styles.step, index === 0 && styles.stepOff]}
        disabled={index === 0}
        onPress={() => onMove(group, id, -1)}
        accessibilityRole="button"
        accessibilityLabel="Yukarı">
        <Text style={[styles.stepText, index === 0 && styles.stepTextOff]}>Yukarı</Text>
      </Pressable>
      <Pressable
        style={[styles.step, index === total - 1 && styles.stepOff]}
        disabled={index === total - 1}
        onPress={() => onMove(group, id, 1)}
        accessibilityRole="button"
        accessibilityLabel="Aşağı">
        <Text style={[styles.stepText, index === total - 1 && styles.stepTextOff]}>Aşağı</Text>
      </Pressable>
    </View>
  );
}

function Preview({ children }: { children: ReactNode }) {
  return <View style={styles.preview}>{children}</View>;
}

function IconPicker<T extends IonIcon | ChipIcon>({
  label,
  choices,
  value,
  set,
  onChange,
}: {
  label: string;
  choices: readonly T[];
  value: string;
  set: 'ion' | 'mci';
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.picker}>
      <Text style={styles.pickerLabel}>{label}</Text>
      <View style={styles.icons}>
        {choices.map((name) => {
          const selected = name === value;
          return (
            <Pressable
              key={name}
              style={[styles.iconButton, selected && styles.iconButtonOn]}
              onPress={() => onChange(name)}
              accessibilityRole="button"
              accessibilityLabel={name}
              accessibilityState={{ selected }}>
              {set === 'ion' ? (
                <Ionicons name={name as IonIcon} size={18} color={selected ? colors.primary : colors.text} />
              ) : (
                <MaterialCommunityIcons name={name as ChipIcon} size={18} color={selected ? colors.primary : colors.text} />
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  order: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 8,
  },
  step: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  stepOff: {
    opacity: 0.35,
  },
  stepText: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.text,
  },
  stepTextOff: {
    color: colors.muted,
  },
  preview: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  picker: {
    marginTop: 10,
  },
  pickerLabel: {
    marginBottom: 6,
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.muted,
  },
  icons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  iconButtonOn: {
    borderColor: colors.primary,
    backgroundColor: '#FDE8EC',
  },
});
