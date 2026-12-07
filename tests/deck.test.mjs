import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANDIT_INTERVAL, BOT_GOALS, BOT_PACKS, BOT_TURN_INTERVAL, CARDS, DECK_CAPACITY, PACKS, SUPPLY_CHAINS, TILES } from '../src/config.js?v=56';
import { addTile, advanceBotTurn, botPackPriority, botProductionRates, buyShopCard, cardCount, canDeleteCard, deleteNextCard, drawCard, migrateState, newState as createState, openPack, placeInitialBotCards, returnHand, runBotTurn, updateBotProduction } from './helpers.mjs';

function newState(...args) {
  const state = createState(...args);
  state.bot.shop.offers = [{ card: 'joker_shop', price: 300, bought: false }];
  return state;
}

function botEconomy(s) {
  s.tiles = {};
  for (const [type, x, y] of [
    ['holzfaeller', 53, 53], ['wald', 52, 52], ['wald', 53, 52],
    ['windmuehle', 57, 53], ['feld', 56, 52], ['feld', 57, 52],
    ['workshop', 53, 57], ['werkzeugschmiede', 52, 56], ['werkzeugschmiede', 53, 56],
    ['taverne', 57, 57], ['haus', 56, 56], ['haus', 57, 56], ['schule', 58, 57],
  ]) addTile(s, type, x, y, 'common', 'bot');
}

test('bot starts one affordable pack in its active round using only its resources', () => {
  const s = newState();
  placeInitialBotCards(s);
  Object.assign(s.bot.resources, { holz: 30, korn: 25, werkzeug: 30 });
  const player = structuredClone({ ...s, bot: null });
  assert.equal(runBotTurn(s, 1000, { manageEconomy: false }), false);
  assert.equal(advanceBotTurn(s, BOT_TURN_INTERVAL - 1), false);
  assert.deepEqual(s.bot.crafting, []);
  const before = Date.now();
  assert.equal(advanceBotTurn(s, 1), true);
  assert.equal(s.bot.crafting.length, 1);
  const job = s.bot.crafting[0];
  assert.equal(job.pack, 'natur');
  assert.equal(job.duration, PACKS.natur.duration);
  assert.ok(job.endsAt >= before + job.duration);
  assert.equal(s.bot.resources.holz, 0);
  assert.equal(s.bot.resources.korn, 0);
  assert.equal(s.bot.resources.werkzeug, 0);
  assert.equal(runBotTurn(s), false);
  assert.deepEqual({ ...s, bot: null }, player);
});

test('bot pack finishes offline once without a production tick or affecting the player', t => {
  const s = newState();
  placeInitialBotCards(s);
  Object.assign(s.bot.resources, { holz: 30, korn: 25, werkzeug: 30 });
  runBotTurn(s, 1000);
  const end = s.bot.crafting[0].endsAt;
  s.bot.productionAt = end - 1;
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded, end - 1);
  const player = structuredClone({ ...loaded, bot: null });
  const resources = structuredClone(loaded.bot.resources);
  assert.equal(runBotTurn(loaded, end - 1), false);
  assert.deepEqual(loaded.bot.resources, resources);
  t.mock.method(Math, 'random', () => 0);
  assert.equal(updateBotProduction(loaded, end - 1), false);
  assert.deepEqual(loaded.bot.deck, []);
  assert.equal(updateBotProduction(loaded, end), true);
  assert.deepEqual(loaded.bot.deck, ['wald', 'wald', 'wald']);
  assert.deepEqual(loaded.bot.deckRarities, ['common', 'common', 'common']);
  assert.deepEqual(loaded.bot.crafting, []);
  assert.equal(loaded.bot.roundPending, true);
  assert.deepEqual({ ...loaded, bot: null }, player);
  const finished = JSON.parse(JSON.stringify(loaded));
  migrateState(finished, end);
  assert.equal(updateBotProduction(finished, end), false);
  assert.deepEqual(finished.bot.deck, loaded.bot.deck);
  runBotTurn(finished, end, { manageEconomy: false });
  assert.equal(finished.bot.lastTurnPlaced, 3);
  assert.deepEqual(finished.bot.deck, []);
});

