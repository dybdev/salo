import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { createURL } from 'expo-linking';
import { fixtureTrip, makeDemoTrip, addDemoPayment, resolveDemoPayment, sampleTripId } from './demo-ledger';
import type { Invite, Method, NewTrip, Payment, Trip, TripSummary, Wallet, WalletProvider } from './types';
import { supabase } from '@/lib/supabase';

const demoKey = 'salo.demo.trips.v1';
let writes: Promise<unknown> = Promise.resolve();

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Connect Salo to Supabase to continue.');
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

async function readDemo(): Promise<Trip[]> {
  const cached = await AsyncStorage.getItem(demoKey);
  return cached ? JSON.parse(cached) as Trip[] : [fixtureTrip()];
}

function writeDemo<T>(change: (trips: Trip[]) => { trips: Trip[]; result: T }): Promise<T> {
  const operation = writes.then(async () => {
    const update = change(await readDemo());
    await AsyncStorage.setItem(demoKey, JSON.stringify(update.trips));
    return update.result;
  });
  writes = operation.catch(() => undefined);
  return operation;
}

export async function listTrips(): Promise<TripSummary[]> {
  return supabase ? rpc('salo_list_trips') : readDemo();
}

export async function getTrip(id: string): Promise<Trip> {
  if (supabase) return rpc('salo_get_trip', { p_trip_id: id });
  const trip = (await readDemo()).find(item => item.id === id);
  if (!trip) throw new Error('This trip is unavailable.');
  return trip;
}

export async function createTrip(input: NewTrip) {
  if (supabase) return rpc<Trip>('salo_create_trip', {
    p_name: input.name, p_booking_name: input.booking, p_target_centavos: input.targetCentavos,
    p_due_on: input.dueOn, p_members: input.members,
  });
  const trip = makeDemoTrip(input, randomUUID(), new Date().toISOString());
  return writeDemo(trips => ({ trips: [trip, ...trips], result: trip }));
}

export async function createInvite(tripId: string, memberId: string, email: string) {
  return rpc<Invite>('salo_create_invite', { p_trip_id: tripId, p_member_id: memberId, p_expected_email: email });
}

export function inviteUrl(token: string) {
  const origin = process.env.EXPO_PUBLIC_INVITE_ORIGIN?.replace(/\/+$/, '');
  return origin ? `${origin}/invite/${token}` : createURL(`invite/${token}`);
}

export async function claimInvite(token: string) {
  return rpc<Trip>('salo_claim_invite', { p_token: token });
}

export async function reportPayment(tripId: string, shareId: string, amount: number, method: Method, key: string) {
  if (supabase) return rpc<Payment>('salo_report_payment', {
    p_share_id: shareId, p_amount_centavos: amount, p_method: method, p_request_id: key,
  });
  return writeDemo(trips => {
    const trip = trips.find(item => item.id === tripId);
    if (!trip) throw new Error('This trip is unavailable.');
    const result = addDemoPayment(trip, { shareId, amount, method, id: key, now: new Date().toISOString() });
    return { trips: trips.map(item => item.id === tripId ? result.trip : item), result: result.payment };
  });
}

export async function resolvePayment(tripId: string, paymentId: string, status: 'confirmed' | 'rejected') {
  if (supabase) return rpc(status === 'confirmed' ? 'salo_confirm_payment' : 'salo_reject_payment', {
    p_payment_id: paymentId,
  });
  return writeDemo(trips => {
    const trip = trips.find(item => item.id === tripId);
    if (!trip) throw new Error('This trip is unavailable.');
    const result = resolveDemoPayment(trip, paymentId, status, new Date().toISOString());
    return { trips: trips.map(item => item.id === tripId ? result : item), result };
  });
}

export async function markBooked(id: string) {
  if (supabase) return rpc<Trip>('salo_mark_booked', { p_trip_id: id });
  return writeDemo(trips => {
    const trip = trips.find(item => item.id === id);
    if (!trip || trip.remaining_centavos > 0) throw new Error('Confirm the remaining contributions first.');
    const booked: Trip = { ...trip, status: 'booked' };
    return { trips: trips.map(item => item.id === id ? booked : item), result: booked };
  });
}

export function listWallets() {
  return rpc<Wallet[]>('salo_list_wallets');
}

export function saveWallet(provider: WalletProvider, recipient: string, hint: string, path: string | null) {
  return rpc<Wallet>('salo_save_wallet', { p_provider: provider, p_recipient_name: recipient, p_account_hint: hint || null, p_qr_path: path });
}

export function deleteWallet(provider: WalletProvider) {
  return rpc('salo_delete_wallet', { p_provider: provider });
}

export async function getQrUrl(path: string) {
  if (!supabase) throw new Error('This QR is unavailable.');
  const { data, error } = await supabase.storage.from('wallet-qrs').createSignedUrl(path, 5 * 60);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export function demoReset() {
  return writeDemo(() => ({ trips: [fixtureTrip()], result: sampleTripId }));
}
