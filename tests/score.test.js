import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlayerReport } from '../Helpers/report/playerReport.js';
import { readScoring, toldFor } from '../Helpers/reading/told.js';
import { scoreSentence } from '../Helpers/report/scoreLine.js';

test('what is said about the score is kept the way it was said, and turned for the reader', () => {
  const { scoring } = readScoring('{"zero":false,"start":[11,10],"game":2,"result":[[17,21]]}');
  assert.deepEqual(scoring, { zero: false, start: [11, 10], game: 2, result: [[17, 21]] });
  const match = { playerSide: 'far', scoring: { ...scoring, scores: { 4: [14, 16] } }, pointCorrections: { 4: 'near', 6: 'none' } };
  assert.deepEqual(toldFor(match), { zero: false, start: [10, 11], game: 2, result: [[21, 17]], scores: { 4: [16, 14] }, winners: { 4: 'near', 6: null } });
  assert.deepEqual(toldFor(match, { aboutRallies: false }), { zero: false, start: [10, 11], game: 2, result: [[21, 17]] });
  assert.deepEqual(toldFor({ playerSide: 'near', scoring: {} }), {});
});

test('a score that cannot be one is refused with a sentence', () => {
  assert.match(readScoring({ start: [11, 45] }).error, /0 to 30/);
  assert.match(readScoring({ result: [[21, 21]] }).error, /draw/);
  assert.match(readScoring({ scores: { 3: [1] } }).error, /two numbers/);
  assert.deepEqual(readScoring(undefined).scoring, {});
  assert.deepEqual(readScoring('not json').scoring, {});
  // only what is in the request changes, and a video that starts at 0-0 has no other start
  assert.deepEqual(readScoring({ zero: true }, { zero: false, start: [3, 4], result: [[21, 17]] }).scoring, { zero: true, start: null, result: [[21, 17]] });
});

test('games go to 21 or to 15, and a result has to go with that', () => {
  assert.equal(readScoring({ to: 15 }).scoring.to, 15);
  assert.equal(readScoring({ to: 11 }).scoring.to, null);
  assert.deepEqual(toldFor({ playerSide: 'near', scoring: { to: 15, result: [[15, 12]] } }), { to: 15, result: [[15, 12]] });
  for (const result of [[15, 12], [16, 14], [21, 20], [21, 19]]) assert.equal(readScoring({ to: 15, result: [result] }).error, undefined);
  for (const result of [[21, 17], [16, 15], [15, 14], [22, 20]]) assert.match(readScoring({ to: 15, result: [result] }).error, /to 15 cannot end/);
  for (const result of [[21, 19], [20, 22], [30, 29]]) assert.equal(readScoring({ to: 21, result: [result] }).error, undefined);
  assert.match(readScoring({ to: 21, result: [[15, 12]] }).error, /to 21 cannot end 15–12/);
});

test('the score is said as a fact only when it is sure', () => {
  const game = (you, them, sure = 1, over = true) => ({ you, them, sure, over, won: over ? you > them : null });
  assert.equal(scoreSentence([game(17, 21)], 'You'), 'You lost 17–21.');
  assert.equal(scoreSentence([game(21, 17), game(18, 21), game(21, 19)], 'Asha'), 'Asha won 21–17, 18–21, 21–19.');
  assert.equal(scoreSentence([game(21, 17), game(18, 21)], 'You'), 'One game each: 21–17, 18–21.');
  assert.equal(scoreSentence([game(21, 17), game(8, 5, 1, false)], 'You'), 'The score when the video ends: 21–17, 8–5.');
  assert.equal(scoreSentence([game(17, 21, 0.35)], 'You'), null);
  assert.equal(scoreSentence([], 'You'), null);
});

