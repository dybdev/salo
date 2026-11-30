import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { PressTarget, stateIn, useMotionPreference } from '@/components/motion';
import { AltArrowDownIcon } from '@solar-icons/react-native/linear/alt-arrow-down';
import { AltArrowRightIcon } from '@solar-icons/react-native/linear/alt-arrow-right';
import { AltArrowUpIcon } from '@solar-icons/react-native/linear/alt-arrow-up';
import { BillListIcon } from '@solar-icons/react-native/linear/bill-list';
import { BoltIcon } from '@solar-icons/react-native/linear/bolt';
import { KeyMinimalisticIcon } from '@solar-icons/react-native/linear/key-minimalistic';
import { WiFiHighIcon } from '@solar-icons/react-native/linear/wi-fi-high';
import { Badge } from '@/components/ui';
import { formatMoney } from '@/lib/money';
import { demoMode } from '@/lib/supabase';
import { colors, fonts, spacing } from '@/theme';
import {
  LedgerButton, LedgerField, LedgerFrame, LedgerHeading, LedgerLoading, ui, useLedgerBack,
} from '../meals/ledgerUi';
import { entryId, equalShare, parsePesos, readParticipants } from '../meals/split';
import {
  type Bill, type BillKind, billShare, billStatus, demoBills, dueLabel, localDate,
  monthLabel, parseDate, roommateNames,
} from './model';
import { useBills } from './storage';

type BillPage = { kind: 'list' } | { kind: 'detail'; id: string } | { kind: 'create' };

const kinds = {
  rent: { label: 'Rent', icon: KeyMinimalisticIcon },
  electricity: { label: 'Electricity', icon: BoltIcon },
  internet: { label: 'Wi-Fi', icon: WiFiHighIcon },
  other: { label: 'Other', icon: BillListIcon },
} satisfies Record<BillKind, { label: string; icon: typeof BillListIcon }>;
const billKinds = Object.keys(kinds) as BillKind[];

function Status({ bill }: { bill: Bill }) {
  const status = billStatus(bill, localDate());
  const tone = status === 'Your share paid' ? 'success' : status === 'Unpaid' ? 'neutral' : 'warning';
  return <Badge label={status} tone={tone} />;
}

function BillsList({ bills, expandedId, setExpanded, selectBill }: {
  bills: Bill[];
  expandedId: string | null;
  setExpanded: (id: string | null) => void;
  selectBill: (id: string) => void;
}) {
  const reduced = useMotionPreference();
  const ordered = [...bills].sort((first, second) => first.dueDate.localeCompare(second.dueDate));
  const dueMonth = ordered[0]?.dueDate.slice(0, 7);
  const month = ordered.length && ordered.every((bill) => bill.dueDate.slice(0, 7) === dueMonth)
    ? monthLabel(ordered[0].dueDate)
    : null;
  const shares = bills.reduce((sum, bill) => sum + (bill.paidParticipants.includes('You') ? 0 : billShare(bill)), 0);
  const people = new Set(bills.flatMap((bill) => bill.participants)).size;
  const description = people
    ? [month ? `${month} bills` : 'Shared expenses', `${people} roommates`].join(' · ')
    : 'Split rent, utilities, and other shared costs.';

  return (
    <>
      <LedgerHeading title={demoMode ? 'Dorm 4B' : 'Shared bills'} description={description} />
      {bills.length > 0 ? (
        <>
          <View style={[ui.card, styles.roomTotal]}>
            <View style={styles.flex}>
              <Text style={ui.label}>{month ? `Your unpaid ${month} bills` : 'Your unpaid bills'}</Text>
              <Text accessibilityLiveRegion="polite" style={ui.sum}>{formatMoney(shares)}</Text>
            </View>
            <View style={[ui.iconTile, styles.tint]}>
              <BillListIcon color={colors.ink} size={24} />
            </View>
          </View>
          <View style={ui.section}>
            <View style={ui.sectionHead}>
              <Text accessibilityRole="header" style={ui.sectionTitle}>{month ? `Due in ${month}` : 'All bills'}</Text>
              <Text style={ui.rowDetail}>{bills.length} {bills.length === 1 ? 'bill' : 'bills'}</Text>
            </View>
            {ordered.map((bill) => {
              const expanded = bill.id === expandedId;
              const Icon = kinds[bill.kind].icon;
              const ArrowIcon = expanded ? AltArrowUpIcon : AltArrowDownIcon;
              return (
                <View key={bill.id}>
                  <PressTarget
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    accessibilityLabel={`${bill.name}, due ${dueLabel(bill.dueDate)}, ${formatMoney(billShare(bill))}, ${billStatus(bill, localDate())}`}
                    onPress={() => setExpanded(expanded ? null : bill.id)}
                    style={ui.row}
                  >
                    <View style={ui.rowLead}>
                      <View style={[ui.iconTile, expanded && styles.tint]}>
                        <Icon color={colors.ink} size={22} />
                      </View>
                      <View style={styles.flex}>
                        <Text style={ui.rowText}>{bill.name}</Text>
                        <Text style={ui.rowDetail}>Due {dueLabel(bill.dueDate)}{bill.paidParticipants.includes('You') ? ' · Paid' : ''}</Text>
                      </View>
                    </View>
                    <Text style={ui.amount}>{formatMoney(billShare(bill))}</Text>
                    <ArrowIcon color={colors.muted} size={16} />
                  </PressTarget>
                  {expanded && (
                    <Animated.View entering={reduced ? undefined : stateIn} style={styles.expanded}>
                      <Text style={ui.rowDetail}>
                        <Text style={styles.strong}>{formatMoney(billShare(bill))} for you</Text>
                        {' · '}{formatMoney(bill.cents)} total
                        {'\n'}Split equally among {bill.participants.length} roommates
                      </Text>
                      <PressTarget
                        accessibilityRole="button"
                        accessibilityLabel={`View roommate shares for ${bill.name}`}
                        onPress={() => selectBill(bill.id)}
                        style={styles.detailsLink}
                      >
                        <Text style={styles.strong}>View roommate shares</Text>
                        <AltArrowRightIcon color={colors.ink} size={16} />
                      </PressTarget>
                    </Animated.View>
                  )}
                </View>
              );
            })}
          </View>
        </>
      ) : (
        <Text style={ui.rowDetail}>Add a bill to see what each roommate owes.</Text>
      )}
    </>
  );
}

