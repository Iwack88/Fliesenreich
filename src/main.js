import { TILES, JOKERS, HAZARDS, CARDS, RARITY, RESOURCE_CHAINS, LAND_TYPES, QUESTS, PACKS, GOLD_ICON, DECK_CAPACITY, BOT_DIFFICULTIES, DELETE_CARD_REWARD, FORTIFY_COST, START_SIZE, DEFAULT_WORLD_SIZE, WORLD_SIZES, TERRITORY_FIELD_COST, RESEARCH_COST, RESEARCH_DURATION, STORAGE_BONUS, LAGER_BONUS, DECK_RESEARCH, FREE_DECK_RESEARCH_COST, FREE_DECK_RESEARCH_DURATION, FREE_DECK_CARD_COUNT, FREE_DECK_INTERVAL, FAST_FREE_DECK_INTERVAL, PRODUCTION_INTERVAL, BANDIT_INTERVAL, BANDIT_CHARGES, SHOP_PRICES, SHOP_DISCOUNT, SUPPLY_CHAINS, MIN_SUPPLIERS, SUPPLIER_OUTPUT, EMERGENCY_RATE, SWAP_COST, INSTANT_JOKERS, MAX_CRAFT_JOBS, TOWN_HALL_OUTPUT } from './config.js?v=71';
import { newState, migrateState, placeInitialBotCards, runBotTurn, advanceBotTurn, setBotDifficulty, botTurnInterval, botTerritoryStatus, botPackPriority, tileAt, worldOrigin, inPlayerTerritory, inBotTerritory, territoryCells, fieldSlots, fieldRerollCost, paidFieldReroll, claimCandidates, canClaimField, claimFields, deckCapacity, startDeckCapacityResearch, freeDeckInterval, advanceFreeDeck, claimFreeDeck, drawCard, returnHand, placeHand, placeRoadRoute, roadBuildCandidates, roadSegmentLimit, roadRouteLength, validRoadRoute, deleteConnectedRoads, logisticNetworkConnected, logisticPathToLager, devGiveCard, devGiveAllCards, devClearCards, availablePlacementSlots, useJoker, advanceQuest, collectQuestRewards, startResearch, startPackResearch, startFreeDeckResearch, openPack, packChances, cardCount, canDeleteCard, deleteNextCard, partnersOf, pairValue, tileProduction, productionClusters, productionRates, productionWorkStatuses, updateProduction, updateBotProduction, storageCapacity, baseRarity, tileRarity, tileStrength, guardRadius, craftDuration, canStartPack, maxStartablePacks, startPack, canStartRecovery, startRecovery, spawnBandit, advanceBandits, hasTileProtection, fortifyTile, isActiveGuard, isBanditAdjacent, activateGuard, shopStatus, advanceShop, buyShopCard, matchesTileFilter, moveOptions, moveTile, swapTiles, undoMove, moveStepCost, canPayMove, upgradedRarity } from './logic.js?v=97';

const SAVE_KEY = 'fliesenreich-save-v9';
const TILE = 96;
const BG = '#1e5aa8';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const backgroundImage = new Image();
backgroundImage.src = 'assets/game-background.jpg';

const loadedState = load();
let state = loadedState || newState(DEFAULT_WORLD_SIZE);
if (loadedState && migrateState(state)) save();
if (updateAllProduction(state)) save();
if (placeInitialBotCards(state)) save();
if (runBotTurn(state, Date.now(), { manageEconomy: false })) save();

function updateAllProduction(s) {
  const playerChanged = updateProduction(s);
  const botChanged = updateBotProduction(s);
  return playerChanged || botChanged;
}
function initialCamera() {
  const x = state.playerOrigin ? (state.playerOrigin.x + START_SIZE / 2) * TILE : 0;
  const y = state.playerOrigin ? (state.playerOrigin.y + START_SIZE / 2) * TILE : 0;
  return { x, y, zoom: Math.max(0.4, Math.min(1, (innerHeight - 130) / (START_SIZE * TILE), (innerWidth - 40) / (START_SIZE * TILE))) };
}
let cam = initialCamera();
let selected = null;   // angetipptes Tile (nur Info)
let selectedField = null;
let claimSelection = null;
let claimPointer = null;
let claimLastPoint = null;
let moveMode = null;    // { tile, moves, swaps } während ein Tile verschoben wird
let movePreview = null; // gewähltes Ziel, zweites Antippen bestätigt
let previewBuffCache = null;
let moveAnims = [];
let roadBuildMode = null;
const UNDO_MS = 6000;
let lastMove = null;
let dpr = 1;
const flashes = [];     // kurze Aufleucht-Effekte für Bonus-Quellen
const FLASH_MS = 900;
let dragButton = null;
let activeSince = document.visibilityState === 'visible' ? performance.now() : null;
let showShields = true;
const LOCKS_KEY = 'fliesenreich-show-movement-locks';
let showLocks = localStorage.getItem(LOCKS_KEY) !== 'false';
let showGrid = false;
const ROAD_LINES_KEY = 'fliesenreich-show-road-lines';
let showRoadLines = localStorage.getItem(ROAD_LINES_KEY) === 'true';
const OWNERS_KEY = 'fliesenreich-show-tile-owners';
let showOwners = localStorage.getItem(OWNERS_KEY) === 'true';
const WORK_KEY = 'fliesenreich-show-working-tiles';
let showWork = localStorage.getItem(WORK_KEY) === 'true';
const CLUSTERS_KEY = 'fliesenreich-show-production-clusters';
let showClusters = localStorage.getItem(CLUSTERS_KEY) !== 'false';
const FOLLOW_KEY = 'fliesenreich-follow-new-tiles';
let followNewTiles = localStorage.getItem(FOLLOW_KEY) === 'true';
function focusNewTile(tile) {
  if (!followNewTiles) return;
  cam.x = (tile.x + 0.5) * TILE;
  cam.y = (tile.y + 0.5) * TILE;
}
let activeFilter = null;

const images = {};
const tileArt = {};
for (const id of Object.keys(TILES)) {
  const img = new Image();
  img.onload = () => { images[id] = img; };
  img.src = `assets/tiles/${id}.png`;
}

async function loadTileArt() {
  try {
    const response = await fetch('assets/card-art.svg?v=9');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const doc = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
    if (doc.querySelector('parsererror')) throw new Error('Ungültige SVG-Grafik');
    const root = doc.documentElement;
    const defs = root.querySelector('defs');
    if (!defs) throw new Error('SVG-Definitionen fehlen');
    for (const id of Object.keys(TILES)) {
      const symbol = root.querySelector(`symbol[id="${id}"]`);
      if (!symbol) {
        console.error(`Tile-Grafik fehlt: ${id}`);
        continue;
      }
      const svg = root.cloneNode(false);
      svg.appendChild(defs.cloneNode(true));
      svg.appendChild(symbol.cloneNode(true));
      const use = doc.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', `#${id}`);
      use.setAttribute('width', '100');
      use.setAttribute('height', '100');
      svg.appendChild(use);
      const img = new Image();
      img.onload = () => { tileArt[id] = img; };
      img.onerror = () => console.error(`Tile-Grafik konnte nicht geladen werden: ${id}`);
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    }
  } catch (error) {
    console.error('Tile-Grafiken konnten nicht geladen werden:', error);
  }
}
loadTileArt();

function load() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { return null; }
}
function save() { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); }
if (!loadedState) {
  save();
  localStorage.removeItem('fliesenreich-save-v8');
}

function resize() {
  dpr = window.devicePixelRatio || 1;
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
}
addEventListener('resize', resize);
resize();

const toWorld = (sx, sy) => ({
  x: (sx - innerWidth / 2) / cam.zoom + cam.x,
  y: (sy - innerHeight / 2) / cam.zoom + cam.y,
});
const toCell = (sx, sy) => {
  const w = toWorld(sx, sy);
  return { x: Math.floor(w.x / TILE), y: Math.floor(w.y / TILE) };
};

// ---------- Eingabe: Drag, Pinch, Tippen ----------
const pointers = new Map();
let dragMoved = 0, pinchDist = 0;
const LONG_PRESS_MS = 500;
let longPressTimer = null, longPressFired = false;
const cancelLongPress = () => { clearTimeout(longPressTimer); longPressTimer = null; };

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  dragMoved = 0;
  dragButton = e.button;
  canvas.style.cursor = e.button === 2 || e.button === 1 ? 'grabbing' : 'grab';
  if (pointers.size === 2) pinchDist = pointerDistance();
  cancelLongPress();
  longPressFired = false;
  if (claimSelection && pointers.size === 1 && e.button === 0) {
    syncBandits();
    syncProduction();
    claimPointer = e.pointerId;
    claimLastPoint = { x: e.clientX, y: e.clientY };
    selectClaimCell(e.clientX, e.clientY);
    return;
  }
  if (claimSelection && pointers.size === 2) { claimPointer = null; claimLastPoint = null; }
  if (pointers.size === 1 && e.button === 0 && !claimSelection && !moveMode && !state.hand) {
    const { clientX, clientY } = e;
    longPressTimer = setTimeout(() => {
      longPressTimer = null;
      if (dragMoved >= 10 || pointers.size !== 1) return;
      const c = toCell(clientX, clientY);
      const tile = tileAt(state, c.x, c.y);
      if (!tile || tile.type === 'banditen') return;
      longPressFired = true;
      navigator.vibrate?.(30);
      startMove(tile);
    }, LONG_PRESS_MS);
  }
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  dragMoved += Math.abs(dx) + Math.abs(dy);
  if (dragMoved >= 10) cancelLongPress();
  if (claimSelection && claimPointer === e.pointerId && pointers.size === 1) {
    const steps = Math.max(1, Math.ceil(Math.hypot(e.clientX - claimLastPoint.x, e.clientY - claimLastPoint.y) / (TILE * cam.zoom / 3)));
    for (let i = 1; i <= steps; i++) {
      selectClaimCell(claimLastPoint.x + (e.clientX - claimLastPoint.x) * i / steps,
        claimLastPoint.y + (e.clientY - claimLastPoint.y) * i / steps);
    }
    claimLastPoint = { x: e.clientX, y: e.clientY };
    return;
  }
  if (pointers.size === 1 && !longPressFired) {
    cam.x -= dx / cam.zoom;
    cam.y -= dy / cam.zoom;
  } else if (pointers.size === 2) {
    if (claimSelection) { cam.x -= dx / (2 * cam.zoom); cam.y -= dy / (2 * cam.zoom); }
    const d = pointerDistance();
    if (pinchDist) setZoom(cam.zoom * d / pinchDist);
    pinchDist = d;
  }
});
canvas.addEventListener('pointerup', (e) => {
  const wasSingle = pointers.size === 1;
  pointers.delete(e.pointerId);
  cancelLongPress();
  if (claimPointer === e.pointerId) { claimPointer = null; claimLastPoint = null; canvas.style.cursor = 'grab'; return; }
  if (claimSelection && e.button === 0) { canvas.style.cursor = 'grab'; return; }
  if (longPressFired) { longPressFired = false; canvas.style.cursor = 'grab'; return; }
  if (wasSingle && dragMoved < 10 && e.button === 0) onTap(e.clientX, e.clientY);
  canvas.style.cursor = 'grab';
});
canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); cancelLongPress(); longPressFired = false; if (claimPointer === e.pointerId) { claimPointer = null; claimLastPoint = null; } });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const before = toWorld(e.clientX, e.clientY);
  setZoom(cam.zoom * (e.deltaY < 0 ? 1.1 : 0.9));
  const after = toWorld(e.clientX, e.clientY);
  cam.x += before.x - after.x;
  cam.y += before.y - after.y;
}, { passive: false });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('auxclick', (e) => e.preventDefault());
canvas.style.cursor = 'grab';

window.addEventListener('keydown', (e) => {
  if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
  if (overlayView === 'tile-filter' && e.key === 'Tab') {
    const buttons = [...$('overlay-box').querySelectorAll('button:not(:disabled)')];
    const index = buttons.indexOf(document.activeElement);
    if ((e.shiftKey && index <= 0) || (!e.shiftKey && (index === -1 || index === buttons.length - 1))) {
      buttons[e.shiftKey ? buttons.length - 1 : 0].focus();
      e.preventDefault();
    }
    return;
  }
  if (!$('overlay').classList.contains('hidden') && e.key !== 'Escape') return;
  const pan = 48 / cam.zoom;
  if (e.key === 'ArrowLeft') cam.x -= pan;
  else if (e.key === 'ArrowRight') cam.x += pan;
  else if (e.key === 'ArrowUp') cam.y -= pan;
  else if (e.key === 'ArrowDown') cam.y += pan;
  else if (e.key === '+' || e.key === '=') setZoom(cam.zoom * 1.1);
  else if (e.key === '-') setZoom(cam.zoom / 1.1);
  else if (e.key.toLowerCase() === 'n') $('queue').click();
  else if (e.key.toLowerCase() === 'd') { syncProduction(); showInventory(); }
  else if (e.key.toLowerCase() === 'a') showArchive();
  else if (e.key.toLowerCase() === 's') showShop();
  else if (e.key === 'Escape') {
    if (roadBuildMode) { roadBuildMode = null; state.hand = null; state.handRarity = null; refreshTargets(); save(); renderQueue(); e.preventDefault(); return; }
    if (claimSelection) { cancelClaimMode(); e.preventDefault(); return; }
    if (moveMode) { cancelMove(); e.preventDefault(); return; }
    closeOverlay();
    if (selected || selectedField) { selected = null; selectedField = null; updatePanel(); }
  } else return;
  e.preventDefault();
});

let mobileMenuOpen = false;
function updateMobileMenu() {
  const collapsed = !mobileMenuOpen;
  $('primary-actions').classList.toggle('menu-collapsed', collapsed);
  $('primary-actions').inert = collapsed;
  $('primary-toggle').setAttribute('aria-expanded', String(mobileMenuOpen));
  $('primary-toggle').setAttribute('aria-label', mobileMenuOpen ? 'Menü schließen' : 'Menü öffnen');
  $('primary-toggle').title = mobileMenuOpen ? 'Menü schließen' : 'Menü öffnen';
  $('primary-toggle').textContent = mobileMenuOpen ? '❮' : '❯';
}
$('primary-toggle').onclick = () => {
  mobileMenuOpen = !mobileMenuOpen;
  updateMobileMenu();
};
updateMobileMenu();

