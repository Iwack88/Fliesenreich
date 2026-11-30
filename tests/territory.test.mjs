import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOT_TURN_INTERVAL, EXPANSION_COST, PRODUCTION_INTERVAL, RESEARCH_COST, RESEARCH_DURATION, RESEARCHED_EXPANSION_COST, START_DECK, START_GOLD, START_RESOURCES } from '../src/config.js';
import { activateGuard, addTile, advanceBotTurn, botProductionRates, botStorageCapacity, botTerritoryStatus, drawCard, expandWorld, inPlayerTerritory, migrateState, moveOptions, moveTile, newState as createState, pairValue, partnersOf, placeHand, placeInitialBotCards, playBotCards, planBandits, productionRates, runBotTurn, setBotDifficulty, startResearch, storageCapacity, tileProduction, updateBotProduction, useJoker, worldOrigin } from '../src/logic.js';

function newState(...args) {
  const state = createState(...args);
  state.bot.shop.offers = [{ card: 'joker_shop', price: 300, bought: false }];
  return state;
}

function fillBotTo(s, count) {
  const half = s.bot.size / 2;
  for (let x = s.bot.x - half; x < s.bot.x + half; x++) {
    for (let y = s.bot.y - half; y < s.bot.y + half; y++) {
      if (botTerritoryStatus(s).occupied >= count) return;
      if (!s.tiles[`${x},${y}`]) addTile(s, 'gras', x, y, 'common', 'bot');
    }
  }
}

test('new world has separate 8×8 territories on a 64×64 map', () => {
  const s = newState();
  assert.equal(s.size, 64);
  assert.equal(s.influenceSize, 8);
  assert.equal(s.bot.size, 8);
  assert.deepEqual(worldOrigin(s), { x: -4, y: -4 });
  assert.equal(s.bot.x + s.bot.size / 2, worldOrigin(s).x + s.size);
  assert.equal(s.bot.y + s.bot.size / 2, worldOrigin(s).y + s.size);
  assert.ok(inPlayerTerritory(s, -4, -4));
  assert.ok(inPlayerTerritory(s, 3, 3));
  assert.equal(inPlayerTerritory(s, 4, 0), false);
  assert.equal(inPlayerTerritory(s, s.bot.x, s.bot.y), false);
  assert.equal(productionRates(s).gold, 1);
  assert.equal(productionRates(s).werkzeug, 1);
});

test('32×32 world keeps both 16×16 territories separate in either expansion order', () => {
  for (const botFirst of [true, false]) {
    const s = newState(32);
    placeInitialBotCards(s);
    assert.deepEqual(worldOrigin(s), { x: -4, y: -4 });
    assert.deepEqual([s.bot.x, s.bot.y, s.bot.size], [24, 24, 8]);
    assert.equal(botTerritoryStatus(s).capacity, 64);
    const original = structuredClone(s.tiles);
    const botGold = s.bot.gold;
    s.gold = 300;
    s.bot.resources.forschung = RESEARCH_COST;
    s.resources.forschung = RESEARCH_COST;
    assert.equal(startResearch(s, 1000), false);
    assert.equal(s.resources.forschung, RESEARCH_COST);
    fillBotTo(s, 48);
    if (botFirst) {
      assert.equal(runBotTurn(s, 1000), true);
      assert.equal(expandWorld(s), true);
    } else {
      assert.equal(expandWorld(s), true);
      assert.equal(runBotTurn(s, 1000), true);
    }
    assert.equal(s.influenceSize, 16);
    assert.deepEqual([s.bot.x, s.bot.y, s.bot.size], [20, 20, 16]);
    assert.equal(s.bot.gold, botGold - EXPANSION_COST);
    assert.equal(s.bot.resources.forschung, RESEARCH_COST);
    assert.deepEqual(s.bot.research, { completed: false, endsAt: null });
    assert.equal(botTerritoryStatus(s).capacity, 256);
    assert.equal(inPlayerTerritory(s, 11, 11), true);
    assert.equal(inPlayerTerritory(s, 12, 12), false);
    for (const [position, tile] of Object.entries(original)) assert.deepEqual(s.tiles[position], tile);
    s.research.completed = true;
    s.bot.research.completed = true;
    s.bot.gold = RESEARCHED_EXPANSION_COST;
    s.gold = RESEARCHED_EXPANSION_COST;
    const before = structuredClone(s);
    assert.equal(expandWorld(s), false);
    assert.deepEqual(s, before);
    fillBotTo(s, 192);
    s.bot.crafting = [{ pack: 'natur', duration: 1, endsAt: 9999 }];
    assert.equal(runBotTurn(s, 1001), false);
    assert.equal(s.bot.size, 16);
    assert.equal(s.bot.gold, RESEARCHED_EXPANSION_COST);
    const loaded = JSON.parse(JSON.stringify(s));
    migrateState(loaded, 1001);
    assert.equal(loaded.size, 32);
    assert.equal(loaded.influenceSize, 16);
    assert.equal(loaded.bot.size, 16);
  }
});

