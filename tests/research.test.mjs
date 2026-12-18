import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PACKS, PRODUCTION_INTERVAL, RESEARCH_COST, RESEARCH_DURATION } from '../src/config.js';
import { advanceFreeDeck, addTile, canStartPack, claimFreeDeck, claimFields, deckCapacity, maxStartablePacks, migrateState, newState, productionClusters, productionRates, startDeckCapacityResearch, startFreeDeckResearch, startPack, startPackResearch, startResearch, tileProduction, updateProduction } from './helpers.mjs';

test('the town hall enables research without a school, including offline ticks', () => {
  const s = newState();
  s.productionAt = 0;
  assert.equal(productionRates(s).forschung, 1);
  updateProduction(s, PRODUCTION_INTERVAL * RESEARCH_COST - 1);
  assert.equal(s.resources.forschung, RESEARCH_COST - 1);
  assert.equal(startResearch(s, PRODUCTION_INTERVAL * RESEARCH_COST - 1), false);
  updateProduction(s, PRODUCTION_INTERVAL * RESEARCH_COST);
  assert.equal(startResearch(s, PRODUCTION_INTERVAL * RESEARCH_COST), true);
  assert.equal(s.resources.forschung, 0);
});

test('schools require neighboring houses and produce research without changing gold', () => {
  const s = newState();
  s.tiles = {};
  const school = addTile(s, 'schule', 0, 0, 'uncommon');
  assert.equal(tileProduction(s, school).base.forschung, 0);
  assert.equal(tileProduction(s, school).supply.active, false);
  assert.deepEqual(productionClusters(s), []);
  const house = addTile(s, 'haus', 1, 1, 'rare');
  assert.equal(tileProduction(s, school).base.forschung, 4);
  assert.equal(tileProduction(s, school).bonus.forschung, 2);
  assert.equal(productionRates(s).forschung, 6);
  assert.equal(productionRates(s).gold, 0);
  assert.ok(productionClusters(s).some(cluster => cluster.resource === 'forschung' && cluster.tiles.includes(school) && cluster.tiles.includes(house)));
  s.productionAt = 0;
  updateProduction(s, 200000);
  assert.equal(s.resources.forschung, 120, 'research has no storage cap');
  delete s.tiles['1,1'];
  updateProduction(s, 210000);
  assert.equal(s.resources.forschung, 120);
  assert.ok(PACKS.humancity.weights.schule > 0);
});

test('research costs points once, completes offline and persists through migration', () => {
  const s = newState();
  delete s.resources.forschung;
  delete s.research;
  assert.equal(migrateState(s, 1000), true);
  assert.equal(s.resources.forschung, 0);
  assert.deepEqual(s.research, { completed: false, endsAt: null });
  s.resources.forschung = RESEARCH_COST - 1;
  assert.equal(startResearch(s, 1000), false);
  s.resources.forschung = RESEARCH_COST + 10;
  assert.equal(startResearch(s, 1000), true);
  assert.equal(s.resources.forschung, 10);
  assert.equal(startResearch(s, 1000), false);
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded, 1000);
  updateProduction(loaded, 1000 + RESEARCH_DURATION - 1);
  assert.equal(loaded.research.completed, false);
  updateProduction(loaded, 1000 + RESEARCH_DURATION);
  assert.deepEqual(loaded.research, { completed: true, endsAt: null });
  assert.equal(startResearch(loaded, 1000 + RESEARCH_DURATION), false);
});

test('both map sizes require sequential research before field buying and joker-pack crafting', () => {
  for (const size of [32, 64]) {
    const s = newState(size);
    s.resources.forschung = 200;
    Object.assign(s.resources, { holz: 100, korn: 100, werkzeug: 100 });
    assert.equal(claimFields(s, [{ x: 4, y: 0 }]), false);
    assert.equal(startPackResearch(s, 1000), false);
    assert.equal(canStartPack(s, 'gebiet'), false);
    assert.equal(maxStartablePacks(s, 'gebiet'), 0);
    assert.equal(startPack(s, 'gebiet', 1000), false);
    assert.equal(startResearch(s, 1000), true);
    updateProduction(s, 1000 + RESEARCH_DURATION);
    assert.equal(claimFields(s, [{ x: 4, y: 0 }]), true);
    assert.equal(startPackResearch(s, 1000 + RESEARCH_DURATION), true);
    assert.equal(startPack(s, 'gebiet'), false);
    const loaded = JSON.parse(JSON.stringify(s));
    migrateState(loaded, 1000);
    updateProduction(loaded, 1000 + 2 * RESEARCH_DURATION);
    assert.equal(loaded.packResearch.completed, true);
    assert.equal(startPack(loaded, 'gebiet', 1000 + 2 * RESEARCH_DURATION), true);
    assert.equal(loaded.crafting.at(-1).endsAt, 1000 + 2 * RESEARCH_DURATION + PACKS.gebiet.duration);
  }
});

test('deck capacity upgrades increase the limit sequentially', () => {
  const s = newState();
  s.resources.forschung = 500;
  assert.equal(deckCapacity(s), 6);
  assert.equal(startDeckCapacityResearch(s, 1, 1000), false);
  assert.equal(startDeckCapacityResearch(s, 0, 1000), true);
  updateProduction(s, 1000 + 20 * 60 * 1000);
  assert.equal(deckCapacity(s), 8);
  assert.equal(startDeckCapacityResearch(s, 1, 1000 + 20 * 60 * 1000), true);
  updateProduction(s, 1000 + 50 * 60 * 1000);
  assert.equal(deckCapacity(s), 10);
});

test('free deck arrives after active 24 hours and fast research changes it to 10 hours', () => {
  const s = newState();
  assert.equal(advanceFreeDeck(s, 24 * 60 * 60 * 1000 - 1), false);
  assert.equal(s.freeDeckReady, false);
  assert.equal(advanceFreeDeck(s, 1), true);
  assert.equal(s.freeDeckReady, true);
  s.deck = [];
  s.deckRarities = [];
  s.hand = null;
  const cards = claimFreeDeck(s);
  assert.equal(cards.length, 6);
  assert.equal(s.freeDeckReady, false);

  s.resources.forschung = 200;
  assert.equal(startFreeDeckResearch(s, 1000), true);
  updateProduction(s, 1000 + 30 * 60 * 1000);
  assert.equal(s.freeDeckResearch.completed, true);
  assert.equal(advanceFreeDeck(s, 10 * 60 * 60 * 1000), true);
  s.deck = [];
  s.deckRarities = [];
  s.hand = null;
  assert.equal(claimFreeDeck(s).length, 6);
});
