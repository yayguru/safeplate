// The 14 allergens EU Regulation 1169/2011 requires restaurants to declare,
// plus diet tags. Codes are stable; labels live in the frontend i18n table.
export const ALLERGENS = [
  'gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soy', 'milk',
  'nuts', 'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs',
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export const DIETS = ['vegan', 'vegetarian', 'no-alcohol', 'no-pork'] as const;
export type Diet = (typeof DIETS)[number];

export type Verdict = 'safe' | 'traces' | 'contains' | 'diet';

export interface DishSafetyInput {
  allergens: string[];
  traces: string[];
  tags: string[]; // e.g. vegan, vegetarian, alcohol, pork, spicy
}
export interface Passport { avoid: string[]; diets: string[] }

export interface SafetyResult {
  verdict: Verdict;
  hits: string[];   // allergens from the passport the dish contains
  traceHits: string[];
  dietMiss: string[];
}

const ALLERGEN_SET = new Set<string>(ALLERGENS);
const DIET_SET = new Set<string>(DIETS);

export function cleanList(input: unknown, allowed: Set<string>): string[] {
  if (!Array.isArray(input)) return [];
  const out = new Set<string>();
  for (const v of input) if (typeof v === 'string' && allowed.has(v)) out.add(v);
  return [...out].sort();
}
export const cleanAllergens = (v: unknown) => cleanList(v, ALLERGEN_SET);
export const cleanDiets = (v: unknown) => cleanList(v, DIET_SET);

/** Worst verdict wins: contains > diet > traces > safe. */
export function evaluate(dish: DishSafetyInput, p: Passport): SafetyResult {
  const avoid = new Set(p.avoid);
  const hits = dish.allergens.filter((a) => avoid.has(a));
  const traceHits = dish.traces.filter((a) => avoid.has(a) && !hits.includes(a));
  const tags = new Set(dish.tags);
  const dietMiss: string[] = [];
  for (const d of p.diets) {
    if (d === 'vegan' && !tags.has('vegan')) dietMiss.push(d);
    else if (d === 'vegetarian' && !(tags.has('vegetarian') || tags.has('vegan'))) dietMiss.push(d);
    else if (d === 'no-alcohol' && tags.has('alcohol')) dietMiss.push(d);
    else if (d === 'no-pork' && tags.has('pork')) dietMiss.push(d);
  }
  let verdict: Verdict = 'safe';
  if (hits.length) verdict = 'contains';
  else if (dietMiss.length) verdict = 'diet';
  else if (traceHits.length) verdict = 'traces';
  return { verdict, hits, traceHits, dietMiss };
}

/** What the kitchen sees for a round: union of the senders' avoid lists (no names). */
export function kitchenNote(passports: Passport[]): string[] {
  const s = new Set<string>();
  for (const p of passports) for (const a of p.avoid) s.add(a);
  return [...s].sort();
}