test('new worlds reject unsupported dimensions', () => {
  assert.throws(() => newState(48), /Ungültige Spielfeldgröße/);
});

test('bot starts with independent resources and the same cards and rarities as the player', () => {
  const s = newState();
  assert.equal(s.bot.gold, START_GOLD);
  assert.deepEqual(s.bot.resources, START_RESOURCES);
  assert.deepEqual(s.bot.deck, s.deck);
  assert.deepEqual(s.bot.deckRarities, s.deckRarities);
  s.bot.resources.holz--;
  s.bot.deck.pop();
  s.bot.deckRarities.pop();
  assert.equal(s.resources.holz, START_RESOURCES.holz);
  assert.equal(s.deck.length, 6);
  assert.equal(s.deckRarities.length, 6);
});

test('bot territory reports available slots and warns from 75 percent occupancy', () => {
  const s = newState();
  placeInitialBotCards(s);
  assert.deepEqual(botTerritoryStatus(s), {
    capacity: 64, occupied: 7, free: 57, isFull: false, isNearlyFull: false,
  });

  fillBotTerritory: for (let x = s.bot.x - s.bot.size / 2; x < s.bot.x + s.bot.size / 2; x++) {
    for (let y = s.bot.y - s.bot.size / 2; y < s.bot.y + s.bot.size / 2; y++) {
      if (s.tiles[`${x},${y}`]) continue;
      addTile(s, 'gras', x, y, 'common', 'bot');
      if (botTerritoryStatus(s).occupied === 48) break fillBotTerritory;
    }
  }
  assert.deepEqual(botTerritoryStatus(s), {
    capacity: 64, occupied: 48, free: 16, isFull: false, isNearlyFull: true,
  });

  fillRemainingBotTerritory: for (let x = s.bot.x - s.bot.size / 2; x < s.bot.x + s.bot.size / 2; x++) {
    for (let y = s.bot.y - s.bot.size / 2; y < s.bot.y + s.bot.size / 2; y++) {
      if (s.tiles[`${x},${y}`]) continue;
      addTile(s, 'gras', x, y, 'common', 'bot');
      if (botTerritoryStatus(s).isFull) break fillRemainingBotTerritory;
    }
  }
  assert.deepEqual(botTerritoryStatus(s), {
    capacity: 64, occupied: 64, free: 0, isFull: true, isNearlyFull: false,
  });
});