function BillDetail({ bill, saving, onToggle }: {
  bill: Bill;
  saving: boolean;
  onToggle: (person: string) => void;
}) {
  const Icon = kinds[bill.kind].icon;
  const youPaid = bill.paidParticipants.includes('You');

  return (
    <>
      <LedgerHeading title={bill.name} description={`Due ${dueLabel(bill.dueDate)} · ${bill.participants.length} roommates`} />
      <View style={[ui.card, styles.roomTotal]}>
        <View style={styles.flex}>
          <Text style={ui.label}>Your share</Text>
          <Text style={ui.sum}>{formatMoney(billShare(bill))}</Text>
          <Text style={ui.rowDetail}>Full bill {formatMoney(bill.cents)}</Text>
        </View>
        <View style={styles.detailIcon}>
          <View style={[ui.iconTile, styles.tint]}><Icon color={colors.ink} size={24} /></View>
          <Status bill={bill} />
        </View>
      </View>
      <View style={ui.section}>
        <View style={ui.sectionHead}>
          <Text accessibilityRole="header" style={ui.sectionTitle}>Roommate shares</Text>
          <Text style={ui.rowDetail}>{bill.paidParticipants.length} of {bill.participants.length} paid</Text>
        </View>
        {bill.participants.map((person) => {
          const paid = bill.paidParticipants.includes(person);
          return (
            <PressTarget
              key={person}
              accessibilityRole="button"
              accessibilityState={{ disabled: saving }}
              accessibilityLabel={`${person}, ${formatMoney(billShare(bill, person))}, ${paid ? 'paid' : 'unpaid'}`}
              accessibilityHint={paid ? 'Mark this share unpaid' : 'Mark this share paid'}
              disabled={saving}
              onPress={() => onToggle(person)}
              style={ui.row}
            >
              <View style={ui.rowLead}>
                <Text style={ui.rowText}>{person}</Text>
              </View>
              <Text style={ui.amount}>{formatMoney(billShare(bill, person))}</Text>
              <Badge label={paid ? 'Paid' : 'Unpaid'} tone={paid ? 'success' : 'neutral'} />
            </PressTarget>
          );
        })}
        <Text style={[ui.rowDetail, styles.paymentHint]}>Tap a roommate to update their payment status.</Text>
      </View>
      <View style={ui.section}>
        <LedgerButton
          label={youPaid ? 'Mark my share unpaid' : 'Mark my share paid'}
          onPress={() => onToggle('You')}
          busy={saving}
          secondary={youPaid}
        />
      </View>
    </>
  );
}

