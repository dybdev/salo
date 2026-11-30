import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authDestination, normalizedEmail, normalizedPhone, readOAuthCode, validPassword } from '../src/features/auth/inputs.ts';

test('authentication returns to internal trip routes and rejects external destinations', () => {
  assert.equal(authDestination('/invite/abcd'), '/invite/abcd');
  assert.equal(authDestination('/trip/la-union/expenses'), '/trip/la-union/expenses');
  for (const next of ['//example.test', '/trip/../settings', '/invite/%2f%2fexample.test', '/auth/callback']) {
    assert.equal(authDestination(next), '/');
  }
});

test('OAuth code is read only from the configured app callback', () => {
  const callback = 'salo-staging://auth/callback';
  assert.equal(readOAuthCode(`${callback}?code=sample`, callback), 'sample');
  assert.equal(readOAuthCode('salo://auth/callback?code=sample', callback), null);
  assert.equal(readOAuthCode('salo-staging://auth/other?code=sample', callback), null);
});

test('account inputs support Philippine numbers and enforce the password byte limit', () => {
  assert.equal(normalizedEmail('  Member@Example.test  '), 'member@example.test');
  assert.equal(normalizedPhone('0917 123 4567'), '+639171234567');
  assert.equal(normalizedPhone('+63 (917) 123-4567'), '+639171234567');
  assert.equal(normalizedPhone('09171234567x'), null);
  assert.equal(validPassword('password'.repeat(9)), true);
  assert.equal(validPassword('é'.repeat(36)), true);
  assert.equal(validPassword('é'.repeat(37)), false);
});