test('bot expands independently at 75 percent using only its own gold', () => {
  const s = newState();
  placeInitialBotCards(s);
  fillBotTo(s, 47);
  assert.equal(runBotTurn(s), false);
  fillBotTo(s, 48);
  s.bot.gold = EXPANSION_COST - 1;
  assert.equal(runBotTurn(s), false);
  assert.equal(s.bot.size, 8);
  const playerGold = s.gold;
  const tiles = structuredClone(s.tiles);
  s.bot.gold = EXPANSION_COST;
  assert.equal(runBotTurn(s), true);
  assert.equal(s.bot.size, 16);
  assert.equal(s.bot.gold, 0);
  assert.equal(s.gold, playerGold);
  assert.equal(botTerritoryStatus(s).capacity, 256);
  assert.deepEqual(s.tiles, tiles);
  assert.equal(inPlayerTerritory(s, 0, 0), true);
  assert.equal(runBotTurn(s), false);
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded);
  assert.equal(loaded.bot.size, 16);
  assert.equal(loaded.bot.gold, 0);
});

test('bot researches independently before its second expansion', () => {
  const s = newState();
  placeInitialBotCards(s);
  fillBotTo(s, 48);
  s.bot.resources.forschung = RESEARCH_COST;
  assert.equal(runBotTurn(s, 1000), true);
  assert.equal(s.bot.size, 16);
  assert.equal(s.bot.resources.forschung, 0);
  assert.deepEqual(s.bot.research, { completed: false, endsAt: 1000 + RESEARCH_DURATION });
  fillBotTo(s, 192);
  s.bot.gold = RESEARCHED_EXPANSION_COST;
  assert.equal(runBotTurn(s, 1001), false);
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded);
  updateBotProduction(loaded, 1000 + RESEARCH_DURATION);
  assert.equal(loaded.bot.research.completed, true);
  assert.equal(loaded.research.completed, false);
  loaded.bot.gold = RESEARCHED_EXPANSION_COST - 1;
  assert.equal(runBotTurn(loaded, 1000 + RESEARCH_DURATION), false);
  assert.equal(loaded.bot.size, 16);
  loaded.bot.gold = RESEARCHED_EXPANSION_COST;
  assert.equal(runBotTurn(loaded, 1000 + RESEARCH_DURATION), true);
  assert.equal(loaded.bot.size, 32);
  assert.equal(loaded.bot.gold, 0);
  assert.equal(botTerritoryStatus(loaded).capacity, 1024);
  loaded.gold = 300;
  loaded.research.completed = true;
  assert.equal(expandWorld(loaded), true);
  assert.equal(expandWorld(loaded), true);
  assert.equal(inPlayerTerritory(loaded, 27, 27), true);
  assert.equal(inPlayerTerritory(loaded, 28, 28), false);
});

test('bot waits for its turn after loading and expands even without pending cards', () => {
  const s = newState();
  placeInitialBotCards(s);
  fillBotTo(s, 64);
  s.bot.roundPending = false;
  assert.equal(runBotTurn(s, 1000, { manageEconomy: false }), false);
  assert.equal(advanceBotTurn(s, BOT_TURN_INTERVAL - 1), false);
  assert.equal(s.bot.size, 8);
  assert.equal(advanceBotTurn(s, 1), true);
  assert.equal(s.bot.size, 16);
});

test('expansion lets the bot place cards waiting for space', () => {
  const s = newState();
  placeInitialBotCards(s);
  fillBotTo(s, 64);
  s.bot.deck = ['wald'];
  s.bot.deckRarities = ['common'];
  s.bot.roundPending = true;
  assert.equal(advanceBotTurn(s, BOT_TURN_INTERVAL), true);
  assert.equal(s.bot.size, 16);
  assert.equal(s.bot.lastTurnPlaced, 1);
  assert.equal(s.bot.roundPending, false);
});

test('bot does not claim another owner or special field when expanding', () => {
  for (const kind of ['tile', 'specialSlots', 'protectedFields', 'fertileFields']) {
    const s = newState();
    placeInitialBotCards(s);
    fillBotTo(s, 48);
    if (kind === 'tile') addTile(s, 'wald', 44, 44);
    else s[kind]['44,44'] = true;
    const gold = s.bot.gold;
    assert.equal(runBotTurn(s), false, kind);
    assert.equal(s.bot.size, 8, kind);
    assert.equal(s.bot.gold, gold, kind);
  }
});

