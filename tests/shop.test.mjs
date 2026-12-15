import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOT_TURN_INTERVAL, CARDS, SHOP_INTERVAL, SHOP_PRICES, SHOP_DISCOUNT } from '../src/config.js';
import { addTile, newState, migrateState, shopStatus, advanceShop, advanceBotTurn, buyShopCard, drawCard, placeInitialBotCards, runBotTurn } from './helpers.mjs';

function missingBotWoodProducer() {
  const s = newState();
  placeInitialBotCards(s);
  const producer = Object.values(s.tiles).find(tile => tile.owner === 'bot' && tile.type === 'holzfaeller');
  delete s.tiles[`${producer.x},${producer.y}`];
  s.bot.gold = 300;
  s.bot.crafting = [{ pack: 'natur', duration: 240000, endsAt: Date.now() + 240000 }];
  return s;
}

test('bot buys and places a goal card once using its own shop and gold', t => {
  const s = missingBotWoodProducer();
  const price = Math.round(SHOP_PRICES.uncommon * (1 - SHOP_DISCOUNT));
  s.bot.shop.offers = [{ card: 'holzfaeller', price, bought: false }];
  const player = structuredClone({ gold: s.gold, resources: s.resources, shop: s.shop, deck: s.deck, quest: s.quest });
  const originalCount = Object.values(s.tiles).filter(tile => tile.owner === 'bot' && tile.type === 'holzfaeller').length;
  t.mock.method(Math, 'random', () => 0.99);
  assert.equal(runBotTurn(s), true);
  assert.equal(s.bot.gold, 300 - price);
  assert.equal(s.bot.shop.offers[0].bought, true);
  assert.deepEqual(s.bot.lastShopPurchase, { card: 'holzfaeller', price });
  assert.equal(s.bot.lastTurnPlaced, 1);
  const producers = Object.values(s.tiles).filter(tile => tile.owner === 'bot' && tile.type === 'holzfaeller');
  assert.equal(producers.length, originalCount + 1);
  assert.equal(producers[0].rarity, 'epic');
  assert.deepEqual({ gold: s.gold, resources: s.resources, shop: s.shop, deck: s.deck, quest: s.quest }, player);
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded);
  assert.equal(loaded.bot.shop.offers[0].bought, true);
  assert.equal(runBotTurn(loaded), false);
  assert.equal(loaded.bot.gold, 300 - price);
});

test('bot prioritizes its missing producer and buys at most one card per turn', () => {
  const s = missingBotWoodProducer();
  for (const [pos, tile] of Object.entries(s.tiles)) {
    if (tile.owner === 'bot' && tile.type === 'wald') delete s.tiles[pos];
  }
  s.bot.shop.offers = [
    { card: 'wald', price: 60, bought: false },
    { card: 'holzfaeller', price: 150, bought: false },
  ];
  assert.equal(runBotTurn(s), true);
  assert.equal(s.bot.gold, 150);
  assert.equal(s.bot.shop.offers[0].bought, false);
  assert.equal(s.bot.shop.offers[1].bought, true);
  assert.equal(s.bot.lastShopPurchase.card, 'holzfaeller');
});

test('bot buys an offered needed supplier and ignores unrelated or sold offers', () => {
  const s = missingBotWoodProducer();
  for (const [pos, tile] of Object.entries(s.tiles)) {
    if (tile.owner === 'bot' && tile.type === 'wald') delete s.tiles[pos];
  }
  s.bot.shop.offers = [
    { card: 'haus', price: 60, bought: false },
    { card: 'holzfaeller', price: 150, bought: true },
    { card: 'wald', price: 60, bought: false },
  ];
  assert.equal(runBotTurn(s), true);
  assert.equal(s.bot.gold, 240);
  assert.equal(s.bot.shop.offers[0].bought, false);
  assert.equal(s.bot.shop.offers[2].bought, true);
  assert.equal(s.bot.lastShopPurchase.card, 'wald');
  assert.equal(s.bot.lastTurnPlaced, 1);
});

