import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addTile, drawCard, inPlayerTerritory, moveOptions, moveTile, newState, placeHand, productionRates, useJoker } from '../src/logic.js';

test('new world has separate 8×8 territories on a 64×64 map', () => {
  const s = newState();
  assert.equal(s.size, 64);
  assert.equal(s.influenceSize, 8);
  assert.equal(s.bot.size, 8);
  assert.ok(inPlayerTerritory(s, -4, -4));
  assert.ok(inPlayerTerritory(s, 3, 3));
  assert.equal(inPlayerTerritory(s, 4, 0), false);
  assert.equal(inPlayerTerritory(s, s.bot.x, s.bot.y), false);
  assert.equal(productionRates(s).gold, 1);
  assert.equal(productionRates(s).werkzeug, 1);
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
  assert.ok(s.handPlacementSlots.every(([x, y]) => inPlayerTerritory(s, x, y)));
  s.handPlacementSlots.push([4, 0], [s.bot.x, s.bot.y]);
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
