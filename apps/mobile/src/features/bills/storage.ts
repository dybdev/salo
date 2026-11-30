import { createLocalEntries } from '../meals/useLocalEntries';
import { type Bill, demoBills } from './model';

export const useBills = createLocalEntries<Bill>('salo.bills.v1', demoBills);