test('a finished bot pack can be opened, placed and followed by a new pack in one turn', t => {
  const s = newState();
  placeInitialBotCards(s);
  const now = Date.now();
  s.bot.productionAt = now;
  s.bot.crafting = [{ pack: 'natur', duration: PACKS.natur.duration, endsAt: now }];
  Object.assign(s.bot.resources, { holz: 100, korn: 100, werkzeug: 100 });
  const player = structuredClone({ gold: s.gold, resources: s.resources, deck: s.deck });
  t.mock.method(Math, 'random', () => 0);
  assert.equal(updateBotProduction(s, now), true);
  assert.equal(advanceBotTurn(s, BOT_TURN_INTERVAL), true);
  assert.equal(s.bot.lastTurnPlaced, 3);
  assert.deepEqual(s.bot.deck, []);
  assert.equal(s.bot.roundPending, false);
  assert.equal(s.bot.crafting.length, 1);
  assert.ok(s.bot.crafting[0].endsAt > now);
  assert.deepEqual({ gold: s.gold, resources: s.resources, deck: s.deck }, player);
});

test('bot rotates packs when production chains are active and retains unplayable jokers', t => {
  const s = newState();
  placeInitialBotCards(s);
  botEconomy(s);
  t.mock.method(Math, 'random', () => 0);
  let now = s.bot.productionAt;
  for (const pack of ['natur', 'basis', 'humancity', 'natur']) {
    Object.assign(s.bot.resources, { holz: 100, korn: 100, werkzeug: 100 });
    runBotTurn(s, now);
    assert.equal(s.bot.crafting[0].pack, pack);
    now += PACKS[pack].duration;
    updateBotProduction(s, now);
    assert.ok(s.bot.deck.length >= 2);
    assert.ok(s.bot.deck.every(card => PACKS[pack].weights[card]));
    assert.equal(s.bot.deckRarities.length, s.bot.deck.length);
    assert.equal(s.bot.roundPending, true);
    runBotTurn(s, now, { manageEconomy: false });
    assert.deepEqual(s.bot.deck, []);
  }
  t.mock.restoreAll();
  t.mock.method(Math, 'random', () => 0.99);
  s.bot.nextPack = 'humancity';
  Object.assign(s.bot.resources, { holz: 100, korn: 100, werkzeug: 100 });
  runBotTurn(s, now);
  updateBotProduction(s, now + PACKS.humancity.duration);
  assert.deepEqual(s.bot.deck, ['joker_banditenschwaeche', 'joker_banditenschwaeche']);
  assert.equal(s.bot.roundPending, false);
});

test('bot prioritizes missing production chains using only its own neighboring tiles', () => {
  const s = newState();
  placeInitialBotCards(s);
  botEconomy(s);
  s.bot.nextPack = 'natur';
  assert.equal(botPackPriority(s).reason, 'ausgewogener Nachschub');
  delete s.tiles['53,53'];
  addTile(s, 'holzfaeller', 0, 0);
  assert.deepEqual([botPackPriority(s).pack, botPackPriority(s).needed], ['basis', ['holzfaeller']]);
  addTile(s, 'holzfaeller', 53, 53, 'common', 'bot');
  delete s.tiles['52,52'];
  addTile(s, 'wald', 52, 52);
  assert.deepEqual([botPackPriority(s).pack, botPackPriority(s).needed, botPackPriority(s).missing], ['natur', ['wald'], 1]);
  s.tiles['52,52'].owner = 'bot';
  delete s.tiles['57,53'];
  assert.deepEqual([botPackPriority(s).pack, botPackPriority(s).needed], ['basis', ['windmuehle']]);
  addTile(s, 'windmuehle', 57, 53, 'common', 'bot');
  delete s.tiles['56,52'];
  assert.deepEqual([botPackPriority(s).pack, botPackPriority(s).needed], ['natur', ['feld']]);
  addTile(s, 'feld', 56, 52, 'common', 'bot');
  delete s.tiles['53,56'];
  assert.deepEqual([botPackPriority(s).pack, botPackPriority(s).needed], ['basis', ['werkzeugschmiede']]);
  addTile(s, 'werkzeugschmiede', 53, 56, 'common', 'bot');
  delete s.tiles['56,56'];
  assert.deepEqual([botPackPriority(s).pack, botPackPriority(s).needed], ['humancity', ['haus']]);
  addTile(s, 'haus', 56, 56, 'common', 'bot');
  delete s.tiles['58,57'];
  assert.deepEqual([botPackPriority(s).pack, botPackPriority(s).needed], ['humancity', ['schule']]);
  s.bot.research.endsAt = 1234;
  assert.equal(botPackPriority(s).resource, 'forschung');
  s.bot.research.endsAt = null;
  s.bot.research.completed = true;
  assert.equal(botPackPriority(s).resource, 'forschung');
  s.bot.packResearch.completed = true;
  assert.equal(botPackPriority(s).reason, 'ausgewogener Nachschub');
});

