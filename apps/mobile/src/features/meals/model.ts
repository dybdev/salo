import { equalShare } from './split';

export type MealSplit = 'equal' | 'itemized';

export type MealDish = {
  id: string;
  name: string;
  cents: number;
  participants: string[];
};

export type Meal = {
  id: string;
  title: string;
  occasion: string;
  participants: string[];
  payer: string;
  mode: MealSplit;
  totalCents: number;
  dishes: MealDish[];
};

export const you = 'You';

export const demoMeal: Meal = {
  id: 'saturday-kainan',
  title: 'Saturday kainan',
  occasion: 'Dinner',
  participants: [you, 'Jules', 'Ana', 'Nico'],
  payer: 'Jules',
  mode: 'equal',
  totalCents: 184000,
  dishes: [
    { id: 'sisig', name: 'Sizzling sisig', cents: 64000, participants: ['Jules', 'Nico'] },
    { id: 'inasal', name: 'Chicken inasal', cents: 58000, participants: [you, 'Ana'] },
    { id: 'rice', name: 'Garlic rice', cents: 36000, participants: [you, 'Jules', 'Ana', 'Nico'] },
    { id: 'tea', name: 'Iced tea', cents: 26000, participants: [you, 'Jules', 'Ana', 'Nico'] },
  ],
};

export function mealShare(meal: Meal, person = you): number {
  if (meal.mode === 'equal') {
    return equalShare(meal.totalCents, meal.participants, person);
  }

  return meal.dishes.reduce(
    (total, dish) => total + equalShare(dish.cents, dish.participants, person),
    0,
  );
}
