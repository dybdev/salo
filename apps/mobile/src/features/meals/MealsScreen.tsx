import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PressTarget } from '@/components/motion';
import { AltArrowRightIcon } from '@solar-icons/react-native/linear/alt-arrow-right';
import { BillListIcon } from '@solar-icons/react-native/linear/bill-list';
import { CheckReadIcon } from '@solar-icons/react-native/linear/check-read';
import { CloseCircleIcon } from '@solar-icons/react-native/linear/close-circle';
import { formatMoney as formatPesos } from '@/lib/money';
import { demoMode } from '@/lib/supabase';
import { colors, fonts, spacing } from '@/theme';
import { LedgerButton, LedgerField, LedgerFrame, LedgerHeading, LedgerLoading, ui, useLedgerBack } from './ledgerUi';
import { demoMeal, mealShare, type Meal, type MealDish, type MealSplit, you } from './model';
import { entryId, equalShare, parsePesos, readParticipants } from './split';
import { useMeals } from './storage';

type MealPage = { kind: 'list' } | { kind: 'detail'; id: string } | { kind: 'create' };
type DraftDish = { id: string; name: string; amount: string; participants: string[] | null };

const splitOptions: { key: MealSplit; label: string }[] = [
  { key: 'equal', label: 'Split equally' },
  { key: 'itemized', label: 'By item' },
];

function MealSegments({ mode, disabled, onChange }: {
  mode: MealSplit;
  disabled?: boolean;
  onChange: (mode: MealSplit) => void;
}) {
  return (
    <View style={styles.segments}>
      {splitOptions.map(({ key, label }) => {
        const selected = key === mode;
        return (
          <PressTarget
            key={key}
            accessibilityRole="button"
            accessibilityState={{ disabled, selected }}
            disabled={disabled}
            onPress={() => onChange(key)}
            style={[styles.segment, selected && styles.activeSegment]}
          >
            <Text style={[styles.segmentText, selected && styles.activeSegmentText]}>{label}</Text>
          </PressTarget>
        );
      })}
    </View>
  );
}

function MealList({ meals, selectMeal }: { meals: Meal[]; selectMeal: (id: string) => void }) {
  return (
    <>
      <LedgerHeading title="Meals" description="Split the bill after kainan." />
      <View style={ui.sectionHead}>
        <Text style={ui.sectionTitle}>Your meals</Text>
        <Text style={ui.rowDetail}>{meals.length} {meals.length === 1 ? 'meal' : 'meals'}</Text>
      </View>
      {meals.map((meal) => (
        <PressTarget
          key={meal.id}
          accessibilityRole="button"
          onPress={() => selectMeal(meal.id)}
          style={ui.row}
        >
          <View style={ui.rowLead}>
            <View style={ui.iconTile}><BillListIcon color={colors.ink} size={22} /></View>
            <View style={styles.flex}>
              <Text style={ui.rowText}>{meal.title}</Text>
              <Text style={ui.rowDetail}>{meal.occasion} · {meal.participants.length} people</Text>
            </View>
          </View>
          <Text style={ui.amount}>{formatPesos(mealShare(meal))}</Text>
          <AltArrowRightIcon color={colors.muted} size={16} />
        </PressTarget>
      ))}
      {meals.length === 0 && <Text style={[ui.description, ui.section]}>Add a meal to work out everyone’s share.</Text>}
    </>
  );
}