test('bot uses required cards already in its deck before buying another pack', () => {
  const s = newState();
  placeInitialBotCards(s);
  botEconomy(s);
  delete s.tiles['52,52'];
  s.bot.deck = ['wald'];
  s.bot.deckRarities = ['common'];
  s.bot.roundPending = true;
  const priority = botPackPriority(s);
  assert.deepEqual(priority.needed, ['wald']);
  assert.equal(priority.owned, 1);
  assert.equal(priority.pack, null);
  assert.equal(runBotTurn(s, 1000), true);
  assert.deepEqual(s.bot.deck, []);
  assert.notEqual(botPackPriority(s).resource, 'holz');
});

test('bot places the goal card first when only one field remains', () => {
  const s = newState();
  s.bot.gold = 0;
  for (let x = 52; x < 60; x++) for (let y = 52; y < 60; y++) {
    if (!s.tiles[`${x},${y}`] && (x !== 52 || y !== 52)) addTile(s, 'gras', x, y, 'common', 'bot');
  }
  s.bot.deck = ['haus', 'holzfaeller'];
  s.bot.deckRarities = ['common', 'common'];
  s.bot.roundPending = true;
  runBotTurn(s, 1000, { manageEconomy: false });
  assert.equal(s.tiles['52,52'].type, 'holzfaeller');
  assert.deepEqual(s.bot.deck, ['haus']);
});

test('bot recognizes new configured goals, chains and packs without planner changes', t => {
  BOT_GOALS.push({ resource: 'tee', name: 'Tee' });
  SUPPLY_CHAINS.teehaus = { supplier: 'teeplantage', resource: 'tee' };
  TILES.teehaus = { name: 'Teehaus', rarity: 'common' };
  TILES.teeplantage = { name: 'Teeplantage', rarity: 'common' };
  CARDS.teehaus = TILES.teehaus;
  CARDS.teeplantage = TILES.teeplantage;
  t.after(() => {
    BOT_GOALS.pop();
    delete SUPPLY_CHAINS.teehaus;
    delete TILES.teehaus;
    delete TILES.teeplantage;
    delete CARDS.teehaus;
    delete CARDS.teeplantage;
    const index = BOT_PACKS.indexOf('teepack');
    if (index >= 0) BOT_PACKS.splice(index, 1);
    delete PACKS.teepack;
  });
  const s = newState();
  placeInitialBotCards(s);
  botEconomy(s);
  let plan = botPackPriority(s);
  assert.equal(plan.resource, 'tee');
  assert.deepEqual(plan.needed, ['teehaus']);
  assert.deepEqual(plan.support, ['teeplantage']);
  assert.equal(plan.pack, null);
  assert.deepEqual(plan.choices, []);
  assert.equal(runBotTurn(s, 1000), false);

  PACKS.teepack = { name: 'Tee-Pack', weights: { teehaus: 1, teeplantage: 1 },
    extraChance: 0.4, hazardChance: 0, cost: { holz: 5 }, duration: 1000 };
  BOT_PACKS.push('teepack');
  plan = botPackPriority(s);
  assert.equal(plan.pack, 'teepack');
  const before = s.bot.resources.holz;
  assert.equal(runBotTurn(s, 1000), true);
  assert.equal(s.bot.crafting[0].pack, 'teepack');
  assert.equal(s.bot.resources.holz, before - 5);
  s.bot.crafting = [];
  s.bot.deck = ['teehaus'];
  s.bot.deckRarities = ['common'];
  assert.equal(botPackPriority(s).pack, null);
  assert.equal(botPackPriority(s).owned, 1);
  s.bot.deck = [];
  s.bot.deckRarities = [];
  addTile(s, 'teehaus', 59, 58, 'common', 'bot');
  plan = botPackPriority(s);
  assert.deepEqual(plan.needed, ['teeplantage']);
  assert.equal(plan.missing, 2);
  assert.equal(plan.pack, 'teepack');
  addTile(s, 'gras', 58, 58, 'common', 'bot');
  s.bot.deck = ['joker_verwandeln'];
  s.bot.deckRarities = ['rare'];
  assert.equal(runBotTurn(s, 2000), true);
  assert.equal(s.tiles['58,58'].type, 'teeplantage');
  assert.equal(botPackPriority(s).missing, 1);
  addTile(s, 'teeplantage', 59, 59, 'common', 'bot');
  assert.equal(botPackPriority(s).reason, 'ausgewogener Nachschub');
});