function pointerDistance() {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function setZoom(z) { cam.zoom = Math.min(2.5, Math.max(0.04, z)); }

function updateClaimPanel() {
  const count = claimSelection?.length || 0;
  $('territory-summary').textContent = `${count} Felder · ${count * TERRITORY_FIELD_COST} ${GOLD_ICON}`;
  $('territory-confirm').disabled = !count || state.gold < count * TERRITORY_FIELD_COST;
}

function selectClaimCell(sx, sy) {
  const { x, y } = toCell(sx, sy);
  const selectedFields = new Set(claimSelection.map(field => `${field.x},${field.y}`));
  if (!canClaimField(state, x, y, 'player', selectedFields)) return;
  claimSelection.push({ x, y });
  updateClaimPanel();
}

function cancelClaimMode() {
  claimSelection = null;
  claimPointer = null;
  claimLastPoint = null;
  $('territory-panel').hidden = true;
  $('btn-territory').setAttribute('aria-pressed', 'false');
}

$('btn-territory').onclick = () => {
  if (claimSelection) { cancelClaimMode(); return; }
  syncBandits();
  syncProduction();
  if (!state.research.completed) { toast('Erforsche zuerst den Feldkauf'); return; }
  if (state.hand || moveMode) { toast('Beende zuerst die Karten- oder Tile-Aktion'); return; }
  selected = null;
  selectedField = null;
  updatePanel();
  claimSelection = [];
  $('territory-panel').hidden = false;
  $('btn-territory').setAttribute('aria-pressed', 'true');
  updateClaimPanel();
  toast('Angrenzende Felder antippen oder darüber ziehen');
};
$('territory-cancel').onclick = cancelClaimMode;
$('territory-confirm').onclick = () => {
  syncBandits();
  syncProduction();
  if (!claimFields(state, claimSelection)) { toast('Kauf nicht möglich: Felder oder Gold haben sich geändert'); return; }
  const count = claimSelection.length;
  cancelClaimMode();
  refreshTargets();
  save();
  toast(`${count} ${count === 1 ? 'Feld gekauft' : 'Felder gekauft'}`);
};

function handleRoadTap(c) {
 const { x, y } = c;
 const points = roadBuildMode.points;
 if (!points.length) {
   const tile = tileAt(state, x, y);
   if (!inPlayerTerritory(state, x, y) || (tile && tile.type !== 'weg')) {
     toast('Startpunkt muss ein freies oder bestehendes Straßenfeld sein');
     return;
   }
   points.push({ x, y });
   toast('Mittelpunkt oder Richtung antippen');
   refreshTargets();
   return;
 }
 const last = points.at(-1);
 if (points.length >= 2 && x === last.x && y === last.y) {
   const placed = placeRoadRoute(state, points, state.handRarity);
   if (!placed) { toast('Straßenroute ist nicht gültig'); return; }
   state.hand = null;
   state.handRarity = null;
   roadBuildMode = null;
   refreshTargets();
   save();
   renderQueue();
   toast(`${placed.length ? `${placed.length} Straßen-Tiles` : 'Straße erweitert'} gebaut`);
   return;
 }
 if (Math.abs(x - last.x) + Math.abs(y - last.y) !== 1) {
   toast('Nächstes Straßenfeld muss orthogonal angrenzen');
   return;
 }
 const tile = tileAt(state, x, y);
 if (!inPlayerTerritory(state, x, y) || (tile && tile.type !== 'weg')) {
   toast('Straßen können nur auf freien Feldern gebaut werden');
   return;
 }
 if (points.some(point => point.x === x && point.y === y)) {
   toast('Diese Route kreuzt sich nicht');
   return;
 }
 const candidate = [...points, { x, y }];
 if (!validRoadRoute(state, candidate, state.handRarity)) {
   toast(`Maximale Straßenlänge erreicht: ${roadSegmentLimit(state.handRarity)} Felder`);
   return;
 }
 points.push({ x, y });
 toast(`${roadRouteLength(points)} / ${roadBuildMode.limit} Felder · Endpunkt erneut antippen`);
 refreshTargets();
}

function onTap(sx, sy) {
  syncBandits();
  syncProduction();
  const c = toCell(sx, sy);
  if (roadBuildMode && state.hand === 'weg') {
    handleRoadTap(c);
    return;
  }
  if (TILES[state.hand] && state.hand !== 'banditen') {
    placeSelectedCard(c.x, c.y);
    return;
  }
  if (JOKERS[state.hand]) {
    const result = useJoker(state, c.x, c.y);
    if (!result) {
      const tile = tileAt(state, c.x, c.y);
      toast(state.hand === 'joker_gebiet' ? 'Wähle ein freies, seitlich angrenzendes Feld' :
        state.hand === 'joker_slot' ? (tile ? 'Wähle ein freies Feld zum Neuwürfeln' : 'Wähle ein freies Feld im eigenen Gebiet') :
        !inPlayerTerritory(state, c.x, c.y) ? 'Wähle ein Feld im eigenen Einflussgebiet' :
        tile?.type === 'banditen' ? 'Banditencamps sind gegen Joker geschützt' :
        state.hand === 'joker_schutz' ? (state.protectedFields[`${c.x},${c.y}`] ? 'Dieses Feld ist bereits dauerhaft geschützt' : 'Wähle ein Feld innerhalb des Spielfelds') :
        tile?.type === 'rathaus' ? 'Das letzte Rathaus ist geschützt' :
        Object.keys(state.tiles).length <= 1 && state.hand === 'joker_loeschen'
          ? 'Das letzte Tile kann nicht gelöscht werden' : 'Wähle ein vorhandenes Tile');
      return;
    }
    selected = result.kind === 'transformed' || result.kind === 'protected' ? result.tile || null : null;
    if (result.kind === 'transformed') {
      toast(`${TILES[result.oldType].name} → ${TILES[result.tile.type].name}${result.cleared ? ` · ${result.cleared} Camps vertrieben` : ''}${lossText(result.losses)}`);
      flashPairs(result.pairs);
    } else if (result.kind === 'territory') toast(`Feld (${result.x}, ${result.y}) gratis freigeschaltet`);
    else if (result.kind === 'slots') toast(`Slots bei (${result.x}, ${result.y}) neu gewürfelt`);
    else if (result.kind === 'road_deleted') toast(`${result.deleted} verbundene Straßen-Tiles entfernt`);
    else if (result.kind === 'protected') toast(`Feld (${result.x}, ${result.y}) dauerhaft vor Banditen geschützt`);
    else toast(`${TILES[result.tile.type].name} gelöscht${lossText(result.losses)}`);
    refreshTargets();
    save();
    return;
  }
  if (moveMode) { handleMoveTap(c); return; }
  selected = tileAt(state, c.x, c.y) || null;
  selectedField = !selected && inPlayerTerritory(state, c.x, c.y) && fieldSlots(state, c.x, c.y) ? c : null;
  refreshTargets();
}

// Hält Verschiebe-Ziele aktuell, z. B. nach Produktion, Banditen oder Goldänderungen.
function refreshTargets() {
  if (moveMode) {
    const tile = moveMode.tile;
    if (state.hand || tileAt(state, tile.x, tile.y) !== tile || tile.type === 'banditen' || isBanditAdjacent(state, tile) || hasTileProtection(tile)) {
      moveMode = null;
      movePreview = null;
      if (!state.hand && tileAt(state, tile.x, tile.y) === tile) selected = tile;
    } else {
      moveMode = { tile, ...moveOptions(state, tile) };
      if (movePreview) movePreview = [...moveMode.moves, ...moveMode.swaps].find(o => o.x === movePreview.x && o.y === movePreview.y) || null;
    }
  }
  previewBuffCache = null;
  updatePanel();
}

function startMove(tile) {
  if (state.hand || !tile || tile.type === 'banditen') return;
  syncBandits();
  syncProduction();
  if (hasTileProtection(tile)) {
    selected = tile;
    updatePanel();
    toast('Geschützte Tiles können nicht verschoben werden');
    return;
  }
  if (isBanditAdjacent(state, tile)) {
    selected = tile;
    updatePanel();
    toast('Neben einem Banditencamp kann dieses Tile nicht bewegt werden');
    return;
  }
  moveMode = { tile, ...moveOptions(state, tile) };
  movePreview = null;
  previewBuffCache = null;
  selected = null;
  if (!moveMode.moves.length && !moveMode.swaps.length) toast('Für dieses Tile gibt es gerade kein Ziel');
  updatePanel();
}

function cancelMove() {
  const tile = moveMode?.tile;
  moveMode = null;
  movePreview = null;
  previewBuffCache = null;
  selected = tile && tileAt(state, tile.x, tile.y) === tile ? tile : null;
  updatePanel();
}

function handleMoveTap(c) {
  const tile = moveMode.tile;
  const option = [...moveMode.moves, ...moveMode.swaps].find(o => o.x === c.x && o.y === c.y);
  if (!option) {
    if (c.x === tile.x && c.y === tile.y) {
      movePreview = null;
      previewBuffCache = null;
      updatePanel();
      return;
    }
    moveMode = null;
    movePreview = null;
    previewBuffCache = null;
    selected = tileAt(state, c.x, c.y) || null;
    updatePanel();
    return;
  }
  if (movePreview !== option) {
    movePreview = option;
    previewBuffCache = null;
    updatePanel();
    return;
  }
  if (!canPayMove(state, option.cost)) { toast(`Nicht genug Gold – ${option.cost} ${GOLD_ICON} nötig`); return; }
  const result = option.kind === 'swap' ? swapTiles(state, tile, option.tile) : moveTile(state, tile, option.x, option.y);
  if (!result) { toast('Dieser Zug ist nicht mehr möglich'); refreshTargets(); return; }
  startMoveAnimation(result);
  const price = result.free ? '🧭 Freizug' : `−${result.cost} ${GOLD_ICON}`;
  const upgrade = result.special ? ` · ✨ jetzt ${RARITY[tileRarity(result.tile)].name}` : '';
  const label = result.kind === 'swap' ? `${TILES[tile.type].name} 🔁 ${TILES[result.other.type].name}` : `${TILES[tile.type].name} verschoben`;
  toast(`${label} · ${price}${upgrade}${result.cleared ? ` · ${result.cleared} Camps vertrieben` : ''}`);
  flashPairs(result.pairs);
  lastMove = result.cleared || hasTileProtection(result.tile) || hasTileProtection(result.other) ? null : { record: result, until: performance.now() + UNDO_MS };
  moveMode = null;
  movePreview = null;
  previewBuffCache = null;
  selected = tile;
  updateUndo();
  save();
  updatePanel();
}

const movePath = (from, to) => [{ x: from.x, y: from.y }, { x: to.x, y: from.y }, { x: to.x, y: to.y }];

function startMoveAnimation(result) {
  const start = performance.now();
  const steps = result.distance ?? Math.abs(result.to.x - result.from.x) + Math.abs(result.to.y - result.from.y);
  const duration = Math.min(800, 220 + steps * 90);
  moveAnims = [{ tile: result.tile, path: result.path || movePath(result.from, result.to), start, duration }];
  if (result.kind === 'swap') moveAnims.push({ tile: result.other, path: [result.to, result.from], start, duration });
}

function animatedPosition(tile, now) {
  const anim = moveAnims.find(a => a.tile === tile);
  if (!anim) return null;
  const p = (now - anim.start) / anim.duration;
  if (p >= 1) return null;
  const lengths = anim.path.slice(1).map((point, i) => Math.abs(point.x - anim.path[i].x) + Math.abs(point.y - anim.path[i].y));
  let left = (1 - (1 - p) ** 3) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const a = anim.path[i], b = anim.path[i + 1], f = lengths[i] ? Math.min(1, left / lengths[i]) : 1;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
    left -= lengths[i];
  }
  return null;
}

function updateUndo() {
  const btn = $('undo-move');
  const left = lastMove ? Math.ceil((lastMove.until - performance.now()) / 1000) : 0;
  if (left <= 0) {
    lastMove = null;
    btn.hidden = true;
    return;
  }
  btn.hidden = false;
  btn.textContent = `↩ Rückgängig (${left})`;
}

$('undo-move').onclick = () => {
  if (!lastMove) return;
  syncBandits();
  syncProduction();
  const record = lastMove.record;
  lastMove = null;
  if (undoMove(state, record)) {
    startMoveAnimation({ ...record, from: record.to, to: record.from, path: record.path && [...record.path].reverse() });
    selected = tileAt(state, record.from.x, record.from.y) || null;
    toast(`Rückgängig · ${record.free ? '🧭 Freizug' : `${record.cost} ${GOLD_ICON}`} erstattet`);
    save();
    refreshTargets();
  } else toast('Rückgängig ist nicht mehr möglich');
  updateUndo();
};
$('btn-cancel-move').onclick = cancelMove;

function flashPairs(pairs) {
  const now = performance.now();
  for (const p of pairs) flashes.push({ x: p.tile.x, y: p.tile.y, value: p.value, start: now });
}

// ---------- UI ----------
const fmt = (n) => String(Math.round(n * 100) / 100);
const givesText = (def) => Object.entries(def.gives || {}).map(([id, n]) => `${TILES[id].name} +${n}`).join(', ');

function displayPartners(tile) {
  if (tile.type === 'schule' || tile.type === 'haus') {
    const partners = partnersOf(state, tile);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const neighbor = tileAt(state, tile.x + dx, tile.y + dy);
      if (neighbor?.type === (tile.type === 'schule' ? 'haus' : 'schule')) partners.push(neighbor);
    }
    return partners;
  }
  const otherType = tile.type === 'workshop' ? 'werkzeugschmiede' : tile.type === 'werkzeugschmiede' ? 'workshop' :
    tile.type === 'eisenschmelze' ? 'eisenmine' : tile.type === 'eisenmine' ? 'eisenschmelze' : null;
  if (!otherType) return partnersOf(state, tile);
  const neighbors = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    if (!dx && !dy) continue;
    const neighbor = tileAt(state, tile.x + dx, tile.y + dy);
    if (neighbor?.type === otherType) neighbors.push(neighbor);
  }
  return neighbors;
}

// Simuliert den gewählten Zug, um Auswirkungen vor dem Bestätigen anzuzeigen.
function previewSimulation() {
  if (!moveMode || !movePreview) return null;
  const tile = moveMode.tile;
  const tiles = { ...state.tiles };
  const cell = t => `${t.x},${t.y}`;
  if (movePreview.kind === 'swap') {
    const other = movePreview.tile;
    const moved = { ...tile, x: other.x, y: other.y }, swapped = { ...other, x: tile.x, y: tile.y };
    tiles[cell(moved)] = moved;
    tiles[cell(swapped)] = swapped;
    return { sim: { ...state, tiles }, copies: new Map([[tile, moved], [other, swapped]]) };
  }
  delete tiles[cell(tile)];
  const rarity = movePreview.special ? upgradedRarity(tileRarity(tile)) : tileRarity(tile);
  const moved = { ...tile, x: movePreview.x, y: movePreview.y, rarity };
  tiles[cell(moved)] = moved;
  return { sim: { ...state, tiles }, copies: new Map([[tile, moved]]) };
}

function previewBuffs() {
  if (previewBuffCache) return previewBuffCache;
  const simulation = previewSimulation();
  if (!simulation) return [];
  const { sim, copies } = simulation;
  const resources = { holz: '🪵', korn: '🌾', gold: '🪙', werkzeug: '🔨', forschung: '🔬', eisen: '⛓️', waffen: '⚔️' };
  const total = production => Object.fromEntries(Object.keys(resources).map(id => [id, production.base[id] + production.bonus[id]]));
  const buffs = [];
  for (const tile of Object.values(state.tiles)) {
    const after = copies.get(tile) || tile;
    const before = tileProduction(state, tile), now = tileProduction(sim, after);
    const a = total(before), b = total(now);
    const parts = [];
    let gain = 0;
    for (const id of Object.keys(resources)) {
      const delta = b[id] - a[id];
      if (Math.abs(delta) < 1e-9) continue;
      gain += Math.sign(delta);
      parts.push(`${delta > 0 ? '+' : '−'}${fmt(Math.abs(delta))} ${resources[id]}/Tick`);
    }
    if (!parts.length) continue;
    const note = now.supply?.active && !before.supply?.active ? ' (aktiviert)' :
      before.supply?.active && !now.supply?.active ? ((SUPPLY_CHAINS[tile.type]?.emergencyRate ?? EMERGENCY_RATE) === 0 ? ' (inaktiv)' : ' (Notbetrieb)') : '';
    buffs.push({ tile: after, name: TILES[tile.type].name, moved: copies.has(tile), gain: gain >= 0, text: parts.join(', ') + note });
  }
  previewBuffCache = buffs;
  return buffs;
}

function previewBuffText() {
  const buffs = previewBuffs();
  if (!buffs.length) return 'Keine Änderung an der Produktion.';
  const shown = buffs.slice(0, 3).map(({ name, moved, text }) => `${name}${moved ? ' (bewegt)' : ''}: ${text}`);
  if (buffs.length > shown.length) shown.push(`und ${buffs.length - shown.length} weitere`);
  return `<span class="preview-buffs"><b>Auswirkung:</b> ${shown.join(' · ')}</span>`;
}

function updatePanel() {
  const panel = $('panel');
  const hand = state.hand && CARDS[state.hand];
  if (state.hand || moveMode || claimSelection || selected ||
      (selectedField && (!inPlayerTerritory(state, selectedField.x, selectedField.y) ||
        tileAt(state, selectedField.x, selectedField.y)))) selectedField = null;
  $('btn-cancel-move').hidden = !moveMode;
  if (hand) {
    panel.classList.remove('hidden');
    const blockedDelete = state.hand === 'joker_loeschen' && Object.keys(state.tiles).length <= 1;
    $('btn-return-card').hidden = false;
    const message = blockedDelete ? 'Das letzte Tile kann nicht gelöscht werden.' :
      state.hand === 'joker_loeschen' ? 'Tile antippen, um es zu löschen' :
      state.hand === 'joker_loesch_strasse' ? 'Straßen-Tile antippen, um alle verbundenen Straßen-Tiles zu löschen' :
      state.hand === 'joker_verwandeln' ? 'Tile antippen, um es zufällig zu verwandeln' :
      state.hand === 'joker_schutz' ? 'Feld im eigenen Gebiet antippen, um es dauerhaft vor Banditen zu schützen' :
      state.hand === 'joker_gebiet' ? 'Freies, seitlich angrenzendes Feld antippen: Es wird kostenlos freigeschaltet.' :
      state.hand === 'joker_slot' ? 'Freies Feld im eigenen Gebiet antippen, um seine Karten-Slots neu zu würfeln.' :
      state.hand === 'weg' ? `Straßenkarte · ${roadBuildMode ? `${roadBuildMode.limit} Felder, Startpunkt wählen` : 'Route bauen'}` :
      TILES[state.hand] ? (availablePlacementSlots(state).length ? 'Karte auf ein freies Feld mit passendem Slot ziehen oder Feld antippen.' : 'Kein passendes freies Feld. Karte zurück ins Deck legen.') : '';
    $('panel-info').innerHTML = `<b>${hand.icon} ${hand.name}</b><br>${message}`;
  } else if (moveMode) {
    panel.classList.remove('hidden');
    $('btn-return-card').hidden = true;
    const tile = moveMode.tile, def = TILES[tile.type];
    const free = state.freeMoves || 0;
    const head = `<b>↔ ${def.icon} ${def.name} verschieben</b> · ${moveStepCost(tile)} ${GOLD_ICON}/Feld · Tausch ${SWAP_COST} ${GOLD_ICON}${free ? ` · 🧭 ${free} Freizüge` : ''}`;
    let message;
    if (movePreview) {
      const price = free ? '🧭 Freizug' : `${movePreview.cost} ${GOLD_ICON}`;
      const target = movePreview.kind === 'swap' ? `Tausch mit ${TILES[movePreview.tile.type].name}` : `Nach (${movePreview.x}, ${movePreview.y}) · Abstand ${movePreview.distance}`;
      const from = tileRarity(tile), to = upgradedRarity(from);
      const special = !movePreview.special ? '' : from === to ? '<br>✨ Spezial-Bauplatz · bereits Epic' : `<br>✨ Spezial-Bauplatz: ${RARITY[from].name} → ${RARITY[to].name}`;
      const simulation = previewSimulation();
      const threatened = simulation && [...simulation.copies.values()].some(t => isBanditAdjacent(simulation.sim, t));
      const guarded = simulation && [...simulation.copies.values()].some(t => Object.values(simulation.sim.tiles).some(g => isActiveGuard(g) && Math.max(Math.abs(g.x - t.x), Math.abs(g.y - t.y)) === 1));
      const warning = `${threatened ? '<br>⚠️ Ein Tile grenzt danach an Banditen und kann nicht bewegt werden.' : ''}${guarded ? '<br>🛡️ Ein Tile wird danach dauerhaft verstärkt und unbeweglich.' : ''}`;
      message = `${target} · <b>${price}</b> · ${canPayMove(state, movePreview.cost) ? 'erneut antippen zum Bestätigen' : 'nicht genug Gold'}${special}${warning}<br>${previewBuffText()}`;
    } else {
      message = moveMode.moves.length || moveMode.swaps.length
        ? 'Ziel antippen – der Preis steht auf dem Feld · 🔁 tauscht mit dem Nachbarn · ✨ erhöht die Seltenheit'
        : 'Kein Ziel verfügbar';
    }
    $('panel-info').innerHTML = `${head}<br>${message}`;
  } else {
    panel.classList.add('hidden');
  }
  updateTilePopup();
}

