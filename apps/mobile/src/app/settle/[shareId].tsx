import { CheckCircleIcon } from '@solar-icons/react-native/bold/check-circle';
import { ClockCircleIcon } from '@solar-icons/react-native/linear/clock-circle';
import { CopyIcon } from '@solar-icons/react-native/linear/copy';
import { QrCodeIcon } from '@solar-icons/react-native/linear/qr-code';
import { useMutation, useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { randomUUID } from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';
import { PressTarget, stateIn, useMotionPreference } from '@/components/motion';
import { AppText, Badge, Button, Caption, Card, ErrorText, Field, Loading, Money, Page, SectionTitle, Title, TopBar } from '@/components/ui';
import { getQrUrl, reportPayment, resolvePayment } from '@/features/trips/api';
import { useRefreshTrips, useTrip } from '@/features/trips/queries';
import { saveQrToPhotos } from '@/features/trips/qr';
import { ProgressMeter } from '@/features/trips/TripViews';
import { methodLabels, type Method } from '@/features/trips/types';
import { formatMoney, toCentavos } from '@/lib/money';
import { demoMode } from '@/lib/supabase';
import { blocks, colors, fonts } from '@/theme';

const receiptStampIn = ZoomIn.springify().damping(19).stiffness(205).mass(0.8).reduceMotion(ReduceMotion.System);

export default function SettleShare() {
  const { shareId, tripId } = useLocalSearchParams<{ shareId: string; tripId: string }>();
  const router = useRouter();
  const reduced = useMotionPreference();
  const tripQuery = useTrip(tripId);
  const refresh = useRefreshTrips();
  const trip = tripQuery.data;
  const share = trip?.shares.find(item => item.id === shareId);
  const organizer = trip?.viewer_role === 'organizer';
  const [selected, setSelected] = useState<Method>();
  const [amount, setAmount] = useState<string | null>(null);
  const [another, setAnother] = useState(false);
  const [note, setNote] = useState('');
  const [validation, setValidation] = useState('');
  const request = useRef<{ params: string; id: string }>(undefined);
  const fundingBeforeConfirm = useRef<number>(undefined);
  const available = Math.max(0, (share?.remaining_centavos ?? 0) - (share?.reported_centavos ?? 0));
  const method = selected ?? (organizer ? 'cash' : trip?.wallets[0]?.provider ?? 'cash');
  const wallet = trip?.wallets.find(item => item.provider === method);
  const qr = useQuery({
    queryKey: ['qr', tripId, wallet?.qr_path],
    queryFn: () => getQrUrl(wallet!.qr_path!),
    enabled: !demoMode && !organizer && Boolean(wallet?.qr_path),
    staleTime: 60_000,
  });
  const report = useMutation({
    mutationFn: (value: number) => {
      const params = `${tripId}/${shareId}/${method}/${value}`;
      if (request.current?.params !== params) request.current = { params, id: randomUUID() };
      return reportPayment(tripId, shareId, value, method, request.current.id);
    },
    onSuccess: async () => { await refresh(); request.current = undefined; setAmount(null); setAnother(false); },
  });
  const simulate = useMutation({
    mutationFn: (id: string) => resolvePayment(tripId, id, 'confirmed'),
    onSuccess: async () => {
      await refresh();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    },
  });
  const saveQr = useMutation({
    mutationFn: saveQrToPhotos,
    onSuccess: () => setNote('QR saved. Open your wallet and select the image.'),
  });
  const goTrip = () => router.dismissTo({ pathname: '/trip/[tripId]', params: { tripId } });

  if (tripQuery.isPending && tripId) return <Page><TopBar label="Settle up" /><Loading /></Page>;
  if (!trip || !share) return <Page><TopBar label="Settle up" /><ErrorText>{tripQuery.error?.message ?? 'This share is unavailable.'}</ErrorText></Page>;

  const pending = trip.payments.filter(item => item.share_id === share.id && item.status === 'reported');
  const funded = trip.status !== 'collecting';
  if (share.remaining_centavos === 0) {
    return (
      <Page footer={<Button label="View trip fund" onPress={goTrip} />}>
        <TopBar label="Trip fund" back={goTrip} />
        <View style={styles.success}>
          <Animated.View entering={reduced ? undefined : receiptStampIn} style={styles.stampWrap}>
            <View style={styles.stamp}><CheckCircleIcon size={49} color={colors.ink} /></View>
          </Animated.View>
          <Title>{funded ? 'Ready to book.' : 'Share confirmed.'}</Title>
          <Caption>{funded ? 'The booking target is fully funded.' : 'The organizer confirmed your payment.'}</Caption>
        </View>
        <Card><AppText style={styles.bold}>Confirmed for {share.display_name}</AppText><Money>{formatMoney(share.confirmed_centavos)}</Money></Card>
        <Card style={styles.funded}><AppText style={styles.bold}>{formatMoney(trip.confirmed_centavos)} received</AppText>
          <ProgressMeter from={fundingBeforeConfirm.current} value={Math.floor(trip.confirmed_centavos / trip.target_centavos * 100)} /></Card>
      </Page>
    );
  }
  if (pending.length && !another && !organizer) {
    return (
      <Page footer={<Button label="View trip fund" secondary onPress={goTrip} />}>
        <TopBar label="Settle up" back={goTrip} />
        <Title>Payment sent.</Title><Caption>{trip.name} · {trip.booking_name}</Caption>
        <Money>{formatMoney(share.reported_centavos)}</Money>
        <Animated.View entering={reduced ? undefined : stateIn}>
          <Card style={styles.pending}><ClockCircleIcon size={31} color={colors.ink} /><SectionTitle>Awaiting confirmation</SectionTitle>
            <Caption>The organizer will confirm after checking their wallet. Reported payments don’t count toward funding yet.</Caption></Card>
        </Animated.View>
        {available > 0 ? <Button label="Report another payment" secondary onPress={() => setAnother(true)} /> : null}
        {demoMode ? <Card><Badge label="Demo organizer" /><Caption>Try what happens when Ana confirms the payment.</Caption>
          <Button label="Confirm demo receipt" busy={simulate.isPending} onPress={() => {
            fundingBeforeConfirm.current = Math.floor(trip.confirmed_centavos / trip.target_centavos * 100);
            simulate.mutate(pending[0].id);
          }} /></Card> : null}
        {simulate.error ? <ErrorText>{simulate.error.message}</ErrorText> : null}
      </Page>
    );
  }

  const methods: Method[] = organizer ? ['cash', 'gcash', 'maya', 'bank', 'other'] : [...trip.wallets.map(item => item.provider), 'cash', 'bank'];
  const shownValue = amount ?? (available / 100).toFixed(2);
  function submit() {
    setValidation('');
    const value = toCentavos(shownValue);
    if (value === null || value > available) {
      setValidation(`Enter an amount up to ${formatMoney(available)}.`);
      return;
    }
    report.mutate(value);
  }

  return (
    <Page footer={<Button label={organizer ? 'Confirm amount received' : 'I sent it'} busy={report.isPending} disabled={!available} onPress={submit} />}>
      <TopBar label="Settle up" />
      <Title>{organizer ? 'Record receipt.' : 'Pay your share.'}</Title>
      <Caption>{trip.name} · {organizer ? share.display_name : trip.booking_name}</Caption>
      <Money>{formatMoney(available)}</Money>
      <Field label={organizer ? 'Amount received (₱)' : 'Amount to send (₱)'} keyboardType="decimal-pad"
        value={shownValue} onChangeText={setAmount} error={validation || undefined} />
      <View style={styles.methods} accessibilityLabel="Payment method">
        {methods.map(item => <PressTarget key={item} accessibilityRole="button" accessibilityState={{ selected: method === item }} onPress={() => { setSelected(item); setNote(''); }}
          style={[styles.method, method === item && styles.active]}>
          <AppText style={[styles.methodText, method === item && { color: colors.surface }]}>{methodLabels[item]}</AppText>
        </PressTarget>)}
      </View>
      {!organizer && wallet ? (
        <Card style={styles.qr}>
          {qr.data ? <Image source={{ uri: qr.data }} accessibilityLabel={`${methodLabels[method]} payment QR`} style={styles.image} resizeMode="contain" />
            : qr.isFetching ? <Loading /> : <QrCodeIcon size={85} color={colors.ink} />}
          <Caption>{demoMode ? 'Sample QR · demo only' : qr.error ? qr.error.message : !wallet.qr_path ? 'QR unavailable. Ask the organizer for their payment details.' : 'Personal wallet QR'}</Caption>
          <AppText style={styles.bold}>{wallet.recipient_name} · {methodLabels[method]}</AppText>
          {wallet.account_hint ? <Caption>{wallet.account_hint}</Caption> : null}
          {qr.data ? <Button label="Save QR" secondary busy={saveQr.isPending} onPress={() => saveQr.mutate(qr.data)} /> : null}
        </Card>
      ) : <Caption>{organizer ? 'Confirm only after you receive the money.' : 'Agree on the payment details with your organizer before sending.'}</Caption>}
      {!organizer ? <Button label="Copy amount" secondary glyph={<CopyIcon size={17} color={colors.ink} />}
        onPress={() => void Clipboard.setStringAsync(shownValue).then(() => setNote('Amount copied.'), () => setNote('Could not copy this amount.'))} /> : null}
      {note ? <Caption accessibilityLiveRegion="polite">{note}</Caption> : null}
      {report.error || saveQr.error ? <ErrorText>{(report.error ?? saveQr.error)?.message}</ErrorText> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  qr: { alignItems: 'center', minHeight: 150, justifyContent: 'center' },
  image: { width: 172, height: 172, backgroundColor: '#FFF' },
  methods: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  method: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13, borderWidth: 1.2, borderColor: colors.ink, borderRadius: blocks.radius, backgroundColor: colors.surface },
  methodText: { fontSize: 13, fontFamily: fonts.bold },
  active: { backgroundColor: colors.ink },
  pending: { backgroundColor: colors.violetSoft },
  success: { marginTop: 38, gap: 14 },
  stampWrap: { alignSelf: 'flex-start', marginLeft: 5 },
  stamp: { ...blocks.outline, width: 84, height: 84, backgroundColor: colors.lime, boxShadow: blocks.shadow, borderRadius: blocks.radius, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-5deg' }] },
  bold: { fontFamily: fonts.bold },
  funded: { backgroundColor: colors.limeSoft },
});
