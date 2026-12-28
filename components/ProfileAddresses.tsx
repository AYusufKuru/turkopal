import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { ownerOf } from '@/lib/account';
import {
  addContact,
  deleteContact,
  pullContacts,
  readContacts,
  updateContact,
  type DeliveryContact,
} from '@/lib/contacts';
import { useAuthStore } from '@/store/auth';
import { colors, fonts } from '@/theme/tokens';

export function ProfileAddresses() {
  const session = useAuthStore((state) => state.session);
  const owner = session ? ownerOf(session) : '';
  const [contacts, setContacts] = useState<DeliveryContact[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorFor, setErrorFor] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (!owner) {
      setContacts([]);
      return;
    }
    setContacts(readContacts(owner));
    void pullContacts(owner).then((rows) => {
      setContacts(rows);
    });
  }, [owner]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const openNew = () => {
    setConfirming(null);
    setEditing('new');
    setName(session && !session.isGuest ? session.name : '');
    setPhone('');
    setAddress('');
    setError(null);
    setErrorFor(null);
  };

  const openEdit = (item: DeliveryContact) => {
    setConfirming(null);
    setEditing(item.id);
    setName(item.name);
    setPhone(item.phone);
    setAddress(item.address);
    setError(null);
    setErrorFor(null);
  };

  const save = () => {
    if (!owner || !editing) {
      return;
    }
    const message =
      editing === 'new'
        ? addContact(owner, { name, phone, address })
        : updateContact(owner, editing, { name, phone, address });
    if (message) {
      setError(message);
      setErrorFor(editing);
      return;
    }
    setEditing(null);
    setError(null);
    setContacts(readContacts(owner));
  };

  const remove = (id: string) => {
    if (!owner) {
      return;
    }
    const message = deleteContact(owner, id);
    if (message) {
      setError(message);
      setErrorFor(id);
      setConfirming(null);
      return;
    }
    setConfirming(null);
    setContacts(readContacts(owner));
  };

  return (
    <View style={block}>
      <View style={head}>
        <Text style={heading}>Adreslerim</Text>
        {editing === 'new' ? null : (
          <Pressable onPress={openNew} accessibilityRole="button">
            <Text style={addText}>Adres ekle</Text>
          </Pressable>
        )}
      </View>
      {contacts.length === 0 && editing !== 'new' ? (
        <Text style={hint}>Telefon ve adresini ekle. Siparişte buradan seçilir.</Text>
      ) : null}
      {contacts.map((item) => {
        const open = editing === item.id;
        return (
          <View key={item.id} style={card}>
            {open ? (
              <Fields name={name} phone={phone} address={address} onName={setName} onPhone={setPhone} onAddress={setAddress} />
            ) : (
              <>
                <Text style={cardTitle}>{item.name}</Text>
                <Text style={cardMeta}>{item.phone}</Text>
                <Text style={cardMeta}>{item.address}</Text>
              </>
            )}
            {errorFor === item.id && error ? <Text style={errorText}>{error}</Text> : null}
            <View style={actions}>
              {open ? (
                <>
                  <Pressable style={[button, buttonOn]} onPress={save} accessibilityRole="button">
                    <Text style={[buttonText, buttonTextOn]}>Kaydet</Text>
                  </Pressable>
                  <Pressable style={button} onPress={() => setEditing(null)} accessibilityRole="button">
                    <Text style={buttonText}>Vazgeç</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable style={button} onPress={() => openEdit(item)} accessibilityRole="button">
                  <Text style={buttonText}>Düzenle</Text>
                </Pressable>
              )}
              {confirming === item.id ? (
                <>
                  <Pressable style={[button, buttonOn]} onPress={() => remove(item.id)} accessibilityRole="button">
                    <Text style={[buttonText, buttonTextOn]}>Silinsin</Text>
                  </Pressable>
                  <Pressable style={button} onPress={() => setConfirming(null)} accessibilityRole="button">
                    <Text style={buttonText}>Vazgeç</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable
                  style={button}
                  onPress={() => {
                    setEditing(null);
                    if (contacts.length <= 1) {
                      setError('En az bir adres kalmalı.');
                      setErrorFor(item.id);
                      return;
                    }
                    setError(null);
                    setErrorFor(null);
                    setConfirming(item.id);
                  }}
                  accessibilityRole="button">
                  <Text style={buttonText}>Sil</Text>
                </Pressable>
              )}
            </View>
          </View>
        );
      })}
      {editing === 'new' ? (
        <View style={card}>
          <Fields name={name} phone={phone} address={address} onName={setName} onPhone={setPhone} onAddress={setAddress} />
          {errorFor === 'new' && error ? <Text style={errorText}>{error}</Text> : null}
          <View style={actions}>
            <Pressable style={[button, buttonOn]} onPress={save} accessibilityRole="button">
              <Text style={[buttonText, buttonTextOn]}>Kaydet</Text>
            </Pressable>
            <Pressable style={button} onPress={() => setEditing(null)} accessibilityRole="button">
              <Text style={buttonText}>Vazgeç</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Fields({
  name,
  phone,
  address,
  onName,
  onPhone,
  onAddress,
}: {
  name: string;
  phone: string;
  address: string;
  onName: (value: string) => void;
  onPhone: (value: string) => void;
  onAddress: (value: string) => void;
}) {
  return (
    <>
      <Text style={label}>Ad soyad</Text>
      <TextInput value={name} onChangeText={onName} style={input} placeholder="Adın ve soyadın" placeholderTextColor={colors.muted}
                 accessibilityLabel="Ad soyad" />
      <Text style={label}>Telefon</Text>
      <TextInput
        value={phone}
        onChangeText={onPhone}
        style={input}
        placeholder="05xx xxx xx xx"
        placeholderTextColor={colors.muted}
        keyboardType="phone-pad"
        accessibilityLabel="Telefon"
      />
      <Text style={label}>Adres</Text>
      <TextInput
        value={address}
        onChangeText={onAddress}
        style={[input, area]}
        placeholder="Mahalle, sokak, ilçe, il"
        placeholderTextColor={colors.muted}
        multiline
        accessibilityLabel="Adres"
      />
    </>
  );
}

const block = { marginBottom: 16 };
const head = { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, marginBottom: 8 };
const heading = { fontFamily: fonts.bold, fontSize: 18, color: colors.text };
const addText = { fontFamily: fonts.semibold, fontSize: 14, color: colors.primary };
const hint = { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginBottom: 8 };
const card = {
  backgroundColor: colors.surface,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: colors.line,
  padding: 14,
  marginBottom: 8,
};
const cardTitle = { fontFamily: fonts.bold, fontSize: 15, color: colors.text };
const cardMeta = { marginTop: 2, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted };
const label = { marginTop: 8, marginBottom: 4, fontFamily: fonts.medium, fontSize: 12, color: colors.muted };
const input = {
  height: 44,
  borderRadius: 12,
  borderWidth: 1,
  borderColor: colors.line,
  backgroundColor: colors.background,
  paddingHorizontal: 12,
  fontFamily: fonts.regular,
  fontSize: 15,
  color: colors.text,
};
const area = { height: 72, paddingTop: 10, textAlignVertical: 'top' as const };
const errorText = { marginTop: 8, fontFamily: fonts.medium, fontSize: 13, color: colors.primary };
const actions = { marginTop: 12, flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 };
const button = {
  borderRadius: 999,
  borderWidth: 1,
  borderColor: colors.line,
  paddingHorizontal: 12,
  paddingVertical: 7,
  backgroundColor: colors.surface,
};
const buttonOn = { borderColor: colors.primary, backgroundColor: colors.primary };
const buttonText = { fontFamily: fonts.semibold, fontSize: 13, color: colors.text };
const buttonTextOn = { color: colors.white };
