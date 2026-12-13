import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addTile, availablePlacementSlots, claimCandidates, claimFields, fieldRerollCost, fieldSlots, inBotTerritory, migrateState, moveOptions, newState, paidFieldReroll, placeHand, placeInitialBotCards, playBotCards, rerollFieldSlots, runBotTurn, swapTiles, territoryCells, tileFitsField, useJoker } from '../src/logic.js';

test('new worlds guarantee compatible slots for both starter production chains', () => {
  for (const size of [32, 64]) {
    const state = newState(size);
    for (const [type, x, y] of [
      ['holzfaeller', -1, 0], ['wald', -2, 0], ['wald', -1, 1],
      ['windmuehle', 2, 0], ['feld', 2, 1], ['feld', 3, 0],
    ]) assert.ok(tileFitsField(state, type, x, y));
    for (const [x, y] of territoryCells(state)) {
      const slots = fieldSlots(state, x, y);
      assert.ok(slots.length >= 1 && slots.length <= 4);
    }
  }
});

test('field slots accept exact tile types and categories but reject incompatible placement', () => {
  const state = newState();
  state.hand = 'haus';
  state.tileSlots['3,3'] = ['siedlung'];
  assert.ok(tileFitsField(state, 'haus', 3, 3));
  assert.equal(tileFitsField(state, 'windmuehle', 3, 3), false);
  state.tileSlots['3,3'] = ['windmuehle'];
  assert.equal(tileFitsField(state, 'windmuehle', 3, 3), true);
  assert.equal(tileFitsField(state, 'wald', 3, 3), false);
});

test('player placement only accepts compatible free fields', () => {
  const state = newState();
  state.tiles = {};
  state.tileSlots = { '3,3': ['landschaft'] };
  state.hand = 'haus';
  assert.equal(availablePlacementSlots(state).some(([x, y]) => x === 3 && y === 3), false);
  assert.equal(placeHand(state, 3, 3), null);
  state.tileSlots['3,3'] = ['siedlung'];
  assert.ok(availablePlacementSlots(state).some(([x, y]) => x === 3 && y === 3));
  assert.ok(placeHand(state, 3, 3));
});

test('legacy saves preserve tiles and migrate compatible slots onto occupied fields', () => {
  const state = newState();
  state.tiles = {};
  const forest = addTile(state, 'wald', -3, -3);
  delete state.tileSlots;
  delete state.bot.tileSlots;
  const loaded = JSON.parse(JSON.stringify(state));
  migrateState(loaded);
  assert.deepEqual(loaded.tiles['-3,-3'], forest);
  assert.ok(fieldSlots(loaded, -3, -3).includes('wald'));
  assert.equal(migrateState(loaded), false);
});

test('migration removes legacy fertile fields and keeps slot rerolls', () => {
  const state = newState();
  state.fertileFields = { '3,3': true };
  state.fieldRerolls = { '3,3': 2 };
  assert.equal(migrateState(state), true);
  assert.equal('fertileFields' in state, false);
  assert.equal(state.fieldRerolls['3,3'], 2);
  assert.equal(fieldRerollCost(state, 3, 3), 60);
});

test('slot reroll joker changes an empty field and leaves invalid targets untouched', () => {
  const state = newState();
  state.tileSlots['3,3'] = ['wald'];
  state.discoveredSlotTypes = ['wald', 'feld', 'haus', 'windmuehle'];
  state.hand = 'joker_slot';
  assert.equal(useJoker(state, 0, 0), null);
  assert.equal(state.hand, 'joker_slot');
  const result = useJoker(state, 3, 3);
  assert.equal(result.kind, 'slots');
  assert.notDeepEqual(result.slots, ['wald']);
  assert.equal(state.hand, null);
});

test('paid rerolls increase independently per field, stop at 100 and survive reload', () => {
  const state = newState();
  state.gold = 1000;
  for (const cost of [20, 40, 60, 80, 100, 100]) {
    const before = [...fieldSlots(state, 3, 3)];
    const gold = state.gold;
    assert.equal(fieldRerollCost(state, 3, 3), cost);
    assert.equal(paidFieldReroll(state, 3, 3), true);
    assert.equal(state.gold, gold - cost);
    assert.notDeepEqual(fieldSlots(state, 3, 3), before);
  }
  assert.equal(fieldRerollCost(state, 3, 2), 20);
  const loaded = JSON.parse(JSON.stringify(state));
  migrateState(loaded);
  assert.equal(fieldRerollCost(loaded, 3, 3), 100);
  assert.equal(fieldRerollCost(loaded, 3, 2), 20);
  addTile(loaded, 'wald', 3, 3);
  assert.equal(paidFieldReroll(loaded, 3, 3), false);
  delete loaded.tiles['3,3'];
  assert.equal(fieldRerollCost(loaded, 3, 3), 100);
});

