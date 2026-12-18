import { TILES, JOKERS, HAZARDS, CARDS, RARITY, RESOURCE_CHAINS, LAND_TYPES, START_GOLD, START_TILE, TOWN_HALL_OUTPUT, START_DECK, START_RESOURCES, BASE_CAPACITY, STORAGE_BONUS, LAGER_BONUS, PRODUCTION_INTERVAL, BANDIT_INTERVAL, BANDIT_CHARGES, BOT_TURN_INTERVAL, BOT_TERRITORY_WARNING_RATIO, BOT_TERRITORY_FIELDS_PER_TURN, TERRITORY_FIELD_COST, BOT_DIFFICULTIES, BOT_GOALS, BOT_PACKS, GUARD_RADIUS, QUESTS, QUEST_REWARD, PACKS, SHUFFLE_COST, DELETE_CARD_REWARD, FORTIFY_COST, WEAPON_IRON_COST, UNDELETABLE_CARDS, START_SIZE, WORLD_SIZE, WORLD_SIZES, BOT_START, RESEARCH_COST, RESEARCH_DURATION, SHOP_INTERVAL, SHOP_OFFER_COUNT, SHOP_PRICES, SHOP_DISCOUNT, SUPPLY_CHAINS, MIN_SUPPLIERS, SUPPLIER_OUTPUT, EMERGENCY_RATE, SPECIAL_SLOT_SHARE, SPECIAL_SLOT_CLEARANCE, MAX_FIELD_SLOTS, SLOT_REROLL_COST, SLOT_REROLL_MAX_COST, MOVE_STEP_COST, SWAP_COST, FREE_MOVE_JOKER, DECK_CAPACITY, DECK_RESEARCH, FREE_DECK_INTERVAL, FAST_FREE_DECK_INTERVAL, FREE_DECK_RESEARCH_COST, FREE_DECK_RESEARCH_DURATION, FREE_DECK_CARD_COUNT, MAX_CRAFT_JOBS } from './config.js?v=70';

const key = (x, y) => `${x},${y}`;
export const DIRS4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export function botTurnInterval(s) {
  const difficulty = s?.bot?.difficulty || 'easy';
  return BOT_DIFFICULTIES[difficulty]?.turnInterval || BOT_TURN_INTERVAL;
}

export const baseRarity = type => CARDS[type].rarity;
export const tileRarity = tile => tile.rarity || baseRarity(tile.type);
export const tileStrength = tile => RARITY[tileRarity(tile)].strength;
export const guardRadius = () => GUARD_RADIUS;
export const matchesTileFilter = (tile, filter) => filter.kind === 'resource'
  ? RESOURCE_CHAINS[filter.id].includes(tile.type)
  : tile.type === filter.id;

export function rollRarity(type) {
  const base = baseRarity(type);
  if (!TILES[type] || type === 'banditen') return base;
  const entries = Object.entries(RARITY);
  const minimum = entries.findIndex(([id]) => id === base);
  const eligible = entries.slice(minimum);
  return pickWeighted(eligible.map(([id, rarity]) => [id, rarity.weight]));
}

function ensureDeckRarities(s) {
  if (!Array.isArray(s.deckRarities) || s.deckRarities.length !== s.deck.length) {
    s.deckRarities = s.deck.map(baseRarity);
  }
}

function addCards(s, cards) {
  ensureDeckRarities(s);
  const rarities = cards.map(rollRarity);
  s.deck.push(...cards);
  s.deckRarities.push(...rarities);
  rememberTileTypes(s, cards);
}

function rememberTileTypes(s, cards = []) {
  let changed = false;
  if (!Array.isArray(s.discoveredSlotTypes)) {
    s.discoveredSlotTypes = [];
    changed = true;
  }
  for (const type of cards) {
    if (TILES[type] && type !== 'banditen' && type !== 'rathaus' && !s.discoveredSlotTypes.includes(type)) {
      s.discoveredSlotTypes.push(type);
      changed = true;
    }
  }
  return changed;
}

function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function slotRandom() {
  const random = new Uint32Array(1);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(random);
    return random[0] / 0x100000000;
  }
  return Math.random();
}

function shuffledSlots(options) {
  const values = [...options];
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(slotRandom() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

export function newState(worldSize = WORLD_SIZE) {
  if (!WORLD_SIZES.includes(worldSize)) throw new Error(`Ungültige Spielfeldgröße: ${worldSize}`);
  const s = { gold: START_GOLD, resources: { ...START_RESOURCES }, research: { completed: false, endsAt: null }, productionAt: Date.now(), banditElapsed: 0, packs: {}, crafting: [], size: WORLD_SIZE, influenceSize: START_SIZE, playerOrigin: { x: -START_SIZE / 2, y: -START_SIZE / 2 }, bot: { ...BOT_START, roundElapsed: 0, roundPending: false, turnCount: 0, lastTurnPlaced: 0, difficulty: 'easy', resourceBonusApplied: 0 }, nextId: 1, tiles: {}, tileSlots: {}, discoveredSlotTypes: [], hand: null, deck: shuffled(Object.entries(START_DECK).flatMap(([id, n]) => Array(n).fill(id))) };
  s.deckCapacityLevel = 0;
  s.deckResearch = [
    { completed: false, endsAt: null },
    { completed: false, endsAt: null },
  ];
  s.freeDeckResearch = { completed: false, endsAt: null };
  s.freeDeckElapsed = 0;
  s.freeDeckReady = false;
  s.size = worldSize;
  s.bot.x = s.playerOrigin.x + worldSize - START_SIZE / 2;
  s.bot.y = s.playerOrigin.y + worldSize - START_SIZE / 2;
  s.deckRarities = s.deck.map(rollRarity);
  s.bot.gold = START_GOLD;
  s.bot.resources = { ...START_RESOURCES };
  s.bot.research = { completed: false, endsAt: null };
  s.bot.packResearch = { completed: false, endsAt: null };
  s.packResearch = { completed: false, endsAt: null };
  s.territory = { player: {}, bot: {} };
  s.bot.crafting = [];
  s.bot.nextPack = 'natur';
  s.bot.deck = [...s.deck];
  s.bot.deckRarities = [...s.deckRarities];
  rememberTileTypes(s, s.deck);
  rememberTileTypes(s.bot, s.bot.deck);
  s.bot.productionAt = s.productionAt;
  s.shop = { elapsed: 0, round: 0, offers: [] };
  refreshShop(s);
  s.bot.shop = { elapsed: 0, round: 0, offers: [] };
  refreshShop(s.bot);
  s.protectedFields = {};
  const startX = s.playerOrigin.x + START_SIZE / 2;
  const startY = s.playerOrigin.y + START_SIZE / 2;
  addTile(s, START_TILE, startX, startY);
  addTile(s, 'wachturm', startX + 1, startY);
  addTile(s, 'rathaus', s.bot.x, s.bot.y, baseRarity('rathaus'), 'bot');
  s.bot.tileSlots = {};
  initializeTerritorySlots(s, 'player');
  initializeTerritorySlots(s, 'bot');
  setStarterSlots(s, 'player', startX, startY);
  setStarterSlots(s, 'bot', s.bot.x, s.bot.y);
  s.specialSlots = {};
  addSpecialSlots(s);
  s.questRewards = {};
  s.quest = newQuest(Date.now());
  return s;
}

function newQuest(now, previousId) {
  const ids = Object.keys(QUESTS).filter(id => id !== previousId);
  const id = ids[Math.floor(Math.random() * ids.length)];
  const resources = Object.keys(QUEST_REWARD);
  const resource = resources[Math.floor(Math.random() * resources.length)];
  return { id, progress: 0, endsAt: now + QUESTS[id].duration, reward: { resource, amount: QUEST_REWARD[resource] } };
}

export function advanceQuest(s, now = Date.now()) {
  if (!s.quest || now < s.quest.endsAt) return false;
  s.questLast = { id: s.quest.id, expired: true };
  s.quest = newQuest(now, s.quest.id);
  return true;
}

export function collectQuestRewards(s) {
  const received = {};
  const caps = storageCapacity(s);
  for (const [resource, amount] of Object.entries(s.questRewards || {})) {
    const current = resource === 'gold' ? s.gold : s.resources[resource];
    const available = Math.max(0, (caps[resource] ?? Infinity) - current);
    const added = Math.min(amount, available);
    if (!added) continue;
    if (resource === 'gold') s.gold += added;
    else s.resources[resource] += added;
    s.questRewards[resource] -= added;
    if (!s.questRewards[resource]) delete s.questRewards[resource];
    received[resource] = added;
  }
  return received;
}

function completeQuest(s, now) {
  const { id, reward } = s.quest;
  if (!s.questRewards) s.questRewards = {};
  s.questRewards[reward.resource] = (s.questRewards[reward.resource] || 0) + reward.amount;
  collectQuestRewards(s);
  s.questLast = { id, reward };
  s.quest = newQuest(now, id);
}

function recordQuestEvent(s, event, now, tile) {
  if (!s.quest) return;
  advanceQuest(s, now);
  const quest = QUESTS[s.quest.id];
  if (quest.event !== event || (quest.tile && quest.tile !== tile?.type)) return;
  if (quest.suppliers && suppliersOf(s, tile, SUPPLY_CHAINS[tile.type]).length < quest.suppliers) return;
  s.quest.progress++;
  if (s.quest.progress >= quest.target) completeQuest(s, now);
}

const RARITY_IDS = Object.keys(RARITY);
export const upgradedRarity = rarity => RARITY_IDS[Math.min(RARITY_IDS.indexOf(rarity) + 1, RARITY_IDS.length - 1)];
export const isSpecialSlot = (s, x, y) => !!s.specialSlots?.[key(x, y)];

export function placementRarity(s, type, rarity, x, y) {
  const own = rarity || baseRarity(type);
  return isSpecialSlot(s, x, y) ? upgradedRarity(own) : own;
}

// Verteilt Spezial-Bauplätze auf freie Felder ohne Slot, die nicht direkt am Startbereich liegen.
function addSpecialSlots(s, isNew = () => true) {
  const origin = worldOrigin(s);
  const startX = s.playerOrigin ? s.playerOrigin.x + START_SIZE / 2 : 0;
  const startY = s.playerOrigin ? s.playerOrigin.y + START_SIZE / 2 : 0;
  const cells = [];
  for (let x = origin.x; x < origin.x + s.size; x++) for (let y = origin.y; y < origin.y + s.size; y++) {
    if (!isNew(x, y) || !inPlayerTerritory(s, x, y) || s.tiles[key(x, y)]) continue;
    if (Math.max(Math.abs(x - startX), Math.abs(y - startY)) <= SPECIAL_SLOT_CLEARANCE ||
        Math.max(Math.abs(x - startX - 1), Math.abs(y - startY)) <= SPECIAL_SLOT_CLEARANCE) continue;
    cells.push([x, y]);
  }
  const count = Math.round(cells.length * SPECIAL_SLOT_SHARE);
  for (const [x, y] of shuffled(cells).slice(0, count)) s.specialSlots[key(x, y)] = true;
}

export function migrateState(s, now = Date.now()) {
  let changed = false;
  if (!Number.isInteger(s.deckCapacityLevel) || s.deckCapacityLevel < 0) {
    s.deckCapacityLevel = 0;
    changed = true;
  }
  s.deckCapacityLevel = Math.min(s.deckCapacityLevel, DECK_RESEARCH.length);
  if (!Array.isArray(s.deckResearch) || s.deckResearch.length !== DECK_RESEARCH.length) {
    s.deckResearch = DECK_RESEARCH.map(() => ({ completed: false, endsAt: null }));
    for (let i = 0; i < s.deckCapacityLevel && i < s.deckResearch.length; i++) s.deckResearch[i].completed = true;
    changed = true;
  }
  let completedDeckLevels = 0;
  for (const research of s.deckResearch) {
    if (!research.completed) break;
    completedDeckLevels++;
  }
  if (s.deckCapacityLevel !== completedDeckLevels) {
    s.deckCapacityLevel = completedDeckLevels;
    changed = true;
  }
  if (!s.freeDeckResearch) {
    s.freeDeckResearch = { completed: false, endsAt: null };
    changed = true;
  }
  if (s.freeDeckElapsed == null) { s.freeDeckElapsed = 0; changed = true; }
  if (s.freeDeckReady == null) { s.freeDeckReady = false; changed = true; }
  for (const tile of Object.values(s.tiles || {})) {
    if (['lagerhalle', 'kornlager', 'goldlager'].includes(tile.type)) {
      tile.type = 'lager';
      delete tile.storage;
      changed = true;
    }
  }
  if (!s.territory) { s.territory = { player: {}, bot: {} }; changed = true; }
  if (!s.packResearch) { s.packResearch = { completed: false, endsAt: null }; changed = true; }
  if (s.bot) {
    if (s.bot.gold == null) { s.bot.gold = START_GOLD; changed = true; }
    if (!s.bot.resources) { s.bot.resources = { ...START_RESOURCES }; changed = true; }
    if (!s.bot.research) { s.bot.research = { completed: false, endsAt: null }; changed = true; }
    if (!s.bot.packResearch) { s.bot.packResearch = { completed: false, endsAt: null }; changed = true; }
    if (!Array.isArray(s.bot.crafting)) { s.bot.crafting = []; changed = true; }
    if (!s.bot.shop) {
      s.bot.shop = { elapsed: 0, round: 0, offers: [] };
      refreshShop(s.bot);
      changed = true;
    }
    if (!BOT_PACKS.includes(s.bot.nextPack)) { s.bot.nextPack = 'natur'; changed = true; }
    for (const [id, amount] of Object.entries(START_RESOURCES)) {
      if (s.bot.resources[id] == null) { s.bot.resources[id] = amount; changed = true; }
    }
    if (!Array.isArray(s.bot.deck)) {
      s.bot.deck = Object.entries(START_DECK).flatMap(([id, n]) => Array(n).fill(id));
      changed = true;
    }
    if (!Array.isArray(s.bot.deckRarities) || s.bot.deckRarities.length !== s.bot.deck.length) {
      s.bot.deckRarities = s.bot.deck.map(baseRarity);
      changed = true;
    }
    if (s.bot.productionAt == null) { s.bot.productionAt = now; changed = true; }
    if (s.bot.roundElapsed == null) { s.bot.roundElapsed = 0; changed = true; }
    if (s.bot.roundPending == null) {
      s.bot.roundPending = s.bot.deck.some(type => TILES[type] && type !== 'banditen' && type !== 'rathaus');
      changed = true;
    }
    if (s.bot.turnCount == null) { s.bot.turnCount = 0; changed = true; }
    if (s.bot.lastTurnPlaced == null) { s.bot.lastTurnPlaced = 0; changed = true; }
    if (!BOT_DIFFICULTIES[s.bot.difficulty]) { s.bot.difficulty = 'easy'; changed = true; }
    if (s.bot.resourceBonusApplied == null) { s.bot.resourceBonusApplied = 0; changed = true; }
  }
  if (!s.protectedFields) {
    s.protectedFields = {};
    changed = true;
  }
  if ('fertileFields' in s) { delete s.fertileFields; changed = true; }
  if ('handPlacementSlots' in s) {
    delete s.handPlacementSlots;
    changed = true;
  }
  if ('deckPlacementSlots' in s) {
    delete s.deckPlacementSlots;
    changed = true;
  }
  if (!s.specialSlots) {
    s.specialSlots = {};
    addSpecialSlots(s);
    changed = true;
  }
  if (!s.shop) {
    s.shop = { elapsed: 0, round: 0, offers: [] };
    changed = true;
  }
  if (!s.shop.offers.length) {
    refreshShop(s, false);
    changed = true;
  }
  if (!s.resources) {
    s.resources = { ...START_RESOURCES };
    s.productionAt = now;
    s.packs = {};
    if (!Object.values(s.tiles).some(tile => tile.type === 'workshop') && s.hand !== 'workshop' && !s.deck.includes('workshop')) {
      s.deck.unshift('workshop');
    }
    changed = true;
  }
  if (!Array.isArray(s.crafting)) {
    s.crafting = [];
    for (const tile of Object.values(s.tiles)) {
      if (!tile.job) continue;
      s.crafting.push(tile.job);
      delete tile.job;
    }
    changed = true;
  }
  if (s.resources.werkzeug == null) {
    s.resources.werkzeug = START_RESOURCES.werkzeug;
    changed = true;
  }
  if (s.resources.forschung == null) {
    s.resources.forschung = 0;
    changed = true;
  }
  for (const id of ['eisen', 'waffen']) {
    if (s.resources[id] == null) { s.resources[id] = 0; changed = true; }
  }
  if (!s.research) {
    s.research = { completed: false, endsAt: null };
    changed = true;
  }
  if (!s.quest) {
    s.quest = newQuest(now);
    changed = true;
  }
  if (!s.questRewards) {
    s.questRewards = {};
    changed = true;
  }
  if (advanceQuest(s, now)) changed = true;
  if (s.banditElapsed == null) {
    s.banditElapsed = 0;
    if (!Object.values(s.tiles).some(tile => tile.type === 'wachturm') && s.hand !== 'wachturm' && !s.deck.includes('wachturm')) {
      s.deck.unshift('wachturm');
    }
    s.deck.push('banditen_niete');
    changed = true;
  }
  for (const tile of Object.values(s.tiles)) {
    if (tile.type === 'banditen' && tile.charges == null) {
      tile.charges = BANDIT_CHARGES;
      changed = true;
    }
  }
  for (const tile of Object.values(s.tiles)) if (fortifyFromGuard(s, tile)) changed = true;
  if (!Array.isArray(s.deckRarities) || s.deckRarities.length !== s.deck.length) {
    s.deckRarities = s.deck.map(baseRarity);
    changed = true;
  }
  if (s.hand && !s.handRarity) {
    s.handRarity = baseRarity(s.hand);
    changed = true;
  }
  if (ensureTerritorySlots(s)) changed = true;
  return planBandits(s) || changed;
}

export function addTile(s, type, x, y, rarity = baseRarity(type), owner) {
  const t = { id: s.nextId++, type, x, y, rarity, earned: 0 };
  if (owner) t.owner = owner;
  if (type === 'banditen') t.charges = BANDIT_CHARGES;
  s.tiles[key(x, y)] = t;
  rememberTileTypes(owner === 'bot' ? s.bot : s, [type]);
  fortifyFromGuard(s, t);
  return t;
}

export const tileAt = (s, x, y) => s.tiles[key(x, y)];

export const roadSegmentLimit = rarity => ({ common: 3, uncommon: 4, rare: 5, epic: 6 }[rarity] || 3);

export function roadRouteLength(points) {
  if (!Array.isArray(points) || points.length < 2) return 0;
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.abs(points[i].x - points[i - 1].x) + Math.abs(points[i].y - points[i - 1].y);
  }
  return length;
}

export function validRoadRoute(s, points, rarity = 'common', owner = 'player') {
  if (!Array.isArray(points) || points.length < 2) return false;
  if (roadRouteLength(points) > roadSegmentLimit(rarity)) return false;
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1], to = points[i];
    if (!Number.isInteger(from.x) || !Number.isInteger(from.y) ||
        !Number.isInteger(to.x) || !Number.isInteger(to.y) ||
        Math.abs(to.x - from.x) + Math.abs(to.y - from.y) !== 1) return false;
  }
  const owns = owner === 'bot' ? inBotTerritory : inPlayerTerritory;
  const seen = new Set();
  for (const point of points) {
    const field = key(point.x, point.y);
    if (seen.has(field) || !owns(s, point.x, point.y)) return false;
    seen.add(field);
    const tile = tileAt(s, point.x, point.y);
    if (tile && tile.type !== 'weg' && (tile.owner || 'player') !== owner) return false;
    if (tile && tile.type !== 'weg') return false;
  }
  return true;
}