test('bot seeks a new producer when the existing one has no room for suppliers', () => {
  const s = newState();
  s.tiles = {};
  addTile(s, 'holzfaeller', 55, 55, 'common', 'bot');
  for (let x = 54; x <= 56; x++) for (let y = 54; y <= 56; y++) {
    if (x !== 55 || y !== 55) addTile(s, 'gras', x, y, 'common', 'bot');
  }
  const plan = botPackPriority(s);
  assert.equal(plan.reason, 'Holz: neuer Produzent benötigt');
  assert.deepEqual(plan.needed, ['holzfaeller']);
});

test('bot chooses packs from the configured card probabilities', t => {
  const s = newState();
  placeInitialBotCards(s);
  botEconomy(s);
  delete s.tiles['53,53'];
  assert.equal(botPackPriority(s).pack, 'basis');
  PACKS.natur.weights.holzfaeller = 100;
  t.after(() => { delete PACKS.natur.weights.holzfaeller; });
  assert.equal(botPackPriority(s).pack, 'natur');
});

test('bot waits rather than buying an unrelated pack for a missing producer', () => {
  const s = newState();
  placeInitialBotCards(s);
  botEconomy(s);
  delete s.tiles['53,53'];
  s.bot.nextPack = 'humancity';
  Object.assign(s.bot.resources, { holz: 100, korn: 100, werkzeug: 100 });
  assert.equal(runBotTurn(s, 1000), true);
  assert.equal(s.bot.crafting[0].pack, 'basis');
  assert.deepEqual(
    { holz: s.bot.resources.holz, korn: s.bot.resources.korn, werkzeug: s.bot.resources.werkzeug },
    { holz: 45, korn: 55, werkzeug: 50 },
  );
  s.bot.crafting = [];
  Object.assign(s.bot.resources, { holz: 30, korn: 25, werkzeug: 30 });
  const resources = structuredClone(s.bot.resources);
  assert.equal(runBotTurn(s, 2000), false);
  assert.deepEqual(s.bot.crafting, []);
  assert.deepEqual(s.bot.resources, resources);
});

test('bot uses the explorer pack when human city is needed but unaffordable', () => {
  const s = newState();
  placeInitialBotCards(s);
  botEconomy(s);
  delete s.tiles['57,57'];
  Object.assign(s.bot.resources, { holz: 55, korn: 45, werkzeug: 50 });
  assert.equal(botPackPriority(s).pack, 'humancity');
  assert.equal(runBotTurn(s, 1000), true);
  assert.equal(s.bot.crafting[0].pack, 'basis');
  assert.equal(s.bot.resources.holz, 0);
  assert.equal(s.bot.resources.korn, 0);
  assert.equal(s.bot.resources.werkzeug, 0);
});

