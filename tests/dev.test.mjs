import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, RARITY } from '../src/config.js';
import { devClearCards, devGiveAllCards, devGiveCard, newState } from '../src/logic.js';

test('dev card helpers add exact rarity cards to player or bot decks', () => {
  const state = newState();
  assert.equal(devGiveCard(state, 'weg', 'rare'), true);
  assert.equal(state.deck.at(-1), 'weg');
  assert.equal(state.deckRarities.at(-1), 'rare');
  assert.equal(devGiveCard(state, 'unbekannt', 'epic'), false);
  assert.equal(devGiveCard(state, 'brauerei', 'epic', 'bot'), true);
  assert.equal(state.bot.deck.at(-1), 'brauerei');
  assert.equal(state.bot.deckRarities.at(-1), 'epic');
  assert.equal(state.bot.roundPending, true);
});

test('dev card helpers give every card and clear each target deck', () => {
  const state = newState();
  devClearCards(state);
  const playerCount = devGiveAllCards(state, 'uncommon');
  assert.equal(playerCount, Object.keys(CARDS).length);
  assert.equal(state.deck.length >= Object.keys(CARDS).length, true);
  assert.ok(state.deckRarities.every(rarity => rarity === 'uncommon'));
  assert.equal(devClearCards(state), true);
  assert.deepEqual(state.deck, []);
  assert.deepEqual(state.deckRarities, []);
  assert.equal(state.hand, null);

  devClearCards(state, 'bot');
  const botCount = devGiveAllCards(state, 'common', 'bot');
  assert.equal(botCount, Object.keys(CARDS).length);
  assert.equal(state.bot.deck.length, Object.keys(CARDS).length);
  assert.ok(state.bot.deckRarities.every(rarity => rarity === 'common'));
  assert.equal(devClearCards(state, 'bot'), true);
  assert.deepEqual(state.bot.deck, []);
  assert.deepEqual(state.bot.deckRarities, []);
  assert.equal(state.bot.roundPending, false);
});

test('dev card rarity falls back to common for invalid rarity', () => {
  const state = newState();
  assert.equal(devGiveCard(state, 'lager', 'ungültig'), true);
  assert.equal(state.deckRarities.at(-1), 'common');
  assert.ok(RARITY.common);
});