export function placeRoadRoute(s, points, rarity = 'common', owner = 'player') {
  if (!validRoadRoute(s, points, rarity, owner)) return null;
  const placed = [];
  for (const point of points) {
    const tile = tileAt(s, point.x, point.y);
    if (tile?.type === 'weg') continue;
    placed.push(addTile(s, 'weg', point.x, point.y, rarity, owner));
  }
  planBandits(s);
  return placed;
}

export function roadBuildCandidates(s, points, rarity = 'common', owner = 'player') {
  if (!Array.isArray(points) || !points.length) return [];
  const last = points.at(-1);
  const length = roadRouteLength(points);
  const limit = roadSegmentLimit(rarity);
  const candidates = [];
  const seen = new Set(points.map(point => key(point.x, point.y)));
  const owns = owner === 'bot' ? inBotTerritory : inPlayerTerritory;
  for (const [dx, dy] of DIRS4) {
    const x = last.x + dx, y = last.y + dy, field = key(x, y);
    if (seen.has(field) || !owns(s, x, y) || length >= limit) continue;
    const tile = tileAt(s, x, y);
    if (tile && tile.type !== 'weg') continue;
    const route = [...points, { x, y }];
    if (!validRoadRoute(s, route, rarity, owner)) continue;
    candidates.push({ x, y });
  }
  return candidates;
}

export function deleteConnectedRoads(s, x, y, owner = 'player') {
  const start = tileAt(s, x, y);
  if (start?.type !== 'weg' || (start.owner || 'player') !== owner) return [];
  const deleted = [];
  const queue = [[x, y]], seen = new Set([key(x, y)]);
  while (queue.length) {
    const [cx, cy] = queue.shift();
    const tile = tileAt(s, cx, cy);
    if (tile?.type !== 'weg') continue;
    delete s.tiles[key(cx, cy)];
    deleted.push(tile);
    for (const [dx, dy] of DIRS4) {
      const nx = cx + dx, ny = cy + dy, field = key(nx, ny);
      if (seen.has(field) || tileAt(s, nx, ny)?.type !== 'weg') continue;
      seen.add(field);
      queue.push([nx, ny]);
    }
  }
  planBandits(s);
  return deleted;
}

export function logisticNetworkConnected(s, tile, owner = 'player') {
  if (!tile) return false;
  const queue = [[tile.x, tile.y, false]], seen = new Set([key(tile.x, tile.y)]);
  while (queue.length) {
    const [x, y, roadUsed] = queue.shift();
    const current = tileAt(s, x, y);
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy, field = key(nx, ny);
      if (seen.has(field)) continue;
      const neighbor = tileAt(s, nx, ny);
      if (!neighbor || (neighbor.owner || 'player') !== owner) continue;
      if (neighbor.type === 'lager' && roadUsed) return true;
      if (neighbor.type === 'weg') {
        seen.add(field);
        queue.push([nx, ny, true]);
      }
    }
  }
  return false;
}

export function logisticPathToLager(s, tile, owner = 'player', targetLager = null) {
  if (!tile) return null;
  const start = key(tile.x, tile.y);
  const queue = [{ x: tile.x, y: tile.y, roadUsed: false, path: [{ x: tile.x, y: tile.y }] }];
  const seen = new Set([start]);
  while (queue.length) {
    const current = queue.shift();
    for (const [dx, dy] of DIRS4) {
      const x = current.x + dx, y = current.y + dy, field = key(x, y);
      if (seen.has(field)) continue;
      seen.add(field);
      const neighbor = tileAt(s, x, y);
      if (!neighbor || (neighbor.owner || 'player') !== owner) continue;
      const path = [...current.path, { x, y }];
      if (neighbor.type === 'lager' && current.roadUsed &&
          (!targetLager || (neighbor.x === targetLager.x && neighbor.y === targetLager.y))) return path;
      if (neighbor.type === 'weg') queue.push({ x, y, roadUsed: true, path });
    }
  }
  return null;
}

export function inBounds(size, x, y) {
  const half = size / 2;
  return x >= -half && x < half && y >= -half && y < half;
}

export function worldOrigin(s) {
  return s.playerOrigin || { x: -s.size / 2, y: -s.size / 2 };
}

function inWorld(s, x, y) {
  const origin = worldOrigin(s);
  return x >= origin.x && x < origin.x + s.size && y >= origin.y && y < origin.y + s.size;
}

export function botTerritoryStatus(s) {
  const bot = s.bot;
  if (!bot) return null;
  let capacity = 0;
  let occupied = 0;
  for (const [x, y] of territoryCells(s, 'bot')) {
    capacity++;
    if (tileAt(s, x, y)) occupied++;
  }
  const free = capacity - occupied;
  return {
    capacity,
    occupied,
    free,
    isFull: capacity > 0 && free === 0,
    isNearlyFull: capacity > 0 && free > 0 && occupied / capacity >= BOT_TERRITORY_WARNING_RATIO,
  };
}

