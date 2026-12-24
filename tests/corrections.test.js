import test from 'node:test';
import assert from 'node:assert/strict';
import { carryOver } from '../Helpers/reading/corrections.js';

const rally = (id, startSec, endSec, shots = []) => ({ id, startSec, endSec, shots });
const shot = (timeSec, player, idx) => ({ timeSec, player, idx });

test('a corrected winner stays with its rally when the rallies are counted anew', () => {
  const before = { rallies: [rally(0, 1, 2), rally(1, 5, 12), rally(2, 20, 26), rally(3, 40, 48), rally(4, 48.2, 55)] };
  const after = { rallies: [rally(0, 4.5, 12.4), rally(1, 20.3, 25), rally(2, 30, 34), rally(3, 40, 54.8)] };
  const match = { pointCorrections: { 0: 'far', 1: 'near', 2: 'far', 3: 'far', 4: 'near' }, strokeCorrections: {} };
  // the first is gone, one is new and nobody said anything about it, and of two that became one the end counts
  assert.deepEqual(carryOver(match, before, after).pointCorrections, { 0: 'near', 1: 'far', 3: 'near' });
});

test('a corrected shot stays with the moment and the player', () => {
  const before = { rallies: [rally(0, 0, 9, [shot(1, 'near', 0), shot(2.1, 'far', 1), shot(3.2, 'near', 2)])] };
  const after = { rallies: [rally(0, 0, 1.5, [shot(1.02, 'near', 0)]), rally(1, 2, 9, [shot(2.0, 'far', 0), shot(3.2, 'far', 1)])] };
  const match = { pointCorrections: {}, strokeCorrections: { '0:0': 'short serve', '0:1': 'lift', '0:2': 'smash', '7:1': 'drop' } };
  assert.deepEqual(carryOver(match, before, after).strokeCorrections, { '0:0': 'short serve', '1:0': 'lift' });
});

test('the first reading of a video changes nothing', () => {
  const match = { pointCorrections: { 2: 'near' }, strokeCorrections: {} };
  assert.deepEqual(carryOver(match, null, { rallies: [] }), { pointCorrections: { 2: 'near' }, strokeCorrections: {}, scoring: {} });
});

test('a score that somebody gave stays with its rally; of two that became one the start counts', () => {
  const before = { rallies: [rally(0, 5, 12), rally(1, 20, 26), rally(2, 40, 48), rally(3, 48.2, 55)] };
  const after = { rallies: [rally(0, 1, 3), rally(1, 5.2, 12.4), rally(2, 40, 54.8)] };
  const match = { pointCorrections: {}, strokeCorrections: {}, scoring: { zero: true, scores: { 0: [3, 2], 2: [14, 16], 3: [14, 17] } } };
  assert.deepEqual(carryOver(match, before, after).scoring, { zero: true, scores: { 1: [3, 2], 2: [14, 16] } });
});