const point = (id, before, winner, ending = {}, over = {}) => ({
  id, game: 1, before, after: [before[0] + (winner === 'near'), before[1] + (winner === 'far')], scoreSure: 1, winner, winnerSure: 1, point: winner != null,
  server: 'near', startSec: id * 20, endSec: id * 20 + 6, sec: 6, metres: { near: 10, far: 12 }, strokes: [{}, {}, {}],
  ending: { mistake: null, kind: 'in', name: 'smash', under: false, ...ending, family: ending.name || 'smash' }, ...over,
});
const match = (over = {}) => ({ playerSide: 'far', analysisSubject: 'self', pointCorrections: { 1: 'far' }, stats: { players: [{ side: 'far', distance_m: 90 }, { side: 'near', distance_m: 90 }] }, ...over });

test('every rally comes with its score as the player sees it', () => {
  const book = { games: [{ game: 1, from: [0, 0], near: 1, far: 1, over: false, sure: 0.99 }], points: [point(0, [0, 0], 'near'), point(1, [1, 0], 'far'), point(2, [1, 1], null)] };
  const r = buildPlayerReport(match(), { book });
  assert.deepEqual(r.rallies.map((x) => [x.before, x.after, x.winner, x.winnerFrom, x.point]), [[[0, 0], [0, 1], 'them', 'score', true], [[0, 1], [1, 1], 'you', 'person', true], [[1, 1], [1, 1], null, null, false]]);
  assert.deepEqual([r.rallies[0].youRanM, r.rallies[0].theyRanM, r.rallies[0].served], [12, 10, 'them']);
  assert.deepEqual([r.score.won, r.score.lost, r.score.open, r.score.sure], [1, 1, 0, true]);         // a rally that was played again is not open
  assert.equal(r.headline, 'The score when the video ends: 1–1.');
  book.points[2].strokes = [{}];                                                                      // ... and does not count for the average length
  assert.equal(buildPlayerReport(match(), { book }).facts.averageShots, 3);
});

test('the report for the other player is the same match seen from the other side', () => {
  const book = { games: [{ game: 1, from: [0, 0], near: 2, far: 1, over: false, sure: 0.99 }], points: [point(0, [0, 0], 'near'), point(1, [1, 0], 'far'), point(2, [1, 1], 'near')] };
  const scoring = { zero: false, start: [11, 10] };                                                  // "I had 11"
  const [far, near] = ['far', 'near'].map((playerSide) => buildPlayerReport(match({ playerSide, scoring, pointCorrections: {} }), { book }));
  assert.deepEqual([far.score.won, far.score.lost, far.headline], [1, 2, 'The score when the video ends: 1–2.']);
  assert.deepEqual([near.score.won, near.score.lost, near.headline], [2, 1, 'The score when the video ends: 2–1.']);
  assert.deepEqual(far.rallies.map((x) => x.winner), ['them', 'you', 'them']);
  assert.deepEqual(near.rallies.map((x) => x.winner), ['you', 'them', 'you']);
  assert.deepEqual(['far', 'near'].map((playerSide) => toldFor({ playerSide, scoring }).start), [[10, 11], [11, 10]]);
});

test('a mistake that comes back again and again becomes a note with something to practise', () => {
  const wrong = { mistake: 'far', kind: 'net', name: 'block', under: true };
  const points = [0, 1, 2].map((i) => point(i, [i, 0], 'near', wrong)).concat([point(3, [3, 0], 'near', { mistake: 'far', kind: 'long', name: 'clear' }), point(4, [4, 0], 'far', { mistake: 'near', kind: 'net', name: 'block' })]);
  const [note, ...others] = buildPlayerReport(match({ pointCorrections: {} }), { book: { games: [], points } }).notes;
  assert.equal(note.title, 'Block into the net');
  assert.equal(note.goal, 'Fewer blocks into the net');
  assert.equal(note.text, '3 of your 4 mistakes were a block into the net. Mostly under pressure (3 of 3).');
  assert.match(note.work, /racket out in front/);
  assert.equal(others.filter((n) => n.key.startsWith('mistakes')).length, 0);
  const about = buildPlayerReport(match({ pointCorrections: {}, analysisSubject: 'other', focusLabel: 'Priya' }), { book: { games: [], points } }).notes[0];
  assert.match(about.text, /3 of Priya's 4 mistakes/);
});
