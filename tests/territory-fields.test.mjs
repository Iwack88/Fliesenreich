import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PACKS, RESEARCH_COST, RESEARCH_DURATION } from '../src/config.js';
import { addTile, botTerritoryStatus, canClaimField, canStartPack, claimCandidates, claimFields, drawCard, inBotTerritory, inPlayerTerritory, migrateState, newState, openPack, placeHand, runBotTurn, startPackResearch, startResearch, territoryCells, updateBotProduction, updateProduction, useJoker, worldOrigin } from './helpers.mjs';

test('multi-field purchases require research, side connections and enough gold atomically', () => {
  for (const size of [32, 64]) {
    const s = newState(size);
    const fields = [{ x: 4, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 1 }];
    s.gold = 30;
    assert.equal(claimFields(s, fields), false);
    s.research.completed = true;
    assert.equal(canClaimField(s, 4, 4), false, 'diagonal alone is not connected');
    assert.equal(claimFields(s, [fields[0], { x: 6, y: 0 }]), false);
    assert.equal(claimFields(s, [fields[0], fields[0]]), false);
    s.gold = 29;
    assert.equal(claimFields(s, fields), false);
    assert.equal(s.gold, 29);
    assert.equal(inPlayerTerritory(s, 4, 0), false);
    s.gold = 30;
    assert.equal(claimFields(s, fields), true);
    assert.equal(s.gold, 0);
    assert.ok(fields.every(({ x, y }) => inPlayerTerritory(s, x, y)));
    s.hand = 'wald';
    s.tileSlots['5,1'] = ['wald'];
    assert.ok(placeHand(s, 5, 1));
    const restored = JSON.parse(JSON.stringify(s));
    migrateState(restored);
    assert.ok(fields.every(({ x, y }) => inPlayerTerritory(restored, x, y)));
  }
});

test('claims reject world edges, opponents, occupied and reserved cells', () => {
  for (const size of [32, 64]) {
    const s = newState(size);
    s.research.completed = s.bot.research.completed = true;
    s.gold = s.bot.gold = 100;
    assert.equal(canClaimField(s, -5, 0), false);
    assert.equal(claimFields(s, [{ x: s.bot.x, y: s.bot.y }]), false);
    for (const kind of ['tile', 'specialSlots', 'protectedFields', 'fertileFields']) {
      const state = structuredClone(s);
      if (kind === 'tile') addTile(state, 'wald', 4, 0);
      else state[kind]['4,0'] = true;
      assert.equal(claimFields(state, [{ x: 4, y: 0 }]), false, kind);
    }
    const botEdge = { x: s.bot.x - s.bot.size / 2 - 1, y: s.bot.y };
    s.territory.player[`${botEdge.x},${botEdge.y}`] = true;
    assert.equal(claimFields(s, [botEdge], 'bot'), false);
    assert.equal(inPlayerTerritory(s, botEdge.x, botEdge.y), true);
  }
});

test('territory can extend beyond old rectangle limits up to the world edge', () => {
  const s = newState(64);
  s.research.completed = true;
  s.gold = 1000;
  const fields = Array.from({ length: 56 }, (_, i) => ({ x: i + 4, y: 0 }));
  assert.equal(claimFields(s, fields), true);
  assert.equal(inPlayerTerritory(s, 59, 0), true);
  assert.equal(canClaimField(s, 60, 0), false);
  assert.equal(s.gold, 440);
});

test('a stale selection cannot charge for a field another side acquired', () => {
  const s = newState(32);
  s.research.completed = s.bot.research.completed = true;
  s.gold = s.bot.gold = 1000;
  const playerPath = Array.from({ length: 15 }, (_, i) => ({ x: 4 + i, y: 3 }));
  assert.equal(claimFields(s, playerPath), true);
  const botPath = Array.from({ length: 15 }, (_, i) => ({ x: 19 - i, y: 20 }));
  assert.equal(claimFields(s, botPath, 'bot'), true);
  const botNorth = Array.from({ length: 17 }, (_, i) => ({ x: 5, y: 19 - i }));
  assert.equal(claimFields(s, botNorth, 'bot'), false, 'the player path blocks the final field');
  assert.equal(claimFields(s, botNorth.slice(0, -1), 'bot'), true);
  const gold = s.gold;
  assert.equal(claimFields(s, [{ x: 5, y: 4 }]), false);
  assert.equal(s.gold, gold);
});

test('legacy centered and corner rectangles and research survive migration', () => {
  for (const centered of [false, true]) {
    const s = newState(64);
    s.influenceSize = 16;
    s.bot.size = 16;
    if (centered) {
      delete s.playerOrigin;
      s.bot.x = 24;
      s.bot.y = 24;
    } else {
      s.bot.x = 52;
      s.bot.y = 52;
    }
    s.research.completed = true;
    s.bot.research = { completed: false, endsAt: 12345 };
    s.crafting.push({ pack: 'basis', endsAt: 12345, duration: 1000 });
    const before = {
      origin: worldOrigin(s), player: territoryCells(s), bot: territoryCells(s, 'bot'),
      tiles: structuredClone(s.tiles), crafting: structuredClone(s.crafting),
    };
    delete s.territory;
    delete s.packResearch;
    delete s.bot.packResearch;
    const loaded = JSON.parse(JSON.stringify(s));
    migrateState(loaded, 1000);
    assert.deepEqual(worldOrigin(loaded), before.origin);
    assert.deepEqual(territoryCells(loaded), before.player);
    assert.deepEqual(territoryCells(loaded, 'bot'), before.bot);
    assert.deepEqual(loaded.tiles, before.tiles);
    assert.deepEqual(loaded.crafting, before.crafting);
    assert.equal(loaded.research.completed, true);
    assert.equal(loaded.bot.research.endsAt, 12345);
    assert.equal(loaded.packResearch.completed, false);
    assert.equal(loaded.bot.packResearch.completed, false);
    const next = claimCandidates(loaded)[0];
    assert.ok(next);
    assert.equal(claimFields(loaded, [next]), true);
  }
});