test('older saves receive independent bot research without resetting progress', () => {
  const s = newState();
  delete s.bot.research;
  s.bot.resources.forschung = 123;
  migrateState(s);
  assert.deepEqual(s.bot.research, { completed: false, endsAt: null });
  assert.equal(s.bot.resources.forschung, 123);
  assert.equal(s.research.completed, false);
});

test('bot cannot expand into the future player territory in centered saves', () => {
  const s = newState();
  delete s.playerOrigin;
  delete s.tiles['56,56'];
  s.bot.x = 24;
  s.bot.y = 24;
  addTile(s, 'rathaus', 24, 24, 'common', 'bot');
  fillBotTo(s, 48);
  assert.equal(runBotTurn(s), true);
  assert.equal(s.bot.size, 16);
  s.bot.research.completed = true;
  s.bot.gold = RESEARCHED_EXPANSION_COST;
  fillBotTo(s, 192);
  assert.equal(runBotTurn(s), false);
  assert.equal(s.bot.size, 16);
  assert.equal(s.bot.gold, RESEARCHED_EXPANSION_COST);
});

test('a new game resets the bot state instead of carrying over progress', () => {
  const old = newState();
  old.bot.difficulty = 'hard';
  old.bot.resourceBonusApplied = 1000;
  old.bot.gold = 999;
  old.bot.resources.holz = 99;
  old.bot.deck = ['haus'];
  old.bot.deckRarities = ['epic'];
  old.bot.roundElapsed = 12345;
  old.bot.turnCount = 8;
  old.bot.lastTurnPlaced = 4;
  placeInitialBotCards(old);

  const fresh = newState();
  placeInitialBotCards(fresh);
  assert.equal(fresh.bot.difficulty, 'easy');
  assert.equal(fresh.bot.resourceBonusApplied, 0);
  assert.equal(fresh.bot.gold, START_GOLD);
  assert.deepEqual(fresh.bot.resources, START_RESOURCES);
  assert.equal(fresh.bot.roundElapsed, 0);
  assert.equal(fresh.bot.turnCount, 0);
  assert.equal(fresh.bot.lastTurnPlaced, 0);
  assert.equal(fresh.bot.deck.length, 0);
  assert.equal(Object.values(fresh.tiles).filter(tile => tile.owner === 'bot').length, 7);
});

test('older bot saves receive starter inventory once without changing the player or resetting bot progress', () => {
  const s = newState();
  s.bot = { x: s.bot.x, y: s.bot.y, size: s.bot.size };
  const player = { gold: s.gold, resources: structuredClone(s.resources), deck: [...s.deck], tiles: structuredClone(s.tiles) };
  assert.equal(migrateState(s), true);
  assert.equal(s.bot.gold, START_GOLD);
  assert.deepEqual(s.bot.resources, START_RESOURCES);
  assert.deepEqual(s.bot.deck, Object.entries(START_DECK).flatMap(([id, n]) => Array(n).fill(id)));
  assert.deepEqual(s.bot.deckRarities, Array(6).fill('common'));
  assert.equal(s.bot.roundElapsed, 0);
  assert.equal(s.bot.roundPending, true);
  assert.equal(s.bot.turnCount, 0);
  assert.equal(s.bot.lastTurnPlaced, 0);
  assert.deepEqual({ gold: s.gold, resources: s.resources, deck: s.deck, tiles: s.tiles }, player);
  s.bot.gold = 12;
  s.bot.resources.holz = 3;
  s.bot.deck.pop();
  s.bot.deckRarities.pop();
  const loaded = JSON.parse(JSON.stringify(s));
  assert.equal(migrateState(loaded), false);
  assert.deepEqual(loaded.bot, s.bot);
});