function BillForm({ saving, onSave, names }: { saving: boolean; onSave: (bill: Bill) => void; names: string[] }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<BillKind>('rent');
  const [roommates, setRoommates] = useState(names.filter((person) => person !== 'You').join(', '));
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');
  const total = parsePesos(amount);
  const participants = readParticipants(roommates);

  function save() {
    if (saving) return;
    const date = parseDate(dueDate);
    if (!name.trim()) {
      setError('Give this bill a name.');
    } else if (total === null) {
      setError('Enter a valid peso amount with up to two decimal places.');
    } else if (!date) {
      setError('Enter a valid due date in YYYY-MM-DD format.');
    } else if (!participants) {
      setError('Add at least one roommate and use a different name for each.');
    } else {
      setError('');
      onSave({
        id: entryId(),
        name: name.trim(),
        kind,
        cents: total,
        dueDate: date,
        participants,
        paidParticipants: [],
      });
    }
  }

  return (
    <>
      <LedgerHeading title="New bill" />
      <View style={ui.group}>
        <LedgerField label="Bill name" placeholder="Water bill" value={name} onChangeText={setName} maxLength={60} />
        <View style={ui.field}>
          <Text style={ui.label}>Category</Text>
          <View style={styles.chips}>
            {billKinds.map((entry) => (
              <PressTarget
                key={entry}
                accessibilityRole="button"
                accessibilityState={{ selected: entry === kind }}
                onPress={() => setKind(entry)}
                style={[styles.category, entry === kind && styles.tint]}
              >
                <Text style={ui.rowText}>{kinds[entry].label}</Text>
              </PressTarget>
            ))}
          </View>
        </View>
        <LedgerField label="Total bill (₱)" placeholder="480.00" inputMode="decimal" value={amount} onChangeText={setAmount} maxLength={16} />
        <LedgerField
          label="Due date"
          placeholder="YYYY-MM-DD"
          value={dueDate}
          onChangeText={setDueDate}
          autoCorrect={false}
          autoCapitalize="none"
          maxLength={10}
        />
        <LedgerField label="Roommates" placeholder="Ana, Jules, Nico" value={roommates} onChangeText={setRoommates} maxLength={240} />
        <Text style={ui.rowDetail}>Separate names with commas. You’re included automatically.</Text>
        {participants && total !== null && (
          <Text style={ui.rowDetail}>Your share is {formatMoney(equalShare(total, participants, 'You'))}.</Text>
        )}
        {error !== '' && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
        <LedgerButton label="Save bill" onPress={save} busy={saving} />
      </View>
    </>
  );
}

export default function BillsScreen() {
  const { entries, error, saving, load, save } = useBills();
  const [page, setPage] = useState<BillPage>({ kind: 'list' });
  const [expandedId, setExpandedId] = useState<string | null>(demoMode ? demoBills[0].id : null);
  const [returnPage, setReturnPage] = useState<BillPage>({ kind: 'list' });
  const openBill = page.kind === 'detail' ? entries?.find((bill) => bill.id === page.id) : undefined;
  const back = useCallback(() => {
    setPage(page.kind === 'create' ? returnPage : { kind: 'list' });
  }, [page.kind, returnPage]);

  useLedgerBack(page.kind !== 'list', saving, back);

  function startBill() {
    setReturnPage(page);
    setPage({ kind: 'create' });
  }

  async function createBill(bill: Bill) {
    const saved = await save((bills) => [bill, ...bills]);
    if (saved) {
      setExpandedId(bill.id);
      setPage({ kind: 'detail', id: bill.id });
    }
  }

  function togglePayment(bill: Bill, person: string) {
    void save((bills) => bills.map((entry) => {
      if (entry.id !== bill.id) return entry;
      const paidParticipants = entry.paidParticipants.includes(person)
        ? entry.paidParticipants.filter((name) => name !== person)
        : [...entry.paidParticipants, person];
      return { ...entry, paidParticipants };
    }));
  }

  return (
    <LedgerFrame
      title="Bills"
      page={page.kind === 'detail' ? page.id : page.kind}
      addLabel="New bill"
      onAdd={page.kind !== 'create' && entries !== null && !saving ? startBill : undefined}
      backLabel="Back to bills"
      onBack={page.kind !== 'list' && !saving ? back : undefined}
    >
      {entries === null ? (
        <LedgerLoading error={error} retry={() => { void load(); }} noun="bills" />
      ) : (
        <>
          {error && <Text accessibilityRole="alert" style={ui.error}>The change could not be saved. Try again.</Text>}
          {page.kind === 'create' ? (
            <BillForm
              saving={saving}
              names={entries[0]?.participants ?? (demoMode ? roommateNames : [])}
              onSave={(bill) => { void createBill(bill); }}
            />
          ) : openBill ? (
            <BillDetail bill={openBill} saving={saving} onToggle={(person) => togglePayment(openBill, person)} />
          ) : (
            <BillsList
              bills={entries}
              expandedId={expandedId}
              setExpanded={setExpandedId}
              selectBill={(id) => setPage({ kind: 'detail', id })}
            />
          )}
        </>
      )}
    </LedgerFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  roomTotal: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end', backgroundColor: colors.violetSoft },
  detailIcon: { alignItems: 'flex-end', gap: spacing.sm, maxWidth: '45%' },
  tint: { backgroundColor: colors.limeSoft },
  expanded: {
    paddingLeft: 43 + spacing.sm,
    paddingTop: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  detailsLink: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: spacing.xs },
  strong: { color: colors.ink, fontFamily: fonts.bold, fontSize: 12, lineHeight: 17, flexShrink: 1 },
  paymentHint: { marginTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  category: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
});