function MealDetail({ meal, saving, onUpdate }: {
  meal: Meal;
  saving: boolean;
  onUpdate: (meal: Meal) => void;
}) {
  const itemized = meal.mode === 'itemized';
  const canItemize = meal.dishes.length > 0;
  const count = meal.participants.length;

  function dishPeople(dish: MealDish) {
    return meal.participants.filter((person) => person === you || dish.participants.includes(person));
  }

  function toggleDish(dish: MealDish) {
    const participants = dish.participants.includes(you)
      ? dish.participants.filter((person) => person !== you)
      : dishPeople(dish);
    if (participants.length === 0) return;
    onUpdate({
      ...meal,
      dishes: meal.dishes.map((entry) => entry.id === dish.id ? { ...entry, participants } : entry),
    });
  }

  return (
    <>
      <LedgerHeading
        title={meal.id === demoMeal.id ? 'Saturday\nkainan' : meal.title}
        description={`${meal.occasion} · ${count} people · Paid by ${meal.payer}`}
      />
      <View style={[ui.card, styles.tally, styles.highlight]}>
        <View style={styles.flex}>
          <Text style={ui.label}>Your share</Text>
          <Text accessibilityLiveRegion="polite" style={ui.sum}>{formatPesos(mealShare(meal))}</Text>
        </View>
        <View style={styles.fullBill}>
          <Text style={ui.rowDetail}>Full bill</Text>
          <Text style={ui.amount}>{formatPesos(meal.totalCents)}</Text>
        </View>
      </View>
      {canItemize && (
        <MealSegments
          mode={meal.mode}
          disabled={saving}
          onChange={(mode) => { if (meal.mode !== mode) onUpdate({ ...meal, mode }); }}
        />
      )}
      {canItemize && (
        <View style={styles.itemsSection}>
          <View style={ui.sectionHead}>
            <Text accessibilityRole="header" style={ui.sectionTitle}>{itemized ? 'Claim your items' : 'On the table'}</Text>
            <BillListIcon color={colors.ink} size={21} />
          </View>
          {meal.dishes.map((dish) => {
            if (!itemized) {
              return (
                <View key={dish.id} style={ui.row}>
                  <Text style={ui.rowText}>{dish.name}</Text>
                  <Text style={ui.amount}>{formatPesos(dish.cents)}</Text>
                </View>
              );
            }

            const checked = dish.participants.includes(you);
            const soleDiner = checked && dish.participants.length === 1;
            const cents = equalShare(dish.cents, checked ? dish.participants : dishPeople(dish), you);
            const disabled = saving || soleDiner;
            return (
              <PressTarget
                key={dish.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked, disabled }}
                accessibilityLabel={`${dish.name}, ${formatPesos(cents)}`}
                accessibilityHint={soleDiner ? 'At least one person must split this item' : undefined}
                disabled={disabled}
                onPress={() => toggleDish(dish)}
                style={ui.row}
              >
                <View style={ui.rowLead}>
                  <View style={[styles.checkbox, checked && styles.checked]}>
                    {checked && <CheckReadIcon color={colors.ink} size={15} />}
                  </View>
                  <Text style={ui.rowText}>{dish.name}</Text>
                </View>
                <Text style={ui.amount}>{formatPesos(cents)}</Text>
              </PressTarget>
            );
          })}
          <Text style={[ui.rowDetail, styles.caption]}>
            {itemized ? 'Each amount shows what you pay if you claim the item.' : `The total is divided equally among ${count} people.`}
          </Text>
        </View>
      )}
      <View style={ui.section}>
        <View style={ui.sectionHead}>
          <Text accessibilityRole="header" style={ui.sectionTitle}>Everyone’s share</Text>
        </View>
        {meal.participants.map((person) => (
          <View key={person} style={ui.row}>
            <Text style={ui.rowText}>{person}</Text>
            <Text style={ui.amount}>{formatPesos(mealShare(meal, person))}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

function newDish(): DraftDish {
  return { id: entryId(), name: '', amount: '', participants: null };
}

function MealForm({ saving, onSave }: { saving: boolean; onSave: (meal: Meal) => void }) {
  const [title, setTitle] = useState('');
  const [occasion, setOccasion] = useState('');
  const [names, setNames] = useState('');
  const [payer, setPayer] = useState(you);
  const [mode, setMode] = useState<MealSplit>('equal');
  const [amount, setAmount] = useState('');
  const [dishes, setDishes] = useState<DraftDish[]>(() => [newDish()]);
  const [error, setError] = useState('');
  const participants = readParticipants(names);
  const activePayer = participants?.includes(payer) ? payer : you;

  function changeDish(id: string, update: Partial<DraftDish>) {
    setDishes((entries) => entries.map((dish) => dish.id === id ? { ...dish, ...update } : dish));
  }

  function save() {
    if (saving) return;
    if (!title.trim()) {
      setError('Give this meal a name.');
      return;
    }
    if (!participants) {
      setError('Add at least one person and use a different name for each.');
      return;
    }

    let totalCents = parsePesos(amount);
    const entries: MealDish[] = [];
    if (mode === 'itemized') {
      totalCents = 0;
      for (const dish of dishes) {
        const cents = parsePesos(dish.amount);
        const people = (dish.participants ?? participants).filter((person) => participants.includes(person));
        if (!dish.name.trim() || cents === null || people.length === 0) {
          setError('Give each item a name, an amount, and at least one diner.');
          return;
        }
        entries.push({ id: dish.id, name: dish.name.trim(), cents, participants: people });
        totalCents += cents;
      }
    }
    if (totalCents === null || totalCents < 1 || !Number.isSafeInteger(totalCents)) {
      setError('Enter a valid peso amount with up to two decimal places.');
      return;
    }

    setError('');
    onSave({
      id: entryId(),
      title: title.trim(),
      occasion: occasion.trim() || 'Meal',
      participants,
      payer: activePayer,
      mode,
      totalCents,
      dishes: entries,
    });
  }

  return (
    <>
      <LedgerHeading title="New meal" />
      <View style={ui.group}>
        <LedgerField label="Meal name" placeholder="Friday kainan" value={title} onChangeText={setTitle} maxLength={60} />
        <LedgerField label="Occasion (optional)" placeholder="Dinner" value={occasion} onChangeText={setOccasion} maxLength={30} />
        <LedgerField label="Who joined you?" placeholder="Ana, Jules, Nico" value={names} onChangeText={setNames} maxLength={240} />
        <Text style={ui.rowDetail}>Separate names with commas. You’re included automatically.</Text>
        <View style={ui.field}>
          <Text style={ui.label}>Paid by</Text>
          <View style={styles.chips}>
            {(participants ?? [you]).map((person) => (
              <PersonChip
                key={person}
                name={person}
                label={`Paid by ${person}`}
                selected={activePayer === person}
                onPress={() => setPayer(person)}
              />
            ))}
          </View>
        </View>
        <View style={ui.field}>
          <Text style={ui.label}>Split method</Text>
          <MealSegments mode={mode} onChange={setMode} disabled={saving} />
        </View>
        {mode === 'equal' ? (
          <LedgerField
            label="Full bill (₱)"
            placeholder="1,840.00"
            inputMode="decimal"
            value={amount}
            onChangeText={setAmount}
            maxLength={16}
          />
        ) : (
          <>
            {dishes.map((dish, index) => {
              const selected = dish.participants ?? participants ?? [you];
              return (
                <View key={dish.id} style={[ui.card, ui.group]}>
                  <View style={styles.dishHeading}>
                    <Text style={ui.sectionTitle}>Item {index + 1}</Text>
                    {dishes.length > 1 && (
                      <PressTarget
                        accessibilityRole="button"
                        accessibilityLabel={`Remove item ${index + 1}`}
                        onPress={() => setDishes((entries) => entries.filter((entry) => entry.id !== dish.id))}
                        style={ui.iconButton}
                      >
                        <CloseCircleIcon size={20} color={colors.ink} />
                      </PressTarget>
                    )}
                  </View>
                  <LedgerField label="Item name" value={dish.name} onChangeText={(name) => changeDish(dish.id, { name })} maxLength={60} />
                  <LedgerField
                    label="Item amount (₱)"
                    inputMode="decimal"
                    value={dish.amount}
                    onChangeText={(value) => changeDish(dish.id, { amount: value })}
                    maxLength={16}
                  />
                  <View style={ui.field}>
                    <Text style={ui.label}>Shared by</Text>
                    <View style={styles.chips}>
                      {(participants ?? [you]).map((person) => (
                        <PersonChip
                          key={person}
                          name={person}
                          label={`Include ${person} in item ${index + 1}`}
                          selected={selected.includes(person)}
                          onPress={() => {
                            const people = (participants ?? [you]).filter(
                              (name) => name === person ? !selected.includes(name) : selected.includes(name),
                            );
                            changeDish(dish.id, { participants: people });
                          }}
                        />
                      ))}
                    </View>
                  </View>
                </View>
              );
            })}
            <LedgerButton label="Add another item" onPress={() => setDishes((entries) => [...entries, newDish()])} secondary />
          </>
        )}
        {error !== '' && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
        <LedgerButton label="Save meal" onPress={save} busy={saving} />
      </View>
    </>
  );
}

function PersonChip({ name, label, selected, onPress }: {
  name: string; label: string; selected: boolean; onPress: () => void;
}) {
  return (
    <PressTarget
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.highlight]}
    >
      <Text style={ui.rowText}>{name}</Text>
    </PressTarget>
  );
}

export default function MealsScreen() {
  const { entries, error, saving, load, save } = useMeals();
  const [page, setPage] = useState<MealPage>(demoMode ? { kind: 'detail', id: demoMeal.id } : { kind: 'list' });
  const [returnPage, setReturnPage] = useState<MealPage>({ kind: 'list' });
  const openMeal = page.kind === 'detail' ? entries?.find((meal) => meal.id === page.id) : undefined;
  const back = useCallback(() => {
    setPage(page.kind === 'create' ? returnPage : { kind: 'list' });
  }, [page.kind, returnPage]);

  useLedgerBack(page.kind !== 'list', saving, back);

  function startMeal() {
    setReturnPage(page);
    setPage({ kind: 'create' });
  }

  async function createMeal(meal: Meal) {
    const saved = await save((meals) => [meal, ...meals]);
    if (saved) setPage({ kind: 'detail', id: meal.id });
  }

  return (
    <LedgerFrame
      title="Meals"
      page={page.kind === 'detail' ? page.id : page.kind}
      addLabel="New meal"
      onAdd={page.kind !== 'create' && entries !== null && !saving ? startMeal : undefined}
      backLabel={page.kind === 'create' ? 'Back to meals' : 'All meals'}
      onBack={page.kind !== 'list' && !saving ? back : undefined}
    >
      {entries === null ? (
        <LedgerLoading error={error} retry={() => { void load(); }} noun="meals" />
      ) : (
        <>
          {error && <Text accessibilityRole="alert" style={ui.error}>The change could not be saved. Try again.</Text>}
          {page.kind === 'create' ? (
            <MealForm saving={saving} onSave={(meal) => { void createMeal(meal); }} />
          ) : openMeal ? (
            <MealDetail
              meal={openMeal}
              saving={saving}
              onUpdate={(meal) => { void save((meals) => meals.map((entry) => entry.id === meal.id ? meal : entry)); }}
            />
          ) : (
            <MealList meals={entries} selectMeal={(id) => setPage({ kind: 'detail', id })} />
          )}
        </>
      )}
    </LedgerFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  highlight: { backgroundColor: colors.limeSoft },
  tally: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  fullBill: { alignItems: 'flex-end', paddingBottom: spacing.xs, maxWidth: '42%' },
  segments: {
    flexDirection: 'row',
    borderColor: colors.ink,
    borderWidth: 1,
    borderRadius: 8,
    backgroundColor: colors.surface,
    padding: 2,
    gap: 2,
    marginTop: spacing.sm,
  },
  segment: { flex: 1, minHeight: 44, borderRadius: 5, alignItems: 'center', justifyContent: 'center', padding: spacing.xs },
  activeSegment: { backgroundColor: colors.violet },
  segmentText: { color: colors.ink, fontFamily: fonts.bold, fontSize: 13, textAlign: 'center' },
  activeSegmentText: { color: colors.surface },
  itemsSection: { marginTop: spacing.md },
  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 4,
    borderColor: colors.ink,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  checked: { backgroundColor: colors.lime },
  caption: { marginTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 44,
    maxWidth: '100%',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  dishHeading: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, alignItems: 'center' },
});