function updateTilePopup() {
  const el = $('tile-popup');
  if (selectedField && !state.hand && !moveMode && !claimSelection) {
    const { x, y } = selectedField;
    const categories = { landschaft: 'Landschaft', industrie: 'Industrie', siedlung: 'Siedlung', verteidigung: 'Verteidigung' };
    const names = fieldSlots(state, x, y).map(slot => TILES[slot]?.name || categories[slot] || slot);
    const cost = fieldRerollCost(state, x, y);
    el.innerHTML = `<div class="head"><b>🎲 Feld ${x}, ${y}</b><button id="field-close" aria-label="Feld schließen">✕</button></div>` +
      `<div>Slots: ${names.join(', ')}</div><button id="field-reroll" class="tile-fortify" ${state.gold < cost ? 'disabled' : ''}>🎲 Slots neu würfeln · ${cost} ${GOLD_ICON}</button>`;
    const top = Math.max($('hud').getBoundingClientRect().bottom, $('queue-wrap').getBoundingClientRect().bottom) + 8;
    el.style.top = `${top}px`;
    el.style.maxHeight = `calc(100vh - ${top + 8}px)`;
    el.classList.remove('hidden');
    $('field-close').onclick = () => { selectedField = null; updatePanel(); };
    $('field-reroll').onclick = () => {
      syncBandits();
      syncProduction();
      const price = fieldRerollCost(state, x, y);
      if (!paidFieldReroll(state, x, y)) {
        toast(state.gold < price ? `Nicht genug Gold – ${price} ${GOLD_ICON} nötig` : 'Feld kann nicht neu gewürfelt werden');
        refreshTargets();
        return;
      }
      save();
      refreshTargets();
      toast(`Slots neu gewürfelt · −${price} ${GOLD_ICON}`);
    };
    return;
  }
  if (!selected || state.hand || moveMode) { el.classList.add('hidden'); return; }
  const def = TILES[selected.type];
  if (selected.owner === 'bot') {
    el.innerHTML = `<div class="head"><b>${def.icon} ${def.name} · Bot</b><button id="tile-close">✕</button></div><div>Gegnerisches Tile · ${RARITY[tileRarity(selected)].name}<br>Erträge fließen in den separaten Bot-Vorrat.</div>`;
    const top = Math.max($('hud').getBoundingClientRect().bottom, $('queue-wrap').getBoundingClientRect().bottom) + 8;
    el.style.top = `${top}px`;
    el.style.maxHeight = `calc(100vh - ${top + 8}px)`;
    el.classList.remove('hidden');
    $('tile-close').onclick = () => { selected = null; updatePanel(); };
    return;
  }
  const partners = displayPartners(selected);
  let html = `<div class="head"><b>${def.icon} ${def.name}</b><button id="tile-close">✕</button></div>`;
  html += `<div class="dim">${RARITY[tileRarity(selected)].name} · Position ${selected.x}, ${selected.y}</div>`;
  if (selected.type === 'wachturm' && !isActiveGuard(selected)) {
    html += '<button id="guard-activate" class="tile-fortify">🛡️ Schützen · Gratis</button><div>Angrenzende Tiles werden dauerhaft verstärkt und unbeweglich.</div>';
  }
  if (selected.type !== 'banditen' && !hasTileProtection(selected) && !isBanditAdjacent(state, selected)) {
    const free = state.freeMoves || 0;
    html += `<button id="tile-move" class="tile-move">↔ Verschieben · ${free ? `🧭 ${free} frei` : `${moveStepCost(selected)} ${GOLD_ICON}/Feld`}</button>`;
  }
  if (selected.type !== 'banditen' && isBanditAdjacent(state, selected)) {
    html += '<div>⚠️ Neben Banditen: Verschieben und Tauschen gesperrt.</div>';
  }
  if (selected.type !== 'banditen') {
    if (hasTileProtection(selected)) html += '<div>🛡️ Geschützt · Verschieben und Tauschen gesperrt.</div>';
    else html += `<button id="tile-fortify" class="tile-fortify" ${state.resources.waffen < FORTIFY_COST ? 'disabled' : ''}>🛡️ Verstärken · ${FORTIFY_COST} ⚔️</button><div>Verstärkung macht dieses Tile dauerhaft unbeweglich.</div>`;
  }
  if (selected.type === 'wachturm') {
    html += isActiveGuard(selected)
      ? '<div>✅ Gebietsschutz aktiv · Turm kann nicht verschoben oder getauscht werden.</div>'
      : '<div>Gebietsschutz noch inaktiv. Aktivieren verstärkt Nachbarn gratis und vertreibt Camps.</div>';
  }
  if (state.protectedFields[`${selected.x},${selected.y}`]) html += '<div>🛡️ Dieses Feld ist dauerhaft vor Banditen geschützt.</div>';
  const descriptions = {
    wald: 'Produziert allein nichts. Versorgt benachbarte Holzfäller; höhere Seltenheit erhöht deren Ertrag.',
    holzfaeller: `Braucht mindestens ${MIN_SUPPLIERS} benachbarte Forste (auch diagonal). Sonst Notbetrieb mit ${EMERGENCY_RATE * 100} %.`,
    feld: 'Produziert allein nichts. Versorgt benachbarte Windmühlen; höhere Seltenheit erhöht deren Ertrag.',
    windmuehle: `Braucht mindestens ${MIN_SUPPLIERS} benachbarte Felder (auch diagonal). Sonst Notbetrieb mit ${EMERGENCY_RATE * 100} %.`,
    haus: 'Produziert selbst nichts. Versorgt benachbarte Tavernen und Schulen, auch diagonal.',
    taverne: `Braucht mindestens ${MIN_SUPPLIERS} benachbarte Häuser (auch diagonal). Sonst keine Goldproduktion.`,
    schule: 'Erzeugt Forschungspunkte mit benachbarten Häusern, auch diagonal. Ohne Haus produziert sie nichts.',
    rathaus: `Das Start-Gebäude: erzeugt automatisch ${TOWN_HALL_OUTPUT.gold} Gold, ${TOWN_HALL_OUTPUT.werkzeug} Werkzeug und ${TOWN_HALL_OUTPUT.forschung} Forschungspunkt pro 10 Sekunden.`,
    workshop: `Produziert Werkzeuge. Braucht mindestens ${MIN_SUPPLIERS} benachbarte Werkzeugschmieden (auch diagonal), sonst Notbetrieb mit ${EMERGENCY_RATE * 100} %.`,
    lagerhalle: `Erhöht das Holzlager um ${STORAGE_BONUS * tileStrength(selected)}.`,
    kornlager: `Erhöht das Kornlager um ${STORAGE_BONUS * tileStrength(selected)}.`,
    goldlager: `Erhöht das Goldlager um ${STORAGE_BONUS * tileStrength(selected)}.`,
    lager: `Gemeinsames Lager: erhöht die Kapazität aller Ressourcen um ${LAGER_BONUS * tileStrength(selected)}.`,
    brauerei: 'Verarbeitet Korn aus dem globalen Lager zu Bier. Windmühle und Brauerei brauchen eine Straßenverbindung zum Lager.',
    weg: 'Normales Straßentile. Verbindet Lager, Windmühlen und Brauereien orthogonal.',
    werkzeugschmiede: 'Produziert allein nichts. Versorgt benachbarte Workshops; höhere Seltenheit erhöht deren Ertrag.',
    eisenmine: 'Produziert allein nichts. Versorgt angrenzende Eisenschmelzen.',
    eisenschmelze: 'Erzeugt Eisen mit mindestens zwei angrenzenden Eisenminen, auch diagonal.',
    waffenschmiede: 'Verarbeitet pro Tick bis zu ihrer Seltenheitsstufe Waffen; jede Waffe kostet 5 Eisen aus dem Lager.',
    wachturm: 'Verstärkt direkt angrenzende Tiles, auch diagonal. Freie Felder sind nicht geschützt.',
    banditen: 'Verbraucht bei jedem Banditen-Tick eine Aufladung und verschwindet nach der letzten. Angrenzende Tiles können nicht verschoben oder getauscht werden.',
  };
  html += `<div>${descriptions[selected.type] || 'Keine Produktion.'}</div>`;
  const { base, bonus, supply } = tileProduction(state, selected);
  const resourceNames = { holz: '🪵 Holz', korn: '🌾 Korn', gold: '🪙 Gold', werkzeug: '🔨 Werkzeuge', forschung: '🔬 Forschungspunkte', eisen: '⛓️ Eisen', waffen: '⚔️ Waffen' };
  if (supply) {
    const supplierName = TILES[supply.supplier].name;
    html += supply.active
      ? `<div>✅ Aktiv: <b>${supply.count} ${supplierName}-Nachbarn</b></div>`
      : (SUPPLY_CHAINS[selected.type].emergencyRate ?? EMERGENCY_RATE) === 0
        ? `<div>⚠️ Inaktiv: <b>${supply.count}/${supply.required} ${supplierName}-Nachbarn</b></div>`
        : `<div>⚠️ Notbetrieb: <b>${supply.count}/${supply.required} ${supplierName}-Nachbarn</b> · ${EMERGENCY_RATE * 100} % Leistung</div>`;
  }
  for (const id of ['holz', 'korn', 'gold', 'werkzeug', 'forschung', 'eisen', 'waffen']) {
    if (!base[id] && !bonus[id]) continue;
    const neighborBonus = bonus[id];
    const label = supply ? (supply.active ? `${fmt(base[id])} aus Nachbarn + ${fmt(neighborBonus)} Seltenheit der Nachbarn` : 'Notbetrieb') : `${base[id]} Basis + ${bonus[id]} Nachbarschaftsbonus`;
    html += `<div>${id === 'waffen' ? 'Maximale Produktion' : 'Aktueller Ertrag'}: <b>${fmt(base[id] + bonus[id])} ${resourceNames[id]} / 10 Sek.</b><br><span class="dim">${id === 'waffen' ? 'Benötigt 5 Eisen je Waffe und freien Lagerplatz' : label}</span></div>`;
  }
  if ((selected.type === 'haus' || selected.type === 'taverne') && !base.gold && !bonus.gold) {
    html += '<div>Aktueller Ertrag: <b>0 Gold / 10 Sek.</b></div>';
  }
  if (selected.type === 'workshop') {
    html += `<div class="dim">Aufträge laufen gemeinsam über alle Workshops; Packs startest du im Workshop-Menü.</div>`;
  } else if (selected.type === 'werkzeugschmiede') {
    html += `<div>Versorgte Workshops: ${partners.length}</div>`;
  } else if (def.storage) {
    html += `<div>Aktuelle Gesamtkapazität: ${storageCapacity(state)[def.storage]} ${resourceNames[def.storage]}</div>`;
  } else if (selected.type === 'banditen') {
    const target = selected.target && tileAt(state, selected.target.x, selected.target.y);
    html += `<div>🏴 Aufladungen: <b>${selected.charges}/${BANDIT_CHARGES}</b></div>`;
    html += selected.target ? `<div>Nächstes Ziel: <b>${target ? TILES[target.type].name : 'Freies Feld'} (${selected.target.x}, ${selected.target.y})</b></div>` :
      '<div>Kein ungeschütztes Ziel in Reichweite.</div>';
  }
  if (supply) {
    html += `<div class="dim">Je ${TILES[supply.supplier].name}: +${SUPPLIER_OUTPUT * tileStrength(selected)}, zusätzlich +1 je Seltenheitsstufe dieses Nachbarn über Common.</div>`;
  } else if (def.gives) {
    html += `<div>Basisbonus je Nachbar: <b>${givesText(def)}</b> pro 10 Sek. · höhere Seltenheit verstärkt das Paar.</div>`;
  }
  html += `<div>Aktive Paare: <b>${partners.length}</b> <span class="dim">(orange markiert)</span></div>`;
  el.innerHTML = html;
  const top = Math.max($('hud').getBoundingClientRect().bottom, $('queue-wrap').getBoundingClientRect().bottom) + 8;
  el.style.top = `${top}px`;
  el.style.maxHeight = `calc(100vh - ${top + 8}px)`;
  el.classList.remove('hidden');
  $('tile-close').onclick = () => { selected = null; updatePanel(); };
  if ($('tile-move')) $('tile-move').onclick = () => startMove(selected);
  if ($('tile-fortify')) $('tile-fortify').onclick = () => {
    const tile = selected;
    syncBandits();
    syncProduction();
    if (!fortifyTile(state, tile)) { toast('Verstärkung nicht möglich'); refreshTargets(); return; }
    if (lastMove && (lastMove.record.tile === tile || lastMove.record.other === tile)) {
      lastMove = null;
      updateUndo();
    }
    save();
    refreshTargets();
    toast(`${TILES[tile.type].name} dauerhaft verstärkt · −${FORTIFY_COST} ⚔️`);
  };
  if ($('guard-activate')) $('guard-activate').onclick = () => {
    const tile = selected;
    syncBandits();
    syncProduction();
    const result = activateGuard(state, tile);
    if (!result) { toast('Gebietsschutz konnte nicht aktiviert werden'); refreshTargets(); return; }
    if (lastMove && (hasTileProtection(lastMove.record.tile) || hasTileProtection(lastMove.record.other))) {
      lastMove = null;
      updateUndo();
    }
    save();
    refreshTargets();
    toast(`Gebietsschutz aktiviert${result.cleared ? ` · ${result.cleared} Camps vertrieben` : ''}`);
  };
}

let queueKey = '';
function chip(id) {
  const d = CARDS[id];
  return `<span class="chip" style="background:${d.color}">${d.icon} ${d.name}</span>`;
}
function cardArt(id) {
  const card = CARDS[id];
  const theme = JOKERS[id] ? 'joker' : HAZARDS[id] ? 'gefahr' : card.category;
  return `<span class="card-art ${theme}" aria-hidden="true"><svg viewBox="0 0 100 100"><use href="assets/card-art.svg?v=9#${id}"></use></svg></span>`;
}
function renderQueue() {
  const heldTile = TILES[state.hand] && state.hand !== 'banditen';
  const id = state.hand;
  const rarity = state.handRarity;
  const key = `${id || 'empty'}:${rarity}:${cardCount(state)}`;
  if (key === queueKey) return;
  queueKey = key;
  const card = CARDS[id];
  const capacity = deckCapacity(state);
  $('queue').setAttribute('aria-label', `Deck öffnen, ${cardCount(state)} von ${capacity} Karten${card ? `, ${card.name} ausgewählt` : ''}`);
  $('queue').innerHTML = card
    ? `<span class="queue-label">Deck · ${cardCount(state)}/${capacity}</span>${cardArt(id)}<b>${card.name}</b>${TILES[id] ? `<span class="rarity-label" style="color:${RARITY[rarity].color}">${RARITY[rarity].name}</span>` : ''}<span>${heldTile ? 'Ziehen oder Deck öffnen' : 'Deck öffnen'}</span>`
    : `<span class="queue-label">Deck · ${cardCount(state)}/${capacity}</span><b>🎴 Karten wählen</b>`;
}

function updateHud() {
  const caps = storageCapacity(state);
  if ($('tile-fortify')) $('tile-fortify').disabled = state.resources.waffen < FORTIFY_COST;
  $('r-gold').textContent = `${state.gold}/${caps.gold}`;
  $('r-werkzeug').textContent = `${Math.floor(state.resources.werkzeug)}/${caps.werkzeug}`;
  $('r-forschung').textContent = fmt(state.resources.forschung);
  $('r-banditen').textContent = formatTime(BANDIT_INTERVAL - state.banditElapsed);
  const readyPacks = Object.values(state.packs).reduce((sum, count) => sum + count, 0);
  $('btn-cards-label').textContent = readyPacks ? `Inventar 📦${readyPacks}` : 'Inventar';
  $('btn-cards').setAttribute('aria-label', readyPacks ? `Inventar, ${readyPacks} fertige Packs` : 'Inventar');
  $('ready-packs').hidden = !readyPacks;
  $('ready-packs-count').textContent = readyPacks;
  $('ready-packs').setAttribute('aria-label', `${readyPacks} fertige Packs öffnen`);
  $('panel').classList.toggle('has-ready-packs', readyPacks > 0);
  const sale = shopStatus(state);
  $('btn-shop-label').textContent = `Shop ${formatTime(sale.remaining)}`;
  $('btn-shop').setAttribute('aria-label', `Shop, neue Angebote in ${formatTime(sale.remaining)}`);
  updateFilterControls();
  renderQueue();
}

let toastTimer;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), msg.includes('Lagerverlust:') ? 3500 : 1500);
}

function lossText(losses = {}) {
  const names = { gold: 'Gold', holz: 'Holz', korn: 'Korn', werkzeug: 'Werkzeuge' };
  const parts = Object.entries(losses).map(([id, amount]) => `${fmt(amount)} ${names[id]}`);
  return parts.length ? ` · Lagerverlust: ${parts.join(', ')}` : '';
}

function drawNextCard(index) {
  if (claimSelection) cancelClaimMode();
  syncBandits();
  syncProduction();
  const card = drawCard(state, Date.now(), index);
  if (!card) { toast(state.hand ? 'Erst die Karte einsetzen' : 'Keine Karten – stelle ein Pack her'); return; }
  selectedField = null;
  moveMode = null;
  movePreview = null;
  if (card === 'weg') {
    roadBuildMode = { points: [], limit: roadSegmentLimit(state.handRarity) };
    selected = null;
    refreshTargets();
    save();
    renderQueue();
    toast(`Straßenkarte · ${roadBuildMode.limit} Felder · Startpunkt wählen`);
    return;
  }
  if (card === 'joker_banditenzeit') {
    selected = null;
    refreshTargets();
    save();
    toast(`⏳ Banditen-Timer auf ${formatTime(BANDIT_INTERVAL)} zurückgesetzt`);
    return;
  }
  if (card === 'joker_banditenschwaeche') {
    selected = null;
    refreshTargets();
    save();
    toast('⚔️ Alle Banditencamps haben nur noch eine Aufladung');
    return;
  }
  if (card === 'joker_shop') {
    selected = null;
    refreshTargets();
    save();
    updateShopView();
    toast('🔄 Shop-Angebot erneuert · nächster Wechsel in 5:00');
    return;
  }
  if (card === 'joker_freizug') {
    selected = null;
    refreshTargets();
    save();
    toast(`🧭 ${state.freeMoves} Freizüge verfügbar – der nächste Zug kostet kein Gold`);
    return;
  }
  if (card === 'joker_quest') {
    selected = null;
    refreshTargets();
    save();
    toast('📜 Quest abgeschlossen · eine neue Quest wartet');
    return;
  }
  if (TILES[card] && !HAZARDS[card]) {
    selected = null;
    refreshTargets();
    save();
    renderQueue();
    if (!availablePlacementSlots(state).length) toast('Kein Feld frei – Karte zurück ins Deck legen');
    return;
  }
  if (HAZARDS[card]) {
    const result = spawnBandit(state);
    if (result) {
      selected = result.tile;
      cam.x = (selected.x + 0.5) * TILE;
      cam.y = (selected.y + 0.5) * TILE;
      toast(`${result.previous ? `Banditen übernehmen ${TILES[result.previous.type].name}!` : 'Ein Banditencamp ist erschienen!'}${lossText(result.losses)}`);
    } else {
      returnHand(state);
      selected = null;
      toast('Kein ungeschütztes Feld – Niete zurück ins Deck gelegt');
    }
    refreshTargets();
    save();
    return;
  }
  selected = null;
  refreshTargets();
  save();
}
function placeSelectedCard(x, y) {
  if (state.hand === 'weg') {
    roadBuildMode ||= { points: [], limit: roadSegmentLimit(state.handRarity) };
    handleRoadTap({ x, y });
    return !!roadBuildMode;
  }
  const result = placeHand(state, x, y);
  if (!result) { toast('Wähle ein markiertes freies Feld'); return false; }
  selected = LAND_TYPES.includes(result.tile.type) ? null : result.tile;
  flashPairs(result.pairs);
  focusNewTile(result.tile);
  toast(`${TILES[result.tile.type].name} bei (${x}, ${y}) platziert`);
  refreshTargets();
  save();
  renderQueue();
  return true;
}

let cardDrag = null;
let suppressQueueClick = false;
const queue = $('queue');
queue.addEventListener('pointerdown', e => {
  if (e.button !== 0 || cardDrag || !TILES[state.hand] || state.hand === 'banditen') return;
  e.preventDefault();
  queue.setPointerCapture(e.pointerId);
  cardDrag = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, ghost: null };
});
queue.addEventListener('pointermove', e => {
  if (!cardDrag || cardDrag.pointerId !== e.pointerId) return;
  if (!cardDrag.ghost && Math.hypot(e.clientX - cardDrag.startX, e.clientY - cardDrag.startY) >= 8) {
    const ghost = document.createElement('div');
    ghost.className = 'card-drag-ghost';
    ghost.innerHTML = `${cardArt(state.hand)}<b>${CARDS[state.hand].name}</b><span style="color:${RARITY[state.handRarity].color}">${RARITY[state.handRarity].name}</span>`;
    document.body.appendChild(ghost);
    cardDrag.ghost = ghost;
  }
  if (cardDrag.ghost) {
    cardDrag.ghost.style.left = `${e.clientX}px`;
    cardDrag.ghost.style.top = `${e.clientY}px`;
  }
});
function finishCardDrag(e, cancelled = false) {
  if (!cardDrag || cardDrag.pointerId !== e.pointerId) return;
  const { ghost } = cardDrag;
  cardDrag = null;
  if (!ghost) return;
  suppressQueueClick = true;
  setTimeout(() => { suppressQueueClick = false; }, 0);
  let placed = false;
  if (!cancelled && document.elementFromPoint(e.clientX, e.clientY) === canvas) {
    syncBandits();
    syncProduction();
    const cell = toCell(e.clientX, e.clientY);
    placed = placeSelectedCard(cell.x, cell.y);
  }
  if (placed) ghost.remove();
  else {
    const rect = queue.getBoundingClientRect();
    ghost.classList.add('returning');
    ghost.style.left = `${rect.left + rect.width / 2}px`;
    ghost.style.top = `${rect.top + rect.height / 2}px`;
    setTimeout(() => ghost.remove(), 220);
  }
}
queue.addEventListener('pointerup', e => finishCardDrag(e));
queue.addEventListener('pointercancel', e => finishCardDrag(e, true));
queue.addEventListener('lostpointercapture', e => finishCardDrag(e, true));

$('queue').onclick = () => {
  if (suppressQueueClick) { suppressQueueClick = false; return; }
  showDeck();
};

$('btn-return-card').onclick = () => {
  if (!state.hand) return;
  roadBuildMode = null;
  returnHand(state);
  refreshTargets();
  save();
  renderQueue();
  toast('Karte zurück ins Deck gelegt');
};

let overlayView = '';
function openOverlay(title, view = '') {
  overlayView = view;
  $('overlay-title').textContent = title;
  $('overlay').classList.remove('hidden');
  return $('overlay-body');
}
function closeOverlay() {
  const wasFilter = overlayView === 'tile-filter';
  overlayView = '';
  $('overlay').classList.add('hidden');
  if (wasFilter) $('btn-filter').focus();
}
$('overlay-close').onclick = closeOverlay;

$('btn-new-game').onclick = () => {
  const body = openOverlay('Neues Spiel');
  body.innerHTML = '<p>Der aktuelle Spielstand wird gelöscht. Möchtest du neu anfangen?</p>';
  const label = document.createElement('label');
  label.textContent = 'Spielfeldgröße ';
  const sizes = document.createElement('select');
  sizes.id = 'new-game-world-size';
  for (const size of WORLD_SIZES) {
    const option = document.createElement('option');
    option.value = size;
    option.textContent = `${size}×${size}`;
    sizes.appendChild(option);
  }
  sizes.value = String(DEFAULT_WORLD_SIZE);
  label.appendChild(sizes);
  const cancel = document.createElement('button');
  cancel.textContent = 'Abbrechen';
  cancel.onclick = closeOverlay;
  const confirm = document.createElement('button');
  confirm.textContent = 'Neu starten';
  confirm.onclick = () => {
    const newGame = newState(Number(sizes.value));
    cancelClaimMode();
    placeInitialBotCards(newGame);
    localStorage.setItem(SAVE_KEY, JSON.stringify(newGame));
    state = newGame;
    activeSince = document.visibilityState === 'visible' ? performance.now() : null;
    queueKey = '';
    cam = initialCamera();
    selected = null;
    selectedField = null;
    moveMode = null;
    movePreview = null;
    previewBuffCache = null;
    lastMove = null;
    moveAnims = [];
    flashes.length = 0;
    closeOverlay();
    refreshTargets();
    toast('Neues Spiel gestartet');
  };
  body.append(label, cancel, confirm);
};

