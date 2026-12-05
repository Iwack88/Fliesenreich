export * from '../src/logic.js';
import { newState as createState } from '../src/logic.js';

// Keep existing tests focused on their mechanic; slot behavior has dedicated integration tests.
export function newState(...args) {
  const state = createState(...args);
  state.tileSlots = {};
  state.bot.tileSlots = {};
  return state;
}