test('paid rerolls reject insufficient gold and invalid fields without changing state', () => {
  const state = newState();
  state.gold = 19;
  const before = structuredClone(state);
  assert.equal(paidFieldReroll(state, 3, 3), false);
  assert.deepEqual(state, before);
  state.gold = 100;
  const other = { x: state.bot.x, y: state.bot.y };
  for (const [x, y] of [[0, 0], [4, 0], [0.5, 0], [other.x, other.y]]) {
    assert.equal(paidFieldReroll(state, x, y), false);
    assert.equal(state.gold, 100);
  }
  assert.equal(state.fieldRerolls, undefined);
});

test('free joker rerolls leave the price of the field unchanged', () => {
  const state = newState();
  state.gold = 100;
  assert.equal(paidFieldReroll(state, 3, 3), true);
  state.hand = 'joker_slot';
  assert.equal(useJoker(state, 3, 3).kind, 'slots');
  assert.equal(fieldRerollCost(state, 3, 3), 40);
  assert.equal(state.gold, 80);
});

test('bot placement respects its territory field slots', () => {
  const state = newState();
  const cells = territoryCells(state, 'bot').filter(([x, y]) => !state.tiles[`${x},${y}`]);
  state.bot.tileSlots = Object.fromEntries(cells.map(([x, y]) => [`${x},${y}`, []]));
  const [x, y] = cells[0];
  state.bot.tileSlots[`${x},${y}`] = ['landschaft'];
  state.bot.deck = ['wald'];
  state.bot.deckRarities = ['common'];
  assert.equal(inBotTerritory(state, x, y), true);
  assert.equal(playBotCards(state), 1);
  assert.equal(state.tiles[`${x},${y}`].type, 'wald');
});

test('bot starter placement remains possible within its guaranteed slot layout', () => {
  const state = newState();
  placeInitialBotCards(state);
  const botTiles = Object.values(state.tiles).filter(tile => tile.owner === 'bot' && tile.type !== 'rathaus');
  assert.ok(botTiles.length > 0);
  assert.ok(botTiles.every(tile => tileFitsField(state, tile.type, tile.x, tile.y, 'bot')));
});

test('newly claimed fields receive slots for both territory owners', () => {
  const state = newState();
  state.research.completed = true;
  state.bot.research.completed = true;
  state.bot.gold = state.gold = 20;
  assert.equal(claimFields(state, [{ x: 4, y: 0 }]), true);
  assert.ok(fieldSlots(state, 4, 0).length >= 1);
  const botField = claimCandidates(state, 'bot')[0];
  assert.ok(botField);
  assert.equal(claimFields(state, [botField], 'bot'), true);
  assert.ok(fieldSlots(state, botField.x, botField.y, 'bot').length >= 1);
});

test('slot reroll joker can be used by the bot on an empty field', () => {
  const state = newState();
  const [x, y] = territoryCells(state, 'bot').find(([x, y]) => !state.tiles[`${x},${y}`]);
  state.bot.tileSlots[`${x},${y}`] = ['wald'];
  state.bot.discoveredSlotTypes = ['wald', 'feld', 'haus'];
  assert.equal(rerollFieldSlots(state, x, y, 'bot'), true);
  assert.notDeepEqual(fieldSlots(state, x, y, 'bot'), ['wald']);
});

test('bot rerolls a field only when its tile cards have no compatible placement', () => {
  const state = newState();
  const cells = territoryCells(state, 'bot').filter(([x, y]) => !state.tiles[`${x},${y}`]);
  state.bot.tileSlots = Object.fromEntries(cells.map(([x, y]) => [`${x},${y}`, ['siedlung']]));
  state.bot.deck = ['joker_slot', 'wald'];
  state.bot.deckRarities = ['rare', 'common'];
  state.bot.initialPlacementDone = true;
  state.bot.roundPending = true;
  assert.equal(runBotTurn(state, Date.now(), { manageEconomy: false }), true);
  assert.ok(Object.values(state.tiles).some(tile =>
    tile.owner === 'bot' && tile.type === 'wald' && tileFitsField(state, 'wald', tile.x, tile.y, 'bot')));
  assert.deepEqual(state.bot.deck, []);
});

test('moving and swapping tiles require compatible slots at every destination', () => {
  const state = newState();
  state.tiles = {};
  const mill = addTile(state, 'windmuehle', 0, 0);
  const house = addTile(state, 'haus', 1, 0);
  state.tileSlots['0,0'] = ['industrie'];
  state.tileSlots['1,0'] = ['siedlung'];
  state.tileSlots['2,0'] = ['siedlung'];
  assert.equal(moveOptions(state, mill).moves.some(move => move.x === 2 && move.y === 0), false);
  assert.equal(moveOptions(state, mill).swaps.some(swap => swap.tile === house), false);
  state.tileSlots['1,0'] = ['industrie', 'siedlung'];
  state.tileSlots['0,0'] = ['industrie', 'siedlung'];
  assert.ok(moveOptions(state, mill).swaps.some(swap => swap.tile === house));
  assert.ok(swapTiles(state, mill, house));
  assert.equal(state.tiles['1,0'], mill);
  assert.equal(state.tiles['0,0'], house);
});
