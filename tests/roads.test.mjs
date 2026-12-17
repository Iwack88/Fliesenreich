import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addTile, deleteConnectedRoads, logisticNetworkConnected, logisticPathToLager, migrateState, newState, placeRoadRoute, productionWorkStatuses, roadBuildCandidates, productionRates, roadSegmentLimit, roadRouteLength, storageCapacity, tileProduction, updateProduction, useJoker } from '../src/logic.js';

test('road cards have rarity segment limits and place orthogonal routes', () => {
  const state = newState();
  state.tiles = {};
  assert.equal(roadSegmentLimit('common'), 3);
  assert.equal(roadSegmentLimit('uncommon'), 4);
  assert.equal(roadSegmentLimit('rare'), 5);
  assert.equal(roadSegmentLimit('epic'), 6);
  const points = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 1 }];
  assert.equal(roadRouteLength(points), 3);
  const placed = placeRoadRoute(state, points, 'common');
  assert.equal(placed.length, 4);
  assert.equal(state.tiles['0,0'].type, 'weg');
  assert.equal(state.tiles['2,1'].type, 'weg');
});

test('roads cannot cover existing buildings and routes stop at field limits', () => {
  const state = newState();
  state.tiles = {};
  addTile(state, 'haus', 1, 0);
  assert.equal(placeRoadRoute(state, [{ x: 0, y: 0 }, { x: 1, y: 0 }], 'common'), null);
  assert.equal(placeRoadRoute(state, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }], 'common'), null);
});

test('road build highlights only free orthogonal neighbors after the start point', () => {
  const state = newState();
  state.tiles = {};
  addTile(state, 'haus', 1, 0);
  const candidates = roadBuildCandidates(state, [{ x: 0, y: 0 }], 'common');
  assert.deepEqual(candidates.sort((a,b) => a.x-b.x || a.y-b.y),
    [{ x: -1, y: 0 }, { x: 0, y: -1 }, { x: 0, y: 1 }]);
});

test('one road segment can be deleted normally and connected roads as a special joker', () => {
  const state = newState();
  state.tiles = {};
  for (const [x, y] of [[0, 0], [1, 0], [2, 0]]) addTile(state, 'weg', x, y);
  state.hand = 'joker_loeschen';
  assert.equal(useJoker(state, 1, 0).kind, 'deleted');
  assert.equal(state.tiles['1,0'], undefined);
  assert.equal(state.tiles['0,0'].type, 'weg');
  assert.equal(state.tiles['2,0'].type, 'weg');
  state.hand = 'joker_loesch_strasse';
  assert.equal(useJoker(state, 0, 0).kind, 'road_deleted');
  assert.equal(state.tiles['0,0'], undefined);
  assert.equal(state.tiles['2,0'].type, 'weg');
  assert.equal(deleteConnectedRoads(state, 2, 0).length, 1);
});

test('legacy storage tiles migrate to one lager with global storage bonus', () => {
  const state = newState();
  state.tiles = {};
  addTile(state, 'lagerhalle', 0, 0);
  addTile(state, 'kornlager', 1, 0);
  addTile(state, 'goldlager', 2, 0);
  const loaded = JSON.parse(JSON.stringify(state));
  migrateState(loaded);
  assert.equal(Object.values(loaded.tiles).every(tile => tile.type === 'lager'), true);
  const caps = storageCapacity(loaded);
  assert.equal(caps.holz, 130);
  assert.equal(caps.korn, 130);
  assert.equal(caps.gold, 330);
  assert.equal(caps.bier, 130);
});

test('windmill and brewery require a road connected lager and brewery consumes corn', () => {
  const state = newState();
  state.tiles = {};
  state.specialSlots = {};
  const fields = [addTile(state, 'feld', -1, 0), addTile(state, 'feld', -1, 1), addTile(state, 'feld', 0, 1)];
  const mill = addTile(state, 'windmuehle', 0, 0);
  const brewery = addTile(state, 'brauerei', 2, 1);
  const lager = addTile(state, 'lager', 3, 1);
  state.resources.korn = 20;
  assert.equal(logisticNetworkConnected(state, mill), false);
  assert.equal(logisticNetworkConnected(state, brewery), false);
  placeRoadRoute(state, [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }], 'epic');
  assert.equal(logisticNetworkConnected(state, mill), true);
  assert.equal(logisticNetworkConnected(state, brewery), true);
  const beforeCorn = state.resources.korn;
  state.productionAt = 0;
  updateProduction(state, 10000);
  assert.equal(state.resources.korn, beforeCorn + 1);
  assert.equal(state.resources.bier, 2);
  assert.ok(fields.every(field => field.type === 'feld'));
});

test('logistic path highlights lager and missing supplier buildings are inactive', () => {
  const state = newState();
  state.tiles = {};
  const mill = addTile(state, 'windmuehle', 0, 0);
  addTile(state, 'feld', -1, 0);
  addTile(state, 'weg', 1, 0);
  addTile(state, 'lager', 2, 0);
  assert.deepEqual(logisticPathToLager(state, mill), [
    { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 },
  ]);
  assert.equal(productionWorkStatuses(state).get(mill), 'inactive');

  addTile(state, 'feld', 0, 1);
  assert.equal(productionWorkStatuses(state).get(mill), 'active');
});

test('logistic path can be restricted to the selected lager', () => {
  const state = newState();
  state.tiles = {};
  const mill = addTile(state, 'windmuehle', 0, 0);
  addTile(state, 'weg', 1, 0);
  const first = addTile(state, 'lager', 2, 0);
  addTile(state, 'weg', 0, 1);
  const second = addTile(state, 'lager', 0, 2);
  assert.deepEqual(logisticPathToLager(state, mill, 'player', first),
    [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }]);
  assert.deepEqual(logisticPathToLager(state, mill, 'player', second),
    [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }]);
});