export function inPlayerTerritory(s, x, y) {
  if (!s.bot) return s.size == null || inWorld(s, x, y);
  if (!inWorld(s, x, y)) return false;
  return !inBotTerritory(s, x, y) &&
    (inPlayerArea(s, s.influenceSize, x, y) || !!s.territory?.player?.[key(x, y)]);
}

export function inBotTerritory(s, x, y) {
  if (!s.bot || !inWorld(s, x, y)) return false;
  const { x: bx, y: by, size } = s.bot;
  const half = size / 2;
  return !!s.territory?.bot?.[key(x, y)] ||
    (x >= bx - half && x < bx + half && y >= by - half && y < by + half);
}

function inPlayerArea(s, size, x, y) {
  if (!s.playerOrigin) return inBounds(size, x, y);
  return x >= s.playerOrigin.x && x < s.playerOrigin.x + size &&
    y >= s.playerOrigin.y && y < s.playerOrigin.y + size;
}

export function territoryCells(s, owner = 'player') {
  const origin = worldOrigin(s);
  const cells = [];
  const owns = owner === 'bot' ? inBotTerritory : inPlayerTerritory;
  for (let x = origin.x; x < origin.x + s.size; x++) for (let y = origin.y; y < origin.y + s.size; y++) {
    if (owns(s, x, y)) cells.push([x, y]);
  }
  return cells;
}

function slotAccount(s, owner) {
  return owner === 'bot' ? s.bot : s;
}

export function fieldSlots(s, x, y, owner = 'player') {
  return slotAccount(s, owner)?.tileSlots?.[key(x, y)] || null;
}

export function tileFitsField(s, type, x, y, owner = 'player') {
  const slots = fieldSlots(s, x, y, owner);
  if (!slots) return true;
  const category = TILES[type]?.category;
  return slots.some(slot => slot === type || (category && slot === category));
}

function rollFieldSlots(s, owner) {
  const account = slotAccount(s, owner);
  const tiles = Object.values(s.tiles || {}).filter(tile =>
    (tile.owner || 'player') === owner);
  const known = new Set([
    ...(account?.discoveredSlotTypes || []),
    ...(account?.deck || []),
    ...(account?.hand ? [account.hand] : []),
    ...tiles.map(tile => tile.type),
  ].filter(type => TILES[type] && type !== 'banditen' && type !== 'rathaus'));
  rememberTileTypes(account, [...known]);
  const categories = [...new Set(Object.values(TILES).map(tile => tile.category)
    .filter(category => category && category !== 'gefahr'))];
  const options = [...categories, ...known];
  if (!options.length) return [];
  const count = 1 + Math.floor(slotRandom() * Math.min(MAX_FIELD_SLOTS, options.length));
  return shuffledSlots(options).slice(0, count);
}

function initializeTerritorySlots(s, owner) {
  const account = slotAccount(s, owner);
  account.tileSlots ||= {};
  const cells = territoryCells(s, owner);
  for (const [x, y] of cells) {
    const field = key(x, y);
    if (account.tileSlots[field]) continue;
    const tile = tileAt(s, x, y);
    account.tileSlots[field] = tile && TILES[tile.type] && tile.type !== 'rathaus'
      ? [tile.type]
      : rollFieldSlots(s, owner);
  }
}

function setStarterSlots(s, owner, x, y) {
  const slots = slotAccount(s, owner).tileSlots;
  for (const [type, dx, dy] of [
    ['holzfaeller', -1, 0],
    ['wald', -2, 0],
    ['wald', -1, 1],
    ['windmuehle', 2, 0],
    ['feld', 2, 1],
    ['feld', 3, 0],
  ]) slots[key(x + dx, y + dy)] = [type];
}

function ensureTerritorySlots(s) {
  let changed = false;
  if (!s.tileSlots) { s.tileSlots = {}; changed = true; }
  if (s.bot && !s.bot.tileSlots) { s.bot.tileSlots = {}; changed = true; }
  for (const owner of ['player', 'bot']) {
    const account = slotAccount(s, owner);
    if (!account) continue;
    if (!Array.isArray(account.discoveredSlotTypes)) {
      account.discoveredSlotTypes = [];
      changed = true;
    }
    if (rememberTileTypes(account, [...(account.deck || []), ...(account.hand ? [account.hand] : [])])) changed = true;
    if (rememberTileTypes(account, Object.values(s.tiles).filter(tile =>
      (tile.owner || 'player') === owner).map(tile => tile.type))) changed = true;
    const before = Object.keys(account.tileSlots).length;
    initializeTerritorySlots(s, owner);
    if (Object.keys(account.tileSlots).length !== before) changed = true;
    for (const tile of Object.values(s.tiles)) {
      if ((tile.owner || 'player') !== owner || !TILES[tile.type] || tile.type === 'rathaus') continue;
      const slots = account.tileSlots[key(tile.x, tile.y)] || [];
      if (!slots.includes(tile.type)) {
        account.tileSlots[key(tile.x, tile.y)] = [tile.type, ...slots].slice(0, MAX_FIELD_SLOTS);
        changed = true;
      }
    }
  }
  return changed;
}

export function rerollFieldSlots(s, x, y, owner = 'player', requiredTypes = []) {
  const account = slotAccount(s, owner);
  if (!account || !Number.isInteger(x) || !Number.isInteger(y) ||
      !(owner === 'bot' ? inBotTerritory(s, x, y) : inPlayerTerritory(s, x, y)) ||
      tileAt(s, x, y) || !fieldSlots(s, x, y, owner)) return false;
  const old = fieldSlots(s, x, y, owner);
  let next = rollFieldSlots(s, owner);
  const changed = slots => slots.length !== old.length || slots.some(slot => !old.includes(slot));
  const supportsRequiredType = slots => !requiredTypes.length || requiredTypes.some(type =>
    slots.some(slot => slot === type || slot === TILES[type]?.category));
  for (let attempt = 0; attempt < 8 && (!changed(next) || !supportsRequiredType(next)); attempt++) {
    next = rollFieldSlots(s, owner);
  }
  if (!changed(next) || !supportsRequiredType(next)) {
    const options = [...new Set([...requiredTypes.flatMap(type => [type, TILES[type]?.category]),
      ...(account.discoveredSlotTypes || []),
      ...Object.values(TILES).map(tile => tile.category).filter(category => category && category !== 'gefahr')])];
    const replacement = options.find(slot => slot && !old.includes(slot));
    next = replacement
      ? [replacement, ...old].slice(0, MAX_FIELD_SLOTS)
      : old.slice(1);
  }
  account.tileSlots[key(x, y)] = next;
  return true;
}

export function fieldRerollCost(s, x, y) {
  const count = s.fieldRerolls?.[key(x, y)] || 0;
  return Math.min(SLOT_REROLL_MAX_COST, SLOT_REROLL_COST * (count + 1));
}

export function paidFieldReroll(s, x, y) {
  const cost = fieldRerollCost(s, x, y);
  if (!Number.isFinite(s.gold) || s.gold < cost || !rerollFieldSlots(s, x, y)) return false;
  s.gold -= cost;
  s.fieldRerolls ||= {};
  const field = key(x, y);
  s.fieldRerolls[field] = Math.min(SLOT_REROLL_MAX_COST / SLOT_REROLL_COST - 1, (s.fieldRerolls[field] || 0) + 1);
  return true;
}

export function canClaimField(s, x, y, owner = 'player', selected = new Set()) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || !inWorld(s, x, y)) return false;
  const field = key(x, y);
  if (selected.has(field) || inPlayerTerritory(s, x, y) || inBotTerritory(s, x, y) ||
      tileAt(s, x, y) || s.specialSlots?.[field] || s.protectedFields?.[field]) return false;
  const owns = owner === 'bot' ? inBotTerritory : inPlayerTerritory;
  return DIRS4.some(([dx, dy]) => owns(s, x + dx, y + dy) || selected.has(key(x + dx, y + dy)));
}

export function claimFields(s, fields, owner = 'player', free = false) {
  if (!['player', 'bot'].includes(owner) || !Array.isArray(fields) || !fields.length || (free && fields.length !== 1)) return false;
  const account = owner === 'bot' ? s.bot : s;
  if (!account?.research?.completed || (!free && account.gold < fields.length * TERRITORY_FIELD_COST)) return false;
  const selected = new Set();
  for (const { x, y } of fields) {
    if (!canClaimField(s, x, y, owner, selected)) return false;
    selected.add(key(x, y));
  }
  s.territory ||= { player: {}, bot: {} };
  for (const field of selected) s.territory[owner][field] = true;
  account.tileSlots ||= {};
  for (const field of selected) account.tileSlots[field] = rollFieldSlots(s, owner);
  if (!free) account.gold -= fields.length * TERRITORY_FIELD_COST;
  planBandits(s);
  return true;
}

export function claimCandidates(s, owner = 'player', selected = new Set()) {
  const candidates = new Map();
  for (const [x, y] of territoryCells(s, owner)) for (const [dx, dy] of DIRS4) {
    const nx = x + dx, ny = y + dy;
    if (canClaimField(s, nx, ny, owner, selected)) candidates.set(key(nx, ny), { x: nx, y: ny });
  }
  for (const field of selected) {
    const [x, y] = field.split(',').map(Number);
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy;
      if (canClaimField(s, nx, ny, owner, selected)) candidates.set(key(nx, ny), { x: nx, y: ny });
    }
  }
  return [...candidates.values()];
}

export function startResearch(s, now = Date.now()) {
  if (!s.research || s.research.completed || s.research.endsAt != null || !(s.resources.forschung >= RESEARCH_COST)) return false;
  s.resources.forschung -= RESEARCH_COST;
  s.research.endsAt = now + RESEARCH_DURATION;
  return true;
}

export function startPackResearch(s, now = Date.now()) {
  if (!s.research?.completed || !s.packResearch || s.packResearch.completed || s.packResearch.endsAt != null ||
      !(s.resources.forschung >= RESEARCH_COST)) return false;
  s.resources.forschung -= RESEARCH_COST;
  s.packResearch.endsAt = now + RESEARCH_DURATION;
  return true;
}

export function deckCapacity(s) {
  const level = Math.min(s?.deckCapacityLevel || 0, DECK_RESEARCH.length);
  return DECK_CAPACITY + level * 2;
}

export function startDeckCapacityResearch(s, index, now = Date.now()) {
  const research = s.deckResearch?.[index];
  const definition = DECK_RESEARCH[index];
  if (!research || !definition || research.completed || research.endsAt != null) return false;
  if (index > 0 && !s.deckResearch[index - 1]?.completed) return false;
  if ((s.resources.forschung ?? 0) < definition.cost) return false;
  s.resources.forschung -= definition.cost;
  research.endsAt = now + definition.duration;
  return true;
}

export function startFreeDeckResearch(s, now = Date.now()) {
  if (!s.freeDeckResearch || s.freeDeckResearch.completed || s.freeDeckResearch.endsAt != null) return false;
  if ((s.resources.forschung ?? 0) < FREE_DECK_RESEARCH_COST) return false;
  s.resources.forschung -= FREE_DECK_RESEARCH_COST;
  s.freeDeckResearch.endsAt = now + FREE_DECK_RESEARCH_DURATION;
  return true;
}

export function freeDeckInterval(s) {
  return s?.freeDeckResearch?.completed ? FAST_FREE_DECK_INTERVAL : FREE_DECK_INTERVAL;
}

export function advanceFreeDeck(s, elapsedMs) {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return false;
  s.freeDeckElapsed = (s.freeDeckElapsed || 0) + elapsedMs;
  const interval = freeDeckInterval(s);
  if (s.freeDeckElapsed < interval) return false;
  s.freeDeckElapsed %= interval;
  s.freeDeckReady = true;
  return true;
}

