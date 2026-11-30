import { toCentavos } from '@/lib/money';

export function parsePesos(amount: string): number | null {
  const value = amount.trim();
  if (value.includes(',') && !/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(value)) return null;
  return toCentavos(value.replace(/,/g, ''));
}

export function readParticipants(names: string): string[] | null {
  const people = ['You', ...names.split(',').map((name) => name.trim()).filter(Boolean)];
  const keys = new Set(people.map((name) => name.toLocaleLowerCase('en-PH')));
  return keys.size === people.length && people.length > 1 ? people : null;
}

export function equalShare(totalCents: number, participants: string[], person: string): number {
  const position = participants.indexOf(person);
  if (position === -1) return 0;
  const centsPerPerson = Math.floor(totalCents / participants.length);
  const extraCents = totalCents % participants.length;
  return centsPerPerson + (position < extraCents ? 1 : 0);
}

export function entryId(): string {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
