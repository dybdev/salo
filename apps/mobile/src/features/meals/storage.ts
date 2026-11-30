import { demoMeal, type Meal } from './model';
import { createLocalEntries } from './useLocalEntries';

export const useMeals = createLocalEntries<Meal>('salo.meals.v1', [demoMeal]);