export function claimFreeDeck(s) {
  if (!s.freeDeckReady) return null;
  const available = Math.max(0, deckCapacity(s) - cardCount(s));
  if (available < FREE_DECK_CARD_COUNT) return null;
  const pool = Object.keys(CARDS).filter(type =>
    type !== 'banditen' && type !== 'banditen_niete' && type !== 'rathaus');
  const cards = shuffled(pool).slice(0, FREE_DECK_CARD_COUNT);
  addCards(s, cards);
  s.freeDeckReady = false;
  s.freeDeckElapsed = 0;
  return cards;
}

export function placeCells(s) {
  const cells = [];
  const origin = worldOrigin(s);
  for (let x = origin.x; x < origin.x + s.size; x++) for (let y = origin.y; y < origin.y + s.size; y++) {
    if (inPlayerTerritory(s, x, y) && !s.tiles[key(x, y)]) cells.push([x, y]);
  }
  return cells;
}

export function availablePlacementSlots(s) {
  if (!TILES[s.hand] || s.hand === 'banditen') return [];
  if (s.hand === 'weg') return placeCells(s);
  return placeCells(s).filter(([x, y]) => tileFitsField(s, s.hand, x, y));
}

function pickWeighted(entries) {
  let r = Math.random() * entries.reduce((a, [, w]) => a + w, 0);
  for (const [id, w] of entries) { if (r < w) return id; r -= w; }
  return entries[entries.length - 1][0];
}

// Prozentwerte innerhalb der Gruppen; wirft bei ungültiger Konfiguration.
export function packChances(pack) {
  const percent = weights => {
    const entries = Object.entries(weights);
    const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
    if (!total || entries.some(([id, weight]) => !CARDS[id] || !Number.isFinite(weight) || weight <= 0)) {
      throw new Error(`Ungültige Kartengewichte für ${pack.name}`);
    }
    return entries.map(([id, weight]) => [id, 100 * weight / total]);
  };
  if (!(pack.extraChance >= 0 && pack.hazardChance >= 0 && pack.extraChance + pack.hazardChance <= 1) ||
      Object.keys(pack.weights).some(id => id === 'banditen_niete')) {
    throw new Error(`Ungültiger Pack-Aufbau für ${pack.name}`);
  }
  return { value: percent(pack.weights) };
}

export const cardCount = (s) => s.deck.length + (s.hand ? 1 : 0);

export function devGiveCard(s, type, rarity = 'common', owner = 'player') {
  if (!CARDS[type]) return false;
  if (!RARITY[rarity]) rarity = 'common';
  const account = owner === 'bot' ? s.bot : s;
  if (!account) return false;
  account.deck ||= [];
  account.deckRarities ||= [];
  account.deck.push(type);
  account.deckRarities.push(rarity);
  if (owner === 'bot') account.roundPending = true;
  return true;
}

export function devGiveAllCards(s, rarity = 'common', owner = 'player') {
  if (!RARITY[rarity]) rarity = 'common';
  let given = 0;
  for (const type of Object.keys(CARDS)) {
    if (devGiveCard(s, type, rarity, owner)) given++;
  }
  return given;
}

export function devClearCards(s, owner = 'player') {
  const account = owner === 'bot' ? s.bot : s;
  if (!account) return false;
  account.deck = [];
  account.deckRarities = [];
  if (owner === 'player') {
    account.hand = null;
    account.handRarity = null;
  } else {
    account.roundPending = false;
  }
  return true;
}

export function shopStatus(s) {
  return { open: true, remaining: SHOP_INTERVAL - s.shop.elapsed };
}

export function refreshShop(s, resetTimer = true) {
  s.shop.round++;
  if (resetTimer) s.shop.elapsed = 0;
  s.shop.offers = shuffled(Object.keys(CARDS).filter(id =>
    id !== 'banditen' && id !== 'joker_gebiet' &&
    !['lagerhalle', 'kornlager', 'goldlager'].includes(id)))
    .slice(0, SHOP_OFFER_COUNT).map(card => ({
      card, price: Math.round(SHOP_PRICES[CARDS[card].shopTier || CARDS[card].rarity] * (1 - SHOP_DISCOUNT)), bought: false,
    }));
}

export function advanceShop(s, elapsedMs) {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) throw new Error('Ungültige aktive Shop-Zeit');
  const elapsed = s.shop.elapsed + elapsedMs;
  const rounds = Math.floor(elapsed / SHOP_INTERVAL);
  s.shop.elapsed = elapsed % SHOP_INTERVAL;
  if (rounds) {
    s.shop.round += rounds - 1;
    refreshShop(s, false);
  }
}

export function buyShopCard(s, card, round) {
  if (!shopStatus(s).open || s.shop.round !== round) return false;
  const offer = s.shop.offers.find(offer => offer.card === card);
  if (!offer || offer.bought || s.gold < offer.price || cardCount(s) >= deckCapacity(s)) return false;
  if (card === 'banditen_niete' && !banditCandidates(s).length) return false;
  s.gold -= offer.price;
  if (card === 'banditen_niete') {
    spawnBanditEvent(s);
  } else {
    addCards(s, [card]);
  }
  offer.bought = true;
  return true;
}

export function drawCard(s, now = Date.now(), index = 0) {
  if (s.hand || !Number.isInteger(index) || index < 0 || index >= s.deck.length) return null;
  ensureDeckRarities(s);
  const [card] = s.deck.splice(index, 1);
  const [rarity] = s.deckRarities.splice(index, 1);
  if (card === 'joker_banditenzeit') { s.banditElapsed = 0; s.handRarity = null; }
  else if (card === 'joker_banditenschwaeche') {
    for (const tile of Object.values(s.tiles)) if (tile.type === 'banditen') tile.charges = 1;
    s.handRarity = null;
  }
  else if (card === 'joker_shop') { refreshShop(s); s.handRarity = null; }
  else if (card === 'joker_freizug') { s.freeMoves = (s.freeMoves || 0) + FREE_MOVE_JOKER; s.handRarity = null; }
  else if (card === 'joker_quest') {
    if (s.quest) { advanceQuest(s, now); completeQuest(s, now); }
    s.handRarity = null;
  }
  else {
    s.hand = card;
    s.handRarity = rarity;
  }
  if (JOKERS[card] && !s.hand && card !== 'joker_quest') recordQuestEvent(s, 'joker', now);
  return card;
}

export function returnHand(s) {
  if (!s.hand) return false;
  ensureDeckRarities(s);
  s.deck.push(s.hand);
  s.deckRarities.push(s.handRarity || baseRarity(s.hand));
  s.hand = null;
  s.handRarity = null;
  return true;
}

export const canDeleteCard = (s, index = 0) => !s.hand && Number.isInteger(index) && index >= 0 && index < s.deck.length && !UNDELETABLE_CARDS.includes(s.deck[index]);

// Entfernt eine Deckkarte gegen Gold (begrenzt durch die Lagerkapazität).
export function deleteNextCard(s, index = 0) {
  if (!canDeleteCard(s, index)) return null;
  ensureDeckRarities(s);
  const [card] = s.deck.splice(index, 1);
  s.deckRarities.splice(index, 1);
  s.gold = Math.max(s.gold, Math.min(s.gold + DELETE_CARD_REWARD, storageCapacity(s).gold));
  return card;
}

export function shuffleDeck(s) {
  if (s.gold < SHUFFLE_COST || s.deck.length < 2) return false;
  s.gold -= SHUFFLE_COST;
  ensureDeckRarities(s);
  const cards = shuffled(s.deck.map((type, i) => ({ type, rarity: s.deckRarities[i] })));
  s.deck = cards.map(card => card.type);
  s.deckRarities = cards.map(card => card.rarity);
  return true;
}

export function placeHand(s, x, y, now = Date.now()) {
  if (!TILES[s.hand] || s.hand === 'banditen') return null;
  if (s.hand === 'weg') return null;
  const valid = availablePlacementSlots(s).some(c => c[0] === x && c[1] === y);
  if (!valid) return null;
  const special = isSpecialSlot(s, x, y);
  const tile = addTile(s, s.hand, x, y, placementRarity(s, s.hand, s.handRarity, x, y));
  if (special) delete s.specialSlots[key(x, y)];
  planBandits(s);
  s.hand = null;
  s.handRarity = null;
  recordQuestEvent(s, 'place', now, tile);
  return { tile, cleared: 0, special, pairs: partnersOf(s, tile).map(o => ({ tile: o, value: pairValue(tile, o) })) };
}

const NEIGHBORS = [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dy => [dx, dy])).filter(([dx, dy]) => dx || dy);
const sameOwner = (a, b) => (a.owner || 'player') === (b.owner || 'player');

export function setBotDifficulty(s, difficulty) {
  if (!BOT_DIFFICULTIES[difficulty]) return false;
  if (!s.bot) s.bot = { ...BOT_START };
  const oldBonus = s.bot.resourceBonusApplied || 0;
  const newBonus = BOT_DIFFICULTIES[difficulty].resourceBonus;
  const delta = newBonus - oldBonus;
  s.bot.gold = Math.max(0, s.bot.gold + delta);
  s.bot.resources ||= { ...START_RESOURCES };
  for (const id of ['holz', 'korn', 'werkzeug', 'eisen', 'waffen', 'bier']) {
    s.bot.resources[id] = Math.max(0, (s.bot.resources[id] || 0) + delta);
  }
  s.bot.difficulty = difficulty;
  s.bot.resourceBonusApplied = newBonus;
  s.bot.roundElapsed = 0;
  return true;
}

export function placeInitialBotCards(s) {
  const bot = s.bot;
  if (!bot || bot.initialPlacementDone) return false;
  const types = ['wald', 'feld', 'holzfaeller', 'windmuehle'];
  for (const type of types) {
    let index;
    while ((index = bot.deck.indexOf(type)) !== -1) {
      let best = null;
      for (const [x, y] of territoryCells(s, 'bot')) {
        if (tileAt(s, x, y) || !tileFitsField(s, type, x, y, 'bot')) continue;
        const candidate = { type, x, y, rarity: bot.deckRarities[index], owner: 'bot' };
        const score = partnersOf(s, candidate).reduce((sum, tile) => sum + pairValue(candidate, tile), 0);
        const distance = Math.abs(x - bot.x) + Math.abs(y - bot.y);
        if (!best || score > best.score || (score === best.score && distance < best.distance)) best = { x, y, score, distance };
      }
      if (!best) break;
      const rarity = placementRarity(s, type, bot.deckRarities[index], best.x, best.y);
      addTile(s, type, best.x, best.y, rarity, 'bot');
      if (isSpecialSlot(s, best.x, best.y)) delete s.specialSlots[key(best.x, best.y)];
      bot.deck.splice(index, 1);
      bot.deckRarities.splice(index, 1);
    }
  }
  bot.initialPlacementDone = true;
  planBandits(s);
  return true;
}

function botPlacementOptions(s, bot, cards, simulated, limit, preferredTypes = null) {
  const cells = territoryCells(s, 'bot');
  const occupied = new Set(simulated.map(tile => key(tile.x, tile.y)));
  const options = [];
  const addOption = option => {
    const index = options.findIndex(current =>
      option.score > current.score ||
      (option.score === current.score && option.distance < current.distance) ||
      (option.score === current.score && option.distance === current.distance && option.index < current.index));
    if (index === -1) {
      if (options.length < limit) options.push(option);
      return;
    }
    options.splice(index, 0, option);
    if (options.length > limit) options.pop();
  };
  for (let i = 0; i < cards.length; i++) {
    const { type, rarity } = cards[i];
    if (!TILES[type] || type === 'banditen' || type === 'rathaus') continue;
    if (preferredTypes && !preferredTypes.includes(type)) continue;
    const chain = SUPPLY_CHAINS[type];
    for (const [x, y] of cells) {
      if (tileAt(s, x, y) || occupied.has(key(x, y)) || !tileFitsField(s, type, x, y, 'bot')) continue;
      const candidate = { type, x, y, rarity, owner: 'bot' };
      const neighbors = NEIGHBORS
        .map(([dx, dy]) => tileAt(s, x + dx, y + dy) || simulated.find(tile => tile.x === x + dx && tile.y === y + dy))
        .filter(tile => tile && sameOwner(candidate, tile));
      const score = neighbors.reduce((sum, tile) => {
        const supplier = chain?.supplier === tile.type || SUPPLY_CHAINS[tile.type]?.supplier === type;
        return sum + pairValue(candidate, tile) + (supplier ? 4 : 0);
      }, 0);
      const distance = Math.abs(x - bot.x) + Math.abs(y - bot.y);
      addOption({ index: i, type, x, y, rarity, score, distance, tile: candidate });
    }
  }
  return options;
}

