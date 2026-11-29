import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAND_TYPES, START_DECK, START_LAND_TILES, EXPANSION_LAND_TILES, RARITY } from '../src/config.js';
import { newState, addTile, availablePlacementSlots, drawCard, inBounds, placeCells, placeHand, expandWorld, returnHand, migrateState, moveTile, undoMove, shuffleDeck, tileProduction, updateProduction, useJoker } from '../src/logic.js';

test('new worlds spawn random landscape anywhere without replacing start buildings', t => {
  let seed = 42;
  t.mock.method(Math, 'random', () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
  const state = newState();
  assert.equal(state.size, 64);
  assert.equal(state.influenceSize, 8);
  const land = Object.values(state.tiles).filter(tile => LAND_TYPES.includes(tile.type));
  assert.equal(land.length, START_LAND_TILES);
  assert.equal(Object.keys(state.tiles).length, START_LAND_TILES + 3);
  assert.ok(land.every(tile => inBounds(state.influenceSize, tile.x, tile.y)));
  assert.ok(land.every(tile => !state.specialSlots[`${tile.x},${tile.y}`]));
  assert.ok(land.some(tile => ![[0, -1], [1, 0], [0, 1], [-1, 0]].some(([dx, dy]) => state.tiles[`${tile.x + dx},${tile.y + dy}`])));
  assert.equal(state.tiles['0,0'].type, 'rathaus');
  assert.equal(state.tiles['1,0'].type, 'wachturm');
  assert.equal(state.tiles['56,56'].type, 'rathaus');
  assert.equal(state.tiles['56,56'].owner, 'bot');
});

test('placement accepts any free cell within the player territory', () => {
  const state = newState();
  state.tiles = {};
  addTile(state, 'feld', 3, 0);
  state.deck = ['windmuehle'];
  assert.equal(drawCard(state), 'windmuehle');
  assert.ok(!placeCells(state).some(([x, y]) => x === 4 && y === 0));
  assert.equal(placeHand(state, 4, 0), null);
  assert.equal(placeHand(state, 3, 0), null);
  assert.deepEqual(availablePlacementSlots(state), placeCells(state));
  const gold = state.gold;
  const [x, y] = availablePlacementSlots(state)[0];
  assert.ok(placeHand(state, x, y));
  assert.equal(state.gold, gold);
});

test('expansion costs gold once and adds landscape only in the new area', () => {
  const state = newState();
  const camp = addTile(state, 'banditen', -3, -3);
  camp.target = { x: -3, y: -2 };
  const original = structuredClone(state.tiles);
  state.gold = 29;
  assert.equal(expandWorld(state), false);
  state.gold = 30;
  state.hand = 'wald';
  assert.equal(expandWorld(state), true);
  assert.equal(state.gold, 0);
  assert.equal(state.size, 64);
  assert.equal(state.influenceSize, 16);
  assert.equal(state.hand, 'wald');
  for (const [key, tile] of Object.entries(original)) assert.deepEqual(state.tiles[key], tile);
  const added = Object.entries(state.tiles).filter(([key]) => !original[key]).map(([, tile]) => tile);
  assert.equal(added.length, EXPANSION_LAND_TILES);
  assert.ok(added.every(tile => LAND_TYPES.includes(tile.type) && !inBounds(8, tile.x, tile.y) && tile.x >= -4 && tile.x < 12 && tile.y >= -4 && tile.y < 12));
  assert.ok(added.every(tile => !state.specialSlots[`${tile.x},${tile.y}`]));
  assert.equal(expandWorld(state), false);
});

test('every rarity can use all free cells, including the last one', () => {
  for (const rarity of Object.keys(RARITY)) {
    const state = newState();
    state.tiles = {};
    addTile(state, 'haus', 0, 0);
    state.deck = ['wald'];
    state.deckRarities = [rarity];
    drawCard(state);
    const slots = availablePlacementSlots(state);
    assert.equal(slots.length, 63);
    assert.equal(new Set(slots.map(cell => cell.join(','))).size, slots.length);
    assert.ok(slots.every(([x, y]) => inBounds(8, x, y) && !state.tiles[`${x},${y}`]));
    assert.ok(slots.some(([x, y]) => Math.abs(x) > 1 || Math.abs(y) > 1));
  }
  const state = newState();
  state.size = 2;
  delete state.playerOrigin;
  state.tiles = {};
  for (const [x, y] of [[-1, -1], [0, -1], [-1, 0]]) addTile(state, 'gras', x, y);
  state.deck = ['wald'];
  state.deckRarities = ['common'];
  drawCard(state);
  assert.deepEqual(availablePlacementSlots(state), [[0, 0]]);
});

test('a card with no free cells can return and select slots when space is available', () => {
  const state = newState();
  state.size = 2;
  delete state.playerOrigin;
  state.tiles = {};
  for (const x of [-1, 0]) for (const y of [-1, 0]) addTile(state, 'gras', x, y);
  state.deck = ['gras'];
  state.deckRarities = ['rare'];
  assert.equal(drawCard(state), 'gras');
  assert.deepEqual(availablePlacementSlots(state), []);
  assert.equal(returnHand(state), true);
  assert.deepEqual(state.deck, ['gras']);
  assert.deepEqual(state.deckRarities, ['rare']);
  delete state.tiles['0,0'];
  drawCard(state);
  assert.deepEqual(availablePlacementSlots(state), [[0, 0]]);
});

test('starting decks contain six cards for both initial production chains', () => {
  const state = newState();
  assert.equal(state.deck.length, 6);
  for (const [type, count] of Object.entries(START_DECK)) {
    assert.equal(state.deck.filter(card => card === type).length, count);
  }
  assert.deepEqual(START_DECK, { wald: 2, feld: 2, holzfaeller: 1, windmuehle: 1 });
});

test('special slots avoid the start area and raise placed card rarity once', () => {
  const state = newState();
  const slots = Object.keys(state.specialSlots);
  assert.ok(slots.length > 0);
  for (const slot of slots) {
    const [x, y] = slot.split(',').map(Number);
    assert.ok(Math.max(Math.abs(x), Math.abs(y)) > 2 || Math.max(Math.abs(x - 1), Math.abs(y)) > 2);
  }
  state.tiles = {};
  state.specialSlots = { '3,1': true };
  addTile(state, 'gras', 3, 0);
  state.hand = 'windmuehle';
  state.handRarity = 'rare';
  state.handPlacementSlots = [[3, 1]];
  const result = placeHand(state, 3, 1);
  assert.equal(result.special, true);
  assert.equal(result.tile.rarity, 'epic');
  assert.deepEqual(state.specialSlots, {});
});

test('legacy saved placement restrictions are removed without changing hand or deck rarities', () => {
  const s = newState();
  s.tiles = {};
  s.deck = ['feld'];
  s.deckRarities = ['rare'];
  s.deckPlacementSlots = [[[0, 0]]];
  s.hand = 'haus';
  s.handRarity = 'epic';
  s.handPlacementSlots = [[1, 0]];
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded);
  assert.equal(loaded.handPlacementSlots, undefined);
  assert.equal(loaded.deckPlacementSlots, undefined);
  assert.equal(loaded.handRarity, 'epic');
  assert.deepEqual(loaded.deckRarities, ['rare']);
  assert.ok(placeHand(loaded, 0, 0));
  assert.equal(loaded.tiles['0,0'].rarity, 'epic');
  drawCard(loaded);
  assert.equal(loaded.handRarity, 'rare');
  assert.equal(migrateState(loaded), false);
});

