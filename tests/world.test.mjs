import { test } from 'node:test';
import assert from 'node:assert/strict';
import { START_DECK, RARITY } from '../src/config.js';
import { newState, addTile, availablePlacementSlots, claimFields, drawCard, inBounds, placeCells, placeHand, placeInitialBotCards, returnHand, migrateState, moveTile, undoMove, shuffleDeck, tileProduction, updateProduction, useJoker } from './helpers.mjs';

test('new worlds start without random landscape in the player territory', () => {
  for (const size of [32, 64]) {
    const state = newState(size);
    placeInitialBotCards(state);
    const playerTiles = Object.values(state.tiles).filter(tile => tile.owner !== 'bot');
    assert.deepEqual(playerTiles.map(tile => [tile.type, tile.x, tile.y]), [
      ['rathaus', 0, 0], ['wachturm', 1, 0],
    ]);
    assert.equal(state.influenceSize, 8);
    const botHall = state.tiles[`${size - 8},${size - 8}`];
    assert.equal(botHall.type, 'rathaus');
    assert.equal(botHall.owner, 'bot');
  }
});

test('loading an existing world preserves its landscape tiles', () => {
  const state = newState(32);
  const tile = structuredClone(addTile(state, 'gras', -3, -3));
  const loaded = JSON.parse(JSON.stringify(state));
  migrateState(loaded);
  assert.deepEqual(loaded.tiles['-3,-3'], tile);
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

test('purchased fields are empty and preserve existing tiles and slots', () => {
  const state = newState();
  const original = structuredClone(state.tiles);
  const slots = structuredClone(state.specialSlots);
  state.research.completed = true;
  assert.equal(claimFields(state, [{ x: 4, y: 0 }, { x: 5, y: 0 }]), true);
  assert.deepEqual(state.tiles, original);
  assert.deepEqual(state.specialSlots, slots);
  assert.equal(state.gold, 80);
  assert.ok(placeCells(state).some(([x, y]) => x === 5 && y === 0));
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
  loaded.tileSlots['0,0'] = ['siedlung'];
  assert.ok(placeHand(loaded, 0, 0));
  assert.equal(loaded.tiles['0,0'].rarity, 'epic');
  drawCard(loaded);
  assert.equal(loaded.handRarity, 'rare');
  assert.equal(migrateState(loaded), true);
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