test('bot places its starting deck once, joining both production chains without affecting the player', () => {
  for (let i = 0; i < 50; i++) {
    const s = newState();
    const originalDeck = [...s.bot.deck];
    const originalRarities = [...s.bot.deckRarities];
    const rates = productionRates(s);
    assert.equal(placeInitialBotCards(s), true);
    assert.equal(s.bot.deck.length, 0);
    assert.equal(s.bot.deckRarities.length, 0);
    const placed = Object.values(s.tiles).filter(tile => tile.owner === 'bot' && tile.type !== 'rathaus');
    assert.equal(placed.length, 6);
    for (const tile of placed) {
      const index = originalDeck.indexOf(tile.type);
      assert.notEqual(index, -1);
      assert.equal(tile.rarity, originalRarities[index]);
      originalDeck.splice(index, 1);
      originalRarities.splice(index, 1);
      assert.ok(Math.abs(tile.x - s.bot.x) <= 4 && Math.abs(tile.y - s.bot.y) <= 4);
    }
    for (const type of ['windmuehle', 'holzfaeller']) {
      assert.equal(partnersOf(s, placed.find(tile => tile.type === type)).length, 2);
    }
    assert.deepEqual(productionRates(s), rates);
    const before = structuredClone(s);
    const loaded = JSON.parse(JSON.stringify(s));
    assert.equal(placeInitialBotCards(loaded), false);
    assert.deepEqual(loaded, before);
  }
});

test('bot leaves unplaceable and unsupported cards in its deck', () => {
  const s = newState();
  s.bot.size = 2;
  s.bot.deck = ['wald', 'joker_schutz'];
  s.bot.deckRarities = ['rare', 'rare'];
  for (const x of [s.bot.x - 1, s.bot.x]) for (const y of [s.bot.y - 1, s.bot.y]) {
    if (!s.tiles[`${x},${y}`]) addTile(s, 'gras', x, y);
  }
  assert.equal(placeInitialBotCards(s), true);
  assert.deepEqual(s.bot.deck, ['wald', 'joker_schutz']);
  assert.deepEqual(s.bot.deckRarities, ['rare', 'rare']);
  assert.equal(placeInitialBotCards(s), false);
});

test('opponents do not provide production, storage or guard protection', () => {
  const s = newState();
  s.tiles = {};
  const mill = addTile(s, 'windmuehle', 0, 0);
  const field = addTile(s, 'feld', 1, 0, 'common', 'bot');
  addTile(s, 'feld', 0, 1);
  addTile(s, 'goldlager', 2, 0, 'common', 'bot');
  const guard = addTile(s, 'wachturm', 1, 1);
  assert.equal(tileProduction(s, mill).supply.count, 1);
  assert.equal(partnersOf(s, mill).includes(field), false);
  assert.equal(storageCapacity(s).gold, 300);
  activateGuard(s, guard);
  assert.equal(field.fortified, undefined);
  const later = addTile(s, 'feld', 2, 2, 'common', 'bot');
  assert.equal(later.fortified, undefined);
});

test('bot activates its existing towers on an active turn without touching player towers', () => {
  const s = newState();
  placeInitialBotCards(s);
  const tower = addTile(s, 'wachturm', 54, 54, 'common', 'bot');
  const house = addTile(s, 'haus', 55, 55, 'common', 'bot');
  const playerTile = addTile(s, 'feld', 53, 54);
  const camp = addTile(s, 'banditen', 54, 53);
  const distantCamp = addTile(s, 'banditen', 50, 50);
  const playerTower = s.tiles['1,0'];
  s.bot.roundPending = false;
  assert.equal(runBotTurn(s, 1000, { manageEconomy: false }), false);
  assert.equal(advanceBotTurn(s, BOT_TURN_INTERVAL - 1), false);
  assert.equal(tower.guardActive, undefined);
  assert.equal(advanceBotTurn(s, 1), true);
  assert.equal(tower.guardActive, true);
  assert.equal(house.fortified, true);
  assert.equal(playerTile.fortified, undefined);
  assert.equal(playerTower.guardActive, undefined);
  assert.equal(s.tiles[`${camp.x},${camp.y}`], undefined);
  assert.equal(s.tiles[`${distantCamp.x},${distantCamp.y}`], distantCamp);
  const later = addTile(s, 'wald', 55, 54, 'common', 'bot');
  assert.equal(later.fortified, true);
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded);
  assert.equal(loaded.tiles['54,54'].guardActive, true);
  assert.equal(loaded.tiles['55,55'].fortified, true);
  assert.equal(runBotTurn(loaded), false);
});