function bestBotPlanScore(s, bot, cards, simulated, depth) {
  if (depth <= 0 || !cards.length) return 0;
  let bestScore = 0;
  for (const option of botPlacementOptions(s, bot, cards, simulated, 3)) {
    const remaining = cards.filter((_, index) => index !== option.index);
    const score = option.score + bestBotPlanScore(s, bot, remaining, [...simulated, option.tile], depth - 1);
    if (score > bestScore) bestScore = score;
  }
  return bestScore;
}

export function playBotCards(s) {
  const bot = s.bot;
  if (!bot || !Array.isArray(bot.deck) || !Array.isArray(bot.deckRarities)) return 0;
  const difficulty = BOT_DIFFICULTIES[bot.difficulty] || BOT_DIFFICULTIES.easy;
  let placed = 0;
  while (true) {
    const cards = bot.deck.map((type, index) => ({ type, rarity: bot.deckRarities[index] }));
    const goal = botGoal(s);
    const preferred = goal && [goal.needed, goal.support].find(types =>
      types.some(type => cards.some(card => card.type === type)));
    const options = botPlacementOptions(s, bot, cards, [], difficulty.lookAhead > 0 ? 3 : 1, preferred || null);
    if (!options.length) break;
    let best = options[0];
    if (difficulty.lookAhead > 0) {
      let bestScore = -Infinity;
      for (const option of options) {
        const remaining = cards.filter((_, index) => index !== option.index);
        const score = option.score + bestBotPlanScore(s, bot, remaining, [option.tile], difficulty.lookAhead);
        if (score > bestScore || (score === bestScore && option.distance < best.distance)) {
          best = option;
          bestScore = score;
        }
      }
    }
    addTile(s, best.type, best.x, best.y, best.rarity || baseRarity(best.type), 'bot');
    bot.deck.splice(best.index, 1);
    bot.deckRarities.splice(best.index, 1);
    placed++;
  }
  return placed;
}

function botCamps(s) {
  return Object.values(s.tiles).filter(tile =>
    tile.type === 'banditen' && inBotTerritory(s, tile.x, tile.y));
}

function botJokerTarget(s, joker) {
  const bot = s.bot;
  if (joker === 'joker_loesch_strasse') {
    return Object.values(s.tiles).find(tile =>
      tile.owner === 'bot' && tile.type === 'weg');
  }
  if (joker === 'joker_slot') {
    const cards = bot.deck.filter(type => TILES[type] && type !== 'banditen' && type !== 'rathaus');
    const cells = territoryCells(s, 'bot').filter(([x, y]) =>
      !tileAt(s, x, y) && fieldSlots(s, x, y, 'bot'));
    if (!cards.length || cards.some(type => cells.some(([x, y]) => tileFitsField(s, type, x, y, 'bot')))) return null;
    return cells
      .map(([x, y]) => ({ x, y, slots: fieldSlots(s, x, y, 'bot').length }))
      .sort((a, b) => a.slots - b.slots)[0] || null;
  }
  if (joker === 'joker_schutz') {
    for (const camp of botCamps(s)) {
      const target = camp.target && tileAt(s, camp.target.x, camp.target.y);
      if (target?.owner === 'bot' && !isProtected(s, target.x, target.y)) return target;
    }
  }
  if (joker === 'joker_loeschen') {
    const status = botTerritoryStatus(s);
    if (status.occupied / status.capacity < BOT_TERRITORY_WARNING_RATIO) return null;
    return Object.values(s.tiles).find(tile =>
      tile.owner === 'bot' && LAND_TYPES.includes(tile.type) &&
      !hasTileProtection(tile) && !isBanditAdjacent(s, tile) &&
      !partnersOf(s, tile).length);
  }
  if (joker === 'joker_verwandeln') {
    const current = botGoal(s);
    if (!current || current.needed.some(type => bot.deck.includes(type))) return null;
    let best = null;
    for (const tile of Object.values(s.tiles)) {
      if (tile.owner !== 'bot' || !LAND_TYPES.includes(tile.type) ||
          hasTileProtection(tile) || isBanditAdjacent(s, tile)) continue;
      for (const type of current.needed) {
        if (type === tile.type || !tileFitsField(s, type, tile.x, tile.y, 'bot')) continue;
        const oldType = tile.type;
        tile.type = type;
        const next = botGoal(s);
        tile.type = oldType;
        const index = next?.index ?? BOT_GOALS.length;
        const progress = next?.progress ?? 0;
        if (index < current.index || (index === current.index && progress <= current.progress)) continue;
        if (!best || index > best.index || (index === best.index && progress > best.progress)) {
          best = { tile, type, index, progress };
        }
      }
    }
    return best;
  }
  return null;
}

function playBotJokers(s) {
  const bot = s.bot;
  let used = 0;
  for (let i = 0; i < bot.deck.length;) {
    const joker = bot.deck[i];
    let applied = false;
    if (joker === 'joker_gebiet' && bot.research.completed) {
      const target = claimCandidates(s, 'bot')[0];
      applied = !!target && claimFields(s, [target], 'bot', true);
    } else if (joker === 'joker_banditenzeit' && botCamps(s).length &&
        s.banditElapsed >= BANDIT_INTERVAL / 2) {
      s.banditElapsed = 0;
      applied = true;
    } else if (joker === 'joker_banditenschwaeche' && botCamps(s).some(camp => camp.charges > 1)) {
      for (const camp of Object.values(s.tiles)) if (camp.type === 'banditen') camp.charges = 1;
      applied = true;
    } else {
      const target = botJokerTarget(s, joker);
      if (joker === 'joker_schutz' && target) {
        s.protectedFields ||= {};
        s.protectedFields[key(target.x, target.y)] = true;
        planBandits(s);
        applied = true;
      } else if (joker === 'joker_loeschen' && target) {
        delete s.tiles[key(target.x, target.y)];
        planBandits(s);
        applied = true;
      } else if (joker === 'joker_loesch_strasse' && target) {
        deleteConnectedRoads(s, target.x, target.y, 'bot');
        applied = true;
      } else if (joker === 'joker_verwandeln' && target) {
        target.tile.type = target.type;
        rememberTileTypes(bot, [target.type]);
        planBandits(s);
        applied = true;
      } else if (joker === 'joker_slot' && target) {
        const cards = bot.deck.filter(type => TILES[type] && type !== 'banditen' && type !== 'rathaus');
        applied = rerollFieldSlots(s, target.x, target.y, 'bot', cards);
      }
    }
    if (!applied) {
      i++;
      continue;
    }
    bot.deck.splice(i, 1);
    bot.deckRarities.splice(i, 1);
    used++;
  }
  return used;
}

function botGoal(s) {
  const bot = s.bot;
  if (!bot) return null;
  const tiles = Object.values(s.tiles).filter(tile => tile.owner === 'bot');
  for (const [index, goal] of BOT_GOALS.entries()) {
    if (goal.untilResearch && bot.packResearch?.completed) continue;
    const chains = Object.entries(SUPPLY_CHAINS).filter(([, chain]) => chain.resource === goal.resource);
    if (!chains.length) throw new Error(`Keine Bot-Produktionskette für ${goal.resource} definiert`);
    if (chains.some(([type, chain]) => !TILES[type] || !TILES[chain.supplier])) {
      throw new Error(`Ungültige Bot-Produktionskette für ${goal.resource}`);
    }
    const producers = tiles.filter(tile => chains.some(([type]) => type === tile.type));
    if (producers.some(tile => tileProductionForOwner(s, tile, 'bot').supply.active)) continue;
    const options = producers.map(tile => {
      const chain = SUPPLY_CHAINS[tile.type];
      const count = suppliersOf(s, tile, chain).length;
      const required = chain.required ?? MIN_SUPPLIERS;
      const free = NEIGHBORS.filter(([dx, dy]) => {
        const x = tile.x + dx, y = tile.y + dy;
        return inBotTerritory(s, x, y) && !tileAt(s, x, y);
      }).length;
      return { supplier: chain.supplier, count, required, free };
    }).filter(option => option.count + option.free >= option.required)
      .sort((a, b) => (a.required - a.count) - (b.required - b.count));
    if (!options.length) {
      const support = [...new Set(chains.filter(([, chain]) =>
        tiles.filter(tile => tile.type === chain.supplier).length < (chain.required ?? MIN_SUPPLIERS))
        .map(([, chain]) => chain.supplier))];
      return { index, resource: goal.resource,
        reason: `${goal.name}: ${producers.length ? 'neuer Produzent benötigt' : 'Produzent fehlt'}`,
        needed: chains.map(([type]) => type), support, missing: 1, progress: 0 };
    }
    const best = options[0];
    return { index, resource: goal.resource, reason: `${goal.name}: Zulieferer fehlen`,
      needed: [...new Set(options.filter(option => option.required - option.count === best.required - best.count)
        .map(option => option.supplier))],
      support: [], missing: best.required - best.count, progress: 1 + best.count / best.required };
  }
  return null;
}

function botPacksFor(needed) {
  return BOT_PACKS.map((id, index) => {
    const pack = PACKS[id];
    if (!pack) throw new Error(`Unbekanntes Bot-Pack: ${id}`);
    packChances(pack);
    const total = Object.values(pack.weights).reduce((sum, weight) => sum + weight, 0);
    const weight = needed.reduce((sum, type) => sum + (pack.weights[type] || 0), 0);
    const chance = total ? weight / total : 0;
    return { id, index, chance: 1 - (1 - chance) ** 2 * (1 - pack.extraChance * chance) };
  }).filter(pack => pack.chance > 0)
    .sort((a, b) => b.chance - a.chance || a.index - b.index)
    .map(pack => pack.id);
}

export function botPackPriority(s) {
  const bot = s.bot;
  if (!bot) return null;
  const territory = botTerritoryStatus(s);
  if ((territory.isNearlyFull || territory.isFull) && !bot.deck.includes('joker_gebiet') &&
      canStartPack(bot, 'gebiet')) {
    return { pack: 'gebiet', reason: 'Gebiet fast voll', needed: [], owned: 0, choices: ['gebiet'] };
  }
  const goal = botGoal(s);
  if (!goal) {
    const available = BOT_PACKS.filter(pack => pack !== 'gebiet' || bot.packResearch?.completed);
    const next = available.includes(bot.nextPack) ? bot.nextPack : available[0];
    return { pack: next, reason: 'ausgewogener Nachschub', needed: [], owned: 0,
      choices: [next, ...available.filter(pack => pack !== next).reverse()] };
  }
  const owned = bot.deck.filter(type => goal.needed.includes(type)).length;
  const choices = botPacksFor([...new Set([...goal.needed, ...goal.support])]);
  return { ...goal, owned, choices, pack: owned ? null : choices[0] ?? null };
}

function startBotPack(s, now) {
  const bot = s.bot;
  if (bot.crafting.length) return false;
  const territory = botTerritoryStatus(s);
  if ((territory.isNearlyFull || territory.isFull) && !bot.deck.includes('joker_gebiet') &&
      queuePack(bot, 'gebiet', now)) return true;
  if (bot.roundPending || !territory.free) return false;
  const priority = botPackPriority(s);
  if (!priority.pack) return false;
  for (const pack of priority.choices) {
    if (!queuePack(bot, pack, now)) continue;
    bot.nextPack = BOT_PACKS[(BOT_PACKS.indexOf(pack) + 1) % BOT_PACKS.length];
    return true;
  }
  return false;
}

function buyBotGoalCard(s) {
  const bot = s.bot;
  const goal = botGoal(s);
  if (!goal || !botTerritoryStatus(s).free || goal.needed.some(type => bot.deck.includes(type))) return false;
  const wanted = [...goal.needed, ...goal.support].filter(type => !bot.deck.includes(type));
  const offer = wanted.map(type => bot.shop.offers.find(item =>
    item.card === type && !item.bought && bot.gold >= item.price)).find(Boolean);
  if (!offer) return false;
  bot.gold -= offer.price;
  addCards(bot, [offer.card]);
  offer.bought = true;
  bot.lastShopPurchase = { card: offer.card, price: offer.price };
  bot.roundPending = true;
  return true;
}

