import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOT_TURN_INTERVAL, DECK_CAPACITY } from '../src/config.js';
import { addTile, advanceBotTurn, buyShopCard, cardCount, canDeleteCard, deleteNextCard, drawCard, migrateState, newState, openPack, placeInitialBotCards, returnHand, runBotTurn } from '../src/logic.js';

test('any chosen card can be played or returned without losing its rarity', () => {
  const s = newState();
  s.deck = ['wald', 'feld', 'wald'];
  s.deckRarities = ['common', 'rare', 'epic'];
  assert.equal(drawCard(s, 1000, -1), null);
  assert.equal(drawCard(s, 1000, 3), null);
  assert.equal(drawCard(s, 1000, 2), 'wald');
  assert.equal(s.handRarity, 'epic');
  assert.deepEqual(s.deckRarities, ['common', 'rare']);
  assert.equal(cardCount(s), 3);
  assert.equal(drawCard(s, 1000, 0), null);
  assert.equal(returnHand(s), true);
  assert.deepEqual(s.deckRarities, ['common', 'rare', 'epic']);
  assert.equal(canDeleteCard(s, 1), true);
  assert.equal(deleteNextCard(s, 1), 'feld');
  assert.deepEqual(s.deck, ['wald', 'wald']);
  assert.deepEqual(s.deckRarities, ['common', 'epic']);
});

test('drawing and returning cards does not replenish the bot deck', () => {
  const s = newState();
  s.bot.deck = [];
  s.bot.deckRarities = [];
  const firstCard = s.deck[0];
  assert.equal(drawCard(s), firstCard);
  assert.equal(returnHand(s), true);
  assert.deepEqual(s.bot.deck, []);
  assert.deepEqual(s.bot.deckRarities, []);
});

test('successful pack opening gives the bot the same value cards and rarity rolls', () => {
  const s = newState();
  placeInitialBotCards(s);
  s.deck = [];
  s.packs.natur = 1;
  s.pendingPacks = { natur: ['wald', 'feld', 'banditen_niete'] };
  const result = openPack(s, 'natur');
  assert.equal(result.status, 'opened');
  const cards = result.cards.filter(card => card !== 'banditen_niete');
  assert.deepEqual(s.bot.deck, cards);
  assert.deepEqual(s.bot.deckRarities, s.deckRarities.slice(-cards.length));
  assert.equal(s.bot.roundPending, true);
  assert.equal(runBotTurn(s), true);
  assert.equal(s.bot.deck.length, 0);
  assert.equal(s.bot.roundPending, false);
});

test('failed pack opening does not add cards to the bot deck', () => {
  const s = newState();
  s.bot.deck = [];
  s.bot.deckRarities = [];
  s.deck = Array(5).fill('wald');
  s.deckRarities = Array(5).fill('common');
  s.packs.natur = 1;
  s.pendingPacks = { natur: ['wald', 'feld'] };
  assert.equal(openPack(s, 'natur').status, 'full');
  assert.deepEqual(s.bot.deck, []);
  assert.deepEqual(s.bot.deckRarities, []);
  assert.equal(s.bot.roundPending, false);
});

test('shop purchases mirror card type and rarity but instant hazards are not cards', () => {
  const s = newState();
  placeInitialBotCards(s);
  s.deck = [];
  s.deckRarities = [];
  s.gold = 1000;
  s.shop.offers = [{ card: 'haus', price: 60, bought: false }];
  assert.equal(buyShopCard(s, 'haus', s.shop.round), true);
  assert.deepEqual(s.bot.deck, ['haus']);
  assert.deepEqual(s.bot.deckRarities, s.deckRarities);
  assert.equal(s.bot.roundPending, true);
  assert.equal(runBotTurn(s), true);
  const house = Object.values(s.tiles).find(tile => tile.owner === 'bot' && tile.type === 'haus');
  assert.ok(house);
  assert.equal(house.rarity, s.deckRarities.at(-1));
  assert.equal(s.bot.deck.length, 0);
  s.deck = [];
  s.deckRarities = [];
  s.shop.offers = [{ card: 'banditen_niete', price: 60, bought: false }];
  assert.equal(buyShopCard(s, 'banditen_niete', s.shop.round), true);
  assert.deepEqual(s.bot.deck, []);
  assert.deepEqual(s.bot.deckRarities, []);
});