test('bot activates a newly placed tower in the same round', () => {
  const s = newState();
  placeInitialBotCards(s);
  s.bot.deck = ['wachturm'];
  s.bot.deckRarities = ['rare'];
  s.bot.roundPending = true;
  assert.equal(advanceBotTurn(s, BOT_TURN_INTERVAL), true);
  const tower = Object.values(s.tiles).find(tile => tile.owner === 'bot' && tile.type === 'wachturm');
  assert.equal(tower.rarity, 'rare');
  assert.equal(tower.guardActive, true);
  assert.equal(s.bot.lastTurnPlaced, 1);
});

test('bot production uses only its own tiles and advances in separate saved resources', () => {
  const s = newState();
  placeInitialBotCards(s);
  const botRates = botProductionRates(s);
  assert.ok(botRates.holz >= 4);
  assert.ok(botRates.korn >= 4);
  assert.equal(botRates.gold, 1);
  assert.equal(botRates.werkzeug, 1);
  assert.equal(botRates.forschung, 1);
  assert.deepEqual(productionRates(s), {
    holz: 0, korn: 0, gold: 1, werkzeug: 1, forschung: 1, eisen: 0, waffen: 0,
  });
  const player = { gold: s.gold, resources: structuredClone(s.resources) };
  const initialAt = s.bot.productionAt;
  assert.equal(updateBotProduction(s, initialAt + PRODUCTION_INTERVAL * 1.5), true);
  assert.equal(s.bot.productionAt, initialAt + PRODUCTION_INTERVAL);
  assert.equal(s.bot.gold, 101);
  assert.equal(s.bot.resources.holz, START_RESOURCES.holz + botRates.holz);
  assert.equal(s.bot.resources.korn, START_RESOURCES.korn + botRates.korn);
  assert.equal(s.bot.resources.werkzeug, 31);
  assert.deepEqual({ gold: s.gold, resources: s.resources }, player);
  const loaded = JSON.parse(JSON.stringify(s));
  assert.equal(updateBotProduction(loaded, initialAt + PRODUCTION_INTERVAL * 2), true);
  assert.equal(loaded.bot.resources.holz, START_RESOURCES.holz + botRates.holz * 2);
  assert.equal(loaded.bot.gold, 102);
  assert.equal(loaded.bot.resources.forschung, 2);
  assert.deepEqual(s.bot.resources, {
    ...START_RESOURCES,
    holz: START_RESOURCES.holz + botRates.holz,
    korn: START_RESOURCES.korn + botRates.korn,
    werkzeug: START_RESOURCES.werkzeug + 1,
    forschung: 1,
  });
});

test('bot storage limits apply only to bot holdings', () => {
  const s = newState();
  placeInitialBotCards(s);
  addTile(s, 'goldlager', s.bot.x + 2, s.bot.y, 'epic', 'bot');
  s.bot.gold = 499;
  s.gold = 300;
  s.bot.resources.holz = 98;
  assert.equal(botStorageCapacity(s).gold, 500);
  assert.equal(updateBotProduction(s, s.bot.productionAt + PRODUCTION_INTERVAL), true);
  assert.equal(s.bot.gold, 500);
  assert.equal(s.bot.resources.holz, 100);
  assert.equal(s.gold, 300);
  assert.equal(storageCapacity(s).gold, 300);
});