export function runBotTurn(s, now = Date.now(), { manageEconomy = true } = {}) {
  const bot = s.bot;
  if (!bot) return false;
  let changed = false;
  if (manageEconomy) {
    const territory = botTerritoryStatus(s);
    if ((territory.isNearlyFull || territory.isFull) && bot.research.completed) {
      const selected = new Set(), fields = [];
      while (fields.length < BOT_TERRITORY_FIELDS_PER_TURN &&
             bot.gold >= (fields.length + 1) * TERRITORY_FIELD_COST) {
        const neighbors = ({ x, y }) => DIRS4.filter(([dx, dy]) =>
          inBotTerritory(s, x + dx, y + dy) || selected.has(key(x + dx, y + dy))).length;
        const target = claimCandidates(s, 'bot', selected).sort((a, b) =>
          neighbors(b) - neighbors(a) || (a.x + a.y) - (b.x + b.y))[0];
        if (!target) break;
        fields.push(target);
        selected.add(key(target.x, target.y));
      }
      if (fields.length && claimFields(s, fields, 'bot')) changed = true;
    }
    if (startResearch(bot, now) || startPackResearch(bot, now)) changed = true;
  }
  if (manageEconomy || bot.roundPending) {
    if (playBotJokers(s)) changed = true;
  }
  if (manageEconomy && buyBotGoalCard(s)) changed = true;
  if (bot.roundPending) {
    bot.lastTurnPlaced = playBotCards(s);
    bot.turnCount = (bot.turnCount || 0) + 1;
    bot.roundPending = bot.deck.some(type => TILES[type] && type !== 'banditen' && type !== 'rathaus');
    changed = true;
  }
  if (manageEconomy) {
    for (const tile of Object.values(s.tiles)) {
      if (tile.owner === 'bot' && tile.type === 'wachturm' && !isActiveGuard(tile) && activateGuard(s, tile)) {
        changed = true;
      }
    }
  }
  if (manageEconomy && startBotPack(s, now)) changed = true;
  return changed;
}

export function advanceBotTurn(s, elapsed) {
  const bot = s.bot;
  if (!bot || !Number.isFinite(elapsed) || elapsed < 0) return false;
  const interval = botTurnInterval(s);
  bot.roundElapsed = (bot.roundElapsed || 0) + elapsed;
  if (bot.roundElapsed < interval) return false;
  bot.roundElapsed %= interval;
  runBotTurn(s);
  return true;
}

export const isBanditAdjacent = (s, tile) => !!tile && NEIGHBORS.some(([dx, dy]) => tileAt(s, tile.x + dx, tile.y + dy)?.type === 'banditen');

export const hasTileProtection = tile => !!tile && (tile.type === 'rathaus' || tile.type === 'wachturm' || tile.fortified === true);
export const isActiveGuard = tile => tile?.type === 'wachturm' && tile.guardActive === true;
const inGuardRange = (guard, x, y) => Math.abs(guard.x - x) <= guardRadius(guard) && Math.abs(guard.y - y) <= guardRadius(guard);

function fortifyFromGuard(s, tile) {
  if (tile.type === 'banditen' || tile.fortified) return false;
  if (!NEIGHBORS.some(([dx, dy]) => {
    const guard = tileAt(s, tile.x + dx, tile.y + dy);
    return isActiveGuard(guard) && sameOwner(guard, tile);
  })) return false;
  tile.fortified = true;
  return true;
}

export function isProtected(s, x, y) {
  return hasTileProtection(tileAt(s, x, y)) || !!s.protectedFields?.[key(x, y)];
}

export function fortifyTile(s, tile) {
  if (!tile || tile.type === 'banditen' || tileAt(s, tile.x, tile.y) !== tile || hasTileProtection(tile) || !(s.resources?.waffen >= FORTIFY_COST)) return false;
  s.resources.waffen -= FORTIFY_COST;
  tile.fortified = true;
  planBandits(s);
  return true;
}

export function activateGuard(s, guard) {
  if (!guard || guard.type !== 'wachturm' || isActiveGuard(guard) || tileAt(s, guard.x, guard.y) !== guard) return null;
  guard.guardActive = true;
  let cleared = 0;
  for (const tile of Object.values(s.tiles)) {
    if (tile.type === 'banditen' && inGuardRange(guard, tile.x, tile.y)) {
      delete s.tiles[key(tile.x, tile.y)];
      cleared++;
    } else if (tile !== guard && sameOwner(guard, tile) && inGuardRange(guard, tile.x, tile.y)) {
      tile.fortified = true;
    }
  }
  planBandits(s);
  return { cleared };
}

function replaceWithBandits(s, cells, now) {
  const lostStorage = new Set();
  for (const [x, y] of cells) {
    const type = tileAt(s, x, y)?.type;
    if (TILES[type]?.storage) lostStorage.add(TILES[type].storage);
  }
  const results = cells.map(([x, y]) => {
    const previous = tileAt(s, x, y);
    return { previous, tile: addTile(s, 'banditen', x, y) };
  });
  if (results.length) results[0].losses = trimStorage(s, lostStorage);
  return results;
}

function banditCandidates(s) {
  const empty = [], occupied = [];
  const origin = worldOrigin(s);
  for (let x = origin.x; x < origin.x + s.size; x++) for (let y = origin.y; y < origin.y + s.size; y++) {
    if (!inPlayerTerritory(s, x, y)) continue;
    if (isProtected(s, x, y)) continue;
    const tile = tileAt(s, x, y);
    if (!tile) empty.push([x, y]);
    else if (tile.type !== 'banditen') occupied.push([x, y]);
  }
  return empty.length ? empty : occupied;
}

function spawnBanditEvent(s, now = Date.now()) {
  const candidates = banditCandidates(s);
  if (!candidates.length) return null;
  const result = replaceWithBandits(s, [candidates[Math.floor(Math.random() * candidates.length)]], now)[0];
  planBandits(s);
  return result;
}

export function spawnBandit(s, now = Date.now()) {
  if (s.hand !== 'banditen_niete') return null;
  const result = spawnBanditEvent(s, now);
  if (!result) return null;
  s.hand = null;
  s.handRarity = null;
  return result;
}

export function planBandits(s) {
  const camps = Object.values(s.tiles).filter(tile => tile.type === 'banditen');
  const claimed = new Set();
  let changed = false;
  const eligible = (camp, x, y) => {
    const tile = tileAt(s, x, y);
    return inWorld(s, x, y) && Math.max(Math.abs(x - camp.x), Math.abs(y - camp.y)) === 1 &&
      tile?.type !== 'banditen' && !isProtected(s, x, y);
  };
  for (const camp of camps) {
    const target = camp.target;
    if (target && eligible(camp, target.x, target.y) && !claimed.has(key(target.x, target.y))) {
      claimed.add(key(target.x, target.y));
    } else if (target) {
      delete camp.target;
      changed = true;
    }
  }
  for (const camp of shuffled(camps.filter(tile => !tile.target))) {
    const candidates = NEIGHBORS.map(([dx, dy]) => [camp.x + dx, camp.y + dy])
      .filter(([x, y]) => eligible(camp, x, y) && !claimed.has(key(x, y)));
    if (!candidates.length) continue;
    const occupied = candidates.filter(([x, y]) => tileAt(s, x, y));
    const pool = occupied.length ? occupied : candidates;
    const [x, y] = pool[Math.floor(Math.random() * pool.length)];
    camp.target = { x, y };
    claimed.add(key(x, y));
    changed = true;
  }
  return changed;
}

function banditTick(s, now) {
  planBandits(s);
  const camps = Object.values(s.tiles).filter(tile => tile.type === 'banditen');
  const cells = camps.filter(tile => tile.target)
    .map(tile => [tile.target.x, tile.target.y]);
  const captured = replaceWithBandits(s, cells, now);
  const expired = [];
  for (const camp of camps) {
    camp.charges = (camp.charges ?? BANDIT_CHARGES) - 1;
    if (camp.charges <= 0) {
      delete s.tiles[key(camp.x, camp.y)];
      expired.push(camp);
    }
  }
  planBandits(s);
  return { captured, expired };
}

export function spreadBandits(s, now = Date.now()) {
  return banditTick(s, now).captured;
}

export function advanceBandits(s, elapsed, now = Date.now()) {
  s.banditElapsed += Math.max(0, elapsed);
  const captured = [], expired = [];
  let ticks = 0;
  while (s.banditElapsed >= BANDIT_INTERVAL) {
    s.banditElapsed -= BANDIT_INTERVAL;
    const result = banditTick(s, now);
    captured.push(...result.captured);
    expired.push(...result.expired);
    ticks++;
    if (!Object.values(s.tiles).some(tile => tile.type === 'banditen')) {
      s.banditElapsed %= BANDIT_INTERVAL;
      break;
    }
  }
  return { captured, expired, ticks };
}

// Stärke eines Nachbar-Paares.
export function pairValue(a, b) {
  const ga = TILES[a.type].gives?.[b.type] || 0;
  const value = a.type === b.type ? ga : ga + (TILES[b.type].gives?.[a.type] || 0);
  return value * Math.max(tileStrength(a), tileStrength(b));
}

// Nachbarn (8 Felder rundherum), mit denen dieses Tile ein Paar bildet.
export function partnersOf(s, tile) {
  return NEIGHBORS.map(([dx, dy]) => s.tiles[key(tile.x + dx, tile.y + dy)]).filter(o => o && sameOwner(tile, o) && pairValue(tile, o) > 0);
}

export function useJoker(s, x, y, now = Date.now()) {
  const tile = tileAt(s, x, y);
  if (s.hand === 'joker_gebiet') {
    if (!claimFields(s, [{ x, y }], 'player', true)) return null;
    s.hand = null;
    s.handRarity = null;
    recordQuestEvent(s, 'joker', now);
    return { kind: 'territory', x, y };
  }
  if (!inPlayerTerritory(s, x, y) || tile?.owner === 'bot') return null;
  if (s.hand === 'joker_slot') {
    if (!tile && rerollFieldSlots(s, x, y)) {
      s.hand = null;
      s.handRarity = null;
      recordQuestEvent(s, 'joker', now);
      return { kind: 'slots', x, y, slots: fieldSlots(s, x, y) };
    }
    return null;
  }
  if (s.hand === 'joker_loesch_strasse') {
    if (tile?.type !== 'weg') return null;
    const deleted = deleteConnectedRoads(s, x, y);
    s.hand = null;
    s.handRarity = null;
    recordQuestEvent(s, 'joker', now);
    return { kind: 'road_deleted', tile, deleted: deleted.length, losses: {} };
  }
  if (s.hand === 'joker_schutz') {
    if (!Number.isInteger(x) || !Number.isInteger(y) || !inWorld(s, x, y) ||
        tile?.type === 'banditen' || s.protectedFields?.[key(x, y)]) return null;
    if (!s.protectedFields) s.protectedFields = {};
    s.protectedFields[key(x, y)] = true;
    planBandits(s);
    s.hand = null;
    s.handRarity = null;
    recordQuestEvent(s, 'joker', now);
    return { kind: 'protected', tile, x, y };
  }
  if (!tile || tile.type === 'banditen') return null;
  if (tile.type === 'rathaus' && Object.values(s.tiles).filter(t => t.type === 'rathaus' && t.owner !== 'bot').length <= 1) return null;
  if (s.hand === 'joker_loeschen') {
    if (Object.keys(s.tiles).length <= 1) return null;
    const lostStorage = TILES[tile.type].storage;
    delete s.tiles[key(x, y)];
    const losses = trimStorage(s, lostStorage ? [lostStorage] : []);
    planBandits(s);
    s.hand = null;
    s.handRarity = null;
    recordQuestEvent(s, 'joker', now);
    return { kind: 'deleted', tile, losses };
  }
  if (s.hand !== 'joker_verwandeln') return null;
  const types = Object.keys(TILES).filter(type =>
    type !== tile.type && type !== 'banditen' && tileFitsField(s, type, x, y));
  if (!types.length) return null;
  const newType = types[Math.floor(Math.random() * types.length)];
  const oldType = tile.type;
  tile.type = newType;
  rememberTileTypes(s, [newType]);
  delete tile.guardActive;
  const losses = trimStorage(s, TILES[oldType].storage ? [TILES[oldType].storage] : []);
  planBandits(s);
  s.hand = null;
  s.handRarity = null;
  recordQuestEvent(s, 'joker', now);
  return { kind: 'transformed', tile, oldType, cleared: 0, losses, pairs: partnersOf(s, tile).map(o => ({ tile: o, value: pairValue(tile, o) })) };
}