test('field joker consumes one card only on a valid free connected claim', () => {
  const s = newState(32);
  s.gold = 0;
  s.deck = ['joker_gebiet'];
  s.deckRarities = ['rare'];
  drawCard(s);
  assert.equal(useJoker(s, 4, 0), null, 'field-buy research is required');
  s.research.completed = true;
  assert.equal(useJoker(s, 4, 4), null, 'diagonals do not count');
  assert.equal(useJoker(s, s.bot.x, s.bot.y), null);
  assert.equal(s.hand, 'joker_gebiet');
  assert.deepEqual(useJoker(s, 4, 0), { kind: 'territory', x: 4, y: 0 });
  assert.equal(s.hand, null);
  assert.equal(s.gold, 0);
  assert.equal(inPlayerTerritory(s, 4, 0), true);
});

test('a saved field pack remains intact until its research is unlocked', () => {
  const s = newState(32);
  s.packs.gebiet = 1;
  s.deck = [];
  s.deckRarities = [];
  assert.equal(openPack(s, 'gebiet'), null);
  assert.equal(s.packs.gebiet, 1);
  assert.deepEqual(s.deck, []);
  s.packResearch.completed = true;
  assert.equal(openPack(s, 'gebiet').status, 'opened');
  assert.equal(s.packs.gebiet, 0);
});

test('bot buys at most five fields from its own gold at the 75 percent threshold', () => {
  const s = newState(32);
  s.bot.research.completed = true;
  s.bot.gold = 25;
  s.bot.deck = [];
  s.bot.deckRarities = [];
  s.bot.crafting = [{ pack: 'natur', duration: 1000, endsAt: 99999 }];
  const cells = territoryCells(s, 'bot').filter(([x, y]) => !s.tiles[`${x},${y}`]);
  for (const [x, y] of cells.slice(0, 46)) addTile(s, 'gras', x, y, 'common', 'bot');
  assert.equal(botTerritoryStatus(s).occupied, 47);
  runBotTurn(s, 1000);
  assert.equal(botTerritoryStatus(s).capacity, 64);
  addTile(s, 'gras', ...cells[46], 'common', 'bot');
  const playerGold = s.gold;
  runBotTurn(s, 1000);
  assert.equal(botTerritoryStatus(s).capacity, 66);
  assert.equal(s.bot.gold, 5);
  assert.equal(s.gold, playerGold);
  assert.ok(territoryCells(s, 'bot').every(([x, y]) => !inPlayerTerritory(s, x, y)));
});

test('bot researches and crafts its field pack, then uses its jokers without gold', t => {
  const s = newState(32);
  s.bot.deck = [];
  s.bot.deckRarities = [];
  s.bot.gold = 0;
  s.bot.productionAt = 1000;
  s.bot.resources.forschung = RESEARCH_COST * 2;
  assert.equal(startResearch(s.bot, 1000), true);
  assert.equal(startPackResearch(s.bot, 1000), false);
  updateBotProduction(s, 1000 + RESEARCH_DURATION);
  assert.equal(startPackResearch(s.bot, 1000 + RESEARCH_DURATION), true);
  assert.equal(canStartPack(s.bot, 'gebiet'), false);
  updateBotProduction(s, 1000 + 2 * RESEARCH_DURATION);
  Object.assign(s.bot.resources, { holz: 50, korn: 50, werkzeug: 50 });
  for (const [x, y] of territoryCells(s, 'bot')) {
    if (!s.tiles[`${x},${y}`]) addTile(s, 'gras', x, y, 'common', 'bot');
  }
  const now = 1000 + 2 * RESEARCH_DURATION;
  s.bot.gold = 0;
  runBotTurn(s, now);
  assert.equal(s.bot.crafting[0].pack, 'gebiet');
  assert.equal(s.bot.crafting[0].endsAt, now + PACKS.gebiet.duration);
  t.mock.method(Math, 'random', () => 0);
  updateBotProduction(s, now + PACKS.gebiet.duration);
  s.bot.gold = 0;
  assert.deepEqual(s.bot.deck, ['joker_gebiet', 'joker_gebiet', 'joker_gebiet']);
  runBotTurn(s, now + PACKS.gebiet.duration);
  assert.equal(botTerritoryStatus(s).capacity, 67);
  assert.equal(s.bot.gold, 0);
  assert.equal(s.bot.deck.includes('joker_gebiet'), false);
  assert.ok(territoryCells(s, 'bot').every(([x, y]) => inBotTerritory(s, x, y)));
});

test('bot continues a production goal when the field pack is unaffordable', () => {
  const s = newState(32);
  s.bot.research.completed = s.bot.packResearch.completed = true;
  s.bot.gold = 0;
  s.bot.deck = [];
  s.bot.deckRarities = [];
  Object.assign(s.bot.resources, { holz: 30, korn: 25, werkzeug: 30 });
  const cells = territoryCells(s, 'bot').filter(([x, y]) => !s.tiles[`${x},${y}`]);
  for (const [x, y] of cells.slice(0, 47)) addTile(s, 'gras', x, y, 'common', 'bot');
  runBotTurn(s, 1000);
  assert.equal(s.bot.crafting[0].pack, 'natur');
});
