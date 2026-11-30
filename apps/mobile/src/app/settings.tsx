import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';
import { AppText, Badge, Button, Caption, Card, ErrorText, Field, Page, SectionTitle, Title, TopBar } from '@/components/ui';
import { deleteWallet, demoReset, listWallets } from '@/features/trips/api';
import { useRefreshTrips } from '@/features/trips/queries';
import { saveWalletPhoto } from '@/features/trips/qr';
import { methodLabels, type Wallet, type WalletProvider } from '@/features/trips/types';
import { RequireSession, useAuth } from '@/lib/auth';
import { demoMode, supabase } from '@/lib/supabase';
import { fonts } from '@/theme';

export default function Settings() {
  return <RequireSession><SettingsBody /></RequireSession>;
}

function SettingsBody() {
  const router = useRouter();
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const refresh = useRefreshTrips();
  const [editing, setEditing] = useState<WalletProvider>();
  const [notice, setNotice] = useState('');
  const wallets = useQuery({
    queryKey: ['wallets', session?.user.id], queryFn: listWallets, enabled: !demoMode && Boolean(session),
  });
  const reset = useMutation({ mutationFn: demoReset, onSuccess: async () => { await refresh(); setNotice('Sample trip reset.'); } });
  const signOut = useMutation({
    mutationFn: async () => { const result = await supabase?.auth.signOut(); if (result?.error) throw result.error; },
    onSuccess: () => { queryClient.clear(); },
  });

  async function onWalletChanged() {
    await Promise.all([queryClient.invalidateQueries({ queryKey: ['wallets'] }), refresh()]);
    setEditing(undefined);
  }

  return (
    <Page>
      <TopBar label="Settings" />
      <Title>Your settings.</Title>
      {demoMode ? <>
        <Card><Badge label="Demo" /><Caption>You’re using sample trip data. Connect Supabase to sign in and use real invites or wallet QRs.</Caption>
          <Button label="Reset sample trip" secondary busy={reset.isPending} onPress={() => reset.mutate()} />
          <Button label="Preview welcome and sign-in" secondary onPress={() => router.push('/welcome')} /></Card>
        {reset.error ? <ErrorText>{reset.error.message}</ErrorText> : null}
      </> : <>
        <Caption>{session?.user.email}</Caption>
        <SectionTitle>Wallet QRs</SectionTitle>
        <Caption>Add your personal QR from GCash or Maya. It appears on your trip’s settlement screen for eligible members.</Caption>
        {wallets.error ? <ErrorText>{wallets.error.message}</ErrorText> : null}
        {(['gcash', 'maya'] as const).map(provider => {
          const existing = wallets.data?.find(wallet => wallet.provider === provider);
          return editing === provider && session
            ? <WalletForm key={provider} userId={session.user.id} provider={provider} existing={existing}
                after={onWalletChanged} onCancel={() => setEditing(undefined)} />
            : <Card key={provider}><AppText style={styles.bold}>{methodLabels[provider]}</AppText>
              <Caption>{existing ? existing.recipient_name : 'A personal QR can be added here.'}</Caption>
              <Button label={existing ? `Edit ${methodLabels[provider]}` : `Add ${methodLabels[provider]}`}
                secondary onPress={() => setEditing(provider)} /></Card>;
        })}
        <Button label="Sign out" secondary busy={signOut.isPending} onPress={() => signOut.mutate()} />
        {signOut.error ? <ErrorText>{signOut.error.message}</ErrorText> : null}
      </>}
      {notice ? <Caption accessibilityLiveRegion="polite">{notice}</Caption> : null}
      <View style={styles.credit}>
        <Caption accessibilityRole="link" onPress={() => void Linking.openURL('https://icon-sets.iconify.design/solar/')}>
          Solar icons by 480 Design · CC BY 4.0
        </Caption>
      </View>
    </Page>
  );
}

function WalletForm({ userId, provider, existing, after, onCancel }: {
  userId: string; provider: WalletProvider; existing?: Wallet; after: () => Promise<void>; onCancel: () => void;
}) {
  const [name, setName] = useState(existing?.recipient_name ?? '');
  const [hint, setHint] = useState(existing?.account_hint ?? '');
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(false);
  const save = useMutation({
    mutationFn: () => saveWalletPhoto({ userId, provider, name: name.trim(), hint: hint.trim(), uri, existing: existing?.qr_path ?? null }),
    onSuccess: after,
  });
  const remove = useMutation({
    mutationFn: async () => {
      await deleteWallet(provider);
      if (existing?.qr_path) await supabase?.storage.from('wallet-qrs').remove([existing.qr_path]);
    },
    onSuccess: after,
  });
  const busy = save.isPending || remove.isPending;
  async function pick() {
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (!result.canceled) setUri(result.assets[0].uri);
    } catch {
      setError('Could not open the photo picker. Try again.');
    }
  }
  return (
    <Card>
      <SectionTitle>{methodLabels[provider]}</SectionTitle>
      <Field label="Recipient name" value={name} onChangeText={setName} maxLength={80} />
      <Field label="Account hint (optional)" placeholder="e.g. Ends in 1234" value={hint} onChangeText={setHint} maxLength={80} />
      {uri ? <Image source={{ uri }} style={styles.preview} accessibilityLabel="Selected QR" resizeMode="contain" /> : null}
      <Button label={uri || existing?.qr_path ? 'Change QR image' : 'Choose QR image'} secondary disabled={busy} onPress={() => void pick()} />
      {error || save.error || remove.error ? <ErrorText>{error || (save.error ?? remove.error)?.message}</ErrorText> : null}
      <Button label="Save wallet" disabled={name.trim().length < 2 || busy || !uri && !existing?.qr_path}
        busy={save.isPending} onPress={() => save.mutate()} />
      {existing ? <Button label={removing ? 'Confirm QR removal' : 'Remove wallet'} secondary disabled={busy} busy={remove.isPending}
        onPress={() => removing ? remove.mutate() : setRemoving(true)} /> : null}
      <Button label="Cancel" secondary onPress={onCancel} disabled={busy} />
    </Card>
  );
}

const styles = StyleSheet.create({
  bold: { fontFamily: fonts.bold },
  preview: { width: 144, height: 144, alignSelf: 'center' },
  credit: { marginTop: 14, marginBottom: 8 },
});