test('bot does not buy with insufficient gold, an owned goal card, or no free territory', () => {
  const s = missingBotWoodProducer();
  s.bot.shop.offers = [{ card: 'haus', price: 60, bought: false }];
  assert.equal(runBotTurn(s), false);
  assert.equal(s.bot.shop.offers[0].bought, false);
  s.bot.shop.offers = [{ card: 'holzfaeller', price: 150, bought: false }];
  s.bot.gold = 149;
  assert.equal(runBotTurn(s), false);
  assert.equal(s.bot.shop.offers[0].bought, false);
  s.bot.gold = 300;
  s.bot.deck = ['holzfaeller'];
  s.bot.deckRarities = ['common'];
  s.bot.roundPending = false;
  assert.equal(runBotTurn(s), false);
  assert.equal(s.bot.shop.offers[0].bought, false);
  assert.equal(s.bot.gold, 300);

  const full = newState(32);
  full.bot.x = 20;
  full.bot.y = 20;
  full.bot.size = 16;
  full.bot.deck = [];
  full.bot.deckRarities = [];
  full.bot.gold = 300;
  full.bot.shop.offers = [{ card: 'holzfaeller', price: 150, bought: false }];
  for (let x = 12; x < 28; x++) for (let y = 12; y < 28; y++) {
    if (!full.tiles[`${x},${y}`]) addTile(full, 'gras', x, y, 'common', 'bot');
  }
  assert.equal(runBotTurn(full), false);
  assert.equal(full.bot.shop.offers[0].bought, false);
  assert.equal(full.bot.gold, 300);
});

test('bot shop refreshes independently with active time and survives migration', () => {
  const s = newState();
  assert.equal(s.bot.shop.offers.length, 4);
  const playerShop = structuredClone(s.shop);
  s.bot.shop.offers[0].bought = true;
  const round = s.bot.shop.round;
  advanceShop(s.bot, SHOP_INTERVAL - 1);
  assert.equal(shopStatus(s.bot).remaining, 1);
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded, Date.now() + 3600000);
  assert.deepEqual(loaded.bot.shop, s.bot.shop);
  assert.deepEqual(loaded.shop, playerShop);
  advanceShop(loaded.bot, 1);
  assert.equal(loaded.bot.shop.round, round + 1);
  assert.equal(loaded.bot.shop.elapsed, 0);
  assert.ok(loaded.bot.shop.offers.every(offer => !offer.bought));
  loaded.bot.shop.offers = [{ card: 'joker_shop', price: 300, bought: false }];
  advanceBotTurn(loaded, BOT_TURN_INTERVAL);
  assert.equal(loaded.bot.shop.elapsed, 0);
  assert.deepEqual(loaded.shop, playerShop);

  delete loaded.bot.shop;
  assert.equal(migrateState(loaded), true);
  assert.equal(loaded.bot.shop.offers.length, 4);
  assert.equal(loaded.bot.shop.elapsed, 0);
  assert.deepEqual(loaded.shop, playerShop);
  const migrated = structuredClone(loaded.bot.shop);
  migrateState(loaded);
  assert.deepEqual(loaded.bot.shop, migrated);
});

test('shop is open immediately and refreshes after five active minutes', () => {
  const s = newState();
  assert.deepEqual(shopStatus(s), { open: true, remaining: SHOP_INTERVAL });
  assert.equal(s.shop.offers.length, 4);
  assert.equal(new Set(s.shop.offers.map(o => o.card)).size, 4);
  const original = JSON.stringify(s.shop.offers);
  advanceShop(s, SHOP_INTERVAL - 1);
  assert.equal(JSON.stringify(s.shop.offers), original);
  assert.equal(shopStatus(s).remaining, 1);
  advanceShop(s, 1);
  assert.equal(s.shop.round, 2);
  assert.deepEqual(shopStatus(s), { open: true, remaining: SHOP_INTERVAL });
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded, Date.now() + 3600000);
  assert.deepEqual(loaded.shop, s.shop);
  assert.throws(() => advanceShop(s, -1), /Shop-Zeit/);
});

test('buying charges once and survives reload until the next refresh', () => {
  const s = newState();
  s.deck = [];
  s.gold = 1000;
  s.hand = 'wald';
  s.shop.offers[0] = { card: 'haus', price: Math.round(SHOP_PRICES.common * (1 - SHOP_DISCOUNT)), bought: false };
  const { card, price } = s.shop.offers[0];
  assert.equal(price, Math.round(SHOP_PRICES[CARDS[card].shopTier || CARDS[card].rarity] * (1 - SHOP_DISCOUNT)));
  const before = [...s.deck];
  assert.equal(buyShopCard(s, 'banditen', s.shop.round), false);
  s.gold = price - 1;
  assert.equal(buyShopCard(s, card, s.shop.round), false);
  assert.deepEqual(s.deck, before);
  s.gold = 1000;
  assert.equal(buyShopCard(s, card, s.shop.round), true);
  assert.equal(s.gold, 1000 - price);
  assert.deepEqual(s.deck, [...before, card]);
  assert.equal(s.hand, 'wald');
  const loaded = JSON.parse(JSON.stringify(s));
  assert.equal(buyShopCard(loaded, card, loaded.shop.round), false);
});