test('bot spends playable acquired cards on well-matched tiles and keeps unsupported cards', () => {
  const s = newState();
  s.bot.deck = ['wald', 'feld', 'holzfaeller', 'windmuehle', 'joker_schutz'];
  s.bot.deckRarities = ['common', 'rare', 'uncommon', 'epic', 'rare'];
  assert.equal(playBotCards(s), 4);
  assert.deepEqual(s.bot.deck, ['joker_schutz']);
  assert.deepEqual(s.bot.deckRarities, ['rare']);
  const tiles = Object.values(s.tiles).filter(tile => tile.owner === 'bot');
  assert.equal(tiles.filter(tile => tile.type === 'wald').length, 1);
  assert.equal(tiles.filter(tile => tile.type === 'feld').length, 1);
  assert.equal(tiles.filter(tile => tile.type === 'holzfaeller').length, 1);
  assert.equal(tiles.filter(tile => tile.type === 'windmuehle').length, 1);
  for (const [type, rarity] of [['wald', 'common'], ['feld', 'rare'], ['holzfaeller', 'uncommon'], ['windmuehle', 'epic']]) {
    assert.equal(tiles.find(tile => tile.type === type).rarity, rarity);
  }
  assert.equal(playBotCards(s), 0);
});

test('medium bot plans a placement sequence instead of receiving an artificial score bonus', () => {
  const easy = newState();
  easy.tiles = {};
  addTile(easy, 'rathaus', 56, 56, 'common', 'bot');
  addTile(easy, 'wald', 58, 56, 'common', 'bot');
  addTile(easy, 'holzfaeller', 56, 57, 'common', 'bot');
  easy.bot.deck = ['wald', 'holzfaeller', 'feld'];
  easy.bot.deckRarities = ['common', 'common', 'common'];
  const medium = structuredClone(easy);
  medium.bot.difficulty = 'medium';

  playBotCards(easy);
  playBotCards(medium);
  const pairScore = state => Object.values(state.tiles)
    .filter(tile => tile.owner === 'bot')
    .reduce((total, tile) => total + partnersOf(state, tile)
      .filter(partner => tile.id < partner.id)
      .reduce((sum, partner) => sum + pairValue(tile, partner), 0), 0);
  assert.equal(pairScore(easy), 2);
  assert.equal(pairScore(medium), 3);
});

test('bot keeps playable cards when its territory has no open field', () => {
  const s = newState();
  const half = s.bot.size / 2;
  for (let x = s.bot.x - half; x < s.bot.x + half; x++) {
    for (let y = s.bot.y - half; y < s.bot.y + half; y++) {
      if (!s.tiles[`${x},${y}`]) addTile(s, 'gras', x, y, 'common', 'bot');
    }
  }
  s.bot.deck = ['feld'];
  s.bot.deckRarities = ['rare'];
  assert.equal(playBotCards(s), 0);
  assert.deepEqual(s.bot.deck, ['feld']);
  assert.deepEqual(s.bot.deckRarities, ['rare']);
});

test('bot difficulty can change live and replaces instead of stacking resource bonuses', () => {
  const s = newState();
  assert.equal(s.bot.difficulty, 'easy');
  assert.equal(setBotDifficulty(s, 'medium'), true);
  assert.equal(s.bot.difficulty, 'medium');
  assert.equal(s.bot.resourceBonusApplied, 500);
  assert.equal(s.bot.gold, START_GOLD + 500);
  assert.equal(s.bot.resources.holz, START_RESOURCES.holz + 500);
  assert.equal(setBotDifficulty(s, 'hard'), true);
  assert.equal(s.bot.difficulty, 'hard');
  assert.equal(s.bot.resourceBonusApplied, 1000);
  assert.equal(s.bot.gold, START_GOLD + 1000);
  assert.equal(s.bot.resources.holz, START_RESOURCES.holz + 1000);
  assert.equal(setBotDifficulty(s, 'easy'), true);
  assert.equal(s.bot.resourceBonusApplied, 0);
  assert.equal(s.bot.gold, START_GOLD);
  assert.equal(s.bot.resources.holz, START_RESOURCES.holz);
  assert.equal(setBotDifficulty(s, 'impossible'), false);
  assert.equal(s.bot.difficulty, 'easy');
});