test('bot executes a pending turn once on load and reload cannot repeat it', () => {
  const s = newState();
  placeInitialBotCards(s);
  s.bot.deck = ['haus'];
  s.bot.deckRarities = ['rare'];
  s.bot.roundPending = true;
  assert.equal(runBotTurn(s), true);
  const house = Object.values(s.tiles).find(tile => tile.owner === 'bot' && tile.type === 'haus');
  assert.equal(house.rarity, 'rare');
  assert.equal(s.bot.turnCount, 1);
  assert.equal(s.bot.lastTurnPlaced, 1);
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded);
  assert.equal(runBotTurn(loaded), false);
  assert.equal(loaded.bot.turnCount, 1);
  assert.equal(Object.values(loaded.tiles).filter(tile => tile.owner === 'bot' && tile.type === 'haus').length, 1);
});

test('bot turn timer advances only when active time is supplied and runs once per interval', () => {
  const s = newState();
  placeInitialBotCards(s);
  s.bot.deck = ['haus'];
  s.bot.deckRarities = ['common'];
  s.bot.roundPending = true;
  assert.equal(advanceBotTurn(s, BOT_TURN_INTERVAL - 1), false);
  assert.equal(s.bot.roundElapsed, BOT_TURN_INTERVAL - 1);
  assert.equal(Object.values(s.tiles).filter(tile => tile.owner === 'bot' && tile.type === 'haus').length, 0);
  const loaded = JSON.parse(JSON.stringify(s));
  assert.equal(advanceBotTurn(loaded, 1), true);
  assert.equal(loaded.bot.roundElapsed, 0);
  assert.equal(loaded.bot.roundPending, false);
  assert.equal(Object.values(loaded.tiles).filter(tile => tile.owner === 'bot' && tile.type === 'haus').length, 1);
  assert.equal(advanceBotTurn(loaded, BOT_TURN_INTERVAL * 3), true);
  assert.equal(Object.values(loaded.tiles).filter(tile => tile.owner === 'bot' && tile.type === 'haus').length, 1);
});

test('packs roll only once when blocked and count the selected card towards the limit', t => {
  const s = newState();
  s.deck = ['wald', 'wald', 'feld', 'feld', 'holzfaeller'];
  s.deckRarities = Array(5).fill('common');
  s.hand = 'windmuehle';
  s.handRarity = 'rare';
  s.packs.natur = 1;
  t.mock.method(Math, 'random', () => 0.99);
  const blocked = openPack(s, 'natur');
  assert.equal(blocked.status, 'full');
  assert.equal(blocked.available, 0);
  assert.equal(s.packs.natur, 1);
  const rolled = structuredClone(s.pendingPacks.natur);
  assert.equal(rolled.length, 2);
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded);
  loaded.deck.splice(0, 2);
  loaded.deckRarities.splice(0, 2);
  t.mock.restoreAll();
  t.mock.method(Math, 'random', () => 0);
  const opened = openPack(loaded, 'natur');
  assert.equal(opened.status, 'opened');
  assert.deepEqual(opened.cards, rolled);
  assert.equal(cardCount(loaded), DECK_CAPACITY);
  assert.equal(loaded.packs.natur, 0);
  assert.equal(loaded.pendingPacks.natur, undefined);
});

test('pack hazards trigger immediately only on successful opening', () => {
  const s = newState();
  s.tiles = {};
  s.deck = Array(5).fill('wald');
  s.deckRarities = Array(5).fill('common');
  s.packs.natur = 1;
  s.pendingPacks = { natur: ['wald', 'feld', 'banditen_niete'] };
  assert.equal(openPack(s, 'natur').status, 'full');
  assert.equal(Object.values(s.tiles).filter(tile => tile.type === 'banditen').length, 0);
  s.deck.pop();
  s.deckRarities.pop();
  const result = openPack(s, 'natur');
  assert.equal(result.status, 'opened');
  assert.equal(result.bandit.tile.type, 'banditen');
  assert.equal(s.deck.includes('banditen_niete'), false);
  assert.equal(cardCount(s), 6);
  assert.equal(Object.values(s.tiles).filter(tile => tile.type === 'banditen').length, 1);
});

