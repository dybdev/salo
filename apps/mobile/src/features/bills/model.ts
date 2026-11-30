import { shortDate } from '@/lib/money';
import { equalShare } from '../meals/split';

export type BillKind = 'rent' | 'electricity' | 'internet' | 'other';
export type Bill = {
  id: string;
  name: string;
  kind: BillKind;
  cents: number;
  dueDate: string;
  participants: string[];
  paidParticipants: string[];
};

export const roommateNames = ['You', 'Jules', 'Ana', 'Nico'];

export const demoBills: Bill[] = [
  { id: 'dorm-rent', name: 'Dorm rent', kind: 'rent', cents: 800000, dueDate: '2026-12-05', participants: roommateNames, paidParticipants: [] },
  { id: 'electricity', name: 'Electricity', kind: 'electricity', cents: 144000, dueDate: '2026-12-10', participants: roommateNames, paidParticipants: [] },
  { id: 'wifi', name: 'Wi-Fi', kind: 'internet', cents: 48000, dueDate: '2026-12-15', participants: roommateNames, paidParticipants: [] },
];

const monthFormat = new Intl.DateTimeFormat('en-PH', { month: 'long', timeZone: 'UTC' });

export function parseDate(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.test(value.trim());
  if (!match) return null;
  const date = new Date(value.trim() + 'T00:00:00Z');
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10) === value.trim() ? value.trim() : null;
}

export const dueLabel = shortDate;

export function monthLabel(value: string): string {
  return monthFormat.format(new Date(value + 'T00:00:00Z'));
}

export function localDate() {
  const today = new Date();
  const parts = [
    String(today.getFullYear()),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ];
  return parts.join('-');
}

export function billShare(bill: Bill, person = 'You'): number {
  return equalShare(bill.cents, bill.participants, person);
}

export function billStatus(bill: Bill, today: string): string {
  if (bill.paidParticipants.includes('You')) return 'Your share paid';
  if (bill.dueDate < today) return 'Overdue';
  if (bill.dueDate === today) return 'Due today';
  return 'Unpaid';
}
