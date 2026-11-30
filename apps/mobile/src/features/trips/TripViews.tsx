import { AltArrowRightIcon } from '@solar-icons/react-native/linear/alt-arrow-right';
import { CalendarIcon } from '@solar-icons/react-native/linear/calendar';
import { CaseIcon } from '@solar-icons/react-native/linear/case';
import { UsersGroupRoundedIcon } from '@solar-icons/react-native/linear/users-group-rounded';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { PressTarget, useMotionPreference } from '@/components/motion';
import { AppText, Badge, Caption, Card, Money } from '@/components/ui';
import { formatMoney, shortDate } from '@/lib/money';
import { colors, fonts } from '@/theme';
import type { TripSummary } from './types';

export const tripStatus = { collecting: 'Collecting', funded: 'Ready to book', booked: 'Booked' } as const;

export function ProgressMeter({ value, from, spotlight }: { value: number; from?: number; spotlight?: boolean }) {
  const bounded = Math.max(0, Math.min(100, value));
  const reduced = useMotionPreference();
  const fill = useSharedValue((reduced ? bounded : from ?? bounded) / 100);
  useEffect(() => {
    fill.value = reduced ? bounded / 100 : withTiming(bounded / 100, {
      duration: 470, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System,
    });
  }, [bounded, fill, reduced]);
  const motion = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));
  return (
    <View style={[styles.meter, spotlight && styles.spotlightMeter]} accessibilityRole="progressbar" accessibilityLabel="Trip funding"
      accessibilityValue={{ min: 0, max: 100, now: bounded }}>
      <Animated.View style={[styles.fill, spotlight && styles.spotlightFill, motion]} />
    </View>
  );
}

export function FundingCard({ trip }: { trip: TripSummary }) {
  const percent = Math.floor(trip.confirmed_centavos / trip.target_centavos * 100);
  return (
    <Card style={styles.fund}>
      <View style={styles.spaceBetween}><AppText style={[styles.label, styles.onDark]}>Confirmed contributions</AppText>
        <Badge label={tripStatus[trip.status]} tone={trip.status === 'collecting' ? 'neutral' : 'success'} /></View>
      <Money style={styles.onDark} accessibilityLabel={`Confirmed: ${formatMoney(trip.confirmed_centavos)}`} adjustsFontSizeToFit numberOfLines={1}>
        {formatMoney(trip.confirmed_centavos)}
      </Money>
      <Caption style={styles.onDark}>of {formatMoney(trip.target_centavos)} to book</Caption>
      <ProgressMeter value={percent} spotlight />
      <View style={styles.spaceBetween}>
        <AppText style={[styles.label, styles.onDark]}>{trip.remaining_centavos > 0 ? `${formatMoney(trip.remaining_centavos)} still needed` : 'Fully funded'}</AppText>
        <Caption style={styles.onDark}>{percent}% funded</Caption>
      </View>
    </Card>
  );
}

export function TripMeta({ trip }: { trip: TripSummary }) {
  return (
    <View style={styles.meta}>
      <View style={styles.inline}><CalendarIcon size={17} color={colors.ink} /><Caption>Due {shortDate(trip.due_on)}</Caption></View>
      <View style={styles.inline}><UsersGroupRoundedIcon size={17} color={colors.ink} /><Caption>{trip.member_count} people</Caption></View>
    </View>
  );
}

export function TripRow({ trip, onPress }: { trip: TripSummary; onPress: () => void }) {
  return (
    <PressTarget accessibilityRole="button" onPress={onPress} style={styles.row}>
      <View style={styles.tile}><CaseIcon size={21} color={colors.ink} /></View>
      <View style={styles.grow}><AppText style={styles.rowTitle}>{trip.name}</AppText><Caption>{trip.booking_name} · {tripStatus[trip.status]}</Caption></View>
      <AltArrowRightIcon size={18} color={colors.ink} />
    </PressTarget>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 17, flexShrink: 1 },
  spaceBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  meter: { height: 14, borderRadius: 2, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.ink, overflow: 'hidden', marginVertical: 4 },
  fill: { height: '100%', backgroundColor: colors.violet, transformOrigin: 'left center' },
  fund: { backgroundColor: colors.ink },
  onDark: { color: colors.surface },
  spotlightMeter: { backgroundColor: '#4B4B47' },
  spotlightFill: { backgroundColor: colors.lime },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  meta: { flexDirection: 'row', gap: 14, flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 64, gap: 11, paddingVertical: 9, borderBottomColor: colors.border, borderBottomWidth: 1 },
  tile: { backgroundColor: colors.steel, borderRadius: 3, borderWidth: 1, borderColor: colors.ink, width: 41, height: 41, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.bold, fontSize: 15 },
  grow: { flex: 1 },
});
