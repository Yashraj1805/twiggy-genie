import assert from 'node:assert/strict';
import test from 'node:test';

process.env.DB_PATH = ':memory:';
const { searchRestaurants } = await import('./dist/core/restaurants.js');
const { db } = await import('./dist/db/client.js');
const user = { city: 'Delhi', lat: 28.61, lng: 77.21, diet: 'nonveg', allergens: '[]' };
const search = (filters, profile) => searchRestaurants({ ...user, ...profile }, filters);
const dishes = results => results.flatMap(r => r.matching_dishes);

test('Delhi item and cuisine searches', () => {
  const chicken = search({ query: 'Chicken' });
  assert.ok(chicken.length);
  assert.deepEqual(search({ cuisine: 'Chicken' }), chicken);
  assert.ok(dishes(chicken).every(d => /chicken/i.test(d.name)));
  assert.deepEqual(search({ query: 'Chicken Biryani' }), []);
  assert.ok(search({ cuisine: 'Indian' }).some(r => /North Indian/i.test(r.cuisine)));
  const rolls = search({ query: 'Chicken Kathi Roll' });
  assert.ok(rolls.length);
  for (const r of rolls) for (const d of r.matching_dishes) {
    assert.match(d.name, /Chicken Kathi Roll/i);
    assert.equal(d.price, db.prepare('SELECT price FROM dishes WHERE id=? AND restaurant_id=?').get(d.id, r.id).price);
  }
});

test('diet, allergens and dish constraints', () => {
  for (const diet of ['veg', 'jain']) assert.deepEqual(search({ query: 'Chicken' }, { diet }), []);
  assert.deepEqual(search({ query: 'Chicken Kathi Roll' }, { allergens: '["gluten"]' }), []);
  const results = search({ minSpiceLevel: 2, maxDishPrice: 299, maxDishPrepMinutes: 30, maxEtaMinutes: 90 });
  assert.ok(results.length);
  assert.ok(results.every(r => r.eta_minutes <= 90));
  assert.ok(dishes(results).every(d => d.price < 300 && d.spice_level >= 2 && d.prep_minutes <= 30));
  assert.deepEqual(search({ maxEtaMinutes: 1 }), []);
});