test('refreshes replace stock, reject stale offers and exclude the researched field joker', t => {
  let seed = 42;
  t.mock.method(Math, 'random', () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 2 ** 32;
  });
  const s = newState();
  const seen = new Set();
  for (let i = 0; i < 60; i++) {
    advanceShop(s, SHOP_INTERVAL);
    for (const offer of s.shop.offers) {
      seen.add(offer.card);
      assert.equal(offer.bought, false);
    }
    assert.equal(buyShopCard(s, s.shop.offers[0].card, s.shop.round - 1), false);
  }
  assert.deepEqual(seen, new Set(Object.keys(CARDS).filter(id =>
    id !== 'banditen' && id !== 'joker_gebiet' &&
    !['lagerhalle', 'kornlager', 'goldlager'].includes(id))));
  const before = s.shop.round;
  advanceShop(s, SHOP_INTERVAL * 2 + 60000);
  assert.equal(s.shop.round, before + 2);
  assert.deepEqual(shopStatus(s), { open: true, remaining: SHOP_INTERVAL - 60000 });
});

test('landscape shop offers survive migration and can be purchased', () => {
  const s = newState();
  s.deck = ['gras', 'haus'];
  s.deckRarities = ['rare', 'common'];
  s.hand = 'wasser';
  s.handRarity = 'epic';
  s.handPlacementSlots = [[0, 0]];
  s.shop.offers = [{ card: 'berge', price: 60, bought: false }, { card: 'haus', price: 60, bought: true }];
  assert.equal(migrateState(s), true);
  assert.deepEqual(s.shop.offers, [{ card: 'berge', price: 60, bought: false }, { card: 'haus', price: 60, bought: true }]);
  assert.deepEqual(s.deck, ['gras', 'haus']);
  assert.deepEqual(s.deckRarities, ['rare', 'common']);
  assert.equal(s.hand, 'wasser');
  assert.equal(s.handRarity, 'epic');
  assert.equal(migrateState(s), false);
  assert.equal(buyShopCard(s, 'berge', s.shop.round), true);
  assert.equal(s.deck.at(-1), 'berge');
});

test('old saves keep their stock, purchase flags and timer or receive initial offers', () => {
  const s = newState();
  migrateState(s);
  s.shop.elapsed = 180000;
  s.shop.offers[0].bought = true;
  const saved = JSON.stringify(s.shop);
  assert.equal(migrateState(s), false);
  assert.equal(JSON.stringify(s.shop), saved);
  s.shop = { elapsed: 180000, round: 0, offers: [] };
  assert.equal(migrateState(s), true);
  assert.equal(s.shop.offers.length, 4);
  assert.equal(s.shop.elapsed, 180000);
  assert.equal(migrateState(s), false);
  delete s.shop;
  assert.equal(migrateState(s), true);
  assert.equal(s.shop.offers.length, 4);
  assert.equal(s.shop.elapsed, 0);
});

test('shop joker refreshes immediately, resets timer and invalidates prior offers', () => {
  const s = newState();
  s.deck = ['joker_shop'];
  s.deckRarities = ['rare'];
  s.shop.elapsed = 220000;
  const round = s.shop.round;
  const oldCard = s.shop.offers[0].card;
  s.shop.offers[0].bought = true;
  assert.equal(drawCard(s), 'joker_shop');
  assert.equal(s.hand, null);
  assert.equal(s.shop.round, round + 1);
  assert.equal(s.shop.elapsed, 0);
  assert.ok(s.shop.offers.every(offer => !offer.bought));
  assert.equal(buyShopCard(s, oldCard, round), false);
  assert.deepEqual(JSON.parse(JSON.stringify(s)).shop, s.shop);
});

test('deleting the next card pays gold, but landscape and hazard cards are protected', async () => {
  const { newState, canDeleteCard, deleteNextCard, storageCapacity } = await import('../src/logic.js');
  const s = newState();
  s.deck = ['berge', 'holzfaeller', 'gras', 'banditen_niete'];
  s.deckRarities = ['common', 'common', 'common', 'common'];
  assert.equal(canDeleteCard(s), false);
  assert.equal(deleteNextCard(s), null);
  s.deck.shift(); s.deckRarities.shift();
  const gold = s.gold;
  assert.equal(deleteNextCard(s), 'holzfaeller');
  assert.equal(s.gold, Math.min(gold + 10, Math.max(gold, storageCapacity(s).gold)));
  assert.deepEqual(s.deck, ['gras', 'banditen_niete']);
  assert.equal(s.deckRarities.length, 2);
  assert.equal(canDeleteCard(s), false);
});