test('free placement remains available after returning a card and shuffling', () => {
  const loaded = newState();
  loaded.tiles = {};
  loaded.deck = ['haus', 'feld'];
  loaded.deckRarities = ['common', 'rare'];
  drawCard(loaded);
  assert.equal(returnHand(loaded), true);
  assert.equal(shuffleDeck(loaded), true);
  while (loaded.deck[0] !== 'haus') {
    drawCard(loaded);
    returnHand(loaded);
  }
  drawCard(loaded);
  const [x, y] = availablePlacementSlots(loaded)[0];
  addTile(loaded, 'banditen', x, y);
  assert.equal(placeHand(loaded, x, y), null);
  assert.ok(placeHand(loaded, ...availablePlacementSlots(loaded)[0]));
});

test('expanding adds special slots only in the new area', () => {
  const state = newState();
  const before = { ...state.specialSlots };
  state.gold = 100;
  assert.equal(expandWorld(state), true);
  const added = Object.keys(state.specialSlots).filter(slot => !before[slot]);
  assert.ok(added.length > 0);
  for (const slot of added) assert.ok(!inBounds(8, ...slot.split(',').map(Number)));
});

test('fertile soil joker targets only free fields and persists with existing special slots', () => {
  const s = newState();
  s.tiles = {};
  s.specialSlots = { '0,0': true };
  s.quest = { id: 'joker', progress: 0, endsAt: Date.now() + 60000, reward: { resource: 'holz', amount: 30 } };
  addTile(s, 'feld', 1, 0);
  s.deck = ['joker_fruchtboden'];
  assert.equal(drawCard(s), 'joker_fruchtboden');
  for (const [x, y] of [[1, 0], [4, 0], [0.5, 0]]) assert.equal(useJoker(s, x, y), null);
  assert.equal(s.hand, 'joker_fruchtboden');
  assert.equal(useJoker(s, 0, 0).kind, 'fertile');
  assert.equal(s.hand, null);
  assert.equal(s.questLast.id, 'joker');
  assert.equal(s.specialSlots['0,0'], true);
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded);
  assert.equal(loaded.fertileFields['0,0'], true);
  loaded.hand = 'joker_fruchtboden';
  assert.equal(useJoker(loaded, 0, 0), null);
  assert.equal(loaded.hand, 'joker_fruchtboden');
});

test('fertile ground boosts windmills in normal and emergency production and stays with the field', () => {
  const s = newState();
  s.tiles = {};
  s.specialSlots = {};
  s.fertileFields = { '0,0': true };
  s.resources.korn = 0;
  s.gold = 300;
  const mill = addTile(s, 'windmuehle', 0, 0);
  const first = addTile(s, 'feld', 1, 0);
  assert.equal(tileProduction(s, mill).base.korn + tileProduction(s, mill).bonus.korn, 1.25);
  addTile(s, 'feld', 1, 1, 'rare');
  assert.equal(tileProduction(s, mill).base.korn + tileProduction(s, mill).bonus.korn, 7.5);
  s.productionAt = 0;
  updateProduction(s, 30000);
  assert.equal(s.resources.korn, 22.5);
  const move = moveTile(s, mill, -1, 0);
  assert.equal(tileProduction(s, mill).base.korn + tileProduction(s, mill).bonus.korn, 1);
  assert.equal(s.fertileFields['0,0'], true);
  assert.equal(undoMove(s, move), true);
  assert.equal(tileProduction(s, mill).base.korn + tileProduction(s, mill).bonus.korn, 7.5);
  s.hand = 'joker_loeschen';
  assert.equal(useJoker(s, 0, 0).kind, 'deleted');
  assert.equal(s.fertileFields['0,0'], true);
  assert.equal(tileProduction(s, first).base.korn, 0);
  addTile(s, 'banditen', 0, 0);
  assert.equal(s.fertileFields['0,0'], true);
});