test('bot refuses unaffordable or space-blocked packs and falls back to an affordable pack', () => {
  const s = newState();
  placeInitialBotCards(s);
  Object.assign(s.bot.resources, { holz: 29, korn: 25, werkzeug: 30 });
  assert.equal(runBotTurn(s), false);
  assert.deepEqual(s.bot.crafting, []);
  s.bot.nextPack = 'humancity';
  s.bot.resources.holz = 30;
  assert.equal(runBotTurn(s, 1000), true);
  assert.equal(s.bot.crafting[0].pack, 'natur');
  s.bot.crafting = [];
  Object.assign(s.bot.resources, { holz: 100, korn: 100, werkzeug: 100 });
  s.bot.gold = 0;
  for (let x = 52; x < 60; x++) for (let y = 52; y < 60; y++) {
    if (!s.tiles[`${x},${y}`]) addTile(s, 'gras', x, y, 'common', 'bot');
  }
  const before = structuredClone(s.bot.resources);
  assert.equal(runBotTurn(s), false);
  assert.deepEqual(s.bot.crafting, []);
  assert.deepEqual(s.bot.resources, before);
});

test('older bot saves gain an empty crafting queue without losing progress', () => {
  const s = newState();
  delete s.bot.crafting;
  delete s.bot.nextPack;
  const resources = structuredClone(s.bot.resources);
  migrateState(s);
  assert.deepEqual(s.bot.crafting, []);
  assert.equal(s.bot.nextPack, 'natur');
  assert.deepEqual(s.bot.resources, resources);
});

test('bot uses its bandit jokers only when its territory is threatened', () => {
  const s = newState();
  const threatened = addTile(s, 'haus', 55, 55, 'common', 'bot');
  const camp = addTile(s, 'banditen', 54, 54);
  camp.target = { x: threatened.x, y: threatened.y };
  s.bot.deck = ['joker_schutz'];
  s.bot.deckRarities = ['rare'];
  assert.equal(runBotTurn(s), true);
  assert.equal(s.protectedFields['55,55'], true);
  assert.deepEqual(s.bot.deck, []);

  camp.charges = 3;
  s.bot.deck = ['joker_banditenschwaeche'];
  s.bot.deckRarities = ['rare'];
  addTile(s, 'banditen', 2, 2).charges = 2;
  assert.equal(runBotTurn(s), true);
  assert.equal(camp.charges, 1);
  assert.equal(s.tiles['2,2'].charges, 1);
  assert.deepEqual(s.bot.deck, []);

  s.bot.deck = ['joker_banditenzeit'];
  s.bot.deckRarities = ['rare'];
  s.banditElapsed = BANDIT_INTERVAL / 2;
  assert.equal(runBotTurn(s), true);
  assert.equal(s.banditElapsed, 0);
  assert.deepEqual(s.bot.deck, []);

  s.bot.deck = ['joker_banditenzeit', 'joker_banditenschwaeche'];
  s.bot.deckRarities = ['rare', 'rare'];
  s.banditElapsed = 0;
  camp.charges = 1;
  assert.equal(runBotTurn(s), false);
  assert.deepEqual(s.bot.deck, ['joker_banditenzeit', 'joker_banditenschwaeche']);
});

test('bot plants fertile ground for an upcoming windmill and gains its production bonus', () => {
  const s = newState();
  addTile(s, 'feld', 53, 53, 'common', 'bot');
  addTile(s, 'feld', 54, 53, 'common', 'bot');
  s.bot.deck = ['joker_fruchtboden', 'windmuehle'];
  s.bot.deckRarities = ['rare', 'common'];
  s.bot.roundPending = true;
  assert.equal(runBotTurn(s, Date.now(), { manageEconomy: false }), true);
  const windmill = Object.values(s.tiles).find(tile => tile.owner === 'bot' && tile.type === 'windmuehle');
  assert.ok(windmill);
  assert.equal(s.fertileFields[`${windmill.x},${windmill.y}`], true);
  assert.equal(botProductionRates(s).korn, 5);
  assert.deepEqual(s.bot.deck, []);
});

