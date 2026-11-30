import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { getTrip } from './api';
import { amountsForEqualSplit, sampleTripId } from './demo-ledger';
import type { Trip } from './types';

type ExpenseShare = {
  member_id: string;
  display_name: string;
  amount_centavos: number;
};

export type TripExpense = {
  id: string;
  title: string;
  payer_member_id: string;
  payer_display_name: string;
  total_centavos: number;
  created_at: string;
  shares: ExpenseShare[];
};

export type TripCloseoutMember = {
  member_id: string;
  display_name: string;
  booking_share_centavos: number;
  expense_share_centavos: number;
  booking_fronted_centavos: number;
  expense_fronted_centavos: number;
  contributions_sent_centavos: number;
  contributions_received_centavos: number;
  balance_centavos: number;
};

export type TripCloseout = {
  trip_id: string;
  booking_booked: boolean;
  booking_cost_centavos: number;
  expenses_total_centavos: number;
  members: TripCloseoutMember[];
};

export type NewTripExpense = {
  title: string;
  payerId: string;
  total: number;
  memberIds: string[];
  exact: number[] | null;
  requestId: string;
};

const demoKey = 'salo.demo.trip-expenses.v1';
let pendingWrite: Promise<unknown> = Promise.resolve();

async function callRpc<T>(name: string, input: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Connect Salo to Supabase to continue.');
  const { data, error } = await supabase.rpc(name, input);
  if (error) throw new Error(error.message);
  return data as T;
}

function makeExpense(trip: Trip, input: NewTripExpense) {
  if (!input.title.trim()) throw new Error('Give this expense a name.');
  const payer = trip.members.find((member) => member.id === input.payerId);
  if (!payer || new Set(input.memberIds).size !== input.memberIds.length) {
    throw new Error('Choose a payer and the trip members sharing the expense.');
  }
  const amounts = input.exact ?? amountsForEqualSplit(input.total, input.memberIds.length);
  if (amounts.length === 0 || amounts.length !== input.memberIds.length ||
      amounts.some((amount) => !Number.isSafeInteger(amount) || amount <= 0) ||
      amounts.reduce((sum, amount) => sum + amount, 0) !== input.total) {
    throw new Error('Shares must be positive and add up to the total.');
  }
  const shares = input.memberIds.map((id, index) => {
    const member = trip.members.find((item) => item.id === id);
    if (!member) throw new Error('Choose participants from this trip.');
    return { member_id: id, display_name: member.display_name, amount_centavos: amounts[index] };
  });
  return {
    id: input.requestId,
    title: input.title.trim(),
    payer_member_id: payer.id,
    payer_display_name: payer.display_name,
    total_centavos: input.total,
    created_at: new Date().toISOString(),
    shares,
  } satisfies TripExpense;
}

function defaultExpenses(trip: Trip): TripExpense[] {
  const payer = trip.members[2];
  if (trip.id !== sampleTripId || !payer) return [];
  const expense = makeExpense(trip, {
    title: 'Market snacks',
    payerId: payer.id,
    total: 84000,
    memberIds: trip.members.map((member) => member.id),
    exact: null,
    requestId: 'demo-market-snacks',
  });
  return [{ ...expense, created_at: trip.created_at }];
}

async function readDemo(): Promise<Record<string, TripExpense[]>> {
  const saved = await AsyncStorage.getItem(demoKey);
  return saved ? JSON.parse(saved) as Record<string, TripExpense[]> : {};
}

async function getDemoExpenses(trip: Trip) {
  return (await readDemo())[trip.id] ?? defaultExpenses(trip);
}

export function getTripExpenses(trip: Trip): Promise<TripExpense[]> {
  if (supabase) return callRpc('salo_get_trip_expenses', { p_trip_id: trip.id });

  return getDemoExpenses(trip).then((expenses) => {
    if (trip.viewer_role === 'organizer') return expenses;
    return expenses
      .filter((expense) => expense.payer_member_id === trip.viewer_member_id ||
        expense.shares.some((share) => share.member_id === trip.viewer_member_id))
      .map((expense) => ({
        ...expense, shares: expense.shares.filter((share) => share.member_id === trip.viewer_member_id),
      }));
  });
}