function showDevCardsMenu() {
  const body = openOverlay('Entwickler · Karten', 'dev-cards');
  body.innerHTML = '';

  const controls = document.createElement('div');
  controls.className = 'dev-card-controls';

  const ownerLabel = document.createElement('label');
  ownerLabel.textContent = 'Ziel ';
  const owner = document.createElement('select');
  owner.id = 'dev-card-owner';
  owner.innerHTML = '<option value="player">Spieler</option><option value="bot">Bot</option>';
  ownerLabel.appendChild(owner);

  const rarityLabel = document.createElement('label');
  rarityLabel.textContent = ' Seltenheit ';
  const rarity = document.createElement('select');
  rarity.id = 'dev-card-rarity';
  for (const id of Object.keys(RARITY)) {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = RARITY[id].name;
    rarity.appendChild(option);
  }
  rarity.value = 'epic';
  rarityLabel.appendChild(rarity);
  controls.append(ownerLabel, rarityLabel);
  body.appendChild(controls);

  const actions = document.createElement('div');
  actions.className = 'filters';
  const giveAll = document.createElement('button');
  giveAll.textContent = 'Alle Karten geben';
  giveAll.onclick = () => {
    const given = devGiveAllCards(state, rarity.value, owner.value);
    save();
    refreshTargets();
    updateDevStatus();
    renderQueue();
    toast(`${given} Karten ins ${owner.value === 'bot' ? 'Bot-' : ''}Deck gegeben`);
  };
  const clear = document.createElement('button');
  clear.textContent = 'Deck leeren';
  clear.onclick = () => {
    devClearCards(state, owner.value);
    save();
    refreshTargets();
    updateDevStatus();
    renderQueue();
    toast(`${owner.value === 'bot' ? 'Bot-' : ''}Deck geleert`);
  };
  const back = document.createElement('button');
  back.textContent = 'Zurück';
  back.onclick = showDevMenu;
  actions.append(giveAll, clear, back);
  body.appendChild(actions);

  const categories = {
    landschaft: 'Landschaft',
    industrie: 'Industrie',
    siedlung: 'Siedlung',
    verteidigung: 'Verteidigung',
    infrastruktur: 'Infrastruktur',
    joker: 'Joker',
    gefahr: 'Gefahr',
  };
  for (const [category, label] of Object.entries(categories)) {
    const cards = Object.keys(CARDS).filter(id => {
      if (JOKERS[id]) return category === 'joker';
      if (HAZARDS[id]) return category === 'gefahr';
      return TILES[id]?.category === category;
    });
    if (!cards.length) continue;
    const title = document.createElement('h3');
    title.className = 'section-title';
    title.textContent = label;
    body.appendChild(title);
    for (const id of cards) {
      const card = CARDS[id];
      const button = document.createElement('button');
      button.className = 'row';
      button.innerHTML = `${card.icon || '🎴'} ${card.name}`;
      button.onclick = () => {
        if (!devGiveCard(state, id, rarity.value, owner.value)) return;
        save();
        refreshTargets();
        updateDevStatus();
        renderQueue();
        toast(`${card.name} (${RARITY[rarity.value].name}) ins ${owner.value === 'bot' ? 'Bot-' : ''}Deck gegeben`);
      };
      body.appendChild(button);
    }
  }
}

function showDevMenu() {
  const body = openOverlay('Entwickler-Menü', 'dev');
  body.innerHTML = '<p>Schwierigkeit des Bots – jederzeit änderbar.</p>';
  const levels = document.createElement('div');
  levels.className = 'dev-difficulty';
  for (const [id, difficulty] of Object.entries(BOT_DIFFICULTIES)) {
    const button = document.createElement('button');
    button.className = 'dev-difficulty-option';
    button.dataset.botDifficulty = id;
    button.textContent = `${difficulty.name} · ${formatTime(difficulty.turnInterval)} · +${difficulty.resourceBonus} Ressourcen`;
    button.classList.toggle('active', state.bot?.difficulty === id);
    button.onclick = () => {
      if (!setBotDifficulty(state, id)) return;
      save();
      showDevMenu();
      toast(`Bot-Schwierigkeit: ${difficulty.name}`);
    };
    levels.appendChild(button);
  }
  body.appendChild(levels);
  const cardDev = document.createElement('button');
  cardDev.id = 'dev-card-menu';
  cardDev.textContent = '🎴 Karten spawnen';
  cardDev.onclick = showDevCardsMenu;
  body.appendChild(cardDev);
  const status = document.createElement('div');
  status.id = 'dev-bot-status';
  status.className = 'workshop dev-bot-status';
  body.appendChild(status);
  updateDevStatus();
  const nextTurn = document.createElement('button');
  nextTurn.id = 'dev-bot-next-turn';
  nextTurn.textContent = '🤖 Bot-Runde jetzt ausführen';
  nextTurn.onclick = () => {
    syncBandits();
    syncProduction();
    if (!advanceBotTurn(state, botTurnInterval(state) - (state.bot.roundElapsed || 0))) return;
    save();
    if (selected && tileAt(state, selected.x, selected.y) !== selected) selected = null;
    refreshTargets();
    updateDevStatus();
    toast('🤖 Bot-Runde ausgeführt');
  };
  body.appendChild(nextTurn);
  const finishResearch = document.createElement('button');
  finishResearch.id = 'dev-bot-finish-research';
  finishResearch.textContent = '🔬 Bot-Forschung abschließen';
  finishResearch.onclick = () => {
    syncProduction();
    const active = [state.bot.research, state.bot.packResearch].find(research => research.endsAt != null);
    if (!active) {
      updateDevStatus();
      toast('Keine Bot-Forschung aktiv');
      return;
    }
    active.endsAt = Date.now();
    syncProduction();
    updateDevStatus();
    toast('🔬 Bot-Forschung abgeschlossen');
  };
  body.appendChild(finishResearch);
  const finishPack = document.createElement('button');
  finishPack.id = 'dev-bot-finish-pack';
  finishPack.textContent = '📦 Bot-Pack fertigstellen';
  finishPack.onclick = () => {
    syncProduction();
    if (!state.bot.crafting.length) {
      updateDevStatus();
      toast('Kein Bot-Pack in Herstellung');
      return;
    }
    const now = Date.now();
    for (const job of state.bot.crafting) job.endsAt = now;
    syncProduction();
    updateDevStatus();
    toast('📦 Bot-Pack fertiggestellt');
  };
  body.appendChild(finishPack);
  const note = document.createElement('p');
  note.className = 'pack-chances';
  note.textContent = 'Easy plant nicht voraus und erhält keinen Bonus. Medium erhält +500 pro Rohstoff und plant einen Zug voraus. Hard erhält +1000 pro Rohstoff und plant zwei Schritte voraus.';
  body.appendChild(note);
}
$('btn-dev').onclick = showDevMenu;

function updateDevStatus() {
  const status = $('dev-bot-status');
  if (overlayView !== 'dev' || !status || !state.bot) return;
  const bot = state.bot;
  const resources = [
    ['🪙 Gold', bot.gold],
    ['🪵 Holz', bot.resources.holz],
    ['🌾 Korn', bot.resources.korn],
    ['🔨 Werkzeuge', bot.resources.werkzeug],
    ['⛓️ Eisen', bot.resources.eisen],
    ['⚔️ Waffen', bot.resources.waffen],
    ['🔬 Forschung', bot.resources.forschung],
  ];
  const playableCards = bot.deck.filter(type => TILES[type] && type !== 'banditen' && type !== 'rathaus').length;
  const botJokers = bot.deck.filter(type => JOKERS[type]).length;
  const botGuards = Object.values(state.tiles).filter(tile => tile.owner === 'bot' && tile.type === 'wachturm');
  const territory = botTerritoryStatus(state);
  const packPriority = botPackPriority(state);
  const packPlan = packPriority.pack ? PACKS[packPriority.pack].name :
    packPriority.owned ? 'Benötigte Karte im Vorrat' : 'Kein passendes Bot-Pack';
  const needed = packPriority.needed.length
    ? ` · benötigt: ${packPriority.needed.map(type => TILES[type].name).join(' oder ')} (${packPriority.missing}, davon ${packPriority.owned} im Vorrat)${packPriority.support?.length ? ` · weitere Zulieferer: ${packPriority.support.map(type => TILES[type].name).join(' oder ')}` : ''}`
    : '';
  const territoryStatus = territory.isFull ? 'voll' : territory.isNearlyFull ? 'fast voll' : 'Platz vorhanden';
  const researchStatus = research => research.completed ? 'erforscht' : research.endsAt != null
    ? `läuft · ${formatTime(research.endsAt - Date.now())}` : 'noch nicht begonnen';
  const lastTurn = bot.turnCount
    ? `${bot.lastTurnPlaced || 0} ${bot.lastTurnPlaced === 1 ? 'Tile' : 'Tiles'} gesetzt`
    : 'Noch keine Kartenplatzierung';
  status.textContent = [
    '🤖 Bot-Status',
    `Karten auf Vorrat: ${bot.deck.length} (${playableCards} platzierbar)`,
    `Joker im Vorrat: ${botJokers}`,
    `Gebiet: ${territory.occupied}/${territory.capacity} belegt · ${territory.free} frei · ${territoryStatus}`,
    `Wachtürme: ${botGuards.filter(isActiveGuard).length}/${botGuards.length} aktiv`,
    `Bot-Forschung Feldkauf: ${researchStatus(bot.research)} · Joker-Pack: ${researchStatus(bot.packResearch)}`,
    `Bot-Herstellung: ${bot.crafting.length
      ? bot.crafting.map(job => `${PACKS[job.pack].name} · ${formatTime(job.endsAt - Date.now())}`).join(', ')
      : 'kein Auftrag'}`,
    `Bot-Shop: ${formatTime(shopStatus(bot).remaining)} · ${bot.shop.offers.map(offer => `${CARDS[offer.card].name} (${offer.bought ? 'verkauft' : `${offer.price} ${GOLD_ICON}`})`).join(', ')}`,
    `Letzter Bot-Shopkauf: ${bot.lastShopPurchase ? `${CARDS[bot.lastShopPurchase.card].name} · ${bot.lastShopPurchase.price} ${GOLD_ICON}` : 'noch keiner'}`,
    `Pack-Priorität: ${packPlan} · ${packPriority.reason}${needed}`,
    `Nächste Runde: ${formatTime(botTurnInterval(state) - (bot.roundElapsed || 0))} · ${bot.roundPending ? 'Karten warten auf Platzierung' : 'keine Karten ausstehend'}`,
    `Letzte Kartenplatzierung (${bot.turnCount || 0}): ${lastTurn}`,
    ...resources.map(([name, amount]) => `${name}: ${fmt(amount)}`),
  ].join('\n');
}

const costText = (cost) => `${cost} ${GOLD_ICON}`;

const WAREHOUSE_RESOURCES = [
  { id: 'gold', name: 'Gold', icon: '🪙' },
  { id: 'holz', name: 'Holz', icon: '🪵' },
  { id: 'korn', name: 'Korn', icon: '🌾' },
  { id: 'werkzeug', name: 'Werkzeuge', icon: '🔨' },
  { id: 'eisen', name: 'Eisen', icon: '⛓️' },
  { id: 'waffen', name: 'Waffen', icon: '⚔️' },
  { id: 'forschung', name: 'Forschungspunkte', icon: '🔬' },
  { id: 'bier', name: 'Bier', icon: '🍺' },
];

function filterName(filter) {
  return filter.kind === 'resource'
    ? WAREHOUSE_RESOURCES.find(resource => resource.id === filter.id).name
    : TILES[filter.id].name;
}

function updateFilterControls() {
  const name = activeFilter && filterName(activeFilter);
  const label = name ? `Filter ${name} aktiv${state.hand ? ', während des Platzierens pausiert' : ''} – Filter öffnen` : 'Tile-Filter öffnen';
  $('btn-filter').classList.toggle('filter-active', !!activeFilter);
  $('btn-filter').setAttribute('aria-label', label);
  $('btn-filter').title = label;
  $('filter-clear').hidden = !activeFilter;
  $('filter-clear').setAttribute('aria-label', name ? `Filter ${name} ausschalten` : 'Filter ausschalten');
  $('filter-clear').title = name ? `Filter ${name} ausschalten` : 'Filter ausschalten';
}

function setTileFilter(filter) {
  activeFilter = filter;
  updateFilterControls();
  toast(filter ? `Filter: ${filterName(filter)}${state.hand ? ' · nach dem Platzieren sichtbar' : ''}` : 'Filter ausgeschaltet');
}

function showTileFilters() {
  const body = openOverlay('Tile-Filter', 'tile-filter');
  body.innerHTML = '';
  const hint = document.createElement('div');
  hint.className = 'pack-chances';
  hint.textContent = 'Wähle eine Rohstoffkette oder einen Tile-Typ. Beim Platzieren pausiert die Hervorhebung.';
  body.appendChild(hint);

  const addGroup = (title, options) => {
    const heading = document.createElement('h3');
    heading.className = 'section-title';
    heading.textContent = title;
    body.appendChild(heading);
    const group = document.createElement('div');
    group.className = 'filter-options';
    for (const option of options) {
      const button = document.createElement('button');
      button.className = 'filter-option';
      button.dataset.filterKind = option.kind;
      button.dataset.filterId = option.id;
      button.textContent = option.label;
      button.setAttribute('aria-pressed', String(activeFilter?.kind === option.kind && activeFilter.id === option.id));
      button.onclick = () => {
        setTileFilter({ kind: option.kind, id: option.id });
        closeOverlay();
      };
      group.appendChild(button);
    }
    body.appendChild(group);
  };
  addGroup('Rohstoffketten', WAREHOUSE_RESOURCES.map(resource => ({
    kind: 'resource', id: resource.id,
    label: `${resource.icon} ${resource.name} · ${RESOURCE_CHAINS[resource.id].map(id => TILES[id].name).join(', ')}`,
  })));
  addGroup('Einzelne Tile-Typen', Object.entries(TILES).map(([id, tile]) => ({
    kind: 'tile', id, label: `${tile.icon ? `${tile.icon} ` : ''}${tile.name}`,
  })));
  body.querySelector('button').focus();
}

$('btn-filter').onclick = showTileFilters;
$('filter-clear').onclick = () => {
  setTileFilter(null);
  $('btn-filter').focus();
};

let warehouseResource = null;

function showWarehouse(resourceId = null) {
  warehouseResource = WAREHOUSE_RESOURCES.find(resource => resource.id === resourceId) || null;
  const body = openOverlay('Warehouse', 'warehouse');
  body.innerHTML = '';
  for (const resource of WAREHOUSE_RESOURCES) {
    const button = document.createElement('button');
    button.className = 'row resource-option';
    button.dataset.resource = resource.id;
    button.setAttribute('aria-pressed', 'false');
    button.onclick = () => {
      warehouseResource = resource;
      syncBandits();
      syncProduction();
      updateWarehouse();
    };
    body.appendChild(button);
  }
  const detail = document.createElement('div');
  detail.id = 'warehouse-detail';
  detail.className = 'workshop';
  body.appendChild(detail);
  updateWarehouse();
}

function updateWarehouse() {
  if (overlayView !== 'warehouse') return;
  const caps = storageCapacity(state);
  for (const resource of WAREHOUSE_RESOURCES) {
    const stock = resource.id === 'gold' ? state.gold : (state.resources[resource.id] || 0);
    const button = document.querySelector(`[data-resource="${resource.id}"]`);
    button.textContent = `${resource.icon} ${resource.name} · Bestand: ${fmt(stock)}${resource.id === 'forschung' ? '' : ` / ${caps[resource.id] || (resource.id === 'bier' ? 100 : 0)}`}`;
    button.setAttribute('aria-pressed', String(warehouseResource?.id === resource.id));
  }
  const detail = $('warehouse-detail');
  if (!warehouseResource) {
    detail.textContent = 'Tippe eine Ressource an, um ihren Ertrag pro Tick zu sehen.';
    return;
  }
  const { id, name, icon } = warehouseResource;
  const rate = productionRates(state)[id];
  if (id === 'eisen' || id === 'waffen') {
    detail.innerHTML = id === 'eisen'
      ? `<b>⛓️ Eisen: bis zu +${fmt(rate)} pro Tick</b><div class="pack-chances">Waffenschmieden verbrauchen 5 Eisen je Waffe. Neues Eisen wird vor der Waffenproduktion eingelagert. Lagerlimit: ${caps.eisen}.</div>`
      : `<b>⚔️ Waffen: bis zu ${fmt(rate)} pro Tick</b><div class="pack-chances">Jede Waffe kostet 5 Eisen; die tatsächliche Produktion hängt vom Eisen und freiem Lagerplatz ab. Lagerlimit: ${caps.waffen}.</div>`;
    return;
  }
  detail.innerHTML = `<b>${icon} ${name}: +${fmt(rate)} pro Tick</b><div class="pack-chances">Ein Tick dauert ${PRODUCTION_INTERVAL / 1000} Sekunden. Gesamtertrag aller Tiles inklusive Nachbarschaftsboni.</div>`;
  const stock = id === 'gold' ? state.gold : state.resources[id];
  if (id === 'forschung') {
    detail.innerHTML += '<div class="pack-chances">Forschungspunkte haben kein Lagerlimit und werden im Forschungsmenü eingesetzt.</div>';
    return;
  }
  const stored = Math.min(rate, Math.max(0, caps[id] - stock));
  detail.innerHTML += `<div class="pack-chances">Bei aktuellem Lagerstand passen beim nächsten Tick ${fmt(stored)} ${name} ins Lager. Lagerlimit: ${caps[id]}; neu produzierter Überschuss verfällt.${stock > caps[id] ? ' Vorhandener Überschuss bleibt bis zur Ausgabe erhalten.' : ''}</div>`;
}

function showInventory() {
  const body = openOverlay(`Inventar & Deck (${cardCount(state)} Karten)`, 'inventory');
  body.innerHTML = '';
  const capacity = document.createElement('div');
  capacity.className = 'pack-chances deck-capacity';
  capacity.textContent = `Deck: ${cardCount(state)}/${deckCapacity(state)} Karten einschließlich ausgewählter Karte.`;
  body.appendChild(capacity);
  const packTitle = document.createElement('h3');
  packTitle.className = 'section-title';
  packTitle.textContent = 'Fertige Packs';
  body.appendChild(packTitle);
  const packEntries = Object.entries(state.packs).filter(([, count]) => count > 0);
  if (!packEntries.length) {
    const empty = document.createElement('div');
    empty.textContent = 'Noch keine Packs im Inventar.';
    body.appendChild(empty);
  }
  for (const [id, count] of packEntries) {
    const row = document.createElement('div');
    row.className = 'pack';
    const name = id === 'starthilfe' ? 'Starthilfe-Pack' : PACKS[id].name;
    const needed = state.pendingPacks?.[id]?.filter(card => card !== 'banditen_niete').length;
    const available = Math.max(0, deckCapacity(state) - cardCount(state));
    const locked = id === 'gebiet' && !state.packResearch.completed;
    row.innerHTML = `<span>📦 ${name} ×${count}${locked ? '<br>Zuerst Gebiets-Joker-Pack erforschen.' : ''}${needed > available ? `<br>Benötigt ${needed} freie Plätze, verfügbar: ${available}.` : ''}</span>`;
    const btn = document.createElement('button');
    btn.textContent = 'Öffnen';
    btn.disabled = locked;
    btn.onclick = () => {
      syncBandits();
      syncProduction();
      const result = openPack(state, id);
      if (!result) { toast('Pack nicht verfügbar'); return; }
      save();
      showInventory();
      if (result.status === 'full') {
        toast(`Pack benötigt ${result.needed} freie Plätze, verfügbar: ${result.available}`);
      } else if (result.status === 'blocked') {
        toast('Pack bleibt geschlossen: Kein ungeschütztes Feld für Banditen');
      } else {
        refreshTargets();
        toast(`Erhalten: ${result.cards.map(card => CARDS[card].name).join(', ')}${result.bandit ? ' · Banditen erschienen!' + lossText(result.bandit.losses) : ''}`);
      }
    };
    row.appendChild(btn);
    body.appendChild(row);
  }
  const deckButton = document.createElement('button');
  deckButton.textContent = '🎴 Deck öffnen';
  deckButton.onclick = showDeck;
  body.appendChild(deckButton);
}