test('difficulty migration defaults old saves to easy and preserves bot progress', () => {
  const s = newState();
  s.bot.gold = 123;
  s.bot.resources.holz = 45;
  delete s.bot.difficulty;
  delete s.bot.resourceBonusApplied;
  migrateState(s);
  assert.equal(s.bot.difficulty, 'easy');
  assert.equal(s.bot.resourceBonusApplied, 0);
  assert.equal(s.bot.gold, 123);
  assert.equal(s.bot.resources.holz, 45);
});

test('expansion grows from the corner and preserves the original territory', () => {
  const s = newState();
  const initial = structuredClone(s.tiles);
  s.gold = 300;
  s.research.completed = true;
  assert.equal(expandWorld(s), true);
  assert.ok(inPlayerTerritory(s, -4, -4));
  assert.ok(inPlayerTerritory(s, 11, 11));
  assert.equal(inPlayerTerritory(s, 12, 0), false);
  assert.equal(expandWorld(s), true);
  assert.ok(inPlayerTerritory(s, 27, 27));
  assert.equal(inPlayerTerritory(s, 28, 27), false);
  assert.equal(inPlayerTerritory(s, -5, 0), false);
  for (const [position, tile] of Object.entries(initial)) assert.deepEqual(s.tiles[position], tile);
  assert.ok(Object.values(s.tiles).filter(tile => tile.owner !== 'bot').every(tile => inPlayerTerritory(s, tile.x, tile.y)));
});

test('existing centered saves remain unchanged and retain centered expansion', () => {
  const s = newState();
  delete s.playerOrigin;
  delete s.tiles['56,56'];
  s.bot = { x: 24, y: 24, size: 8 };
  addTile(s, 'rathaus', 24, 24).owner = 'bot';
  const before = structuredClone(s.tiles);
  migrateState(s);
  assert.deepEqual(s.tiles, before);
  assert.deepEqual(worldOrigin(s), { x: -32, y: -32 });
  s.gold = 300;
  assert.equal(expandWorld(s), true);
  assert.ok(inPlayerTerritory(s, -8, -8));
  assert.ok(inPlayerTerritory(s, 7, 7));
  assert.equal(inPlayerTerritory(s, 8, 0), false);
});

test('bandit targets respect the new world edge', () => {
  const s = newState();
  s.tiles = {};
  const camp = addTile(s, 'banditen', -4, -4);
  for (let i = 0; i < 20; i++) {
    camp.target = { x: -5, y: -4 };
    planBandits(s);
    assert.ok(camp.target.x >= -4 && camp.target.y >= -4);
  }
});

test('card placement and movement cannot cross the player boundary', () => {
  const s = newState();
  s.tiles = {};
  const tile = addTile(s, 'wald', 3, 0);
  s.gold = 1000;
  assert.ok(moveOptions(s, tile).moves.every(({ x, y }) => inPlayerTerritory(s, x, y)));
  assert.equal(moveTile(s, tile, 4, 0), null);
  s.deck = ['feld'];
  drawCard(s);
  assert.ok(placeHand(s, s.bot.x, s.bot.y) === null);
  assert.equal(placeHand(s, 4, 0), null);
  assert.equal(placeHand(s, s.bot.x, s.bot.y), null);
});

test('bot town hall is isolated and does not make the last player town hall deletable', () => {
  const s = newState();
  s.hand = 'joker_loeschen';
  assert.equal(useJoker(s, 0, 0), null);
  assert.equal(useJoker(s, s.bot.x, s.bot.y), null);
  s.hand = 'joker_verwandeln';
  assert.equal(useJoker(s, s.bot.x, s.bot.y), null);
  s.hand = 'joker_schutz';
  assert.equal(useJoker(s, s.bot.x + 1, s.bot.y), null);
  assert.equal(s.tiles[`${s.bot.x},${s.bot.y}`].owner, 'bot');
});
