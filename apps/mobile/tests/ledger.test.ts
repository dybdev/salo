import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { addDemoPayment, amountsForEqualSplit, fixtureTrip, resolveDemoPayment } from '../src/features/trips/demo-ledger.ts';
import { formatMoney, toCentavos } from '../src/lib/money.ts';

const now = '2026-11-27T13:00:00.000Z';

test('peso input is exact and formatted without dropping fractional centavos', () => {
  assert.equal(toCentavos('12.01'), 1201);
  assert.equal(toCentavos('0.1'), 10);
  assert.equal(toCentavos('1.001'), null);
  assert.equal(toCentavos('1e3'), null);
  assert.equal(toCentavos('0.00'), null);
  assert.equal(formatMoney(1200000), '₱12,000');
  assert.equal(formatMoney(1201), '₱12.01');
});

test('equal split preserves the total and allocates leftover centavos deterministically', () => {
  assert.deepEqual(amountsForEqualSplit(10000, 3), [3334, 3333, 3333]);
  assert.throws(() => amountsForEqualSplit(1, 4));
});

test('last ambag counts exactly once after recipient confirmation', () => {
  const trip = fixtureTrip();
  const input = { shareId: 'la-share-0', amount: 200000, method: 'maya' as const, id: 'payment-1', now };
  assert.equal(trip.confirmed_centavos, 1_000_000);
  const first = addDemoPayment(trip, input);
  assert.equal(first.payment.status, 'reported');
  assert.equal(first.trip.confirmed_centavos, 1_000_000);
  assert.equal(first.trip.status, 'collecting');
  assert.equal(addDemoPayment(first.trip, input).trip.payments.length, 6);
  const confirmed = resolveDemoPayment(first.trip, input.id, 'confirmed', now);
  assert.equal(confirmed.confirmed_centavos, 1_200_000);
  assert.equal(confirmed.status, 'funded');
  assert.equal(resolveDemoPayment(confirmed, input.id, 'confirmed', now).confirmed_centavos, 1_200_000);
});

test('partial reports reserve the remainder and rejected reports free it', () => {
  const trip = fixtureTrip();
  const input = { shareId: 'la-share-0', amount: 120000, method: 'gcash' as const, id: 'payment-1', now };
  const reported = addDemoPayment(trip, input).trip;
  assert.throws(() => addDemoPayment(reported, { ...input, id: 'payment-2', amount: 90000 }));
  const rejected = resolveDemoPayment(reported, input.id, 'rejected', now);
  assert.equal(rejected.confirmed_centavos, 1_000_000);
  assert.equal(addDemoPayment(rejected, { ...input, id: 'payment-2', amount: 90000 }).payment.status, 'reported');
});
