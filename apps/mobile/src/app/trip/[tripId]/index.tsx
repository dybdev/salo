import { CaseIcon } from '@solar-icons/react-native/linear/case';
import { ShareIcon } from '@solar-icons/react-native/linear/share';
import { useMutation } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Share as ShareSheet, StyleSheet, View } from 'react-native';
import { AppText, Badge, Button, Caption, Card, ErrorText, Field, IconButton, Loading, Page, SectionTitle, Title, TopBar } from '@/components/ui';
import { createInvite, inviteUrl, markBooked, resolvePayment } from '@/features/trips/api';
import { useRefreshTrips, useTrip } from '@/features/trips/queries';
import { scheduleTripReminder } from '@/features/trips/reminders';
import { FundingCard, TripMeta } from '@/features/trips/TripViews';
import { methodLabels } from '@/features/trips/types';
import { formatMoney } from '@/lib/money';
import { demoMode } from '@/lib/supabase';
import { colors, fonts } from '@/theme';

export default function TripDetails() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const router = useRouter();
  const tripQuery = useTrip(tripId);
  const refresh = useRefreshTrips();
  const [note, setNote] = useState('');
  const [inviteMember, setInviteMember] = useState<string>();
  const [inviteEmail, setInviteEmail] = useState('');
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim());
  function prepareInvite(memberId: string) {
    setNote('');
    shareInvite.reset();
    if (demoMode) {
      setNote('Demo invites stay in Salo. Connect a backend to share a real invite.');
      return;
    }
    setInviteMember(memberId);
    setInviteEmail('');
  }
  const shareInvite = useMutation({
    mutationFn: async ({ memberId, email }: { memberId: string; email: string }) => {
      const invite = await createInvite(tripId, memberId, email);
      const link = inviteUrl(invite.token);
      if (Platform.OS === 'web') {
        await Clipboard.setStringAsync(link);
        setNote('Personal invite copied.');
      } else {
        await ShareSheet.share({ message: link });
      }
    },
    onSuccess: () => { setInviteMember(undefined); setInviteEmail(''); },
  });
  const resolve = useMutation({
    mutationFn: ({ paymentId, status }: { paymentId: string; status: 'confirmed' | 'rejected' }) => resolvePayment(tripId, paymentId, status),
    onSuccess: async (_data, { status }) => {
      await refresh();
      if (status === 'confirmed') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    },
  });
  const book = useMutation({ mutationFn: () => markBooked(tripId), onSuccess: refresh });
  const remind = useMutation({
    mutationFn: (date: string) => scheduleTripReminder(tripId, date),
    onSuccess: () => setNote('Reminder set for 9:00 AM Philippine time on the due date.'),
  });

  if (tripQuery.isPending) return <Page><TopBar label="Trip fund" /><Loading /></Page>;
  if (!tripQuery.data) return <Page><TopBar label="Trip fund" /><ErrorText>{tripQuery.error?.message ?? 'Trip unavailable.'}</ErrorText>
    <Button label="Try again" onPress={() => void tripQuery.refetch()} /></Page>;

  const trip = tripQuery.data;
  const organizer = trip.viewer_role === 'organizer';
  const mine = trip.shares.find(share => share.member_id === trip.viewer_member_id);
  const openPayment = (shareId: string) => router.push({ pathname: '/settle/[shareId]', params: { shareId, tripId } });
  const waiting = organizer ? trip.payments.filter(payment => payment.status === 'reported') : [];
  const error = shareInvite.error ?? resolve.error ?? book.error ?? remind.error;
  const firstUnclaimed = trip.members.find(member => !member.claimed);
  const footer = organizer && trip.status === 'funded'
    ? <Button label="Mark as booked" busy={book.isPending} onPress={() => book.mutate()} />
    : !organizer && mine
      ? <Button label={mine.remaining_centavos <= 0 ? 'View confirmation' : mine.reported_centavos > 0 ? 'View payment status' : 'Pay my share'}
        onPress={() => openPayment(mine.id)} />
      : undefined;

  return (
    <Page footer={footer}>
      <TopBar label="Trip fund" right={organizer && firstUnclaimed
        ? <IconButton label={`Invite ${firstUnclaimed.display_name}`} onPress={() => prepareInvite(firstUnclaimed.id)}><ShareIcon size={20} color={colors.ink} /></IconButton>
        : undefined} />
      <View style={styles.titleRow}><View style={styles.grow}><Title>{trip.name}</Title><Caption>{trip.booking_name}</Caption></View>
        <View style={styles.stamp}><CaseIcon size={27} color={colors.ink} /></View></View>
      <TripMeta trip={trip} />
      <FundingCard trip={trip} />
      <Button label="Expenses and closeout" secondary onPress={() => router.push({ pathname: '/trip/[tripId]/expenses', params: { tripId } })} />
      {!organizer && mine && mine.remaining_centavos > 0 && Platform.OS !== 'web'
        ? <Button label="Remind me on the due date" secondary busy={remind.isPending} onPress={() => remind.mutate(trip.due_on)} /> : null}
      {error ? <ErrorText>{error.message}</ErrorText> : null}
      {note ? <Caption accessibilityLiveRegion="polite">{note}</Caption> : null}
      {waiting.length ? <>
        <SectionTitle>Awaiting receipt</SectionTitle>
        {waiting.map(payment => (
          <Card key={payment.id}>
            <AppText style={styles.name}>{trip.shares.find(share => share.id === payment.share_id)?.display_name} · {formatMoney(payment.amount_centavos)}</AppText>
            <Caption>Reported through {methodLabels[payment.method]}. Check your wallet before confirming.</Caption>
            <Button label="Confirm receipt" busy={resolve.isPending && resolve.variables?.paymentId === payment.id}
              disabled={resolve.isPending} onPress={() => resolve.mutate({ paymentId: payment.id, status: 'confirmed' })} />
            <Button label="Reject report" secondary disabled={resolve.isPending} onPress={() => resolve.mutate({ paymentId: payment.id, status: 'rejected' })} />
          </Card>
        ))}
      </> : null}
      <View style={styles.section}><SectionTitle>Barkada</SectionTitle><Caption>{trip.member_count} people</Caption></View>
      <View style={styles.members}>
        {trip.members.map(member => {
          const share = trip.shares.find(item => item.member_id === member.id);
          const initials = member.display_name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
          return (
            <View key={member.id} style={styles.person}>
              <View style={styles.who}><View style={styles.avatar}><AppText style={styles.initials}>{initials}</AppText></View>
                <View style={styles.grow}><AppText style={styles.name}>{member.display_name}{member.id === trip.viewer_member_id ? ' · You' : ''}</AppText>
                  {member.role === 'organizer' ? <Caption>Organizer</Caption> : !member.claimed ? <Caption>Invite pending</Caption> : null}</View>
                {share ? <View style={styles.share}><AppText style={styles.name}>{formatMoney(share.amount_centavos)}</AppText>
                  <Badge label={share.remaining_centavos === 0 ? 'Confirmed' : share.reported_centavos ? 'Sent' : 'Unpaid'}
                    tone={share.remaining_centavos === 0 ? 'success' : 'warning'} /></View> : null}</View>
              {organizer && !member.claimed ? inviteMember === member.id ? <>
                <Field label="Invitee email" value={inviteEmail} onChangeText={setInviteEmail}
                  placeholder="name@example.com" autoCapitalize="none" keyboardType="email-address" />
                <Caption>Only this email address can claim the invite.</Caption>
                <Button label="Share personal invite" busy={shareInvite.isPending} disabled={!emailValid}
                  onPress={() => shareInvite.mutate({ memberId: member.id, email: inviteEmail.trim().toLowerCase() })} />
                <Button label="Cancel invite" secondary disabled={shareInvite.isPending} onPress={() => setInviteMember(undefined)} />
              </> : <Button label={`Invite ${member.display_name}`} secondary disabled={shareInvite.isPending}
                onPress={() => prepareInvite(member.id)} /> : null}
              {organizer && share && share.remaining_centavos > share.reported_centavos
                ? <Button label="Record amount received" secondary onPress={() => openPayment(share.id)} /> : null}
            </View>
          );
        })}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  grow: { flex: 1 },
  stamp: { width: 54, height: 54, marginRight: 4, borderWidth: 1.6, borderColor: colors.ink, borderRadius: 9, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '5deg' }] },
  section: { marginTop: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  members: { borderTopColor: colors.ink, borderTopWidth: 1 },
  person: { borderBottomColor: colors.border, borderBottomWidth: 1, paddingVertical: 9, gap: 7 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 43 },
  avatar: { width: 35, height: 35, borderRadius: 18, borderWidth: 1, borderColor: colors.ink, backgroundColor: colors.limeSoft, alignItems: 'center', justifyContent: 'center' },
  initials: { fontSize: 12, fontFamily: fonts.bold },
  name: { fontFamily: fonts.bold, fontSize: 14 },
  share: { alignItems: 'flex-end', gap: 2 },
});
