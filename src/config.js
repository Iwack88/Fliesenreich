// Alle Spielwerte an einer Stelle. Neue Tiles hier ergänzen.
// Grafik: optional assets/tiles/<id>.png ablegen, sonst wird Farbe + Emoji genutzt.

export const START_GOLD = 100;
export const DELETE_CARD_REWARD = 10; // Gold fürs Löschen der nächsten Karte
export const FORTIFY_COST = 1;
export const WEAPON_IRON_COST = 5;
export const UNDELETABLE_CARDS = ['banditen', 'banditen_niete', 'berge', 'gras', 'wasser', 'erde', 'rathaus'];
export const SHUFFLE_COST = 5; // Gold pro Shuffle
export const START_SIZE = 8;
export const WORLD_SIZE = 64;
export const WORLD_SIZES = [32, 64];
export const DEFAULT_WORLD_SIZE = 32;
export const BOT_START = { x: 56, y: 56, size: 8 };
export const RESEARCH_COST = 100;
export const RESEARCH_DURATION = 10 * 60000;
export const TERRITORY_FIELD_COST = 10;
export const BOT_TERRITORY_FIELDS_PER_TURN = 5;
// Spezial-Bauplätze: Anteil freier Felder und Mindestabstand zum Startbereich.
export const SPECIAL_SLOT_SHARE = 0.08;
export const SPECIAL_SLOT_CLEARANCE = 2;
export const MAX_FIELD_SLOTS = 4;
export const SLOT_REROLL_COST = 20;
export const SLOT_REROLL_MAX_COST = 100;
// Verschieben: Gold pro horizontalem oder vertikalem Abstandsfeld je Seltenheit, Tausch mit Nachbarn pauschal.
export const MOVE_STEP_COST = { common: 10, uncommon: 15, rare: 20, epic: 30 };
export const SWAP_COST = 50;
export const FREE_MOVE_JOKER = 5;
export const DECK_CAPACITY = 6;
export const DECK_RESEARCH = [
  { name: 'Deckgröße I', from: 6, to: 8, cost: 150, duration: 20 * 60 * 1000 },
  { name: 'Deckgröße II', from: 8, to: 10, cost: 300, duration: 30 * 60 * 1000 },
];
export const FREE_DECK_INTERVAL = 24 * 60 * 60 * 1000;
export const FAST_FREE_DECK_INTERVAL = 10 * 60 * 60 * 1000;
export const FREE_DECK_RESEARCH_COST = 200;
export const FREE_DECK_RESEARCH_DURATION = 30 * 60 * 1000;
export const FREE_DECK_CARD_COUNT = 6;
export const BOT_TURN_INTERVAL = 30 * 60 * 1000;
export const BOT_TERRITORY_WARNING_RATIO = 0.75;
export const BOT_DIFFICULTIES = {
  easy: { name: 'Easy', resourceBonus: 0, lookAhead: 0, turnInterval: 30 * 60 * 1000 },
  medium: { name: 'Medium', resourceBonus: 500, lookAhead: 1, turnInterval: 15 * 60 * 1000 },
  hard: { name: 'Hard', resourceBonus: 1000, lookAhead: 2, turnInterval: 10 * 60 * 1000 },
};
export const INSTANT_JOKERS = ['joker_banditenzeit', 'joker_banditenschwaeche', 'joker_shop', 'joker_freizug', 'joker_quest'];
export const LAND_TYPES = ['gras', 'erde', 'wasser', 'berge'];

// Start-Deck (Karten pro Typ, wird beim ersten Start gemischt).
export const START_DECK = { wald: 2, feld: 2, holzfaeller: 1, windmuehle: 1 };