test('opening one pack clears its stored roll before the next pack of the same type', t => {
  const s = newState();
  s.deck = [];
  s.deckRarities = [];
  s.packs.natur = 2;
  s.pendingPacks = { natur: ['wald', 'feld'] };
  assert.equal(openPack(s, 'natur').status, 'opened');
  assert.equal(s.packs.natur, 1);
  assert.equal(s.pendingPacks.natur, undefined);
  t.mock.method(Math, 'random', () => 0.99);
  assert.equal(openPack(s, 'natur').status, 'opened');
  assert.equal(s.packs.natur, 0);
  assert.equal(s.deck.length, 4);
});

test('a pack with no possible bandit target stays closed and retains its roll', () => {
  const s = newState();
  s.size = 2;
  delete s.playerOrigin;
  s.tiles = {};
  s.deck = [];
  s.deckRarities = [];
  s.packs.natur = 1;
  s.pendingPacks = { natur: ['wald', 'feld', 'banditen_niete'] };
  for (const x of [-1, 0]) for (const y of [-1, 0]) addTile(s, 'rathaus', x, y);
  assert.equal(openPack(s, 'natur').status, 'blocked');
  assert.equal(s.packs.natur, 1);
  assert.deepEqual(s.pendingPacks.natur, ['wald', 'feld', 'banditen_niete']);
  delete s.tiles['0,0'];
  assert.equal(openPack(s, 'natur').status, 'opened');
});

test('shop enforces capacity, including the hand and legacy over-limit decks', () => {
  const s = newState();
  s.gold = 1000;
  s.shop.offers = [{ card: 'haus', price: 60, bought: false }];
  const round = s.shop.round;
  assert.equal(buyShopCard(s, 'haus', round), false);
  s.deck.push('haus');
  s.deckRarities.push('common');
  migrateState(s);
  assert.equal(cardCount(s), 7);
  assert.equal(buyShopCard(s, 'haus', round), false);
  s.deck.splice(0, 2);
  s.deckRarities.splice(0, 2);
  s.hand = s.deck.pop();
  s.handRarity = s.deckRarities.pop();
  assert.equal(cardCount(s), 5);
  assert.equal(buyShopCard(s, 'haus', round), true);
  assert.equal(cardCount(s), 6);
});

test('shop bandit purchase is immediate and does not charge if it cannot spawn', () => {
  const s = newState();
  s.size = 2;
  delete s.playerOrigin;
  s.tiles = {};
  s.deck = [];
  s.deckRarities = [];
  s.gold = 100;
  s.shop.offers = [{ card: 'banditen_niete', price: 60, bought: false }];
  for (const x of [-1, 0]) for (const y of [-1, 0]) addTile(s, 'rathaus', x, y);
  assert.equal(buyShopCard(s, 'banditen_niete', s.shop.round), false);
  assert.equal(s.gold, 100);
  assert.equal(s.shop.offers[0].bought, false);
  delete s.tiles['0,0'];
  assert.equal(buyShopCard(s, 'banditen_niete', s.shop.round), true);
  assert.equal(s.gold, 40);
  assert.equal(s.tiles['0,0'].type, 'banditen');
  assert.equal(s.deck.length, 0);
});

test('shop hazard charges before lost gold storage capacity is applied', () => {
  const s = newState();
  s.size = 2;
  delete s.playerOrigin;
  s.tiles = {};
  s.deck = [];
  s.deckRarities = [];
  s.gold = 340;
  s.shop.offers = [{ card: 'banditen_niete', price: 60, bought: false }];
  for (const x of [-1, 0]) for (const y of [-1, 0]) addTile(s, 'rathaus', x, y);
  addTile(s, 'goldlager', 0, 0);
  assert.equal(buyShopCard(s, 'banditen_niete', s.shop.round), true);
  assert.equal(s.gold, 280);
});
