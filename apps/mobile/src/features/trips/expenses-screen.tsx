import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AltArrowDownIcon } from '@solar-icons/react-native/linear/alt-arrow-down';
import { AltArrowUpIcon } from '@solar-icons/react-native/linear/alt-arrow-up';
import { BillListIcon } from '@solar-icons/react-native/linear/bill-list';
import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PressTarget } from '@/components/motion';
import {
  AppText, Badge, Button, Caption, Card, ErrorText, Field, Loading, Money,
  Page, SectionTitle, Title, TopBar,
} from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatMoney } from '@/lib/money';
import { colors, fonts, spacing } from '@/theme';
import { parsePesos } from '../meals/split';
import {
  addTripExpense, getTripCloseout, getTripExpenses,
  type NewTripExpense, type TripCloseout, type TripCloseoutMember, type TripExpense,
} from './expenses-api';
import { useTrip } from './queries';
import type { Trip } from './types';

type BreakdownKey = Exclude<keyof TripCloseoutMember, 'member_id' | 'display_name' | 'balance_centavos'>;

const breakdownFields: { key: BreakdownKey; label: string }[] = [
  { key: 'booking_share_centavos', label: 'Booking share' },
  { key: 'expense_share_centavos', label: 'Expense share' },
  { key: 'booking_fronted_centavos', label: 'Booking paid upfront' },
  { key: 'expense_fronted_centavos', label: 'Expenses paid upfront' },
  { key: 'contributions_sent_centavos', label: 'Confirmed contributions sent' },
  { key: 'contributions_received_centavos', label: 'Confirmed contributions received' },
];

function Choice({ label, selected, onPress, accessibilityLabel }: {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  return (
    <PressTarget
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.choice, selected && styles.choiceSelected]}
    >
      <AppText style={styles.emphasis}>{label}</AppText>
    </PressTarget>
  );
}

function ExpenseForm({ trip, onCancel, onSaved }: {
  trip: Trip;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState('');
  const [value, setValue] = useState('');
  const [payer, setPayer] = useState(trip.viewer_member_id);
  const [included, setIncluded] = useState(() => trip.members.map((member) => member.id));
  const [method, setMethod] = useState<'equal' | 'exact'>('equal');
  const [exactValues, setExactValues] = useState<Record<string, string>>({});
  const [validation, setValidation] = useState('');
  const lastAttempt = useRef<{ signature: string; requestId: string } | null>(null);
  const client = useQueryClient();
  const { session } = useAuth();
  const scope = session?.user.id ?? 'demo';
  const activeMembers = trip.members.filter((member) => included.includes(member.id));
  const parsedTotal = parsePesos(value);
  const mutation = useMutation({
    mutationFn: (expense: NewTripExpense) => addTripExpense(trip, expense),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['trip-expenses', scope, trip.id] });
      onSaved();
    },
  });

  function toggleMember(id: string) {
    setIncluded((members) => members.includes(id) ? members.filter((member) => member !== id) : [...members, id]);
  }

  function submit() {
    if (mutation.isPending) return;
    if (!title.trim()) {
      setValidation('Give this expense a name.');
      return;
    }
    if (parsedTotal === null) {
      setValidation('Enter a valid peso amount with up to two decimal places.');
      return;
    }
    if (!trip.members.some((member) => member.id === payer)) {
      setValidation('Choose who paid for this expense.');
      return;
    }
    if (activeMembers.length === 0 || parsedTotal < activeMembers.length) {
      setValidation('Choose who shares this expense. Each share must be at least one centavo.');
      return;
    }

    let exact: number[] | null = null;
    if (method === 'exact') {
      const values = activeMembers.map((member) => parsePesos(exactValues[member.id] ?? ''));
      if (values.some((amount) => amount === null)) {
        setValidation('Enter a positive amount for each person.');
        return;
      }
      exact = values.map((amount) => amount ?? 0);
      if (exact.reduce((sum, amount) => sum + amount, 0) !== parsedTotal) {
        setValidation('The shares must add up to the total expense.');
        return;
      }
    }

    const expense = {
      title: title.trim(),
      payerId: payer,
      total: parsedTotal,
      memberIds: activeMembers.map((member) => member.id),
      exact,
    };
    const signature = JSON.stringify(expense);
    if (lastAttempt.current?.signature !== signature) {
      lastAttempt.current = { signature, requestId: randomUUID() };
    }
    setValidation('');
    mutation.mutate({ ...expense, requestId: lastAttempt.current.requestId });
  }

  return (
    <Page>
      <TopBar label="Trip expenses" back={() => { if (!mutation.isPending) onCancel(); }} />
      <Title>New expense</Title>
      <Caption>{trip.name}</Caption>
      <Field label="Expense name" placeholder="Market snacks" value={title} onChangeText={setTitle} maxLength={80} />
      <Field label="Total expense (₱)" placeholder="1,200.00" value={value} onChangeText={setValue} inputMode="decimal" maxLength={16} />
      <View style={styles.group}>
        <Caption>Paid by</Caption>
        <View style={styles.choices}>
          {trip.members.map((member) => (
            <Choice
              key={member.id}
              label={member.display_name}
              accessibilityLabel={`Paid by ${member.display_name}`}
              selected={payer === member.id}
              onPress={() => setPayer(member.id)}
            />
          ))}
        </View>
      </View>
      <View style={styles.group}>
        <Caption>Shared by</Caption>
        <View style={styles.choices}>
          {trip.members.map((member) => (
            <Choice
              key={member.id}
              label={member.display_name}
              accessibilityLabel={`Include ${member.display_name} in the split`}
              selected={included.includes(member.id)}
              onPress={() => toggleMember(member.id)}
            />
          ))}
        </View>
      </View>
      <View style={styles.group}>
        <Caption>Split method</Caption>
        <View style={styles.choices}>
          <Choice label="Split equally" selected={method === 'equal'} onPress={() => setMethod('equal')} />
          <Choice label="Exact amounts" selected={method === 'exact'} onPress={() => setMethod('exact')} />
        </View>
      </View>
      {method === 'exact' && activeMembers.map((member) => (
        <Field
          key={member.id}
          label={`${member.display_name}’s share (₱)`}
          inputMode="decimal"
          value={exactValues[member.id] ?? ''}
          onChangeText={(amount) => setExactValues((values) => ({ ...values, [member.id]: amount }))}
          maxLength={16}
        />
      ))}
      {validation || mutation.error ? <ErrorText>{validation || mutation.error?.message}</ErrorText> : null}
      <Button label="Save expense" busy={mutation.isPending} onPress={submit} />
    </Page>
  );
}