export const BASE_CAPACITY = { gold: 300, holz: 100, korn: 100, werkzeug: 100, eisen: 100, waffen: 100 };
export const MAX_CRAFT_JOBS = 30; // gleichzeitig laufende Aufträge
export const RESOURCE_CHAINS = {
  holz: ['wald', 'holzfaeller', 'lager'],
  korn: ['feld', 'windmuehle', 'lager'],
  gold: ['haus', 'taverne', 'lager'],
  werkzeug: ['werkzeugschmiede', 'workshop'],
  forschung: ['haus', 'schule'],
  eisen: ['eisenmine', 'eisenschmelze'],
  waffen: ['eisenmine', 'eisenschmelze', 'waffenschmiede'],
  bier: ['feld', 'windmuehle', 'lager', 'brauerei'],
};
export const STORAGE_BONUS = 50;
export const START_RESOURCES = { holz: 8, korn: 8, werkzeug: 30, forschung: 0, eisen: 0, waffen: 0 };
export const LAGER_BONUS = 10;
export const PRODUCTION_INTERVAL = 10000;
export const BANDIT_INTERVAL = 10 * 60 * 1000;
export const BANDIT_CHARGES = 3;
export const GUARD_RADIUS = 1;
export const QUESTS = {
  forst: { text: 'Spiele 3 Forst-Karten', event: 'place', tile: 'wald', target: 3, duration: 60 * 60000 },
  felder: { text: 'Spiele 3 Feld-Karten', event: 'place', tile: 'feld', target: 3, duration: 60 * 60000 },
  haeuser: { text: 'Spiele 3 Haus-Karten', event: 'place', tile: 'haus', target: 3, duration: 60 * 60000 },
  bauen: { text: 'Platziere 4 Karten', event: 'place', target: 4, duration: 60 * 60000 },
  joker: { text: 'Benutze einen Joker', event: 'joker', target: 1, duration: 60 * 60000 },
  holzfaeller: { text: 'Baue einen Holzfäller mit mindestens 3 angrenzenden Forsten', event: 'place', tile: 'holzfaeller', suppliers: 3, target: 1, duration: 60 * 60000 },
  windmuehle: { text: 'Baue eine Windmühle mit mindestens 3 angrenzenden Feldern', event: 'place', tile: 'windmuehle', suppliers: 3, target: 1, duration: 60 * 60000 },
  workshop: { text: 'Baue einen Workshop mit mindestens 2 angrenzenden Werkzeugschmieden', event: 'place', tile: 'workshop', suppliers: 2, target: 1, duration: 60 * 60000 },
  pack: { text: 'Starte einen Herstellungsauftrag', event: 'craft', target: 1, duration: 60 * 60000 },
};
export const QUEST_REWARD = { gold: 30, holz: 30, korn: 30, werkzeug: 30, forschung: 30 };
// Produzenten benötigen passende Nachbarn; ohne diese laufen sie im Notbetrieb.
export const SUPPLY_CHAINS = {
  taverne: { supplier: 'haus', resource: 'gold', emergencyRate: 0 },
  holzfaeller: { supplier: 'wald', resource: 'holz' },
  windmuehle: { supplier: 'feld', resource: 'korn' },
  workshop: { supplier: 'werkzeugschmiede', resource: 'werkzeug' },
  schule: { supplier: 'haus', resource: 'forschung', required: 1, emergencyRate: 0 },
  eisenschmelze: { supplier: 'eisenmine', resource: 'eisen', emergencyRate: 0 },
};
export const BOT_GOALS = [
  { resource: 'holz', name: 'Holz' },
  { resource: 'korn', name: 'Korn' },
  { resource: 'werkzeug', name: 'Werkzeuge' },
  { resource: 'gold', name: 'Gold' },
  { resource: 'forschung', name: 'Forschung', untilResearch: true },
];
export const BOT_PACKS = ['natur', 'basis', 'humancity', 'gebiet'];
export const MIN_SUPPLIERS = 2;
export const SUPPLIER_OUTPUT = 2;
export const EMERGENCY_RATE = 0.25;
export const SHOP_INTERVAL = 5 * 60 * 1000;
export const SHOP_OFFER_COUNT = 4;
export const SHOP_DISCOUNT = 0.25;
export const SHOP_PRICES = { common: 80, uncommon: 200, rare: 400 };