test('bot saves the fertile-ground joker until a windmill can use it', () => {
  const s = newState();
  addTile(s, 'feld', 53, 53, 'common', 'bot');
  addTile(s, 'feld', 54, 53, 'common', 'bot');
  s.bot.deck = ['joker_fruchtboden'];
  s.bot.deckRarities = ['rare'];
  assert.equal(runBotTurn(s), false);
  assert.deepEqual(s.bot.deck, ['joker_fruchtboden']);
  assert.deepEqual(s.fertileFields, {});
});

test('bot deletes an unpaired landscape tile only when its territory is nearly full', () => {
  const s = newState();
  const half = s.bot.size / 2;
  const occupied = () => Object.values(s.tiles).filter(tile =>
    tile.x >= s.bot.x - half && tile.x < s.bot.x + half &&
    tile.y >= s.bot.y - half && tile.y < s.bot.y + half).length;
  for (let x = s.bot.x - half; x < s.bot.x + half; x++) for (let y = s.bot.y - half; y < s.bot.y + half; y++) {
    if (occupied() >= 48) break;
    if (!s.tiles[`${x},${y}`]) addTile(s, 'gras', x, y, 'common', 'bot');
  }
  const before = Object.values(s.tiles).filter(tile => tile.owner === 'bot').length;
  s.bot.deck = ['joker_loeschen'];
  s.bot.deckRarities = ['rare'];
  s.bot.gold = 0;
  assert.equal(runBotTurn(s), true);
  assert.equal(Object.values(s.tiles).filter(tile => tile.owner === 'bot').length, before - 1);
  assert.deepEqual(s.bot.deck, []);
});

test('bot transforms a spare landscape tile only when it advances a missing production chain', () => {
  const s = newState();
  for (const tile of Object.values(s.tiles)) if (tile.owner === 'bot' && tile.type !== 'rathaus') {
    delete s.tiles[`${tile.x},${tile.y}`];
  }
  const land = addTile(s, 'gras', 55, 55, 'common', 'bot');
  s.bot.deck = ['joker_verwandeln'];
  s.bot.deckRarities = ['rare'];
  assert.equal(botPackPriority(s).reason, 'Holz: Produzent fehlt');
  assert.equal(runBotTurn(s), true);
  assert.equal(land.type, 'holzfaeller');
  assert.equal(botPackPriority(s).reason, 'Holz: Zulieferer fehlen');
  assert.deepEqual(s.bot.deck, []);

  const blocked = newState();
  blocked.bot.deck = ['joker_verwandeln'];
  blocked.bot.deckRarities = ['rare'];
  const ownTiles = structuredClone(blocked.tiles);
  assert.equal(runBotTurn(blocked), false);
  assert.deepEqual(blocked.bot.deck, ['joker_verwandeln']);
  assert.deepEqual(blocked.tiles, ownTiles);
});

test('bot keeps player-specific jokers until they have an independent bot effect', () => {
  const s = newState();
  s.bot.deck = ['joker_freizug', 'joker_shop', 'joker_quest'];
  s.bot.deckRarities = ['rare', 'rare', 'rare'];
  const player = structuredClone({
    gold: s.gold, resources: s.resources, quest: s.quest, shop: s.shop, freeMoves: s.freeMoves,
  });
  assert.equal(runBotTurn(s), false);
  assert.deepEqual(s.bot.deck, ['joker_freizug', 'joker_shop', 'joker_quest']);
  assert.deepEqual({
    gold: s.gold, resources: s.resources, quest: s.quest, shop: s.shop, freeMoves: s.freeMoves,
  }, player);
});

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