function ExpenseRow({ expense }: { expense: TripExpense }) {
  const [expanded, setExpanded] = useState(false);
  const Arrow = expanded ? AltArrowUpIcon : AltArrowDownIcon;

  return (
    <View style={styles.listItem}>
      <PressTarget
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((open) => !open)}
        style={styles.row}
      >
        <View style={styles.miniIcon}><BillListIcon color={colors.ink} size={20} /></View>
        <View style={styles.grow}>
          <AppText style={styles.emphasis}>{expense.title}</AppText>
          <Caption>Paid by {expense.payer_display_name}</Caption>
        </View>
        <AppText style={styles.emphasis}>{formatMoney(expense.total_centavos)}</AppText>
        <Arrow size={16} color={colors.muted} />
      </PressTarget>
      {expanded && (
        <View style={styles.breakdown}>
          {expense.shares.length > 0 ? expense.shares.map((share) => (
            <View key={share.member_id} style={styles.valueRow}>
              <Caption style={styles.grow}>{share.display_name}</Caption>
              <AppText style={styles.emphasis}>{formatMoney(share.amount_centavos)}</AppText>
            </View>
          )) : <Caption>You paid for this expense and have no share to pay.</Caption>}
        </View>
      )}
    </View>
  );
}

function MemberBalance({ member, isYou }: { member: TripCloseoutMember; isYou: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const owes = member.balance_centavos < 0;
  const neutral = member.balance_centavos === 0;
  const Arrow = expanded ? AltArrowUpIcon : AltArrowDownIcon;

  return (
    <View style={styles.listItem}>
      <PressTarget
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((open) => !open)}
        style={styles.row}
      >
        <View style={styles.grow}>
          <AppText style={styles.emphasis}>{member.display_name}{isYou ? ' · You' : ''}</AppText>
          <Caption>{neutral ? 'Settled' : owes ? 'To pay' : 'To receive'}</Caption>
        </View>
        <AppText style={styles.emphasis}>{formatMoney(Math.abs(member.balance_centavos))}</AppText>
        <Arrow size={16} color={colors.muted} />
      </PressTarget>
      {expanded && (
        <View style={styles.breakdown}>
          {breakdownFields.map(({ key, label }) => (
            <View key={key} style={styles.valueRow}>
              <Caption style={styles.grow}>{label}</Caption>
              <AppText style={styles.emphasis}>{formatMoney(member[key])}</AppText>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function Closeout({ trip, totals }: { trip: Trip; totals: TripCloseout }) {
  const total = totals.booking_cost_centavos + totals.expenses_total_centavos;

  return (
    <>
      <SectionTitle style={styles.separated}>Closeout</SectionTitle>
      <Card style={styles.closeoutCard}>
        <View style={styles.valueRow}>
          <Caption>Trip costs to split</Caption>
          <Badge label={totals.booking_booked ? 'Booking included' : 'Booking pending'} tone={totals.booking_booked ? 'success' : 'neutral'} />
        </View>
        <Money>{formatMoney(total)}</Money>
        <Caption>{totals.booking_booked
          ? 'Booking costs, expenses, and confirmed contributions are reflected in these balances.'
          : 'Confirmed contributions already count. Booking costs enter the balance once the trip is marked booked.'}</Caption>
      </Card>
      <View style={styles.list}>
        {totals.members.map((member) => (
          <MemberBalance key={member.member_id} member={member} isYou={member.member_id === trip.viewer_member_id} />
        ))}
      </View>
    </>
  );
}

export default function TripExpensesScreen() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const { session } = useAuth();
  const scope = session?.user.id ?? 'demo';
  const tripQuery = useTrip(tripId);
  const trip = tripQuery.data;
  const [adding, setAdding] = useState(false);
  const query = useQuery({
    queryKey: ['trip-expenses', scope, trip?.id, trip?.status, trip?.confirmed_centavos],
    queryFn: async () => {
      if (!trip) throw new Error('This trip is unavailable.');
      const [expenses, closeout] = await Promise.all([getTripExpenses(trip), getTripCloseout(trip)]);
      return { expenses, closeout };
    },
    enabled: Boolean(trip),
  });

  if (trip && adding && trip.viewer_role === 'organizer') {
    return <ExpenseForm trip={trip} onCancel={() => setAdding(false)} onSaved={() => setAdding(false)} />;
  }
  if (tripQuery.isPending || (trip && query.isPending)) {
    return <Page><TopBar label="Trip expenses" /><Loading /></Page>;
  }

  return (
    <Page>
      <TopBar label="Trip expenses" />
      {trip && query.data ? (
        <>
          <Title>Trip expenses</Title>
          <Caption>{trip.name}</Caption>
          {trip.viewer_role === 'organizer' && <Button label="Add an expense" onPress={() => setAdding(true)} />}
          <SectionTitle>Expenses</SectionTitle>
          {query.data.expenses.length ? (
            <View style={styles.list}>
              {query.data.expenses.map((expense) => <ExpenseRow key={expense.id} expense={expense} />)}
            </View>
          ) : <Caption>{trip.viewer_role === 'organizer' ? 'Add costs your group needs to split.' : 'No expenses to show yet.'}</Caption>}
          <Closeout trip={trip} totals={query.data.closeout} />
          {query.error && <ErrorText>{query.error.message}</ErrorText>}
        </>
      ) : (
        <>
          <ErrorText>{tripQuery.error?.message ?? query.error?.message ?? 'Trip expenses are unavailable.'}</ErrorText>
          <Button label="Try again" secondary onPress={() => { void (trip ? query.refetch() : tripQuery.refetch()); }} />
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: {
    minHeight: 44, maxWidth: '100%', justifyContent: 'center', paddingHorizontal: spacing.md,
    borderWidth: 1, borderColor: colors.ink, borderRadius: 8, backgroundColor: colors.surface,
  },
  choiceSelected: { backgroundColor: colors.limeSoft },

  emphasis: { fontFamily: fonts.bold, fontSize: 13, fontVariant: ['tabular-nums'] },
  list: { borderTopWidth: 1, borderTopColor: colors.ink },
  listItem: { borderBottomWidth: 1, borderBottomColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: spacing.sm, gap: spacing.sm },
  grow: { flex: 1 },
  miniIcon: {
    width: 38, height: 38, borderWidth: 1, borderColor: colors.ink, borderRadius: 8,
    backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  breakdown: { gap: spacing.sm, paddingBottom: spacing.md },
  valueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  separated: { marginTop: spacing.sm },
  closeoutCard: { backgroundColor: colors.limeSoft },
});
