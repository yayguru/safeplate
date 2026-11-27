import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, kitchenNote, cleanAllergens } from '../worker/src/allergens';
import { shareBase, tipFor, totals, toMilli } from '../worker/src/money';

test('verdict: contains beats diet beats traces', () => {
  const dish = { allergens: ['peanuts', 'soy'], traces: ['sesame'], tags: ['vegan'] };
  assert.equal(evaluate(dish, { avoid: [], diets: [] }).verdict, 'safe');
  assert.equal(evaluate(dish, { avoid: ['sesame'], diets: [] }).verdict, 'traces');
  assert.deepEqual(evaluate(dish, { avoid: ['peanuts', 'sesame'], diets: [] }).hits, ['peanuts']);
  assert.equal(evaluate(dish, { avoid: ['peanuts'], diets: [] }).verdict, 'contains');
  assert.equal(evaluate({ allergens: [], traces: ['milk'], tags: [] }, { avoid: ['milk'], diets: ['vegan'] }).verdict, 'diet');
});

test('vegetarian accepts vegan dishes; no-alcohol flags alcohol tag', () => {
  assert.equal(evaluate({ allergens: [], traces: [], tags: ['vegan'] }, { avoid: [], diets: ['vegetarian'] }).verdict, 'safe');
  assert.equal(evaluate({ allergens: [], traces: [], tags: ['vegan', 'alcohol'] }, { avoid: [], diets: ['no-alcohol'] }).verdict, 'diet');
});

test('passport input is whitelisted and de-duplicated', () => {
  assert.deepEqual(cleanAllergens(['milk', 'milk', 'plutonium', 3, 'eggs']), ['eggs', 'milk']);
  assert.deepEqual(kitchenNote([{ avoid: ['milk'], diets: [] }, { avoid: ['peanuts', 'milk'], diets: [] }]), ['milk', 'peanuts']);
});

test('money: integer milli-Pi, splits never exceed what is owed', () => {
  assert.equal(toMilli(0.1 + 0.2), 300);
  const lines = [{ added_by: 'a', price_milli: 10000, qty: 1 }, { added_by: 'b', price_milli: 6333, qty: 3 }];
  assert.equal(totals(lines, []).total, 28999);
  assert.equal(shareBase('mine', 'a', lines, []), 10000);
  assert.equal(shareBase('mine', 'b', lines, []), 18999);
  assert.equal(shareBase('equal', 'a', lines, [], 3), 9667);
  assert.equal(shareBase('full', 'a', lines, []), 28999);
  const shares = [{ uid: 'a', base_milli: 10000, status: 'paid' }, { uid: 'b', base_milli: 15000, status: 'approved' }];
  assert.equal(shareBase('full', 'c', lines, shares), 3999);
  assert.equal(shareBase('mine', 'a', lines, shares), 0);
  assert.equal(shareBase('equal', 'c', lines, shares, 2), 3999); // capped by outstanding
  assert.equal(tipFor(10000, 10), 1000);
  assert.equal(tipFor(10000, 37), 0); // only preset tips
});