export const canAfford = (s, cost) => s.gold >= cost;

function suppliersOf(s, tile, chain) {
  return NEIGHBORS.map(([dx, dy]) => s.tiles[key(tile.x + dx, tile.y + dy)]).filter(o => o?.type === chain.supplier && sameOwner(tile, o));
}

function tileProductionForOwner(s, tile, owner) {
  const base = { holz: 0, korn: 0, gold: 0, werkzeug: 0, forschung: 0, eisen: 0, waffen: 0 };
  const bonus = { holz: 0, korn: 0, gold: 0, werkzeug: 0, forschung: 0, eisen: 0, waffen: 0 };
  if ((tile.owner || 'player') !== owner) return { base, bonus };
  if (tile.type === 'windmuehle') {
    const chain = SUPPLY_CHAINS.windmuehle;
    const suppliers = suppliersOf(s, tile, chain);
    const required = chain.required ?? MIN_SUPPLIERS;
    const hasLogistics = Object.values(s.tiles).some(t =>
      (t.owner || 'player') === owner && ['lager', 'weg'].includes(t.type));
    const active = suppliers.length >= required && (!hasLogistics || logisticNetworkConnected(s, tile, owner));
    const strength = tileStrength(tile);
    if (active) {
      base.korn = SUPPLIER_OUTPUT * strength * suppliers.length;
      bonus.korn = suppliers.reduce((sum, o) => sum + tileStrength(o) - 1, 0);
    } else if (!hasLogistics) {
      base.korn = SUPPLIER_OUTPUT * strength * required * EMERGENCY_RATE;
    }
    return { base, bonus, supply: { supplier: chain.supplier, count: suppliers.length, required, active } };
  }
  if (tile.type === 'brauerei') {
    const strength = tileStrength(tile);
    const active = logisticNetworkConnected(s, tile, owner);
    if (active) base.bier = strength * 2;
    return { base, bonus, supply: { supplier: 'lager', count: active ? 1 : 0, required: 1, active }, consumes: { korn: strength * 5 } };
  }
  const chain = SUPPLY_CHAINS[tile.type];
  if (chain) {
    const suppliers = suppliersOf(s, tile, chain);
    const strength = tileStrength(tile);
    const required = chain.required ?? MIN_SUPPLIERS;
    const active = suppliers.length >= required;
    if (active) {
      base[chain.resource] = SUPPLIER_OUTPUT * strength * suppliers.length;
      bonus[chain.resource] = suppliers.reduce((sum, o) => sum + tileStrength(o) - 1, 0);
    } else {
      base[chain.resource] = SUPPLIER_OUTPUT * strength * required * (chain.emergencyRate ?? EMERGENCY_RATE);
    }
    return { base, bonus, supply: { supplier: chain.supplier, count: suppliers.length, required, active } };
  }
  if (tile.type === 'rathaus') {
    base.gold = TOWN_HALL_OUTPUT.gold;
    base.werkzeug = TOWN_HALL_OUTPUT.werkzeug;
    base.forschung = TOWN_HALL_OUTPUT.forschung;
    return { base, bonus };
  }
  if (tile.type === 'waffenschmiede') base.waffen = tileStrength(tile);
  return { base, bonus };
}

export function tileProduction(s, tile) {
  return tileProductionForOwner(s, tile, 'player');
}

export function productionClusters(s) {
  const linksByResource = new Map();
  const connect = (resource, a, b) => {
    if (!linksByResource.has(resource)) linksByResource.set(resource, new Map());
    const links = linksByResource.get(resource);
    if (!links.has(a)) links.set(a, new Set());
    if (!links.has(b)) links.set(b, new Set());
    links.get(a).add(b);
    links.get(b).add(a);
  };
  for (const tile of Object.values(s.tiles)) {
    const chain = SUPPLY_CHAINS[tile.type];
    if (chain) {
      const suppliers = suppliersOf(s, tile, chain);
      if (suppliers.length >= (chain.required ?? MIN_SUPPLIERS)) for (const supplier of suppliers) connect(chain.resource, tile, supplier);
    }
  }
  const clusters = [];
  for (const [resource, links] of linksByResource) {
    const visited = new Set();
    for (const tile of links.keys()) {
      if (visited.has(tile)) continue;
      const tiles = [tile];
      visited.add(tile);
      for (let i = 0; i < tiles.length; i++) {
        for (const neighbor of links.get(tiles[i])) {
          if (!visited.has(neighbor)) { visited.add(neighbor); tiles.push(neighbor); }
        }
      }
      clusters.push({ resource, tiles });
    }
  }
  return clusters;
}

function productionRatesForOwner(s, owner) {
  const rates = { holz: 0, korn: 0, gold: 0, werkzeug: 0, forschung: 0, eisen: 0, waffen: 0 };
  for (const tile of Object.values(s.tiles)) {
    if ((tile.owner || 'player') !== owner) continue;
    const { base, bonus, consumes } = tileProductionForOwner(s, tile, owner);
    rates.holz += base.holz + bonus.holz;
    rates.korn += base.korn + bonus.korn;
    rates.werkzeug += base.werkzeug + bonus.werkzeug;
    rates.forschung += base.forschung + bonus.forschung;
    rates.gold += base.gold + bonus.gold;
    rates.eisen += base.eisen + bonus.eisen;
    rates.waffen += base.waffen + bonus.waffen;
    if (base.bier != null || bonus.bier != null) rates.bier = (rates.bier || 0) + (base.bier || 0) + (bonus.bier || 0);
    if (consumes?.korn) rates.kornConsumed = (rates.kornConsumed || 0) + consumes.korn;
  }
  return rates;
}

export function productionRates(s) {
  return productionRatesForOwner(s, 'player');
}

function storageCapacityForOwner(s, owner) {
  const caps = { ...BASE_CAPACITY };
  let hasLager = false;
  for (const tile of Object.values(s.tiles)) {
    if ((tile.owner || 'player') !== owner) continue;
    if (tile.type === 'lager') {
      if (!hasLager) caps.bier = 100;
      hasLager = true;
      for (const resource of Object.keys(caps)) caps[resource] += LAGER_BONUS * tileStrength(tile);
      continue;
    }
    if (tile.type === 'lagerhalle') { caps.holz += STORAGE_BONUS * tileStrength(tile); continue; }
    if (tile.type === 'kornlager') { caps.korn += STORAGE_BONUS * tileStrength(tile); continue; }
    if (tile.type === 'goldlager') { caps.gold += STORAGE_BONUS * tileStrength(tile); continue; }
    const resource = TILES[tile.type].storage;
    if (resource) caps[resource] += STORAGE_BONUS * tileStrength(tile);
  }
  return caps;
}

export function storageCapacity(s) {
  return storageCapacityForOwner(s, 'player');
}

export function botProductionRates(s) {
  return productionRatesForOwner(s, 'bot');
}

export function botStorageCapacity(s) {
  return storageCapacityForOwner(s, 'bot');
}

export function productionWorkStatuses(s) {
  const tiles = Object.values(s.tiles);
  const caps = storageCapacity(s);
  const production = new Map(tiles.map(tile => [tile, tileProduction(s, tile)]));
  const ironRate = tiles.reduce((sum, tile) => {
    const { base, bonus } = production.get(tile);
    return sum + base.eisen + bonus.eisen;
  }, 0);
  const iron = s.resources.eisen ?? 0;
  const nextIron = Math.max(iron, Math.min(caps.eisen, iron + ironRate));
  const canForge = nextIron >= WEAPON_IRON_COST && s.resources.waffen < caps.waffen;
  const statuses = new Map();
  for (const tile of tiles) {
    const { base, bonus, supply } = production.get(tile);
    if (supply && !supply.active) {
      statuses.set(tile, 'inactive');
      continue;
    }
    const working = Object.keys(base).some(resource => {
      if (base[resource] + bonus[resource] <= 0) return false;
      if (resource === 'waffen') return canForge;
      if (resource === 'forschung') return true;
      const current = resource === 'gold' ? s.gold : s.resources[resource];
      return current < caps[resource];
    });
    if (working) statuses.set(tile, supply && !supply.active ? 'emergency' : 'active');
  }
  return statuses;
}

function trimStorage(s, resources) {
  const caps = storageCapacity(s);
  const losses = {};
  for (const id of resources) {
    const current = id === 'gold' ? s.gold : s.resources[id];
    if (current <= caps[id]) continue;
    losses[id] = current - caps[id];
    if (id === 'gold') s.gold = caps[id];
    else s.resources[id] = caps[id];
  }
  return losses;
}

export function updateProduction(s, now = Date.now()) {
  let changed = false;
  if (now < s.productionAt) {
    s.productionAt = now;
    changed = true;
  }
  const ticks = Math.floor((now - s.productionAt) / PRODUCTION_INTERVAL);
  if (ticks > 0) {
    const rates = productionRates(s);
    const caps = storageCapacity(s);
    for (const id of ['holz', 'korn', 'werkzeug']) s.resources[id] = Math.max(s.resources[id], Math.min(caps[id], s.resources[id] + (rates[id] || 0) * ticks));
    if (rates.kornConsumed) {
      const consumable = Math.min(s.resources.korn, rates.kornConsumed * ticks);
      s.resources.korn = Math.max(0, s.resources.korn - consumable);
      const brewTicks = rates.kornConsumed ? Math.floor(consumable / rates.kornConsumed) : 0;
      s.resources.bier = Math.max(s.resources.bier || 0, Math.min(caps.bier || 100, (s.resources.bier || 0) + rates.bier * brewTicks));
    }
    if (rates.eisen || rates.waffen) {
      let iron = s.resources.eisen ?? 0, weapons = s.resources.waffen ?? 0;
      let remaining = ticks;
      while (remaining > 0) {
        const nextIron = Math.max(iron, Math.min(caps.eisen, iron + rates.eisen));
        const made = Math.min(rates.waffen, Math.floor(nextIron / WEAPON_IRON_COST), Math.max(0, caps.waffen - weapons));
        const afterIron = nextIron - made * WEAPON_IRON_COST;
        weapons += made;
        remaining--;
        if (afterIron === iron && made === 0) break;
        iron = afterIron;
        if (weapons >= caps.waffen || !rates.waffen) {
          iron = Math.max(iron, Math.min(caps.eisen, iron + rates.eisen * remaining));
          break;
        }
      }
      s.resources.eisen = iron;
      s.resources.waffen = weapons;
    }
    s.resources.forschung = (s.resources.forschung ?? 0) + rates.forschung * ticks;
    s.gold = Math.max(s.gold, Math.min(caps.gold, s.gold + rates.gold * ticks));
    s.productionAt += ticks * PRODUCTION_INTERVAL;
    changed = true;
  }
  const done = s.crafting.filter(job => job.endsAt <= now);
  if (done.length) {
    for (const job of done) s.packs[job.pack] = (s.packs[job.pack] || 0) + 1;
    s.crafting = s.crafting.filter(job => job.endsAt > now);
    changed = true;
  }
  for (const research of [s.research, s.packResearch, s.freeDeckResearch, ...(s.deckResearch || [])]) {
    if (research && !research.completed && research.endsAt != null && research.endsAt <= now) {
      research.completed = true;
      research.endsAt = null;
      changed = true;
    }
  }
  if (Array.isArray(s.deckResearch)) {
    s.deckCapacityLevel = s.deckResearch.findIndex(research => !research.completed);
    if (s.deckCapacityLevel < 0) s.deckCapacityLevel = DECK_RESEARCH.length;
  }
  return changed;
}