function showDeck() {
  const body = openOverlay(`Deck (${cardCount(state)}/${deckCapacity(state)})`, 'deck');
  body.innerHTML = '';
  const hint = document.createElement('div');
  hint.className = 'pack-chances deck-capacity';
  hint.textContent = 'Tippe auf eine Karte, um sie auszuwählen. Eine ausgewählte Karte zählt zum Decklimit und kann zurückgelegt werden.';
  body.appendChild(hint);
  if (state.hand) {
    const held = document.createElement('div');
    held.className = 'pack';
    held.textContent = `Ausgewählt: ${CARDS[state.hand].name}`;
    const back = document.createElement('button');
    back.textContent = 'Zurück ins Deck';
    back.onclick = () => {
      returnHand(state);
      refreshTargets();
      save();
      showDeck();
    };
    held.appendChild(back);
    body.appendChild(held);
  }
  if (!state.deck.length) {
    const empty = document.createElement('div');
    empty.textContent = 'Keine weiteren Karten im Deck.';
    body.appendChild(empty);
  }
  state.deck.forEach((id, i) => {
    const rarity = state.deckRarities[i];
    const el = document.createElement('div');
    el.className = `card ${rarity}`;
    const play = document.createElement('button');
    play.className = 'deck-card-select';
    play.innerHTML = `${cardArt(id)}<b class="card-name">${CARDS[id].name}</b><span class="card-rarity">${RARITY[rarity].name}</span>${INSTANT_JOKERS.includes(id) || HAZARDS[id] ? '<span class="card-effect">Wirkt bei Auswahl sofort</span>' : ''}`;
    play.disabled = !!state.hand;
    play.setAttribute('aria-label', `${CARDS[id].name}, ${RARITY[rarity].name}, auswählen`);
    play.onclick = () => { closeOverlay(); drawNextCard(i); };
    el.appendChild(play);
    el.onclick = e => { if (e.target === el && !play.disabled) play.click(); };
    if (canDeleteCard(state, i)) {
      const remove = document.createElement('button');
      remove.className = 'deck-card-action deck-card-delete';
      remove.textContent = `🗑️ +${DELETE_CARD_REWARD}🪙`;
      remove.setAttribute('aria-label', `${CARDS[id].name} löschen`);
      remove.onclick = () => {
        const card = deleteNextCard(state, i);
        if (!card) { toast('Diese Karte kann nicht gelöscht werden'); showDeck(); return; }
        save();
        showDeck();
        toast(`${CARDS[card].name} gelöscht · +${DELETE_CARD_REWARD} ${GOLD_ICON}`);
      };
      el.appendChild(remove);
    }
    body.appendChild(el);
  });
}

let shopViewKey = '';
function showShop() {
  const body = openOverlay('Shop', 'shop');
  body.innerHTML = '';
  const sale = shopStatus(state);
  shopViewKey = `${state.shop.round}|${sale.open}|${state.influenceSize}|${state.research.completed}`;
  const status = document.createElement('div');
  status.id = 'shop-sale-status';
  status.className = 'workshop';
  body.appendChild(status);
  if (sale.open) {
    const round = state.shop.round;
    for (const offer of state.shop.offers) {
      const card = CARDS[offer.card];
      const row = document.createElement('div');
      row.className = 'pack';
      row.innerHTML = `<span><b>${card.icon} ${card.name}</b> · <s>${SHOP_PRICES[card.shopTier || card.rarity]} ${GOLD_ICON}</s> → ${offer.price} ${GOLD_ICON}${HAZARDS[offer.card] ? '<br>Vorsicht: Diese Niete lässt Banditen erscheinen!' : offer.card === 'joker_banditenzeit' ? '<br>Setzt den Banditen-Timer beim Ziehen sofort zurück.' : offer.card === 'joker_banditenschwaeche' ? '<br>Setzt alle Banditen-Aufladungen beim Ziehen auf 1.' : offer.card === 'joker_shop' ? '<br>Erneuert das Shop-Angebot beim Ziehen sofort.' : offer.card === 'joker_freizug' ? '<br>Gibt beim Ziehen sofort 5 kostenlose Züge.' : ''}</span>`;
      const button = document.createElement('button');
      button.dataset.shopCard = offer.card;
      button.onclick = () => {
        syncBandits();
        syncProduction();
        const before = HAZARDS[offer.card] ? { gold: state.gold, ...state.resources } : null;
        if (!buyShopCard(state, offer.card, round)) { toast('Kauf nicht möglich: Deck voll, Angebot erneuert, zu wenig Gold oder kein Banditenziel'); updateShopView(); return; }
        refreshTargets();
        save();
        showShop();
        const losses = before && Object.fromEntries(Object.entries(before).map(([id, amount]) => [
          id, amount - (id === 'gold' ? offer.price + state.gold : state.resources[id])
        ]).filter(([, amount]) => amount > 0));
        toast(before ? `Banditen-Niete gekauft · ein Camp ist erschienen!${lossText(losses)}` : `${card.name} gekauft – im Deck`);
      };
      row.appendChild(button);
      body.appendChild(row);
    }
  }
  updateShopView();
}

function updateShopView() {
  if (overlayView !== 'shop') return;
  const sale = shopStatus(state);
  if (shopViewKey !== `${state.shop.round}|${sale.open}|${state.influenceSize}|${state.research.completed}`) {
    const scroll = $('overlay-box').scrollTop;
    showShop();
    $('overlay-box').scrollTop = scroll;
    return;
  }
  const capacity = deckCapacity(state);
  $('shop-sale-status').textContent = `Shop dauerhaft geöffnet · neue Angebote in ${formatTime(sale.remaining)} aktiver Spielzeit. ${SHOP_DISCOUNT * 100} % Rabatt; jede Karte einmal verfügbar. Deck: ${cardCount(state)}/${capacity}${cardCount(state) >= capacity ? ' · Deck voll, erst eine Karte einsetzen oder löschen.' : ''}`;
  for (const offer of state.shop.offers) {
    const button = document.querySelector(`[data-shop-card="${offer.card}"]`);
    if (!button) continue;
    button.textContent = offer.bought ? 'Ausverkauft' : `Kaufen · ${offer.price} ${GOLD_ICON}`;
    button.disabled = !sale.open || offer.bought || state.gold < offer.price || cardCount(state) >= deckCapacity(state);
  }
}