// Zwei Karten sind garantiert. Die dritte Karte ist optional eine Karte oder eine Niete.
export const LAND_WEIGHTS = { gras: 3, erde: 3, wasser: 3, berge: 1 };
export const PACKS = {
  natur: {
    name: 'Landschafts-Pack', cost: { werkzeug: 30, holz: 30, korn: 25 }, duration: 4 * 60000,
    extraChance: 0.4, hazardChance: 0,
    weights: { wald: 32, feld: 32, haus: 14, lager: 8, weg: 8, werkzeugschmiede: 3, joker_schutz: 2, joker_banditenzeit: 1, joker_shop: 1, ...LAND_WEIGHTS },
  },
  basis: {
    name: 'Entdecker-Pack', cost: { werkzeug: 50, holz: 55, korn: 45 }, duration: 8 * 60000,
    extraChance: 0.4, hazardChance: 0,
    weights: { holzfaeller: 18, windmuehle: 18, wald: 8, feld: 8, werkzeugschmiede: 8, workshop: 7, eisenmine: 10, eisenschmelze: 7, waffenschmiede: 7, lager: 8, weg: 10, brauerei: 8, taverne: 5, joker_loeschen: 4, joker_loesch_strasse: 3, joker_verwandeln: 4, joker_schutz: 2, joker_freizug: 4, ...LAND_WEIGHTS },
  },
  humancity: {
    name: 'HumanCity-Pack', cost: { werkzeug: 70, holz: 75, korn: 55 }, duration: 12 * 60000,
    extraChance: 0.4, hazardChance: 0,
    weights: { haus: 45, taverne: 22, schule: 10, wachturm: 15, lager: 10, brauerei: 8, weg: 8, joker_schutz: 4, joker_banditenzeit: 4, joker_banditenschwaeche: 4 },
  },
  joker: {
    name: 'Joker-Pack', cost: { werkzeug: 100, gold: 350 }, duration: 8 * 60000,
    extraChance: 0.4, hazardChance: 0,
    weights: { joker_loeschen: 1, joker_loesch_strasse: 1, joker_verwandeln: 1, joker_schutz: 1, joker_banditenzeit: 1, joker_banditenschwaeche: 1, joker_shop: 1, joker_freizug: 1, joker_quest: 1, joker_slot: 1 },
  },
  gebiet: {
    name: 'Gebiets-Joker-Pack', cost: { holz: 50, korn: 50, werkzeug: 50 }, duration: 8 * 60000,
    extraChance: 0.4, hazardChance: 0,
    weights: { joker_gebiet: 3, joker_loeschen: 1, joker_loesch_strasse: 1, joker_verwandeln: 1, joker_schutz: 1, joker_banditenzeit: 1, joker_banditenschwaeche: 1, joker_shop: 1, joker_freizug: 1, joker_quest: 1, joker_slot: 1 },
  },
};

export const GOLD_ICON = '🪙';

export const RARITY = {
  common:   { name: 'Common', color: '#f5f2e9', weight: 70, strength: 1 },
  uncommon: { name: 'Uncommon', color: '#52b765', weight: 20, strength: 2 },
  rare:     { name: 'Rare', color: '#4b8ce8', weight: 8, strength: 3 },
  epic:     { name: 'Epic', color: '#a962dc', weight: 2, strength: 4 },
};

