import type { Member, Method, NewTrip, Payment, Share, Trip, TripStatus } from './types';

export const sampleTripId = 'la-union';

export function bookingStatus(target: number, confirmed: number, booked: boolean): TripStatus {
  if (booked) return 'booked';
  return confirmed >= target ? 'funded' : 'collecting';
}

export function amountsForEqualSplit(total: number, people: number) {
  if (!Number.isSafeInteger(total) || total < 1 || !Number.isSafeInteger(people) || people < 1 || people > total) {
    throw new Error('Enter a valid amount for everyone in the booking.');
  }
  const base = Math.floor(total / people);
  const remainder = total % people;
  return Array.from({ length: people }, (_, index) => base + Number(index < remainder));
}

export function totalsForShare(share: Share, payments: Payment[]): Share {
  let confirmed = 0;
  let reported = 0;
  for (const payment of payments) {
    if (payment.share_id !== share.id) continue;
    if (payment.status === 'confirmed') confirmed += payment.amount_centavos;
    if (payment.status === 'reported') reported += payment.amount_centavos;
  }
  return { ...share, confirmed_centavos: confirmed, reported_centavos: reported, remaining_centavos: share.amount_centavos - confirmed };
}

export function withTripTotals(trip: Trip): Trip {
  const shares = trip.shares.map(share => totalsForShare(share, trip.payments));
  const confirmed = shares.reduce((sum, share) => sum + share.confirmed_centavos, 0);
  return {
    ...trip, shares, confirmed_centavos: confirmed, remaining_centavos: trip.target_centavos - confirmed,
    status: bookingStatus(trip.target_centavos, confirmed, trip.status === 'booked'),
  };
}

export function fixtureTrip(): Trip {
  const members: Member[] = ['Mika Santos', 'Ana Reyes', 'Jules Cruz', 'Nico Lim', 'Bea Flores', 'Carlo Tan']
    .map((display_name, index) => ({ id: `person-${index}`, display_name, role: index === 1 ? 'organizer' : 'member', claimed: true }));
  const shares = members.map((member, index) => ({
    id: `la-share-${index}`, member_id: member.id, display_name: member.display_name,
    amount_centavos: 200_000, confirmed_centavos: 0, reported_centavos: 0, remaining_centavos: 200_000,
  }));
  const stamp = '2026-11-27T10:00:00.000Z';
  const payments: Payment[] = shares.slice(1).map((share, index) => ({
    id: `sample-payment-${index}`, share_id: share.id, amount_centavos: 200_000,
    method: 'gcash', status: 'confirmed', created_at: stamp, resolved_at: stamp,
  }));
  return withTripTotals({
    id: sampleTripId, name: 'La Union weekend', booking_id: 'la-villa', booking_name: 'Villa booking',
    target_centavos: 1_200_000, due_on: '2026-12-04', confirmed_centavos: 0, remaining_centavos: 0,
    status: 'collecting', viewer_role: 'member', viewer_member_id: members[0].id, member_count: members.length,
    created_at: stamp, members, shares, payments, wallets: [
      { id: 'sample-gcash', provider: 'gcash', recipient_name: 'Ana Reyes', account_hint: null, qr_path: null },
      { id: 'sample-maya', provider: 'maya', recipient_name: 'Ana Reyes', account_hint: null, qr_path: null },
    ],
  });
}

export function makeDemoTrip(input: NewTrip, id: string, createdAt: string): Trip {
  const members: Member[] = ['Mika Santos', ...input.members].map((display_name, index) => ({
    id: `${id}-${index}`, display_name, role: index === 0 ? 'organizer' : 'member', claimed: index === 0,
  }));
  const amounts = amountsForEqualSplit(input.targetCentavos, members.length);
  return {
    id, name: input.name, booking_id: `${id}-booking`, booking_name: input.booking,
    target_centavos: input.targetCentavos, due_on: input.dueOn, status: 'collecting',
    viewer_role: 'organizer', viewer_member_id: members[0].id, member_count: members.length,
    confirmed_centavos: 0, remaining_centavos: input.targetCentavos, created_at: createdAt, members, payments: [], wallets: [],
    shares: members.map((member, index) => ({
      id: `${id}-share-${index}`, display_name: member.display_name, member_id: member.id,
      amount_centavos: amounts[index], confirmed_centavos: 0, reported_centavos: 0, remaining_centavos: amounts[index],
    })),
  };
}

export function addDemoPayment(trip: Trip, request: {
  shareId: string; amount: number; method: Method; id: string; now: string;
}): { trip: Trip; payment: Payment } {
  const existing = trip.payments.find(payment => payment.id === request.id);
  if (existing) {
    if (existing.share_id !== request.shareId || existing.amount_centavos !== request.amount || existing.method !== request.method) {
      throw new Error('This request already belongs to another payment.');
    }
    return { trip, payment: existing };
  }
  const share = trip.shares.find(item => item.id === request.shareId);
  if (!share || !Number.isSafeInteger(request.amount) || request.amount <= 0 ||
    request.amount > share.remaining_centavos - share.reported_centavos) {
    throw new Error('Enter an amount up to the unreported balance.');
  }
  const confirmed = trip.viewer_role === 'organizer';
  const payment: Payment = {
    id: request.id, share_id: request.shareId, amount_centavos: request.amount, method: request.method,
    status: confirmed ? 'confirmed' : 'reported', created_at: request.now, resolved_at: confirmed ? request.now : null,
  };
  return { trip: withTripTotals({ ...trip, payments: [...trip.payments, payment] }), payment };
}

export function resolveDemoPayment(trip: Trip, id: string, resolution: 'confirmed' | 'rejected', now: string) {
  const previous = trip.payments.find(payment => payment.id === id);
  if (!previous) throw new Error('This payment is unavailable.');
  if (previous.status === resolution) return trip;
  if (previous.status !== 'reported') throw new Error('This report has already been resolved.');
  return withTripTotals({ ...trip, payments: trip.payments.map(payment => payment.id === id
    ? { ...payment, status: resolution, resolved_at: now }
    : payment) });
}
