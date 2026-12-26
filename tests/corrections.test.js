import test from 'node:test';
import assert from 'node:assert/strict';
import { carryOver } from '../Helpers/reading/corrections.js';
import { readStrokes, toldFor } from '../Helpers/reading/told.js';

const rally = (id, startSec, endSec) => ({ id, startSec, endSec });

test('a corrected winner stays with its rally when the rallies are counted anew', () => {
  const before = { rallies: [rally(0, 1, 2), rally(1, 5, 12), rally(2, 20, 26), rally(3, 40, 48), rally(4, 48.2, 55)] };
  const after = { rallies: [rally(0, 4.5, 12.4), rally(1, 20.3, 25), rally(2, 30, 34), rally(3, 40, 54.8)] };
  const match = { pointCorrections: { 0: 'far', 1: 'near', 2: 'far', 3: 'far', 4: 'near' } };
  // the first is gone, one is new and nobody said anything about it, and of two that became one the end counts
  assert.deepEqual(carryOver(match, before, after).pointCorrections, { 0: 'near', 1: 'far', 3: 'near' });
});

test('what a stroke was is kept with its second and the player, and told to the reader', () => {
  const { strokeCorrections } = readStrokes([{ t: 61.7333, by: 'near', name: 'lift', hand: 'backhand' }, { t: 12, by: 'far', hand: 'round' }], { '61.90:far': { name: 'drop', hand: null } });
  assert.deepEqual(strokeCorrections, { '61.90:far': { name: 'drop', hand: null }, '61.73:near': { name: 'lift', hand: 'backhand' }, '12.00:far': { name: null, hand: 'round' } });
  assert.deepEqual(toldFor({ playerSide: 'far', strokeCorrections }, { aboutRallies: false }).strokes, [
    { t: 12, by: 'far', name: null, hand: 'round' }, { t: 61.73, by: 'near', name: 'lift', hand: 'backhand' }, { t: 61.9, by: 'far', name: 'drop', hand: null },
  ]);
  // said again about the same hit, which was read a picture later this time; and taken back
  assert.deepEqual(readStrokes([{ t: 61.77, by: 'near', name: 'push' }], strokeCorrections).strokeCorrections['61.77:near'], { name: 'push', hand: null });
  assert.equal(readStrokes([{ t: 61.77, by: 'near', name: 'push' }], strokeCorrections).strokeCorrections['61.73:near'], undefined);
  assert.deepEqual(readStrokes([{ t: 12.03, by: 'far' }, { t: 61.7, by: 'near' }], strokeCorrections).strokeCorrections, { '61.90:far': { name: 'drop', hand: null } });
  for (const wrong of [null, [], [{ t: 'x', by: 'near', name: 'lift' }], [{ t: 1, by: 'me', name: 'lift' }], [{ t: 1, by: 'near', name: 'banana' }], [{ t: 1, by: 'near', hand: 'left' }], [null]]) {
    assert.ok(readStrokes(wrong).error, JSON.stringify(wrong));
  }
});

test('the first reading of a video changes nothing', () => {
  assert.deepEqual(carryOver({ pointCorrections: { 2: 'near' } }, null, { rallies: [] }), { pointCorrections: { 2: 'near' }, scoring: {} });
});

test('a score that somebody gave stays with its rally; of two that became one the start counts', () => {
  const before = { rallies: [rally(0, 5, 12), rally(1, 20, 26), rally(2, 40, 48), rally(3, 48.2, 55)] };
  const after = { rallies: [rally(0, 1, 3), rally(1, 5.2, 12.4), rally(2, 40, 54.8)] };
  const match = { pointCorrections: {}, scoring: { zero: true, scores: { 0: [3, 2], 2: [14, 16], 3: [14, 17] } } };
  assert.deepEqual(carryOver(match, before, after).scoring, { zero: true, scores: { 1: [3, 2], 2: [14, 16] } });
});