// gives beschreibt die Stärke benachbarter Paare (auch diagonal).
export const TILES = {
  gras:         { name: 'Gras',        color: '#6bbf59', icon: '',   rarity: 'common',   category: 'landschaft' },
  erde:         { name: 'Erde',        color: '#8a6a47', icon: '',   rarity: 'common',   category: 'landschaft' },
  wasser:       { name: 'Wasser',      color: '#4a90d9', icon: '💧', rarity: 'common',   category: 'landschaft' },
  berge:        { name: 'Berge',       color: '#8b9090', icon: '⛰️', rarity: 'common',   category: 'landschaft' },
  wald:         { name: 'Forst',       color: '#2e7d32', icon: '🌲', rarity: 'common',   category: 'landschaft' },
  feld:         { name: 'Feld',        color: '#d9c35a', icon: '🌱', rarity: 'common',   category: 'landschaft' },
  holzfaeller:  { name: 'Holzfäller',  color: '#a1662f', icon: '🪓', rarity: 'common', shopTier: 'uncommon', category: 'industrie', gives: { wald: 1 } },
  windmuehle:   { name: 'Windmühle',   color: '#c9b8a0', icon: '🌬️', rarity: 'common', shopTier: 'uncommon', category: 'industrie', gives: { feld: 1 } },
  rathaus:      { name: 'Rathaus',    color: '#c8a45c', icon: '🏛️', rarity: 'common', category: 'siedlung' },
  haus:         { name: 'Haus',        color: '#d3a97b', icon: '🏠', rarity: 'common',   category: 'siedlung' },
  taverne:      { name: 'Taverne',     color: '#ad714a', icon: '🍺', rarity: 'common', shopTier: 'uncommon', category: 'siedlung', gives: { haus: 2 } },
  schule:       { name: 'Schule',      color: '#d3b47d', icon: '🏫', rarity: 'common', shopTier: 'uncommon', category: 'siedlung' },
  workshop:     { name: 'Workshop',    color: '#b67b50', icon: '🛠️', rarity: 'common', category: 'industrie' },
  lagerhalle:   { name: 'Holzlager',   color: '#9b8c76', icon: '🪵', rarity: 'common', shopTier: 'uncommon', category: 'industrie', storage: 'holz' },
  kornlager:    { name: 'Kornlager',   color: '#bda95c', icon: '🌾', rarity: 'common', shopTier: 'uncommon', category: 'industrie', storage: 'korn' },
  goldlager:    { name: 'Goldlager',   color: '#c69b39', icon: '🪙', rarity: 'common', shopTier: 'uncommon', category: 'industrie', storage: 'gold' },
  werkzeugschmiede: { name: 'Werkzeugschmiede', color: '#896960', icon: '⚒️', rarity: 'common', shopTier: 'uncommon', category: 'industrie' },
  eisenmine: { name: 'Eisenmine', color: '#777d80', icon: '⛏️', rarity: 'common', category: 'industrie' },
  eisenschmelze: { name: 'Eisenschmelze', color: '#9b6653', icon: '🔥', rarity: 'common', shopTier: 'uncommon', category: 'industrie' },
  waffenschmiede: { name: 'Waffenschmiede', color: '#6e7487', icon: '⚔️', rarity: 'common', shopTier: 'uncommon', category: 'industrie' },
  lager: { name: 'Lager', color: '#b49b78', icon: '📦', rarity: 'common', shopTier: 'uncommon', category: 'industrie' },
  brauerei: { name: 'Brauerei', color: '#b58b55', icon: '🍺', rarity: 'common', shopTier: 'uncommon', category: 'industrie' },
  weg: { name: 'Straße', color: '#9a9a92', icon: '🛣️', rarity: 'common', shopTier: 'uncommon', category: 'infrastruktur', road: true },
  wachturm:     { name: 'Wachturm',    color: '#a4b7c8', icon: '🗼', rarity: 'common', shopTier: 'uncommon', category: 'verteidigung' },
  banditen:     { name: 'Banditencamp', color: '#713d44', icon: '🏴', rarity: 'common', category: 'gefahr' },
};

export const JOKERS = {
  joker_loeschen: { name: 'Lösch-Joker', icon: '🗑️', color: '#b88bdb', rarity: 'rare' },
  joker_loesch_strasse: { name: 'Straßen-Lösch-Joker', icon: '🚧', color: '#b88bdb', rarity: 'rare' },
  joker_verwandeln: { name: 'Verwandlungs-Joker', icon: '✨', color: '#b88bdb', rarity: 'rare' },
  joker_schutz: { name: 'Schutz-Joker', icon: '🛡️', color: '#b88bdb', rarity: 'rare' },
  joker_banditenzeit: { name: 'Banditenzeit-Joker', icon: '⏳', color: '#b88bdb', rarity: 'rare' },
  joker_banditenschwaeche: { name: 'Banditen-Schwächungs-Joker', icon: '⚔️', color: '#b88bdb', rarity: 'rare' },
  joker_shop: { name: 'Shop-Refresh-Joker', icon: '🔄', color: '#b88bdb', rarity: 'rare' },
  joker_freizug: { name: 'Freizug-Joker', icon: '🧭', color: '#b88bdb', rarity: 'rare' },
  joker_quest: { name: 'Quest-Joker', icon: '📜', color: '#b88bdb', rarity: 'rare' },
  joker_gebiet: { name: 'Gebiets-Joker', icon: '🗺️', color: '#b88bdb', rarity: 'rare' },
  joker_slot: { name: 'Slot-Reroll-Joker', icon: '🎲', color: '#b88bdb', rarity: 'rare' },
};

export const HAZARDS = {
  banditen_niete: { name: 'Banditen-Niete', icon: '🏴', color: '#713d44', rarity: 'common' },
};

export const CARDS = { ...TILES, ...JOKERS, ...HAZARDS };

export const START_TILE = 'rathaus';
// Das Rathaus liefert pro Produktionstick garantiert diese Grundressourcen.
export const TOWN_HALL_OUTPUT = { gold: 1, werkzeug: 1, forschung: 1 };
