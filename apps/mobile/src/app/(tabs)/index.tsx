import { ArrowRightUpIcon } from '@solar-icons/react-native/linear/arrow-right-up';
import { BillListIcon } from '@solar-icons/react-native/linear/bill-list';
import { CalendarIcon } from '@solar-icons/react-native/linear/calendar';
import { ChefHatIcon } from '@solar-icons/react-native/linear/chef-hat';
import { SettingsIcon } from '@solar-icons/react-native/linear/settings';
import { useRouter } from 'expo-router';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { PressTarget } from '@/components/motion';
import { SaloMark } from '@/components/SaloMark';
import { AppText, Badge, Button, Caption, ErrorText, IconButton, Loading, Money, Page, SectionTitle, Title, Wordmark } from '@/components/ui';
import { useTrip, useTripList } from '@/features/trips/queries';
import { TripRow, tripStatus } from '@/features/trips/TripViews';
import { useAuth } from '@/lib/auth';
import { formatMoney, shortDate } from '@/lib/money';
import { demoMode } from '@/lib/supabase';
import { blocks, colors, fonts } from '@/theme';

export default function HomeTab() {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const { session } = useAuth();
  const trips = useTripList();
  const firstTrip = trips.data?.find(trip => trip.status === 'collecting') ?? trips.data?.[0];
  const tripDetail = useTrip(firstTrip?.id);
  const trip = tripDetail.data ?? firstTrip;
  const personal = tripDetail.data?.shares.find(share => share.member_id === trip?.viewer_member_id);
  const rawName = tripDetail.data?.members.find(member => member.id === trip?.viewer_member_id)?.display_name
    ?? (demoMode ? 'Mika' : session?.user.user_metadata?.display_name);
  const firstName = typeof rawName === 'string' ? rawName.split(/\s+/)[0] : null;
  const outstanding = trip?.viewer_role === 'member' && personal ? personal.remaining_centavos : trip?.remaining_centavos;
  const openTrip = (id: string) => router.push({ pathname: '/trip/[tripId]', params: { tripId: id } });
  const amountLabel = trip && (outstanding ? trip.viewer_role === 'member' ? 'Your trip share' : 'Still needed' : tripStatus[trip.status]);
  const amount = trip && formatMoney(outstanding || trip.confirmed_centavos);

  return (
    <Page tab>
      <View style={[styles.top, styles.toolbar]}><Wordmark /><View style={styles.utilities}>{demoMode ? <View><Badge label="Demo" /></View> : null}
        <IconButton label="Settings and wallet QR" onPress={() => router.push('/settings')}><SettingsIcon size={21} color={colors.ink} /></IconButton>
      </View></View>
      <View style={styles.greeting}>
        <Title style={styles.welcome}>{firstName ? `Hey, ${firstName}.` : 'Welcome to Salo.'}</Title>
      </View>
      {trips.isPending ? <Loading /> : trips.error ? <ErrorText>{trips.error.message}</ErrorText> : trip ? (
        <View style={styles.heroBase}>
          <View pointerEvents="none" style={styles.heroShadow} />
          <PressTarget surface accessibilityRole="button" accessibilityLabel={`Open ${trip.name}`}
            accessibilityHint={`${amountLabel}, ${amount}. Due ${shortDate(trip.due_on)}.`} style={styles.hero} onPress={() => openTrip(trip.id)}>
            <View style={styles.heroTop}>
              <View pointerEvents="none" style={styles.heroMark}>
                <SaloMark size={116} />
              </View>
              <View style={styles.heroMeta}>
                <AppText style={styles.label}>{amountLabel}</AppText>
                <View style={styles.date}><CalendarIcon size={15} color={colors.ink} /><AppText style={styles.small}>Due {shortDate(trip.due_on)}</AppText></View>
              </View>
              <Money style={styles.heroAmount} adjustsFontSizeToFit numberOfLines={1}>{amount}</Money>
            </View>
            <View style={styles.heroFoot}>
              <View style={styles.grow}><AppText style={styles.heroName}>{trip.name}</AppText><Caption style={styles.heroCaption}>{trip.booking_name}</Caption></View>
              <View style={styles.heroArrow}><ArrowRightUpIcon size={23} color={colors.ink} /></View>
            </View>
          </PressTarget>
        </View>
      ) : <Button label="Start a trip fund" onPress={() => router.push('/trip/new')} />}

      <View style={[styles.shortcuts, (width < 350 || fontScale > 1.25) && styles.shortcutsStack]}>
        {([
          { title: 'Meals', detail: 'Split a kainan bill', href: '/meals', Icon: ChefHatIcon },
          { title: 'Everyday bills', detail: 'Rent and utilities', href: '/bills', Icon: BillListIcon },
        ] as const).map(({ title, detail, href, Icon }) => (
          <PressTarget key={href} accessibilityRole="button" style={styles.shortcut} onPress={() => router.navigate(href)}>
            <View style={styles.top}>
              <View style={styles.tile}><Icon size={23} color={colors.ink} /></View>
              <ArrowRightUpIcon size={18} color={colors.ink} />
            </View>
            <View><AppText style={styles.shortcutName}>{title}</AppText><Caption>{detail}</Caption></View>
          </PressTarget>
        ))}
      </View>
      {trips.data?.length ? <View style={styles.groups}>
        <View style={styles.head}><SectionTitle>Your groups</SectionTitle></View>
        {trips.data.slice(0, 3).map(item => <TripRow key={item.id} trip={item} onPress={() => openTrip(item.id)} />)}
      </View> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 7 },
  toolbar: { paddingBottom: 12, borderBottomWidth: 2, borderBottomColor: colors.ink },
  utilities: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  greeting: { marginTop: 4 },
  welcome: { fontSize: 62, lineHeight: 60, letterSpacing: -1.1 },
  heroBase: { marginBottom: 4, marginRight: 3 },
  heroShadow: { position: 'absolute', top: 4, bottom: -4, left: 3, right: -3, backgroundColor: colors.ink, borderRadius: blocks.radius },
  hero: { ...blocks.outline, borderRadius: blocks.radius, overflow: 'hidden', backgroundColor: colors.steel },
  heroTop: { padding: 16, gap: 10, overflow: 'hidden' },
  heroMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  heroMark: { position: 'absolute', right: -15, top: 24, opacity: .13 },
  heroAmount: { fontSize: 53, letterSpacing: -1.8 },
  date: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.lime, borderWidth: 1, borderColor: colors.ink, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 2 },
  heroFoot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 15, backgroundColor: colors.ink },
  heroName: { color: colors.surface, fontFamily: fonts.bold, fontSize: 16 },
  heroCaption: { color: colors.steel },
  heroArrow: { width: 42, height: 42, borderRadius: blocks.radius, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lime },
  label: { fontFamily: fonts.bold },
  small: { fontSize: 12, fontFamily: fonts.medium },
  groups: { marginTop: 5 },
  head: { borderBottomColor: colors.ink, borderBottomWidth: 2, paddingBottom: 7 },
  shortcuts: { flexDirection: 'row', gap: 10 },
  shortcutsStack: { flexDirection: 'column' },
  shortcut: { ...blocks.outline, flex: 1, borderRadius: blocks.radius, backgroundColor: colors.surface, padding: 11, gap: 9 },
  shortcutName: { color: colors.ink, fontFamily: fonts.display, fontSize: 21, lineHeight: 23, textTransform: 'uppercase' },
  tile: { width: 37, height: 37, borderWidth: 1, borderColor: colors.ink, borderRadius: blocks.radius, backgroundColor: colors.steel, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
});
