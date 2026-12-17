import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PACKS } from '../src/config.js';
import { activateGuard, addTile, fortifyTile, migrateState, newState, productionClusters, productionRates, productionWorkStatuses, tileProduction, updateProduction } from './helpers.mjs';

function world() {
  const s = newState();
  s.tiles = {};
  s.productionAt = 0;
  s.resources.eisen = 0;
  s.resources.waffen = 0;
  return s;
}

test('forge work status uses next tick iron production and available weapon capacity', () => {
  const s = world();
  const forge = addTile(s, 'waffenschmiede', 0, 0);
  const smelter = addTile(s, 'eisenschmelze', 3, 0);
  assert.equal(productionWorkStatuses(s).has(forge), false);
  assert.equal(productionWorkStatuses(s).get(smelter), 'inactive');
  addTile(s, 'eisenmine', 3, 1);
  addTile(s, 'eisenmine', 4, 1);
  assert.equal(productionWorkStatuses(s).get(smelter), 'active');
  assert.equal(productionWorkStatuses(s).has(forge), false);
  s.resources.eisen = 1;
  assert.equal(productionWorkStatuses(s).get(forge), 'active');
  s.resources.waffen = 100;
  assert.equal(productionWorkStatuses(s).has(forge), false);
  s.resources.eisen = 100;
  assert.equal(productionWorkStatuses(s).has(smelter), false);
});

test('smelter requires two mines including diagonals and applies rarity bonuses', () => {
  const s = world();
  const smelter = addTile(s, 'eisenschmelze', 0, 0, 'uncommon');
  addTile(s, 'eisenmine', 1, 0, 'rare');
  assert.equal(tileProduction(s, smelter).base.eisen, 0);
  assert.equal(productionClusters(s).length, 0);
  addTile(s, 'eisenmine', 1, 1);
  assert.equal(tileProduction(s, smelter).base.eisen, 8);
  assert.equal(tileProduction(s, smelter).bonus.eisen, 2);
  assert.equal(productionRates(s).eisen, 10);
  assert.equal(productionClusters(s)[0].resource, 'eisen');
});

test('forge spends five iron per weapon and respects available stock and capacity', () => {
  const s = world();
  addTile(s, 'waffenschmiede', 0, 0, 'rare');
  s.resources.eisen = 12;
  updateProduction(s, 10000);
  assert.equal(s.resources.eisen, 2);
  assert.equal(s.resources.waffen, 2);
  updateProduction(s, 20000);
  assert.equal(s.resources.eisen, 2);
  s.resources.eisen = 20;
  s.resources.waffen = 99;
  updateProduction(s, 30000);
  assert.equal(s.resources.eisen, 15);
  assert.equal(s.resources.waffen, 100);
  updateProduction(s, 40000);
  assert.equal(s.resources.eisen, 15);
});

test('offline production matches individual ticks including bottlenecks and full storage', () => {
  for (const [iron, weapons, mines, forges] of [[0, 0, 2, 1], [70, 95, 2, 3], [0, 0, 1, 2], [95, 0, 3, 0]]) {
    const s = world();
    s.resources.eisen = iron;
    s.resources.waffen = weapons;
    addTile(s, 'eisenschmelze', 0, 0);
    for (let i = 0; i < mines; i++) addTile(s, 'eisenmine', i - 1, 1);
    for (let i = 0; i < forges; i++) addTile(s, 'waffenschmiede', i + 2, 0);
    const offline = JSON.parse(JSON.stringify(s));
    for (let tick = 1; tick <= 150; tick++) updateProduction(s, tick * 10000);
    updateProduction(offline, 150 * 10000);
    assert.equal(offline.resources.eisen, s.resources.eisen);
    assert.equal(offline.resources.waffen, s.resources.waffen);
  }
});

test('old saves gain empty resources, retain existing protection and free tower protection', () => {
  const s = newState();
  delete s.resources.eisen;
  delete s.resources.waffen;
  const guard = s.tiles['1,0'];
  const house = addTile(s, 'haus', 1, 1);
  const protectedTile = addTile(s, 'feld', -2, -2);
  protectedTile.fortified = true;
  assert.equal(migrateState(s), true);
  assert.equal(s.resources.eisen, 0);
  assert.equal(s.resources.waffen, 0);
  assert.equal(fortifyTile(s, house), false);
  assert.equal(protectedTile.fortified, true);
  activateGuard(s, guard);
  assert.equal(house.fortified, true);
  assert.equal(s.resources.waffen, 0);
  assert.ok(['eisenmine', 'eisenschmelze', 'waffenschmiede'].every(id => PACKS.basis.weights[id] > 0));
});