test('opening a player pack leaves existing bot cards and pending work unchanged', () => {
  const s = newState();
  placeInitialBotCards(s);
  s.bot.deck = ['haus', 'joker_schutz'];
  s.bot.deckRarities = ['epic', 'rare'];
  s.bot.roundPending = true;
  s.bot.crafting = [{ pack: 'basis', duration: PACKS.basis.duration, endsAt: Date.now() + PACKS.basis.duration }];
  const bot = structuredClone(s.bot);
  s.deck = [];
  s.deckRarities = [];
  s.packs.natur = 1;
  s.pendingPacks = { natur: ['wald', 'feld', 'banditen_niete'] };
  const result = openPack(s, 'natur');
  assert.equal(result.status, 'opened');
  assert.deepEqual(s.deck, ['wald', 'feld']);
  assert.equal(s.deckRarities.length, 2);
  assert.deepEqual(s.bot, bot);
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded);
  assert.deepEqual(loaded.bot.deck, bot.deck);
  assert.deepEqual(loaded.bot.deckRarities, bot.deckRarities);
  assert.deepEqual(loaded.bot.crafting, bot.crafting);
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

test('bot supplies and plays its own cards independently of player pack openings', t => {
  const s = newState();
  placeInitialBotCards(s);
  s.deck = [];
  s.deckRarities = [];
  s.packs.natur = 1;
  s.pendingPacks = { natur: ['feld', 'haus'] };
  assert.equal(openPack(s, 'natur').status, 'opened');
  assert.deepEqual(s.bot.deck, []);
  assert.equal(s.bot.roundPending, false);
  const playerDeck = [...s.deck];
  const playerRarities = [...s.deckRarities];
  Object.assign(s.bot.resources, { holz: 30, korn: 25, werkzeug: 30 });
  s.bot.productionAt = 1000;
  assert.equal(runBotTurn(s, 1000), true);
  t.mock.method(Math, 'random', () => 0);
  updateBotProduction(s, 1000 + PACKS.natur.duration);
  assert.deepEqual(s.bot.deck, ['wald', 'wald', 'wald']);
  assert.equal(s.bot.roundPending, true);
  runBotTurn(s, 1000 + PACKS.natur.duration, { manageEconomy: false });
  assert.equal(s.bot.lastTurnPlaced, 3);
  assert.deepEqual(s.bot.deck, []);
  assert.deepEqual(s.deck, playerDeck);
  assert.deepEqual(s.deckRarities, playerRarities);
});

test('player shop purchases and hazards do not change the bot inventory', () => {
  const s = newState();
  placeInitialBotCards(s);
  s.deck = [];
  s.deckRarities = [];
  s.gold = 1000;
  s.shop.offers = [{ card: 'haus', price: 60, bought: false }];
  assert.equal(buyShopCard(s, 'haus', s.shop.round), true);
  assert.deepEqual(s.deck, ['haus']);
  assert.deepEqual(s.bot.deck, []);
  assert.deepEqual(s.bot.deckRarities, []);
  assert.equal(s.bot.roundPending, false);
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

test('pack hazards trigger immediately only on successful opening when re-enabled', t => {
  const previous = PACKS.natur.hazardChance;
  t.after(() => { PACKS.natur.hazardChance = previous; });
  PACKS.natur.hazardChance = 0.1;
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

test('a pack with no possible bandit target stays closed and retains its roll when hazards are enabled', t => {
  const previous = PACKS.natur.hazardChance;
  t.after(() => { PACKS.natur.hazardChance = previous; });
  PACKS.natur.hazardChance = 0.1;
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

test('saved pack rolls discard bandit hazards while preserving cards, even when full', () => {
  const s = newState();
  s.deck = Array(5).fill('wald');
  s.deckRarities = Array(5).fill('common');
  s.packs.natur = 1;
  s.pendingPacks = { natur: ['wald', 'feld', 'banditen_niete'] };
  assert.equal(openPack(s, 'natur').status, 'full');
  assert.deepEqual(s.pendingPacks.natur, ['wald', 'feld']);
  const loaded = JSON.parse(JSON.stringify(s));
  migrateState(loaded);
  loaded.deck.pop();
  loaded.deckRarities.pop();
  const result = openPack(loaded, 'natur');
  assert.equal(result.status, 'opened');
  assert.deepEqual(result.cards, ['wald', 'feld']);
  assert.equal(result.bandit, null);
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
