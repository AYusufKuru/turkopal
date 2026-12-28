import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ManageField, RecordCard, manageStyles } from '@/components/admin/bits';
import { clearMemberList, deleteMember, setMemberBlocked, updateMember, type ManagedMember } from '@/lib/manage';
import { colors, fonts } from '@/theme/tokens';

export function MembersPanel({
  members,
  onReload,
}: {
  members: ManagedMember[];
  onReload: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorFor, setErrorFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const open = (member: ManagedMember) => {
    setConfirming(null);
    setEditing(member.id);
    setName(member.name);
    setEmail(member.email ?? '');
    setPassword('');
    setError(null);
    setErrorFor(null);
  };

  const save = async (member: ManagedMember) => {
    if (busy) {
      return;
    }
    setBusy(true);
    const message = await updateMember(member, { name, email, password });
    setBusy(false);
    if (message) {
      setError(message);
      setErrorFor(member.id);
      return;
    }
    setEditing(null);
    await onReload();
  };

  const remove = async (member: ManagedMember) => {
    if (busy) {
      return;
    }
    setBusy(true);
    const message = await deleteMember(member);
    setBusy(false);
    if (message) {
      setError(message);
      setErrorFor(member.id);
      setConfirming(null);
      return;
    }
    setConfirming(null);
    await onReload();
  };

  const clear = async (member: ManagedMember, list: 'cart' | 'favorites') => {
    if (busy) {
      return;
    }
    setBusy(true);
    const message = await clearMemberList(member.owner, list);
    setBusy(false);
    if (message) {
      setError(message);
      setErrorFor(member.id);
      return;
    }
    await onReload();
  };

  const block = async (member: ManagedMember) => {
    if (busy) {
      return;
    }
    setBusy(true);
    const message = await setMemberBlocked(member, !member.isBlocked);
    setBusy(false);
    setConfirming(null);
    setError(message);
    setErrorFor(message ? member.id : null);
    if (!message) {
      await onReload();
    }
  };

  if (members.length === 0) {
    return <Text style={manageStyles.empty}>Kayıtlı üye yok.</Text>;
  }

  return (
    <>
      {members.map((member) => {
        const meta = [
          member.email ?? 'Hesap yok',
          member.isAdmin ? 'Yönetici' : member.isBlocked ? 'Engelli üye' : 'Üye',
          `${member.orders} sipariş`,
          `${member.packages} paket`,
          `${member.cart} sepet`,
          `${member.favorites} favori`,
        ].join(' · ');
        return (
          <RecordCard
            key={member.id}
            title={member.name}
            meta={meta}
            canEdit={member.source !== 'guest'}
            editing={editing === member.id && member.source !== 'guest'}
            confirming={confirming === member.id}
            error={errorFor === member.id ? error : null}
            onEdit={() => open(member)}
            onClose={() => setEditing(null)}
            onSave={() => void save(member)}
            onAsk={() => {
              setEditing(null);
              setError(null);
              setErrorFor(null);
              setConfirming(member.id);
            }}
            onConfirm={() => void remove(member)}
            onCancelAsk={() => setConfirming(null)}
            extra={
              member.cart > 0 || member.favorites > 0 || (member.source === 'remote' && !member.isAdmin) ? (
                <View style={extraStyle}>
                  {member.source === 'remote' && !member.isAdmin ? (
                    <Pressable
                      onPress={() =>
                        confirming === `${member.id}:block` ? void block(member) : setConfirming(`${member.id}:block`)
                      }
                      accessibilityRole="button">
                      <Text style={linkStyle}>
                        {confirming === `${member.id}:block`
                          ? member.isBlocked
                            ? 'Engel kalksın'
                            : 'Üye engellensin'
                          : member.isBlocked
                            ? 'Engeli kaldır'
                            : 'Teklif ve sohbeti engelle'}
                      </Text>
                    </Pressable>
                  ) : null}
                  {member.cart > 0 ? (
                    <Pressable
                      onPress={() =>
                        confirming === `${member.id}:cart` ? void clear(member, 'cart') : setConfirming(`${member.id}:cart`)
                      }
                      accessibilityRole="button">
                      <Text style={linkStyle}>{confirming === `${member.id}:cart` ? 'Sepet silinsin' : 'Sepeti sil'}</Text>
                    </Pressable>
                  ) : null}
                  {member.favorites > 0 ? (
                    <Pressable
                      onPress={() =>
                        confirming === `${member.id}:favorites`
                          ? void clear(member, 'favorites')
                          : setConfirming(`${member.id}:favorites`)
                      }
                      accessibilityRole="button">
                      <Text style={linkStyle}>
                        {confirming === `${member.id}:favorites` ? 'Favoriler silinsin' : 'Favorileri sil'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null
            }>
            <ManageField label="Ad soyad" value={name} onChange={setName} />
            <ManageField label="E-posta" value={email} onChange={setEmail} />
            <ManageField
              label="Yeni şifre"
              value={password}
              onChange={setPassword}
              secure
              placeholder="Boş bırakırsan aynı kalır"
            />
          </RecordCard>
        );
      })}
    </>
  );
}

const extraStyle = { marginTop: 10, flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 14 };
const linkStyle = { fontFamily: fonts.semibold, fontSize: 13, color: colors.primary };