export function updateBotProduction(s, now = Date.now()) {
  const bot = s.bot;
  if (!bot) return false;
  let changed = false;
  if (now < bot.productionAt) {
    bot.productionAt = now;
    changed = true;
  }
  for (const research of [bot.research, bot.packResearch]) {
    if (research && !research.completed && research.endsAt != null && research.endsAt <= now) {
      research.completed = true;
      research.endsAt = null;
      changed = true;
    }
  }
  const finished = bot.crafting.filter(job => job.endsAt <= now);
  for (const job of finished) {
    const cards = rollPackCards(job.pack).filter(card => card !== 'banditen_niete');
    bot.deck.push(...cards);
    bot.deckRarities.push(...cards.map(rollRarity));
    rememberTileTypes(bot, cards);
    if (cards.some(card => TILES[card])) bot.roundPending = true;
  }
  if (finished.length) {
    bot.crafting = bot.crafting.filter(job => job.endsAt > now);
    changed = true;
  }
  const ticks = Math.floor((now - bot.productionAt) / PRODUCTION_INTERVAL);
  if (!ticks) return changed;
  const rates = botProductionRates(s);
  const caps = botStorageCapacity(s);
  for (const id of ['holz', 'korn', 'werkzeug']) {
    bot.resources[id] = Math.max(bot.resources[id], Math.min(caps[id], bot.resources[id] + rates[id] * ticks));
  }
  if (rates.kornConsumed) {
    const consumable = Math.min(bot.resources.korn, rates.kornConsumed * ticks);
    bot.resources.korn = Math.max(0, bot.resources.korn - consumable);
    const brewTicks = Math.floor(consumable / rates.kornConsumed);
    bot.resources.bier = Math.max(bot.resources.bier || 0, Math.min(caps.bier, (bot.resources.bier || 0) + rates.bier * brewTicks));
  }
  if (rates.eisen || rates.waffen) {
    let iron = bot.resources.eisen ?? 0, weapons = bot.resources.waffen ?? 0;
    let remaining = ticks;
    while (remaining > 0) {
      const nextIron = Math.max(iron, Math.min(caps.eisen, iron + rates.eisen));
      const made = Math.min(rates.waffen, Math.floor(nextIron / WEAPON_IRON_COST), Math.max(0, caps.waffen - weapons));
      const afterIron = nextIron - made * WEAPON_IRON_COST;
      weapons += made;
      remaining--;
      if (afterIron === iron && made === 0) break;
      iron = afterIron;
      if (weapons >= caps.waffen || !rates.waffen) {
        iron = Math.max(iron, Math.min(caps.eisen, iron + rates.eisen * remaining));
        break;
      }
    }
    bot.resources.eisen = iron;
    bot.resources.waffen = weapons;
  }
  bot.resources.forschung += rates.forschung * ticks;
  bot.gold = Math.max(bot.gold, Math.min(caps.gold, bot.gold + rates.gold * ticks));
  bot.productionAt += ticks * PRODUCTION_INTERVAL;
  return true;
}

export function craftDuration(packId) {
  return packId === 'starthilfe' ? 30000 : PACKS[packId].duration;
}

export const moveStepCost = tile => MOVE_STEP_COST[tileRarity(tile)];
export const canPayMove = (s, cost) => (s.freeMoves || 0) > 0 || s.gold >= cost;

// Frühere Wegsuche bleibt für eine mögliche spätere Rückkehr erhalten.
/*
function freePaths(others, tile, allowed) {
  const start = { x: tile.x, y: tile.y };
  const paths = new Map([[key(start.x, start.y), [start]]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const [dx, dy] of DIRS4) {
      const x = cur.x + dx, y = cur.y + dy, k = key(x, y);
      if (paths.has(k) || others.has(k) || !allowed(x, y)) continue;
      paths.set(k, [...paths.get(key(cur.x, cur.y)), { x, y }]);
      queue.push({ x, y });
    }
  }
  return paths;
}
*/

// Ziele für ein Tile: alle freien Felder im eigenen Einflussgebiet.
export function moveOptions(s, tile) {
  if (!tile || tile.owner === 'bot' || !inPlayerTerritory(s, tile.x, tile.y) || tile.type === 'banditen' || hasTileProtection(tile) || isBanditAdjacent(s, tile) || s.tiles[key(tile.x, tile.y)] !== tile) return { moves: [], swaps: [] };
  const step = moveStepCost(tile);
  const moves = [];
  for (const [x, y] of placeCells(s)) {
    const distance = Math.abs(x - tile.x) + Math.abs(y - tile.y);
    const path = [{ x: tile.x, y: tile.y }, { x, y }];
    if (!tileFitsField(s, tile.type, x, y)) continue;
    moves.push({ kind: 'move', x, y, distance, path, cost: distance * step, special: isSpecialSlot(s, x, y) });
  }
  const swaps = DIRS4.map(([dx, dy]) => tileAt(s, tile.x + dx, tile.y + dy))
    .filter(other => other && other.owner !== 'bot' && inPlayerTerritory(s, other.x, other.y) && other.type !== 'banditen' && !hasTileProtection(other) && !isBanditAdjacent(s, other) &&
      tileFitsField(s, tile.type, other.x, other.y) && tileFitsField(s, other.type, tile.x, tile.y))
    .map(other => ({ kind: 'swap', x: other.x, y: other.y, tile: other, cost: SWAP_COST }));
  return { moves, swaps };
}

function payMove(s, cost) {
  if ((s.freeMoves || 0) > 0) { s.freeMoves--; return { free: true, cost: 0 }; }
  if (s.gold < cost) return null;
  s.gold -= cost;
  return { free: false, cost };
}

function refundMove(s, record) {
  if (record.free) s.freeMoves = (s.freeMoves || 0) + 1;
  else s.gold += record.cost;
}

function relocate(s, tile, x, y) {
  tile.x = x;
  tile.y = y;
  s.tiles[key(x, y)] = tile;
}

export function moveTile(s, tile, x, y, now = Date.now()) {
  const option = moveOptions(s, tile).moves.find(move => move.x === x && move.y === y);
  if (!option) return null;
  const payment = payMove(s, option.cost);
  if (!payment) return null;
  const from = { x: tile.x, y: tile.y };
  const oldRarity = tile.rarity;
  delete s.tiles[key(from.x, from.y)];
  relocate(s, tile, x, y);
  fortifyFromGuard(s, tile);
  if (option.special) {
    tile.rarity = upgradedRarity(tileRarity(tile));
    delete s.specialSlots[key(x, y)];
  }
  planBandits(s);
  return { kind: 'move', tile, from, to: { x, y }, distance: option.distance, path: option.path, ...payment, special: option.special, oldRarity, cleared: 0,
    pairs: partnersOf(s, tile).map(o => ({ tile: o, value: pairValue(tile, o) })) };
}

export function swapTiles(s, tile, other, now = Date.now()) {
  if (!moveOptions(s, tile).swaps.some(swap => swap.tile === other)) return null;
  const payment = payMove(s, SWAP_COST);
  if (!payment) return null;
  const from = { x: tile.x, y: tile.y }, to = { x: other.x, y: other.y };
  relocate(s, tile, to.x, to.y);
  relocate(s, other, from.x, from.y);
  fortifyFromGuard(s, tile);
  fortifyFromGuard(s, other);
  planBandits(s);
  return { kind: 'swap', tile, other, from, to, ...payment, cleared: 0,
    pairs: partnersOf(s, tile).map(o => ({ tile: o, value: pairValue(tile, o) })) };
}

// Macht einen Zug rückgängig, solange beide Positionen unverändert sind und keine Camps vertrieben wurden.
export function undoMove(s, record, now = Date.now()) {
  if (!record || record.cleared) return false;
  const { from, to } = record;
  const tile = tileAt(s, to.x, to.y);
  if (tile?.id !== record.tile.id || hasTileProtection(tile) || isBanditAdjacent(s, tile)) return false;
  if (record.kind === 'swap') {
    const other = tileAt(s, from.x, from.y);
    if (other?.id !== record.other.id || hasTileProtection(other) || isBanditAdjacent(s, other)) return false;
    relocate(s, tile, from.x, from.y);
    relocate(s, other, to.x, to.y);
    fortifyFromGuard(s, other);
  } else {
    if (tileAt(s, from.x, from.y)) return false;
    delete s.tiles[key(to.x, to.y)];
    relocate(s, tile, from.x, from.y);
    if (record.special) {
      if (record.oldRarity === undefined) delete tile.rarity;
      else tile.rarity = record.oldRarity;
      s.specialSlots[key(to.x, to.y)] = true;
    }
  }
  fortifyFromGuard(s, tile);
  refundMove(s, record);
  planBandits(s);
  return true;
}

const hasCraftSlot = s => s.crafting.length < MAX_CRAFT_JOBS;

export function canStartPack(s, packId) {
  const pack = PACKS[packId];
  return !!(pack && (packId !== 'gebiet' || s.packResearch?.completed) && hasCraftSlot(s) &&
    Object.entries(pack.cost).every(([id, amount]) => (id === 'gold' ? s.gold : s.resources[id]) >= amount));
}

// Wie viele Aufträge dieses Packs sich gerade bezahlen und einreihen lassen.
export function maxStartablePacks(s, packId) {
  const pack = PACKS[packId];
  if (!pack || (packId === 'gebiet' && !s.packResearch?.completed)) return 0;
  const affordable = Math.min(...Object.entries(pack.cost).map(([id, amount]) => Math.floor((id === 'gold' ? s.gold : s.resources[id]) / amount)));
  return Math.max(0, Math.min(affordable, MAX_CRAFT_JOBS - s.crafting.length));
}

function queuePack(s, packId, now) {
  if (!canStartPack(s, packId)) return false;
  for (const [id, amount] of Object.entries(PACKS[packId].cost)) {
    if (id === 'gold') s.gold -= amount;
    else s.resources[id] -= amount;
  }
  const duration = craftDuration(packId);
  s.crafting.push({ pack: packId, duration, endsAt: now + duration });
  return true;
}

export function startPack(s, packId, now = Date.now()) {
  if (!queuePack(s, packId, now)) return false;
  recordQuestEvent(s, 'craft', now);
  return true;
}

export function canStartRecovery(s) {
  const rates = productionRates(s);
  const cost = PACKS.natur.cost;
  return hasCraftSlot(s) &&
    (!s.hand || JOKERS[s.hand] || HAZARDS[s.hand]) && s.deck.every(id => JOKERS[id] || HAZARDS[id]) && !Object.values(s.packs).some(Boolean) &&
    !s.crafting.length &&
    Object.entries(cost).some(([id, amount]) => s.resources[id] < amount && rates[id] === 0);
}

export function startRecovery(s, now = Date.now()) {
  if (!canStartRecovery(s)) return false;
  const duration = craftDuration('starthilfe');
  s.crafting.push({ pack: 'starthilfe', duration, endsAt: now + duration });
  recordQuestEvent(s, 'craft', now);
  return true;
}

function rollPackCards(packId) {
  let drawn;
  if (packId === 'starthilfe') {
    drawn = ['holzfaeller', 'windmuehle', Math.random() < 0.5 ? 'wald' : 'feld'];
  } else {
    const pack = PACKS[packId];
    if (!pack) throw new Error(`Unbekanntes Pack: ${packId}`);
    packChances(pack);
    const valuePool = Object.entries(pack.weights);
    drawn = [pickWeighted(valuePool), pickWeighted(valuePool)];
    const third = Math.random();
    if (third < pack.hazardChance) drawn.push('banditen_niete');
    else if (third < pack.hazardChance + pack.extraChance) drawn.push(pickWeighted(valuePool));
  }
  return shuffled(drawn);
}

export function openPack(s, packId) {
  if (!s.packs[packId] || (packId === 'gebiet' && !s.packResearch?.completed)) return null;
  if (!s.pendingPacks) s.pendingPacks = {};
  if (!s.pendingPacks[packId]) {
    s.pendingPacks[packId] = rollPackCards(packId);
  }
  if (PACKS[packId]?.hazardChance === 0) {
    s.pendingPacks[packId] = s.pendingPacks[packId].filter(card => card !== 'banditen_niete');
  }
  const cards = s.pendingPacks[packId];
  const values = cards.filter(card => card !== 'banditen_niete');
  const available = Math.max(0, deckCapacity(s) - cardCount(s));
  if (values.length > available) return { status: 'full', needed: values.length, available };
  if (cards.includes('banditen_niete') && !banditCandidates(s).length) return { status: 'blocked' };
  const bandit = cards.includes('banditen_niete') ? spawnBanditEvent(s) : null;
  addCards(s, values);
  s.packs[packId]--;
  delete s.pendingPacks[packId];
  return { status: 'opened', cards, bandit };
}