function formatTime(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function showResearch() {
  const body = openOverlay('Forschung', 'research');
  body.innerHTML = `<div class="workshop"><b>🔬 Forschungspunkte: <span id="research-points"></span></b><div id="research-rate" class="pack-chances"></div></div>
    <div class="workshop"><b>🗺️ Felder kaufen</b><div class="pack-chances">Schaltet den Kauf angrenzender Felder für ${TERRITORY_FIELD_COST} Gold pro Feld frei.</div>
    <div id="research-status"></div><button id="research-start">Forschen · ${RESEARCH_COST} 🔬</button></div>
    <div class="workshop"><b>📦 Gebiets-Joker-Pack</b><div class="pack-chances">Nach dem Feldkauf erforschbar; kann Gebiets-Joker und bestehende Joker enthalten.</div>
    <div id="pack-research-status"></div><button id="pack-research-start">Forschen · ${RESEARCH_COST} 🔬</button></div>
    <div class="workshop"><b>🎴 Deckgröße I</b><div class="pack-chances">Erhöht das Deck von 6 auf 8 Karten.</div>
    <div id="deck-research-0-status"></div><button id="deck-research-0-start">Forschen · ${DECK_RESEARCH[0].cost} 🔬</button></div>
    <div class="workshop"><b>🎴 Deckgröße II</b><div class="pack-chances">Erhöht das Deck von 8 auf 10 Karten.</div>
    <div id="deck-research-1-status"></div><button id="deck-research-1-start">Forschen · ${DECK_RESEARCH[1].cost} 🔬</button></div>
    <div class="workshop"><b>🎁 Gratis-Karten alle 24 Stunden</b><div class="pack-chances">Erhalte alle 24 Stunden ein zufälliges Deck mit 6 Karten.</div>
    <div id="free-deck-status"></div><button id="free-deck-research-start">Forschung verkürzen · ${FREE_DECK_RESEARCH_COST} 🔬</button><button id="free-deck-claim">Gratis-Deck abholen</button></div>`;
  for (const [id, start] of [['research-start', startResearch], ['pack-research-start', startPackResearch]]) {
    $(id).onclick = () => {
      syncBandits();
      syncProduction();
      if (!start(state)) { toast('Forschung nicht möglich'); updateResearchView(); return; }
      save();
      updateResearchView();
      toast('Forschung gestartet');
    };
  }
  for (let index = 0; index < DECK_RESEARCH.length; index++) {
    $(`deck-research-${index}-start`).onclick = () => {
      syncBandits();
      syncProduction();
      if (!startDeckCapacityResearch(state, index)) { toast('Forschung nicht möglich'); updateResearchView(); return; }
      save();
      updateResearchView();
      toast('Deck-Forschung gestartet');
    };
  }
  $('free-deck-research-start').onclick = () => {
    syncBandits();
    syncProduction();
    if (!startFreeDeckResearch(state)) { toast('Forschung nicht möglich'); updateResearchView(); return; }
    save();
    updateResearchView();
    toast('Gratis-Deck-Forschung gestartet');
  };
  $('free-deck-claim').onclick = () => {
    syncBandits();
    syncProduction();
    const cards = claimFreeDeck(state);
    if (!cards) { toast(deckCapacity(state) - cardCount(state) < FREE_DECK_CARD_COUNT ? 'Nicht genug freie Deckplätze' : 'Gratis-Deck noch nicht bereit'); updateResearchView(); return; }
    save();
    renderQueue();
    updateResearchView();
    toast(`🎁 Gratis-Deck erhalten: ${cards.length} Karten`);
  };
  updateResearchView();
}

function updateResearchView() {
  if (overlayView !== 'research') return;
  $('research-points').textContent = fmt(state.resources.forschung);
  $('research-rate').textContent = `+${fmt(productionRates(state).forschung)} pro ${PRODUCTION_INTERVAL / 1000} Sekunden · Schulen brauchen benachbarte Häuser.`;
  for (const [research, statusId, buttonId, unlocked] of [
    [state.research, 'research-status', 'research-start', true],
    [state.packResearch, 'pack-research-status', 'pack-research-start', state.research.completed],
  ]) {
    const { completed, endsAt } = research;
    $(statusId).textContent = !unlocked ? 'Zuerst Feldkauf erforschen.' : completed ? '✅ Erforscht' :
      endsAt != null ? `⏳ Forschung läuft · noch ${formatTime(endsAt - Date.now())}` :
        `Dauer: ${formatTime(RESEARCH_DURATION)} · Kosten: ${RESEARCH_COST} 🔬`;
    const button = $(buttonId);
    button.hidden = !unlocked || completed || endsAt != null;
    button.disabled = state.resources.forschung < RESEARCH_COST;
  }
  for (let index = 0; index < DECK_RESEARCH.length; index++) {
    const research = state.deckResearch[index];
    const definition = DECK_RESEARCH[index];
    const unlocked = index === 0 || state.deckResearch[index - 1].completed;
    const status = $(`deck-research-${index}-status`);
    const button = $(`deck-research-${index}-start`);
    status.textContent = !unlocked ? 'Zuerst Deckgröße I erforschen.' : research.completed ? '✅ Erforscht' :
      research.endsAt != null ? `⏳ Forschung läuft · noch ${formatTime(research.endsAt - Date.now())}` :
        `Dauer: ${formatTime(definition.duration)} · Kosten: ${definition.cost} 🔬`;
    button.hidden = !unlocked || research.completed || research.endsAt != null;
    button.disabled = state.resources.forschung < definition.cost;
  }
  const free = state.freeDeckResearch;
  $('free-deck-status').textContent = free.completed
    ? (state.freeDeckReady ? '🎁 Gratis-Deck bereit!' : `Nächstes Gratis-Deck in ${formatTime(freeDeckInterval(state) - (state.freeDeckElapsed || 0))}`)
    : free.endsAt != null ? `⏳ Verkürzungs-Forschung läuft · noch ${formatTime(free.endsAt - Date.now())}`
      : `Aktuell alle ${formatTime(freeDeckInterval(state))} · ${state.freeDeckReady ? 'bereit' : `nächstes in ${formatTime(freeDeckInterval(state) - (state.freeDeckElapsed || 0))}`} `;
  $('free-deck-research-start').hidden = free.completed || free.endsAt != null;
  $('free-deck-research-start').disabled = state.resources.forschung < FREE_DECK_RESEARCH_COST;
  $('free-deck-claim').hidden = !state.freeDeckReady;
}

function updateJobIndicator(indicator, now = Date.now()) {
  const remaining = Math.max(0, Number(indicator.dataset.endsAt) - now);
  indicator.querySelector('.job-timer').textContent = `Noch ${formatTime(remaining)}`;
  const duration = Number(indicator.dataset.duration);
  if (duration > 0) {
    indicator.querySelector('progress').value = Math.max(0, Math.min(1, 1 - remaining / duration));
  }
}

function createJobStatus(job) {
  const status = document.createElement('div');
  const name = job.pack === 'starthilfe' ? 'Starthilfe-Pack' : PACKS[job.pack].name;
  status.className = 'job-status';
  status.dataset.endsAt = job.endsAt;
  if (job.duration != null) status.dataset.duration = job.duration;
  const heading = document.createElement('div');
  heading.className = 'job-heading';
  const packName = document.createElement('b');
  packName.textContent = name;
  const timer = document.createElement('strong');
  timer.className = 'job-timer';
  heading.append(packName, timer);
  const progress = document.createElement('progress');
  progress.max = 1;
  progress.setAttribute('aria-label', `Fortschritt ${name}`);
  status.append(heading, progress);
  updateJobIndicator(status);
  return status;
}

let craftingJobsKey = '';
function updateCraftingPanel() {
  if ($('crafting-panel').classList.contains('closed')) return;
  const jobs = [...state.crafting].sort((a, b) => a.endsAt - b.endsAt);
  const key = JSON.stringify(jobs.map(job => [job.pack, job.duration, job.endsAt]));
  if (key === craftingJobsKey) return;
  craftingJobsKey = key;
  const body = $('crafting-jobs');
  body.innerHTML = '';
  if (!jobs.length) {
    body.textContent = 'Zurzeit keine laufenden Aufträge.';
    return;
  }
  const count = document.createElement('div');
  count.className = 'pack-chances';
  count.textContent = `${jobs.length}/${MAX_CRAFT_JOBS} Aufträge`;
  body.appendChild(count);
  for (const job of jobs) {
    const section = document.createElement('div');
    section.className = 'workshop';
    section.appendChild(createJobStatus(job));
    body.appendChild(section);
  }
}

$('crafting-toggle').onclick = () => {
  const panel = $('crafting-panel');
  const open = panel.classList.contains('closed');
  panel.classList.toggle('closed', !open);
  $('crafting-content').inert = !open;
  $('crafting-toggle').setAttribute('aria-expanded', String(open));
  $('crafting-toggle').setAttribute('aria-label', open ? 'Herstellungsübersicht schließen' : 'Herstellungsübersicht öffnen');
  if (open) {
    closeSidePanel('quest');
    syncBandits();
    syncProduction();
    craftingJobsKey = '';
    updateCraftingPanel();
  }
};

function closeSidePanel(id) {
  $(`${id}-panel`).classList.add('closed');
  $(`${id}-content`).inert = true;
  $(`${id}-toggle`).setAttribute('aria-expanded', 'false');
  $(`${id}-toggle`).setAttribute('aria-label', id === 'quest' ? 'Questübersicht öffnen' : 'Herstellungsübersicht öffnen');
}

const QUEST_RESOURCE_NAMES = { gold: '🪙 Gold', holz: '🪵 Holz', korn: '🌾 Korn', werkzeug: '🔨 Werkzeuge', forschung: '🔬 Forschungspunkte' };
let questPanelKey = '';
let lastQuestNotice = null;
function updateQuestPanel() {
  if (state.questLast !== lastQuestNotice) {
    lastQuestNotice = state.questLast;
    $('quest-notice').hidden = !lastQuestNotice || !$('quest-panel').classList.contains('closed');
  }
  if ($('quest-panel').classList.contains('closed')) return;
  const quest = state.quest;
  const definition = QUESTS[quest.id];
  const remaining = Math.max(0, Math.ceil((quest.endsAt - Date.now()) / 1000));
  const key = JSON.stringify([quest, state.questLast, state.questRewards, remaining]);
  if (questPanelKey === key) return;
  questPanelKey = key;
  const reward = q => `${fmt(q.amount)} ${QUEST_RESOURCE_NAMES[q.resource]}`;
  const pending = Object.entries(state.questRewards).map(([resource, amount]) => reward({ resource, amount })).join(' · ');
  const last = state.questLast;
  $('quest-details').innerHTML = `<b>${definition.text}</b><progress max="${definition.target}" value="${quest.progress}" aria-label="Questfortschritt"></progress><div>${quest.progress} / ${definition.target} · ⏳ ${formatTime(remaining * 1000)}</div><div>🎁 Belohnung: ${reward(quest.reward)}</div>${last ? `<p>${last.expired ? '⏰ Letzte Quest abgelaufen.' : `✅ Letzte Quest abgeschlossen: ${reward(last.reward)}`}</p>` : ''}${pending ? `<div>📦 Ausstehend: ${pending}</div><button id="quest-collect">Belohnung abholen</button>` : ''}`;
  const button = $('quest-collect');
  if (button) button.onclick = () => {
    syncProduction();
    const received = collectQuestRewards(state);
    if (!Object.keys(received).length) { toast('Nicht genug Lagerplatz für die Belohnung'); return; }
    save();
    questPanelKey = '';
    updateQuestPanel();
    toast('📦 Quest-Belohnung abgeholt');
  };
}

$('quest-toggle').onclick = () => {
  const open = $('quest-panel').classList.contains('closed');
  if (!open) { closeSidePanel('quest'); return; }
  closeSidePanel('crafting');
  if (advanceQuest(state)) save();
  $('quest-panel').classList.remove('closed');
  $('quest-content').inert = false;
  $('quest-toggle').setAttribute('aria-expanded', 'true');
  $('quest-toggle').setAttribute('aria-label', 'Questübersicht schließen');
  $('quest-notice').hidden = true;
  questPanelKey = '';
  updateQuestPanel();
};

const COST_ICONS = { gold: '🪙', holz: '🪵', korn: '🌾', werkzeug: '🔨' };
function showWorkshops() {
  const body = openOverlay('Workshops', 'workshops');
  body.innerHTML = '';
  const rates = productionRates(state);
  const caps = storageCapacity(state);
  const summary = document.createElement('div');
  summary.className = 'pack-chances';
  summary.textContent = `🔨 Werkzeuge: ${Math.floor(state.resources.werkzeug)}/${caps.werkzeug} · +${fmt(rates.werkzeug)} alle ${PRODUCTION_INTERVAL / 1000} Sek. · Aufträge: ${state.crafting.length}/${MAX_CRAFT_JOBS}`;
  body.appendChild(summary);
  const workshops = Object.values(state.tiles).filter(tile => tile.type === 'workshop' && tile.owner !== 'bot');
  if (!workshops.length && !Object.values(state.tiles).some(tile => tile.type === 'rathaus' && tile.owner !== 'bot')) {
    const notice = document.createElement('p');
    notice.textContent = 'Weder Rathaus noch Workshop platziert – es entstehen keine Werkzeuge.';
    body.appendChild(notice);
  }
  for (const tile of workshops) {
    const { supply, base, bonus } = tileProduction(state, tile);
    const section = document.createElement('div');
    section.className = 'workshop';
    const head = document.createElement('div');
    head.className = 'workshop-head';
    const title = document.createElement('div');
    title.textContent = `🛠️ Workshop (${tile.x}, ${tile.y}) · ${supply.active ? '✅' : '⚠️ Notbetrieb'} ${supply.count}/${supply.required} Schmieden · +${fmt(base.werkzeug + bonus.werkzeug)} 🔨`;
    const jump = document.createElement('button');
    jump.textContent = 'Anzeigen';
    jump.onclick = () => jumpTo(tile);
    head.append(title, jump);
    section.appendChild(head);
    body.appendChild(section);
  }
  const pct = value => `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(value * 100)} %`;
  const start = (id, times) => {
    syncBandits();
    syncProduction();
    let started = 0;
    for (let n = 0; n < times && startPack(state, id); n++) started++;
    if (!started) toast('Herstellung nicht möglich');
    else if (started > 1) toast(`${started} Aufträge gestartet`);
    save();
    const scroll = $('overlay-box').scrollTop;
    showWorkshops();
    $('overlay-box').scrollTop = scroll;
  };
  for (const [id, pack] of Object.entries(PACKS)) {
    const row = document.createElement('div');
    row.className = 'workshop pack pack-recipe';
    const head = document.createElement('div');
    head.className = 'pack-recipe-head';
    const info = document.createElement('div');
    const cost = Object.entries(pack.cost).map(([resource, amount]) => `${COST_ICONS[resource]} ${amount}`).join(' · ');
    const jokerPack = id === 'joker' || id === 'gebiet';
    const valueLabel = jokerPack ? 'Joker' : 'Karten';
    const extraLabel = jokerPack ? 'weiterer Joker' : 'weitere Karte';
    info.innerHTML = `<b>${pack.name}</b> · ${cost} · ${formatTime(craftDuration(id))}<div class="pack-chances">2 ${valueLabel}; dritte Karte: ${pct(pack.extraChance)} ${extraLabel}${pack.hazardChance ? `, ${pct(pack.hazardChance)} Banditen-Niete` : ''}.${id === 'gebiet' && !state.packResearch.completed ? '<br>🔒 Zuerst Gebiets-Joker-Pack erforschen.' : ''}</div>`;
    const buttons = document.createElement('div');
    const button = document.createElement('button');
    button.textContent = 'Herstellen';
    button.disabled = !canStartPack(state, id);
    button.onclick = () => start(id, 1);
    buttons.appendChild(button);
    const max = maxStartablePacks(state, id);
    if (max > 1) {
      const all = document.createElement('button');
      all.textContent = `Max (${max})`;
      all.onclick = () => start(id, max);
      buttons.appendChild(all);
    }
    head.append(info, buttons);
    row.appendChild(head);
    const chances = packChances(pack);
    for (const [group, label] of [['value', `${jokerPack ? 'Joker' : 'Karten'} – Chance je Karte`]]) {
      const groupTitle = document.createElement('div');
      groupTitle.className = 'pack-chances';
      groupTitle.textContent = label;
      row.appendChild(groupTitle);
      const contents = document.createElement('div');
      contents.className = 'pack-contents';
      for (const [type, chance] of chances[group]) {
        const card = CARDS[type];
        const item = document.createElement('div');
        item.className = 'pack-item';
        const percent = `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(chance)} %`;
        const icon = document.createElement('span');
        icon.className = 'pack-item-icon';
        icon.style.background = card.color;
        icon.textContent = card.icon;
        icon.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span');
        name.textContent = card.name + (INSTANT_JOKERS.includes(type) ? ' (wirkt sofort)' : '');
        const value = document.createElement('span');
        value.className = 'pack-item-chance';
        value.textContent = percent;
        item.append(icon, name, value);
        contents.appendChild(item);
      }
      row.appendChild(contents);
    }
    body.appendChild(row);
  }
  if (canStartRecovery(state)) {
    const row = document.createElement('div');
    row.className = 'pack';
    row.textContent = `Starthilfe-Pack: kostenlos, mit Holzfäller, Windmühle und einem Forst oder Feld · ${formatTime(craftDuration('starthilfe'))}`;
    const button = document.createElement('button');
    button.textContent = 'Herstellen';
    button.onclick = () => {
      syncBandits();
      syncProduction();
      if (!startRecovery(state)) { toast('Starthilfe nicht verfügbar'); return; }
      save();
      showWorkshops();
    };
    row.appendChild(button);
    body.appendChild(row);
  }
}

function syncProduction() {
  if (!updateAllProduction(state)) return;
  save();
  if (overlayView === 'workshops' || overlayView === 'inventory') {
    const box = $('overlay-box');
    const scroll = box.scrollTop;
    if (overlayView === 'workshops') showWorkshops();
    else showInventory();
    box.scrollTop = scroll;
  }
}

function syncBandits() {
  if (activeSince == null) return;
  const now = performance.now();
  const elapsed = Math.max(0, now - activeSince);
  activeSince = now;
  if (!elapsed) return;
  advanceFreeDeck(state, elapsed);
  const botTurns = state.bot?.turnCount || 0;
  if ((state.bot?.roundElapsed || 0) + elapsed >= botTurnInterval(state) ||
      state.banditElapsed + elapsed >= BANDIT_INTERVAL) syncProduction();
  advanceShop(state.bot, elapsed);
  const botRound = advanceBotTurn(state, elapsed);
  const { captured, expired, ticks } = advanceBandits(state, elapsed);
  advanceShop(state, elapsed);
  updateShopView();
  save();
  if ((state.bot?.turnCount || 0) > botTurns) {
    const placed = state.bot.lastTurnPlaced || 0;
    toast(`🤖 Bot-Runde: ${placed ? `${placed} ${placed === 1 ? 'Tile' : 'Tiles'} gesetzt` : 'keine Tile platziert'}`);
  }
  if (!ticks && !botRound) return;
  if (selected && tileAt(state, selected.x, selected.y) !== selected) selected = null;
  refreshTargets();
  if (!ticks) return;
  if (overlayView === 'workshops' || overlayView === 'archive') {
    const box = $('overlay-box');
    const scroll = box.scrollTop;
    if (overlayView === 'workshops') showWorkshops();
    else showArchive();
    box.scrollTop = scroll;
  }
  const losses = {};
  for (const result of captured) for (const [id, amount] of Object.entries(result.losses || {})) losses[id] = (losses[id] || 0) + amount;
  if (captured.length || expired.length) {
    const parts = [];
    if (captured.length) parts.push(`Banditen breiten sich auf ${captured.length} ${captured.length === 1 ? 'Feld' : 'Felder'} aus`);
    if (expired.length) parts.push(`${expired.length} ${expired.length === 1 ? 'Camp verschwindet' : 'Camps verschwinden'}`);
    toast(`${parts.join(' · ')}${lossText(losses)}`);
  }
}

let archiveFilter = 'all';

const CATALOG_CATEGORIES = [
  ['landschaft', '🌄 Landschaft'],
  ['industrie', '🏭 Industrie'],
  ['siedlung', '🏘️ Siedlung'],
  ['verteidigung', '🛡️ Verteidigung'],
  ['joker', '🃏 Joker'],
  ['gefahr', '⚠️ Gefahren'],
];
const landText = 'Entsteht zufällig beim Weltstart und bei der Erweiterung; auch als Karte erhältlich. Hat derzeit keine Produktion.';
const CARD_DESCRIPTIONS = {
  gras: landText,
  erde: landText,
  wasser: landText,
  berge: landText,
  wald: 'Produziert allein nichts. Versorgt benachbarte Holzfäller, auch diagonal. Jede Seltenheitsstufe des Forsts über Common bringt dem Holzfäller +1 Holz pro 10 Sekunden.',
  feld: 'Produziert allein nichts. Versorgt benachbarte Windmühlen, auch diagonal. Jede Seltenheitsstufe des Feldes über Common bringt der Windmühle +1 Korn pro 10 Sekunden.',
  holzfaeller: `Braucht mindestens ${MIN_SUPPLIERS} benachbarte Forste (auch diagonal). Aktiv erzeugt er pro 10 Sekunden je Forst ${SUPPLIER_OUTPUT} Holz × eigene Seltenheitsstufe (Common 1 bis Epic 4). Mit weniger Forsten läuft er im Notbetrieb mit ${EMERGENCY_RATE * 100} % der Mindestleistung (Common: 1 Holz).`,
  windmuehle: `Braucht mindestens ${MIN_SUPPLIERS} benachbarte Felder (auch diagonal). Aktiv erzeugt sie pro 10 Sekunden je Feld ${SUPPLIER_OUTPUT} Korn × eigene Seltenheitsstufe (Common 1 bis Epic 4). Mit weniger Feldern läuft sie im Notbetrieb mit ${EMERGENCY_RATE * 100} % der Mindestleistung (Common: 1 Korn).`,
  haus: 'Produziert selbst nichts. Versorgt benachbarte Tavernen und Schulen, auch diagonal. Jede Seltenheitsstufe des Hauses über Common erhöht deren Ertrag um 1 pro 10 Sekunden.',
  taverne: `Braucht mindestens ${MIN_SUPPLIERS} benachbarte Häuser (auch diagonal). Aktiv erzeugt sie je Haus ${SUPPLIER_OUTPUT} Gold × eigene Seltenheitsstufe pro 10 Sekunden, zusätzlich +1 je Seltenheitsstufe des Hauses über Common. Mit weniger Häusern keine Goldproduktion.`,
  schule: `Erzeugt Forschungspunkte 🔬 mit benachbarten Häusern, auch diagonal. Je Haus ${SUPPLIER_OUTPUT} Punkte × Seltenheitsstufe der Schule und +1 je Seltenheitsstufe des Hauses über Common. Ohne Haus keine Produktion.`,
  rathaus: `Das Start-Gebäude. Erzeugt ohne Nachbarn automatisch ${TOWN_HALL_OUTPUT.gold} Gold 🪙, ${TOWN_HALL_OUTPUT.werkzeug} Werkzeug 🔨 und ${TOWN_HALL_OUTPUT.forschung} Forschungspunkt 🔬 pro 10 Sekunden, damit du auch bei schlechten Kartenziehungen Grundressourcen und Forschung erhältst. Kann nicht gelöscht werden; der Lösch-Joker verschont das letzte Rathaus.`,
  workshop: `Produziert Werkzeuge 🔨, mit denen Packs hergestellt werden. Braucht mindestens ${MIN_SUPPLIERS} benachbarte Werkzeugschmieden (auch diagonal). Aktiv erzeugt er pro 10 Sekunden je Schmiede ${SUPPLIER_OUTPUT} Werkzeuge × eigene Seltenheitsstufe (Common 1 bis Epic 4). Mit weniger Schmieden läuft er im Notbetrieb mit ${EMERGENCY_RATE * 100} % der Mindestleistung (Common: 1 Werkzeug).`,
  lagerhalle: `Erhöht das Holzlimit um ${STORAGE_BONUS} je Seltenheitsstufe (Common ${STORAGE_BONUS} bis Epic ${STORAGE_BONUS * 4}), unabhängig von der Position. Wird es zerstört, verfällt Holz über dem neuen Limit.`,
  kornlager: `Erhöht das Kornlimit um ${STORAGE_BONUS} je Seltenheitsstufe (Common ${STORAGE_BONUS} bis Epic ${STORAGE_BONUS * 4}), unabhängig von der Position. Wird es zerstört, verfällt Korn über dem neuen Limit.`,
  goldlager: `Erhöht das Goldlimit um ${STORAGE_BONUS} je Seltenheitsstufe (Common ${STORAGE_BONUS} bis Epic ${STORAGE_BONUS * 4}), unabhängig von der Position. Wird es zerstört, verfällt Gold über dem neuen Limit.`,
  werkzeugschmiede: 'Produziert allein nichts. Versorgt benachbarte Workshops, auch diagonal. Jede Seltenheitsstufe der Schmiede über Common bringt dem Workshop +1 Werkzeug pro 10 Sekunden.',
  eisenmine: 'Versorgt benachbarte Eisenschmelzen, auch diagonal. Jede Seltenheitsstufe über Common bringt der Schmelze +1 Eisen pro Tick.',
  eisenschmelze: 'Braucht mindestens zwei angrenzende Eisenminen. Produziert je Mine 2 Eisen × eigene Seltenheitsstufe pro Tick, plus Seltenheitsbonus der Minen. Ohne zwei Minen keine Produktion.',
  waffenschmiede: 'Verarbeitet Eisen aus dem gemeinsamen Lager. Für 5 Eisen entsteht eine Waffe, bis zu einer Waffe je eigener Seltenheitsstufe pro Tick. Bei vollem Waffenlager wird kein Eisen verbraucht.',
  wachturm: 'Der Turm ist selbst geschützt und unbeweglich. Im Info-Panel kann kostenlos der Schutz für direkt angrenzende Tiles aktiviert werden, auch diagonal und unabhängig von der Seltenheit. Dabei werden Camps vertrieben. Verstärkte Tiles bleiben dauerhaft geschützt und unbeweglich, auch wenn der Turm entfernt wird.',
  joker_loeschen: 'Entfernt ein angetipptes Tile ohne Rückzahlung. Nicht möglich bei Banditencamps, dem letzten Tile oder dem letzten Rathaus. Kann zurück ins Deck gelegt werden.',
  joker_verwandeln: 'Verwandelt ein angetipptes Tile zufällig in einen anderen Tile-Typ außer Banditencamps. Die Seltenheit bleibt erhalten. Gleiche Einschränkungen wie beim Lösch-Joker.',
  joker_schutz: 'Schützt ein freies oder belegtes Feld dauerhaft vor Banditen, auch wenn sich das Tile darauf später ändert. Nicht auf Banditencamps oder bereits dauerhaft geschützten Feldern.',
  joker_banditenzeit: `Wirkt sofort beim Ziehen: Setzt den Banditen-Countdown auf ${formatTime(BANDIT_INTERVAL)} zurück. Angekündigte Ziele bleiben erhalten.`,
  joker_banditenschwaeche: 'Wirkt sofort beim Ziehen: Setzt die verbleibenden Aufladungen aller vorhandenen Banditencamps auf 1. Neue Camps starten weiterhin mit 3.',
  joker_shop: 'Wirkt sofort beim Ziehen: Erneuert die vier Shop-Angebote und setzt den Shop-Timer auf 5:00 zurück.',
  joker_freizug: 'Wirkt sofort beim Ziehen: Gibt 5 Freizüge. Jeder Zug – egal wie weit – oder jeder Tausch verbraucht dann einen Freizug statt Gold.',
  joker_quest: 'Wirkt sofort beim Ziehen: Schließt die aktuelle Quest mit ihrer Belohnung ab. Danach beginnt eine neue Quest.',
  joker_gebiet: 'Schaltet ein freies, seitlich an das eigene Gebiet angrenzendes Feld kostenlos frei.',
  joker_slot: 'Würfelt die Slots eines freien Feldes im eigenen Gebiet neu.',
  joker_loesch_strasse: 'Entfernt alle orthogonal verbundenen Straßen-Tiles ab dem angetippten Straßenfeld.',
  lager: 'Gemeinsames Lager: Erhöht die globale Lagerkapazität aller Ressourcen um 10 je Lager-Seltenheitsstufe.',
  brauerei: 'Verarbeitet Korn aus dem globalen Lager zu Bier. Windmühle und Brauerei müssen über Straßen mit einem Lager verbunden sein.',
  weg: 'Straße als normales Tile. Die Karte kann mehrere zusammenhängende orthogonale Segmente entsprechend ihrer Seltenheit legen.',
  banditen_niete: `Erscheint beim Kauf sofort als Banditencamp mit ${BANDIT_CHARGES} Aufladungen. Alte Deckkarten lösen bei Auswahl aus. Aktuell nicht in Packs enthalten. Pro Banditen-Tick wird eine Aufladung verbraucht; danach verschwindet das Camp. Angrenzende Tiles sind unbeweglich.`,
};

function catalogCategory(id) {
  if (JOKERS[id]) return 'joker';
  if (HAZARDS[id]) return 'gefahr';
  return TILES[id].category;
}

function showCatalog() {
  const body = openOverlay('Karten-Browser', 'catalog');
  body.innerHTML = '<p class="catalog-intro">Alle Karten und Landschafts-Tiles im Spiel. Tile-Karten erhalten beim Erhalt eine zufällige Seltenheit (Stärke 1–4); Joker und Nieten nicht. Gezogene Tiles können auf jedem freien Feld im eigenen Gebiet platziert und danach gegen Gold verschoben oder mit einem Nachbarn getauscht werden.</p>';
  const ids = Object.keys(CARDS).filter(id => id !== 'banditen');
  for (const [category, label] of CATALOG_CATEGORIES) {
    const cards = ids.filter(id => catalogCategory(id) === category);
    if (!cards.length) continue;
    const title = document.createElement('h3');
    title.className = 'section-title';
    title.textContent = label;
    body.appendChild(title);
    for (const id of cards) {
      const card = CARDS[id];
      const packs = Object.values(PACKS).filter(pack => pack.weights[id] || (id === 'banditen_niete' && pack.hazardChance)).map(pack => pack.name);
      const el = document.createElement('div');
      el.className = 'card catalog-card';
      el.innerHTML = `${cardArt(id)}<b class="card-name">${card.name}</b>` +
        `<span class="card-description">${CARD_DESCRIPTIONS[id]}</span>` +
        `<span class="card-meta">Vorkommen: ${packs.length ? packs.join(', ') : 'nur Start/Shop'}<br>Shop: ${id === 'joker_gebiet' ? 'nicht erhältlich' : `${Math.round(SHOP_PRICES[card.shopTier || card.rarity] * (1 - SHOP_DISCOUNT))} ${GOLD_ICON}`}</span>`;
      body.appendChild(el);
    }
  }
}

function jumpTo(tile) {
  cam.x = (tile.x + 0.5) * TILE; cam.y = (tile.y + 0.5) * TILE;
  selected = tile;
  closeOverlay();
  updatePanel();
}

function showArchive() {
  const body = openOverlay('Tile-Archiv', 'archive');
  body.innerHTML = '';
  const tiles = Object.values(state.tiles);
  const counts = {};
  for (const t of tiles) counts[t.type] = (counts[t.type] || 0) + 1;
  if (archiveFilter !== 'all' && !counts[archiveFilter]) archiveFilter = 'all';

  const filters = document.createElement('div');
  filters.className = 'filters';
  const addFilter = (id, label, color) => {
    const f = document.createElement('span');
    f.className = 'chip' + (archiveFilter === id ? ' active' : '');
    f.style.background = color;
    f.textContent = label;
    f.onclick = () => { archiveFilter = id; showArchive(); };
    filters.appendChild(f);
  };
  addFilter('all', `Alle (${tiles.length})`, '#ddd');
  for (const id of Object.keys(TILES)) if (counts[id]) addFilter(id, `${TILES[id].icon} ${TILES[id].name} (${counts[id]})`, TILES[id].color);
  body.appendChild(filters);

  for (const t of tiles.filter(t => archiveFilter === 'all' || t.type === archiveFilter)) {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `${chip(t.type)}<span>${t.x}, ${t.y}</span>`;
    row.onclick = () => jumpTo(t);
    body.appendChild(row);
  }
}

$('btn-archive').onclick = showArchive;
$('btn-catalog').onclick = showCatalog;
$('btn-cards').onclick = () => { syncProduction(); showInventory(); };
$('ready-packs').onclick = () => { syncBandits(); syncProduction(); showInventory(); };
$('btn-workshop').onclick = () => { syncBandits(); syncProduction(); showWorkshops(); };
$('btn-research').onclick = () => { syncBandits(); syncProduction(); showResearch(); };
$('btn-warehouse').onclick = () => { syncBandits(); syncProduction(); showWarehouse(); };
for (const button of document.querySelectorAll('[data-hud-resource]')) {
  button.onclick = () => { syncBandits(); syncProduction(); showWarehouse(button.dataset.hudResource); };
}
$('btn-shop').onclick = () => { syncBandits(); syncProduction(); showShop(); };
$('btn-grid').onclick = () => {
  showGrid = !showGrid;
  $('btn-grid').setAttribute('aria-pressed', String(showGrid));
};
$('btn-road-lines').setAttribute('aria-pressed', String(showRoadLines));
$('btn-road-lines').onclick = () => {
  showRoadLines = !showRoadLines;
  localStorage.setItem(ROAD_LINES_KEY, String(showRoadLines));
  $('btn-road-lines').setAttribute('aria-pressed', String(showRoadLines));
  toast(showRoadLines ? 'Straßenlinien angezeigt' : 'Straßenlinien ausgeblendet');
};
$('btn-center').onclick = () => {
  const startX = state.playerOrigin ? state.playerOrigin.x + START_SIZE / 2 : 0;
  const startY = state.playerOrigin ? state.playerOrigin.y + START_SIZE / 2 : 0;
  const townHall = Object.values(state.tiles)
    .filter(tile => tile.type === 'rathaus' && tile.owner !== 'bot')
    .sort((a, b) => Math.hypot(a.x - startX, a.y - startY) - Math.hypot(b.x - startX, b.y - startY))[0];
  if (!townHall) { toast('Kein eigenes Rathaus gefunden'); return; }
  cam.x = (townHall.x + 0.5) * TILE;
  cam.y = (townHall.y + 0.5) * TILE;
};
$('btn-owners').setAttribute('aria-pressed', String(showOwners));
$('btn-owners').onclick = () => {
  showOwners = !showOwners;
  localStorage.setItem(OWNERS_KEY, String(showOwners));
  $('btn-owners').setAttribute('aria-pressed', String(showOwners));
};
$('btn-work-status').setAttribute('aria-pressed', String(showWork));
$('btn-work-status').onclick = () => {
  showWork = !showWork;
  localStorage.setItem(WORK_KEY, String(showWork));
  $('btn-work-status').setAttribute('aria-pressed', String(showWork));
};
$('btn-clusters').setAttribute('aria-pressed', String(showClusters));
$('btn-clusters').onclick = () => {
  showClusters = !showClusters;
  localStorage.setItem(CLUSTERS_KEY, String(showClusters));
  $('btn-clusters').setAttribute('aria-pressed', String(showClusters));
};
$('btn-follow').setAttribute('aria-pressed', String(followNewTiles));
$('btn-follow').onclick = () => {
  followNewTiles = !followNewTiles;
  localStorage.setItem(FOLLOW_KEY, String(followNewTiles));
  $('btn-follow').setAttribute('aria-pressed', String(followNewTiles));
  toast(followNewTiles ? '🎯 Kamera springt zu neuen Tiles' : 'Kamera bleibt beim Erstellen stehen');
};
$('btn-shields').onclick = () => {
  showShields = !showShields;
  $('btn-shields').setAttribute('aria-pressed', String(showShields));
};
$('btn-locks').setAttribute('aria-pressed', String(showLocks));
$('btn-locks').onclick = () => {
  showLocks = !showLocks;
  localStorage.setItem(LOCKS_KEY, String(showLocks));
  $('btn-locks').setAttribute('aria-pressed', String(showLocks));
};
// ---------- Zeichnen ----------
const DEFAULT_GROUND = '#9caf73';

function drawTerrain(type, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(2, 2, TILE - 4, TILE - 4);
  ctx.clip();
  ctx.lineCap = 'round';
  const offsetX = ((Math.round(x / TILE) * 13 + Math.round(y / TILE) * 7) % 28 + 28) % 28;
  const offsetY = ((Math.round(x / TILE) * 5 + Math.round(y / TILE) * 11) % 26 + 26) % 26;
  if (type === 'erde' || type === 'wasser') {
    ctx.beginPath();
    ctx.ellipse(48, 48, 37, 32, 0, 0, Math.PI * 2);
    ctx.fillStyle = type === 'erde' ? '#ba9b72' : '#8eb8ad';
    ctx.fill();
    ctx.clip();
  }
  if (type === 'gras') {
    ctx.strokeStyle = '#698a50';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let row = -1; row < 4; row++) for (let col = -1; col < 4; col++) {
      const px = col * 28 + offsetX + (row % 2 ? 9 : 0), py = row * 26 + offsetY;
      ctx.moveTo(px - 4, py - 4);
      ctx.lineTo(px, py);
      ctx.lineTo(px + 4, py - 6);
      ctx.moveTo(px, py);
      ctx.lineTo(px - 1, py - 8);
    }
    ctx.stroke();
  } else if (type === 'erde') {
    ctx.strokeStyle = '#927450';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let row = -1; row < 4; row++) for (let col = -1; col < 4; col++) {
      const px = col * 28 + offsetX + (row % 2 ? 9 : 0), py = row * 26 + offsetY;
      ctx.moveTo(px - 5, py + 1);
      ctx.lineTo(px + 1, py - 1);
      ctx.moveTo(px + 7, py + 5);
      ctx.lineTo(px + 9, py + 5);
    }
    ctx.stroke();
  } else if (type === 'wasser') {
    ctx.strokeStyle = '#d1e4d7';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let row = -1; row < 4; row++) for (let col = -1; col < 4; col++) {
      const px = col * 28 + offsetX + (row % 2 ? 12 : 0), py = row * 26 + offsetY;
      ctx.moveTo(px - 8, py);
      ctx.quadraticCurveTo(px - 4, py - 4, px, py);
      ctx.quadraticCurveTo(px + 4, py + 4, px + 8, py);
    }
    ctx.stroke();
  } else if (type === 'berge') {
    ctx.fillStyle = '#747e7d';
    ctx.beginPath();
    ctx.moveTo(10, 78); ctx.lineTo(28, 29); ctx.lineTo(44, 52);
    ctx.lineTo(62, 18); ctx.lineTo(86, 78);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e2e5d9';
    ctx.beginPath();
    ctx.moveTo(22, 45); ctx.lineTo(28, 29); ctx.lineTo(35, 40); ctx.lineTo(30, 38); ctx.lineTo(26, 42);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(53, 37); ctx.lineTo(62, 18); ctx.lineTo(72, 39); ctx.lineTo(66, 34); ctx.lineTo(61, 38);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function roadConnections(tile) {
  return {
    north: tileAt(state, tile.x, tile.y - 1)?.type === 'weg',
    east: tileAt(state, tile.x + 1, tile.y)?.type === 'weg',
    south: tileAt(state, tile.x, tile.y + 1)?.type === 'weg',
    west: tileAt(state, tile.x - 1, tile.y)?.type === 'weg',
  };
}

function drawRoadTile(tile, x, y) {
  const connections = roadConnections(tile);
  const cx = x + TILE / 2, cy = y + TILE / 2;
  const roadWidth = 42;
  const dirt = '#9a7449';
  const dirtDark = '#735838';
  const dirtLight = '#b09264';

  ctx.fillStyle = DEFAULT_GROUND;
  ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);

  ctx.strokeStyle = '#698a50';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const px = x + col * 24 + (row % 2 ? 9 : 0), py = y + row * 22 + 12;
      ctx.moveTo(px - 4, py - 4);
      ctx.lineTo(px, py);
      ctx.lineTo(px + 4, py - 6);
      ctx.moveTo(px, py);
      ctx.lineTo(px - 1, py - 8);
    }
  }
  ctx.stroke();

  ctx.fillStyle = dirt;
  ctx.fillRect(cx - roadWidth / 2, cy - roadWidth / 2, roadWidth, roadWidth);
  if (connections.north) ctx.fillRect(cx - roadWidth / 2, y + 2, roadWidth, cy - y);
  if (connections.east) ctx.fillRect(cx, cy - roadWidth / 2, x + TILE - cx - 2, roadWidth);
  if (connections.south) ctx.fillRect(cx - roadWidth / 2, cy, roadWidth, y + TILE - cy - 2);
  if (connections.west) ctx.fillRect(x + 2, cy - roadWidth / 2, cx - x - 2, roadWidth);

  ctx.fillStyle = dirtLight;
  ctx.globalAlpha *= 0.72;
  if (connections.north) ctx.fillRect(cx - 4, y + 7, 8, cy - y - 8);
  if (connections.east) ctx.fillRect(cx, cy - 4, x + TILE - cx - 7, 8);
  if (connections.south) ctx.fillRect(cx - 4, cy, 8, y + TILE - cy - 7);
  if (connections.west) ctx.fillRect(x + 7, cy - 4, cx - x - 8, 8);
  ctx.globalAlpha /= 0.72;

  ctx.fillStyle = '#d0c39a';
  const seed = ((tile.x * 73856093) ^ (tile.y * 19349663)) >>> 0;
  for (let i = 0; i < 12; i++) {
    const px = x + 12 + ((seed + i * 37) % (TILE - 24));
    const py = y + 12 + ((seed + i * 71) % (TILE - 24));
    ctx.beginPath();
    ctx.arc(px, py, 1.5 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#698a50';
  for (let i = 0; i < 7; i++) {
    const angle = (seed + i * 97) % 360;
    const radius = 38 + (i % 3) * 3;
    const px = cx + Math.cos(angle) * radius * 0.55;
    const py = cy + Math.sin(angle) * radius * 0.55;
    ctx.fillRect(px - 2, py - 2, 4, 4);
  }

  ctx.strokeStyle = dirtDark;
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - roadWidth / 2, cy - roadWidth / 2, roadWidth, roadWidth);
  ctx.strokeStyle = 'rgba(53,66,39,.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
}