export function addTripExpense(trip: Trip, input: NewTripExpense): Promise<TripExpense> {
  if (supabase) {
    return callRpc('salo_add_trip_expense', {
      p_trip_id: trip.id,
      p_title: input.title,
      p_payer_member_id: input.payerId,
      p_total_centavos: input.total,
      p_member_ids: input.memberIds,
      p_exact_centavos: input.exact,
      p_request_id: input.requestId,
    });
  }

  const operation = pendingWrite.then(async () => {
    const latest = await getTrip(trip.id);
    if (latest.viewer_role !== 'organizer') throw new Error('Only the trip organizer can add expenses.');
    const cached = await readDemo();
    const entries = cached[trip.id] ?? defaultExpenses(latest);
    const duplicate = entries.find((entry) => entry.id === input.requestId);
    const expense = makeExpense(latest, input);
    if (duplicate) {
      if (duplicate.title !== expense.title || duplicate.payer_member_id !== expense.payer_member_id ||
          duplicate.total_centavos !== expense.total_centavos ||
          JSON.stringify(duplicate.shares) !== JSON.stringify(expense.shares)) {
        throw new Error('This request already belongs to another expense.');
      }
      return duplicate;
    }

    await AsyncStorage.setItem(demoKey, JSON.stringify({ ...cached, [trip.id]: [expense, ...entries] }));
    return expense;
  });
  pendingWrite = operation.catch(() => undefined);
  return operation;
}

export function calculateTripCloseout(trip: Trip, expenses: TripExpense[]): TripCloseout {
  const booked = trip.status === 'booked';
  const organizer = trip.members.find((member) => member.role === 'organizer');
  const contributionsReceived = trip.shares.reduce(
    (sum, share) => sum + (share.member_id === organizer?.id ? 0 : share.confirmed_centavos),
    0,
  );
  const members = trip.members.map((member) => {
    const share = trip.shares.find((entry) => entry.member_id === member.id);
    const organizerRole = member.id === organizer?.id;
    const bookingShare = booked ? (share?.amount_centavos ?? 0) : 0;
    const bookingFronted = booked && organizerRole ? trip.target_centavos : 0;
    const expenseShare = expenses.reduce((sum, expense) => sum +
      (expense.shares.find((entry) => entry.member_id === member.id)?.amount_centavos ?? 0), 0);
    const expenseFronted = expenses.reduce((sum, expense) =>
      sum + (expense.payer_member_id === member.id ? expense.total_centavos : 0), 0);
    const sent = organizerRole ? 0 : (share?.confirmed_centavos ?? 0);
    const received = organizerRole ? contributionsReceived : 0;

    return {
      member_id: member.id,
      display_name: member.display_name,
      booking_share_centavos: bookingShare,
      expense_share_centavos: expenseShare,
      booking_fronted_centavos: bookingFronted,
      expense_fronted_centavos: expenseFronted,
      contributions_sent_centavos: sent,
      contributions_received_centavos: received,
      balance_centavos: bookingFronted + expenseFronted + sent - bookingShare - expenseShare - received,
    };
  });

  return {
    trip_id: trip.id,
    booking_booked: booked,
    booking_cost_centavos: booked ? trip.target_centavos : 0,
    expenses_total_centavos: expenses.reduce((sum, expense) => sum + expense.total_centavos, 0),
    members: trip.viewer_role === 'organizer'
      ? members
      : members.filter((member) => member.member_id === trip.viewer_member_id),
  };
}

export async function getTripCloseout(trip: Trip): Promise<TripCloseout> {
  if (supabase) return callRpc('salo_trip_closeout', { p_trip_id: trip.id });
  return calculateTripCloseout(trip, await getDemoExpenses(trip));
}