function drawTile(tile, x, y, alpha = 1) {
  const def = TILES[tile.type];
  ctx.save();
  ctx.globalAlpha = alpha;
  if (showWork && productionWorkStatuses(state).get(tile) === 'inactive') ctx.filter = 'grayscale(.75) brightness(.72)';
  ctx.fillStyle = DEFAULT_GROUND;
  ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
  if (tile.type === 'weg') {
    drawRoadTile(tile, x, y);
    ctx.restore();
  } else
  if (images[tile.type]) {
    ctx.drawImage(images[tile.type], x + 7, y + 7, TILE - 14, TILE - 14);
    ctx.strokeStyle = 'rgba(0,0,0,.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, TILE, TILE);
  } else {
    if (LAND_TYPES.includes(tile.type)) {
      drawTerrain(tile.type, x, y);
    } else if (tileArt[tile.type]) {
      ctx.drawImage(tileArt[tile.type], x + 7, y + 7, TILE - 14, TILE - 14);
    } else if (def.icon) {
      ctx.font = `${TILE * 0.5}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#000';
      ctx.fillText(def.icon, x + TILE / 2, y + TILE / 2);
    }
    ctx.strokeStyle = 'rgba(53,66,39,.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
  }
  if (showOwners && tile.type !== 'banditen') {
    const color = tile.owner === 'bot' ? 'rgba(255,119,119,.35)' :
      tile.owner == null || tile.owner === 'player' ? 'rgba(82,201,255,.35)' : null;
    if (color) {
      ctx.fillStyle = color;
      ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
    }
  }
  if (tile.type !== 'banditen') {
    ctx.beginPath();
    ctx.moveTo(x + TILE - 24, y + TILE - 4);
    ctx.lineTo(x + TILE - 4, y + TILE - 24);
    ctx.lineTo(x + TILE - 4, y + TILE - 4);
    ctx.closePath();
    ctx.fillStyle = RARITY[tileRarity(tile)].color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(25,35,25,.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawMovementLock(tile) {
  const x = tile.x * TILE + 6, y = tile.y * TILE + TILE - 30;
  ctx.save();
  ctx.fillStyle = 'rgba(15,30,25,.85)';
  ctx.fillRect(x - 2, y - 2, 26, 28);
  ctx.strokeStyle = '#ffe09a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x + 11, y + 9, 6, Math.PI, 0);
  ctx.lineTo(x + 17, y + 13);
  ctx.moveTo(x + 5, y + 9);
  ctx.lineTo(x + 5, y + 13);
  ctx.stroke();
  ctx.fillStyle = '#ffe09a';
  ctx.fillRect(x + 2, y + 11, 18, 13);
  ctx.fillStyle = '#3a3528';
  ctx.fillRect(x + 10, y + 15, 3, 5);
  ctx.restore();
}

function drawWorkStatus(tile, status) {
  const x = (tile.x + 0.5) * TILE, y = tile.y * TILE + TILE - 17;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.fillStyle = status === 'active' ? '#15733f' : '#9a5800';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 19px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(status === 'active' ? '✓' : '!', x, y + 1);
  ctx.restore();
}

function drawLogisticLinks() {
  if (!selected) return;
  const targets = [];
  if (selected.type === 'lager') {
    targets.push(...Object.values(state.tiles).filter(tile =>
      (tile.owner || 'player') === 'player' &&
      ['windmuehle', 'brauerei'].includes(tile.type) &&
      logisticPathToLager(state, tile, 'player', selected)));
  } else if (['windmuehle', 'brauerei'].includes(selected.type)) {
    targets.push(selected);
  }
  for (const tile of targets) {
    if ((tile.owner || 'player') !== 'player') continue;
    const path = selected.type === 'lager'
      ? logisticPathToLager(state, tile, 'player', selected)
      : logisticPathToLager(state, tile);
    if (!path?.length) continue;
    ctx.save();
    ctx.strokeStyle = '#62ef9c';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    path.forEach((point, index) => {
      const cx = (point.x + 0.5) * TILE, cy = (point.y + 0.5) * TILE;
      if (!index) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    const lager = path.at(-1);
    ctx.fillStyle = 'rgba(76,220,112,.26)';
    ctx.fillRect(lager.x * TILE + 3, lager.y * TILE + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = '#55f58d';
    ctx.lineWidth = 5;
    ctx.strokeRect(lager.x * TILE + 5, lager.y * TILE + 5, TILE - 10, TILE - 10);
    ctx.restore();
  }
}

function drawShield(tile, permanent = false) {
  const x = tile.x * TILE + TILE - 32, y = tile.y * TILE + 4;
  ctx.beginPath();
  ctx.moveTo(x + 14, y);
  ctx.lineTo(x + 27, y + 5);
  ctx.lineTo(x + 26, y + 17);
  ctx.quadraticCurveTo(x + 24, y + 24, x + 14, y + 30);
  ctx.quadraticCurveTo(x + 4, y + 24, x + 2, y + 17);
  ctx.lineTo(x + 1, y + 5);
  ctx.closePath();
  ctx.fillStyle = permanent ? '#b9790d' : '#20659d';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 14, y + 7);
  ctx.lineTo(x + 14, y + 21);
  ctx.moveTo(x + 8, y + 14);
  ctx.lineTo(x + 20, y + 14);
  ctx.stroke();
}

function drawBanditArrow(tile) {
  const dx = tile.target.x - tile.x, dy = tile.target.y - tile.y;
  const length = Math.hypot(dx, dy), ux = dx / length, uy = dy / length;
  const cx = (tile.x + 0.5) * TILE, cy = (tile.y + 0.5) * TILE;
  const x = cx + dx * TILE * 0.47, y = cy + dy * TILE * 0.47;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + dx * TILE * 0.19, cy + dy * TILE * 0.19);
  ctx.lineTo(x - ux * 7, y - uy * 7);
  ctx.strokeStyle = '#251013';
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.strokeStyle = '#ffdf76';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - ux * 17 - uy * 8, y - uy * 17 + ux * 8);
  ctx.lineTo(x - ux * 17 + uy * 8, y - uy * 17 - ux * 8);
  ctx.closePath();
  ctx.fillStyle = '#ffdf76';
  ctx.fill();
  ctx.strokeStyle = '#251013';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawBadge(cx, cy, text, color, scale = 1) {
  ctx.font = `bold ${Math.round(15 * scale)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 14 * scale, h = 22 * scale;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.85)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fillText(text, cx, cy + 1);
}

function drawMovePath(points, swap) {
  const centers = points.map(p => [(p.x + 0.5) * TILE, (p.y + 0.5) * TILE]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [width, color] of [[12, 'rgba(20,30,25,.7)'], [6, '#ffe27a']]) {
    ctx.beginPath();
    ctx.moveTo(...centers[0]);
    for (const c of centers.slice(1)) ctx.lineTo(...c);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(width === 6 ? [14, 10] : []);
    ctx.lineDashOffset = -performance.now() / 40;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  const arrow = (from, to) => {
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const tip = [to[0] - Math.cos(angle) * TILE * 0.18, to[1] - Math.sin(angle) * TILE * 0.18];
    ctx.beginPath();
    ctx.moveTo(...tip);
    ctx.lineTo(tip[0] - Math.cos(angle - 0.5) * 22, tip[1] - Math.sin(angle - 0.5) * 22);
    ctx.lineTo(tip[0] - Math.cos(angle + 0.5) * 22, tip[1] - Math.sin(angle + 0.5) * 22);
    ctx.closePath();
    ctx.fillStyle = '#ffe27a';
    ctx.strokeStyle = 'rgba(20,30,25,.8)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fill();
  };
  const segments = centers.filter((c, i) => i === 0 || c[0] !== centers[i - 1][0] || c[1] !== centers[i - 1][1]);
  if (segments.length > 1) arrow(segments[segments.length - 2], segments[segments.length - 1]);
  if (swap && segments.length > 1) arrow(segments[1], segments[0]);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
}

function drawGrid(origin) {
  ctx.strokeStyle = 'rgba(255,255,255,.25)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= state.size; i++) {
    ctx.beginPath();
    ctx.moveTo((origin.x + i) * TILE, origin.y * TILE);
    ctx.lineTo((origin.x + i) * TILE, (origin.y + state.size) * TILE);
    ctx.moveTo(origin.x * TILE, (origin.y + i) * TILE);
    ctx.lineTo((origin.x + state.size) * TILE, (origin.y + i) * TILE);
    ctx.stroke();
  }
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4;
  ctx.strokeRect(origin.x * TILE, origin.y * TILE, state.size * TILE, state.size * TILE);
}

const CLUSTER_COLORS = { korn: '#ffdf31', holz: '#48e477', gold: '#c87aff', werkzeug: '#ff944d', forschung: '#53d9ff', eisen: '#d2d7e0' };
let clusterKey = '', clusterEdges = [];
function drawProductionClusters(tiles) {
  const currentKey = tiles.map(tile => `${tile.id}:${tile.type}:${tile.x},${tile.y}`).join('|');
  if (clusterKey !== currentKey) {
    clusterKey = currentKey;
    const edges = new Map();
    const addEdge = (x, y, horizontal, resource) => {
      const key = `${x},${y},${horizontal}`;
      if (!edges.has(key)) edges.set(key, { x, y, horizontal, resources: new Set() });
      edges.get(key).resources.add(resource);
    };
    for (const cluster of productionClusters(state)) {
      const cells = new Set(cluster.tiles.map(tile => `${tile.x},${tile.y}`));
      for (const tile of cluster.tiles) {
        const { x, y } = tile;
        if (!cells.has(`${x},${y - 1}`)) addEdge(x, y, true, cluster.resource);
        if (!cells.has(`${x + 1},${y}`)) addEdge(x + 1, y, false, cluster.resource);
        if (!cells.has(`${x},${y + 1}`)) addEdge(x, y + 1, true, cluster.resource);
        if (!cells.has(`${x - 1},${y}`)) addEdge(x, y, false, cluster.resource);
      }
    }
    clusterEdges = [...edges.values()];
  }
  ctx.save();
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const { x, y, horizontal, resources } of clusterEdges) {
    const colors = [...resources];
    colors.forEach((resource, i) => {
      const offset = (i - (colors.length - 1) / 2) * 5;
      ctx.strokeStyle = CLUSTER_COLORS[resource];
      ctx.beginPath();
      ctx.moveTo(x * TILE + (horizontal ? 0 : offset), y * TILE + (horizontal ? offset : 0));
      ctx.lineTo((x + (horizontal ? 1 : 0)) * TILE + (horizontal ? 0 : offset), (y + (horizontal ? 0 : 1)) * TILE + (horizontal ? offset : 0));
      ctx.stroke();
    });
  }
  ctx.restore();
}

let outlineCache = null;
let candidateCache = null;
function territorySignature() {
  return JSON.stringify([state.size, state.playerOrigin, state.influenceSize,
    state.bot?.x, state.bot?.y, state.bot?.size, state.territory]);
}

function territoryOutlines() {
  const signature = territorySignature();
  if (outlineCache?.state === state && outlineCache.signature === signature) return outlineCache.outlines;
  const outlines = { player: [], bot: [] };
  for (const [owner, owns] of [['player', inPlayerTerritory], ['bot', inBotTerritory]]) {
    for (const [x, y] of territoryCells(state, owner)) {
      if (!owns(state, x, y - 1)) outlines[owner].push([x, y, x + 1, y]);
      if (!owns(state, x + 1, y)) outlines[owner].push([x + 1, y, x + 1, y + 1]);
      if (!owns(state, x, y + 1)) outlines[owner].push([x, y + 1, x + 1, y + 1]);
      if (!owns(state, x - 1, y)) outlines[owner].push([x, y, x, y + 1]);
    }
  }
  outlineCache = { state, signature, outlines };
  return outlines;
}

function visibleClaimCandidates(selection) {
  const signature = `${territorySignature()}|${[...selection].join('|')}|${Object.keys(state.tiles).join('|')}|${Object.keys(state.protectedFields).join('|')}`;
  if (candidateCache?.state !== state || candidateCache.signature !== signature) {
    candidateCache = { state, signature, candidates: claimCandidates(state, 'player', selection) };
  }
  return candidateCache.candidates;
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (backgroundImage.complete && backgroundImage.naturalWidth) {
    const scale = Math.max(innerWidth / backgroundImage.naturalWidth, innerHeight / backgroundImage.naturalHeight);
    const width = backgroundImage.naturalWidth * scale;
    const height = backgroundImage.naturalHeight * scale;
    ctx.drawImage(backgroundImage, (innerWidth - width) / 2, (innerHeight - height) / 2, width, height);
    ctx.fillStyle = 'rgba(0, 20, 28, .12)';
    ctx.fillRect(0, 0, innerWidth, innerHeight);
  } else {
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, innerWidth, innerHeight);
  }
  ctx.translate(innerWidth / 2, innerHeight / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  const origin = worldOrigin(state);
  ctx.fillStyle = 'rgba(37, 91, 47, .12)';
  ctx.fillRect(origin.x * TILE, origin.y * TILE, state.size * TILE, state.size * TILE);
  if (moveMode || TILES[state.hand]) drawGrid(origin);

  const tiles = Object.values(state.tiles);
  const townHallCount = tiles.filter(t => t.type === 'rathaus' && t.owner !== 'bot').length;
  const animNow = performance.now();
  moveAnims = moveAnims.filter(a => animNow - a.start < a.duration);
  const animated = [];
  for (const t of tiles) {
    const pos = animatedPosition(t, animNow);
    if (pos) { animated.push([t, pos]); continue; }
    drawTile(t, t.x * TILE, t.y * TILE);
    if (t.type === 'weg' && showRoadLines) {
      ctx.strokeStyle = 'rgba(92,66,43,.48)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const cx = (t.x + 0.5) * TILE, cy = (t.y + 0.5) * TILE;
      ctx.moveTo(cx, cy);
      for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
        if (tileAt(state, t.x + dx, t.y + dy)?.type === 'weg') {
          ctx.moveTo(cx, cy);
          ctx.lineTo((t.x + dx + 0.5) * TILE, (t.y + dy + 0.5) * TILE);
        }
      }
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
    if (t.type === 'banditen') {
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${TILE * 0.22}px sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(`⚔${t.charges}`, t.x * TILE + 6, t.y * TILE + 4);
    }
    const partners = displayPartners(t).length;
    const supply = SUPPLY_CHAINS[t.type] ? tileProduction(state, t).supply : null;
    if (partners || supply) {
      ctx.fillStyle = supply && !supply.active ? '#ff8a65' : '#ffd54f';
      ctx.font = `bold ${TILE * 0.22}px sans-serif`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(supply && !supply.active ? `⚠${supply.count}/${supply.required}` : `×${partners}`, t.x * TILE + 6, t.y * TILE + 4);
    }
    if (JOKERS[state.hand] && !['joker_gebiet', 'joker_slot'].includes(state.hand) && inPlayerTerritory(state, t.x, t.y) && t.owner !== 'bot' && t.type !== 'banditen' &&
        (state.hand === 'joker_schutz' ? !state.protectedFields[`${t.x},${t.y}`] :
          (state.hand !== 'joker_loeschen' || tiles.length > 1) && (t.type !== 'rathaus' || townHallCount > 1))) {
      ctx.strokeStyle = '#d39cff';
      ctx.lineWidth = 4;
      ctx.strokeRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }

  for (const [t, pos] of animated) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.5)';
    ctx.shadowBlur = 16;
    drawTile(t, pos.x * TILE, pos.y * TILE);
    ctx.restore();
  }

  if (showGrid || (TILES[state.hand] && state.hand !== 'banditen')) {
    const categoryLabels = { landschaft: 'La', industrie: 'In', siedlung: 'Si', verteidigung: 'Ve' };
    for (const [x, y] of territoryCells(state)) {
      if (tileAt(state, x, y)) continue;
      const slots = fieldSlots(state, x, y);
      if (!slots?.length) continue;
      const label = slots.map(slot => {
        const tile = TILES[slot];
        return tile ? tile.icon || tile.name.slice(0, 2) : categoryLabels[slot] || '?';
      }).join(' ');
      drawBadge((x + 0.5) * TILE, (y + 0.82) * TILE, label, 'rgba(20,35,45,.8)', 0.65);
    }
  }

  if (roadBuildMode && roadBuildMode.points.length) {
    ctx.strokeStyle = '#fff2a8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = 0; i < roadBuildMode.points.length; i++) {
      const point = roadBuildMode.points[i];
      const cx = (point.x + 0.5) * TILE, cy = (point.y + 0.5) * TILE;
      if (!i) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  if (roadBuildMode) {
    const candidates = roadBuildCandidates(state, roadBuildMode.points, state.handRarity);
    for (const { x, y } of candidates) {
      ctx.fillStyle = 'rgba(255,220,80,.58)';
      ctx.fillRect(x * TILE + 4, y * TILE + 4, TILE - 8, TILE - 8);
      ctx.strokeStyle = '#ffe36b';
      ctx.lineWidth = 4;
      ctx.strokeRect(x * TILE + 6, y * TILE + 6, TILE - 12, TILE - 12);
    }
  }

  for (const [x, y] of availablePlacementSlots(state)) {
    const special = state.specialSlots?.[`${x},${y}`];
    ctx.fillStyle = special ? 'rgba(255,205,70,.55)' : 'rgba(120,205,255,.4)';
    ctx.fillRect(x * TILE + 3, y * TILE + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = special ? '#fff3c4' : '#dcf5ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(x * TILE + 5, y * TILE + 5, TILE - 10, TILE - 10);
    if (special) drawBadge((x + 0.5) * TILE, (y + 0.5) * TILE, '✨ +', '#7a5200');
  }

  if (state.hand === 'joker_schutz' || state.hand === 'joker_slot') {
    for (let x = origin.x; x < origin.x + state.size; x++) for (let y = origin.y; y < origin.y + state.size; y++) {
      if (!inPlayerTerritory(state, x, y) || tileAt(state, x, y) ||
          state.hand === 'joker_schutz' ? state.protectedFields[`${x},${y}`] : false) continue;
      ctx.fillStyle = 'rgba(177,115,230,.22)';
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      ctx.strokeStyle = 'rgba(211,156,255,.7)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
    }
  }

  if (claimSelection || state.hand === 'joker_gebiet') {
    const selection = new Set((claimSelection || []).map(field => `${field.x},${field.y}`));
    for (const { x, y } of visibleClaimCandidates(selection)) {
      ctx.fillStyle = 'rgba(255,215,90,.25)';
      ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
      ctx.strokeStyle = 'rgba(255,230,130,.8)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
    }
    for (const field of claimSelection || []) {
      ctx.fillStyle = 'rgba(255,195,40,.55)';
      ctx.fillRect(field.x * TILE, field.y * TILE, TILE, TILE);
    }
  }

  const visibleGuards = moveMode ?
    Object.values(previewSimulation()?.sim.tiles || state.tiles).filter(t => t.type === 'wachturm') :
    selected?.type === 'wachturm' && !state.hand ? [selected] : [];
  for (const guard of visibleGuards) {
    const radius = guardRadius(guard);
    const minX = Math.max(origin.x, guard.x - radius);
    const minY = Math.max(origin.y, guard.y - radius);
    const maxX = Math.min(origin.x + state.size - 1, guard.x + radius);
    const maxY = Math.min(origin.y + state.size - 1, guard.y + radius);
    ctx.fillStyle = isActiveGuard(guard) ? 'rgba(80, 175, 255, .18)' : 'rgba(255, 190, 80, .18)';
    ctx.fillRect(minX * TILE, minY * TILE, (maxX - minX + 1) * TILE, (maxY - minY + 1) * TILE);
    ctx.strokeStyle = isActiveGuard(guard) ? '#63c7ff' : '#ffc45e';
    ctx.lineWidth = 4;
    ctx.strokeRect(minX * TILE, minY * TILE, (maxX - minX + 1) * TILE, (maxY - minY + 1) * TILE);
  }

  if (moveMode) {
    for (const slot of Object.keys(state.specialSlots || {})) {
      const [sx, sy] = slot.split(',').map(Number);
      if (tileAt(state, sx, sy) || moveMode.moves.some(t => t.x === sx && t.y === sy)) continue;
      ctx.strokeStyle = 'rgba(255,214,90,.75)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(sx * TILE + 6, sy * TILE + 6, TILE - 12, TILE - 12);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,214,90,.85)';
      ctx.font = `bold ${TILE * 0.3}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('+', sx * TILE + TILE / 2, sy * TILE + TILE / 2);
    }

    const free = (state.freeMoves || 0) > 0;
    for (const g of moveMode.moves) {
      const x = g.x * TILE, y = g.y * TILE;
      const afford = free || state.gold >= g.cost;
      const chosen = movePreview === g;
      ctx.fillStyle = !afford ? 'rgba(70,70,70,.5)' : g.special ? 'rgba(255,205,70,.8)' : 'rgba(120,205,255,.34)';
      ctx.fillRect(x + 3, y + 3, TILE - 6, TILE - 6);
      ctx.strokeStyle = !afford ? 'rgba(190,190,190,.45)' : g.special ? '#fff3c4' : 'rgba(225,245,255,.8)';
      ctx.lineWidth = chosen ? 5 : 2;
      ctx.strokeRect(x + 5, y + 5, TILE - 10, TILE - 10);
      if (g.special) {
        ctx.fillStyle = afford ? '#5a3d05' : 'rgba(255,255,255,.6)';
        ctx.font = `bold ${TILE * 0.3}px sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('+', x + TILE / 2, y + TILE * 0.3);
      }
      if (!chosen) drawBadge(x + TILE / 2, y + TILE * (g.special ? 0.68 : 0.5), free ? 'Frei' : `${g.cost}🪙`, afford ? '#173a4d' : '#555');
    }
    for (const swap of moveMode.swaps) {
      const afford = free || state.gold >= swap.cost;
      ctx.strokeStyle = afford ? '#c79bff' : 'rgba(190,190,190,.5)';
      ctx.lineWidth = 4;
      ctx.setLineDash([6, 5]);
      ctx.strokeRect(swap.x * TILE + 4, swap.y * TILE + 4, TILE - 8, TILE - 8);
      ctx.setLineDash([]);
      if (movePreview !== swap) drawBadge(swap.x * TILE + TILE / 2, swap.y * TILE + TILE * 0.78, free ? '🔁 Frei' : `🔁 ${swap.cost}🪙`, afford ? '#4b2a6b' : '#555');
    }

    const tile = moveMode.tile;
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 220);
    ctx.strokeStyle = `rgba(255,235,59,${pulse})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(tile.x * TILE + 3, tile.y * TILE + 3, TILE - 6, TILE - 6);

    const simulation = previewSimulation();
    if (simulation) {
      const points = movePreview.kind === 'swap' ? [tile, movePreview] : movePreview.path || movePath(tile, movePreview);
      drawMovePath(points, movePreview.kind === 'swap');
      if (movePreview.kind === 'move') {
        ctx.fillStyle = 'rgba(20,30,25,.45)';
        ctx.fillRect(tile.x * TILE, tile.y * TILE, TILE, TILE);
        const x = movePreview.x * TILE, y = movePreview.y * TILE;
        drawTile(simulation.copies.get(tile), x, y, 0.88);
        ctx.strokeStyle = '#fff6b0';
        ctx.lineWidth = 4;
        ctx.strokeRect(x + 4, y + 4, TILE - 8, TILE - 8);
      }
      const cx = (movePreview.x + 0.5) * TILE, cy = (movePreview.y + 0.5) * TILE;
      drawBadge(cx, movePreview.y * TILE - 2, free ? '🧭 Frei' : `${movePreview.cost}🪙`, canPayMove(state, movePreview.cost) ? '#7a5200' : '#8a2020', 1.25);
      for (const buff of previewBuffs()) {
        const bx = buff.tile.x * TILE, by = buff.tile.y * TILE;
        ctx.fillStyle = buff.gain ? 'rgba(71,210,105,.22)' : 'rgba(230,70,60,.25)';
        ctx.fillRect(bx + 2, by + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = buff.gain ? '#6cff91' : '#ff6b5e';
        ctx.lineWidth = 4;
        ctx.strokeRect(bx + 6, by + 6, TILE - 12, TILE - 12);
        ctx.beginPath();
        ctx.arc(bx + 18, by + 18, 11, 0, Math.PI * 2);
        ctx.fillStyle = buff.gain ? '#1c5635' : '#6b1d17';
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(buff.gain ? '↑' : '↓', bx + 18, by + 18);
      }
    }
  }

  const now = performance.now();
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i], p = (now - f.start) / FLASH_MS;
    if (p >= 1) { flashes.splice(i, 1); continue; }
    const pulse = Math.sin(p * Math.PI * 3) ** 2 * (1 - p);
    ctx.fillStyle = `rgba(255,255,200,${0.85 * pulse})`;
    ctx.fillRect(f.x * TILE, f.y * TILE, TILE, TILE);
    ctx.strokeStyle = `rgba(255,235,59,${1 - p})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(f.x * TILE + 3, f.y * TILE + 3, TILE - 6, TILE - 6);
    ctx.fillStyle = `rgba(255,255,255,${1 - p})`;
    ctx.font = `bold ${TILE * 0.3}px sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`+${f.value}/10s`, (f.x + 0.5) * TILE, (f.y + 0.5) * TILE - p * TILE * 0.4);
  }

  if (selected && !state.hand) {
    for (const b of displayPartners(selected)) {
      ctx.fillStyle = 'rgba(255,152,0,.35)';
      ctx.fillRect(b.x * TILE, b.y * TILE, TILE, TILE);
      ctx.strokeStyle = '#ff9800';
      ctx.lineWidth = 4;
      ctx.strokeRect(b.x * TILE + 2, b.y * TILE + 2, TILE - 4, TILE - 4);
    }
    ctx.strokeStyle = '#ffeb3b';
    ctx.lineWidth = 4;
    ctx.strokeRect(selected.x * TILE, selected.y * TILE, TILE, TILE);
  }
  if (selectedField && !state.hand && !moveMode && !claimSelection) {
    ctx.strokeStyle = '#ffeb3b';
    ctx.lineWidth = 4;
    ctx.strokeRect(selectedField.x * TILE, selectedField.y * TILE, TILE, TILE);
  }

  for (const tile of tiles) if (tile.type === 'banditen' && tile.target) drawBanditArrow(tile);
  if ((selected || activeFilter) && !state.hand) {
    const related = selected ? new Set([selected, ...displayPartners(selected)]) : new Set();
    const matches = activeFilter ? tiles.filter(tile => matchesTileFilter(tile, activeFilter)) : [];
    for (const tile of matches) related.add(tile);
    const target = selected?.type === 'banditen' ? selected.target : null;
    ctx.fillStyle = 'rgba(85,85,85,.82)';
    for (const tile of tiles) {
      if (!related.has(tile) && !(target && tile.x === target.x && tile.y === target.y)) {
        ctx.fillRect(tile.x * TILE, tile.y * TILE, TILE, TILE);
      }
    }
    if (activeFilter) {
      ctx.strokeStyle = '#ffeb3b';
      ctx.lineWidth = 4;
      for (const tile of matches) ctx.strokeRect(tile.x * TILE, tile.y * TILE, TILE, TILE);
    }
    if (target) {
      ctx.fillStyle = 'rgba(255,35,35,.48)';
      ctx.fillRect(target.x * TILE, target.y * TILE, TILE, TILE);
      ctx.strokeStyle = '#ff3838';
      ctx.lineWidth = 5;
      ctx.strokeRect(target.x * TILE + 2, target.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  if (showClusters) drawProductionClusters(tiles);
  if (showWork) drawLogisticLinks();
  if (showWork) {
    for (const [tile, status] of productionWorkStatuses(state)) {
      drawWorkStatus(animatedPosition(tile, animNow) || tile, status);
    }
  }
  if (showShields) {
    for (const field of Object.keys(state.protectedFields)) {
      const [x, y] = field.split(',').map(Number);
      drawShield({ x, y }, true);
    }
    for (const tile of tiles) if (hasTileProtection(tile) && !state.protectedFields[`${tile.x},${tile.y}`]) drawShield(animatedPosition(tile, animNow) || tile, true);
  }
  if (showLocks) {
    for (const tile of tiles) {
      if (tile.type === 'banditen' || hasTileProtection(tile) || isBanditAdjacent(state, tile)) {
        drawMovementLock(animatedPosition(tile, animNow) || tile);
      }
    }
  }
  if (showGrid && !moveMode && !TILES[state.hand]) drawGrid(origin);
  ctx.save();
  ctx.lineWidth = Math.max(4, 3 / cam.zoom);
  const outlines = territoryOutlines();
  for (const [owner, color] of [['player', '#52c9ff'], ['bot', '#ff7777']]) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of outlines[owner]) {
      ctx.moveTo(x1 * TILE, y1 * TILE);
      ctx.lineTo(x2 * TILE, y2 * TILE);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function frame() {
  draw();
  updateHud();
  updateUndo();
  updateCraftingPanel();
  updateQuestPanel();
  requestAnimationFrame(frame);
}

refreshTargets();
frame();
setInterval(() => {
  if (advanceQuest(state)) save();
  syncBandits();
  syncProduction();
  if (selectedField && $('field-reroll')) $('field-reroll').disabled = state.gold < fieldRerollCost(state, selectedField.x, selectedField.y);
  updateWarehouse();
  updateShopView();
  updateResearchView();
  if (claimSelection) updateClaimPanel();
  updateDevStatus();
  for (const indicator of document.querySelectorAll('.job-status')) updateJobIndicator(indicator);
}, 1000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    syncBandits();
    activeSince = null;
  } else {
    activeSince = performance.now();
    if (advanceQuest(state)) save();
    syncProduction();
  }
});
window.addEventListener('pagehide', () => { syncBandits(); activeSince = null; });
window.addEventListener('pageshow', () => {
  if (document.visibilityState === 'visible' && activeSince == null) activeSince = performance.now();
});

$('btn-full').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => toast('Vollbild nicht verfügbar'));
};
