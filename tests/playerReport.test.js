import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlayerReport } from '../Helpers/report/playerReport.js';

const evenZones = { front_left: 7, front_right: 7, mid_left: 30, mid_right: 30, rear_left: 13, rear_right: 13 };

function match(over = {}, rallies = 14) {
  const each = (m) => Array.from({ length: rallies }, () => m);
  return {
    playerSide: 'near', analysisSubject: 'self', player: { name: 'Asha' }, pointCorrections: {},
    court: { report: { expected: { near: { distance_percent: 2 }, far: { distance_percent: 4 } } } },
    stats: {
      rallies: { count: rallies, seconds: rallies * 5, average_shots: 6 },
      players: [
        { side: 'near', distance_m: 120, top_speed_mps: 3, in_rallies: { distance_m: 100, distance_per_rally_m: each(7), top_speed_mps: 3, zones: evenZones } },
        { side: 'far', distance_m: 120, top_speed_mps: 3, in_rallies: { distance_m: 100, distance_per_rally_m: each(7), top_speed_mps: 3, zones: evenZones } },
      ],
    },
    ...over,
  };
}
const shotsOf = (counts) => ({
  strokeNames: 'guess',
  rallies: counts.map((n, i) => ({ id: i, startSec: i * 20, endSec: i * 20 + 5, shots: Array.from({ length: n }, () => ({})) })),
});

test('an even match claims nothing', () => {
  const r = buildPlayerReport(match(), { shots: shotsOf(Array(14).fill(6)), points: null });
  assert.deepEqual(r.notes, []);
  assert.match(r.headline, /ran about the same/);
  assert.equal(r.facts.perRallyM, 7.1);
  assert.equal(r.score.open, 14);
  assert.equal(r.strokes.trusted, false);
  assert.equal(r.outdated, false);
});

test('running more is only said when it is clearly more than the measuring error', () => {
  const m = match();
  m.stats.players[0].in_rallies.distance_m = 108;
  assert.equal(buildPlayerReport(m, { shots: shotsOf(Array(14).fill(6)), points: null }).notes.length, 0);
  m.stats.players[0].in_rallies.distance_m = 130;
  const note = buildPlayerReport(m, { shots: shotsOf(Array(14).fill(6)), points: null }).notes[0];
  assert.equal(note.key, 'ran_more');
  assert.match(note.text, /30% more than your opponent/);
  m.court.report.expected.far.distance_percent = 18;                 // a poor camera angle: the same gap proves nothing
  assert.equal(buildPlayerReport(m, { shots: shotsOf(Array(14).fill(6)), points: null }).notes.length, 0);
});

test('after a change of ends both players were measured on both halves', () => {
  const m = match({ playerSide: 'far' });
  assert.deepEqual(buildPlayerReport(m, { shots: null, points: null }).expected, { you: { distance_percent: 4 }, them: { distance_percent: 2 } });
  m.stats.ends = { changes: [312.5], alike: false };
  assert.deepEqual(buildPlayerReport(m, { shots: null, points: null }).expected, { you: { distance_percent: 3 }, them: { distance_percent: 3 } });
  m.court = null;                                                    // a match from before the camera report
  assert.deepEqual(buildPlayerReport(m, { shots: null, points: null }).expected, { you: {}, them: {} });
});

test('winners come from the person first, then from the video', () => {
  const points = { points: [{ rallyId: 0, winner: 'far', winnerFrom: 'next serve' }, { rallyId: 1, winner: 'near', winnerFrom: 'next serve' }, { rallyId: 2, winner: null }] };
  const r = buildPlayerReport(match({ pointCorrections: { 0: 'near' } }, 3), { shots: shotsOf([4, 5, 6]), points: points });
  assert.deepEqual(r.rallies.map((x) => [x.winner, x.winnerFrom]), [['you', 'person'], ['you', 'serve'], [null, null]]);
  assert.deepEqual([r.score.won, r.score.lost, r.score.open, r.score.known], [2, 0, 1, false]);
  const far = buildPlayerReport(match({ playerSide: 'far' }, 3), { shots: shotsOf([4, 5, 6]), points: points });
  assert.deepEqual(far.rallies.map((x) => x.winner), ['you', 'them', null]);
});

test('getting tired needs many rallies and a real drop', () => {
  const m = match({}, 30);
  m.stats.players[0].in_rallies.distance_per_rally_m = Array.from({ length: 30 }, (_, i) => (i < 15 ? 8 : 5.5) + (i % 3) * 0.3);
  const keys = (x) => buildPlayerReport(x, { shots: shotsOf(Array(30).fill(6)), points: null }).notes.map((n) => n.key);
  assert.deepEqual(keys(m), ['tired']);
  m.stats.players[0].in_rallies.distance_per_rally_m = Array.from({ length: 30 }, (_, i) => 4 + ((i * 7) % 9));
  assert.deepEqual(keys(m), []);
});

test('long and short rallies are compared only with enough winners', () => {
  const counts = Array.from({ length: 24 }, (_, i) => (i % 2 ? 12 : 3));
  const points = { points: counts.map((n, i) => ({ rallyId: i, winner: n > 5 ? 'near' : i % 8 ? 'far' : 'near' })) };
  const r = buildPlayerReport(match({}, 24), { shots: shotsOf(counts), points: points });
  assert.equal(r.notes[0].key, 'short_rallies');
  assert.match(r.notes[0].text, /12 of 12 rallies with 12 or more shots/);
  assert.match(r.headline, /You won 15 of 24 rallies/);
});

test('a short clip is not judged', () => {
  const m = match({}, 1);
  m.stats.players[0].in_rallies = { ...m.stats.players[0].in_rallies, distance_m: 60, zones: { ...evenZones, rear_left: 40, rear_right: 40, mid_left: 10, mid_right: 10, front_left: 0, front_right: 0 } };
  const r = buildPlayerReport(m, { shots: shotsOf([11]), points: null });
  assert.equal(r.enough, false);
  assert.deepEqual(r.notes, []);
  assert.equal(r.headline, 'A short clip with one rally.');
  assert.equal(r.zones.back, 80);                                    // the numbers are still shown
});

test('about somebody else, and an old match', () => {
  const m = match({ analysisSubject: 'other', focusLabel: 'Riya', court: {} });
  m.stats.players[1].in_rallies.distance_m = 60;
  m.court = {};
  const r = buildPlayerReport(m, { shots: shotsOf(Array(14).fill(6)), points: null });
  assert.match(r.headline, /Riya ran 67% more than the opponent/);
  assert.equal(r.outdated, true);
  assert.equal(r.name, 'Riya');
  assert.match(buildPlayerReport({ ...m, stats: { players: [] } }, { shots: null, points: null }).headline, /could not follow/);
});

test('time at the back is only worth a word clearly outside of what professionals do', () => {
  const m = match();
  const keys = (back) => {
    m.stats.players[0].in_rallies.zones = { front_left: 1, front_right: 1, mid_left: (98 - back) / 2, mid_right: (98 - back) / 2, rear_left: back / 2, rear_right: back / 2 };
    return buildPlayerReport(m, { shots: shotsOf(Array(14).fill(6)), points: null }).notes.map((n) => n.key);
  };
  assert.deepEqual([6, 14, 26, 42, 52].map(keys), [['rear_court'], [], [], [], ['pushed_back']]);
});

test('who served is known, and whether serving or receiving went better', () => {
  const shots = shotsOf(Array(20).fill(6));
  shots.rallies.forEach((r, i) => { r.server = i % 2 ? 'far' : 'near'; });
  const points = (won) => ({ points: shots.rallies.map((r, i) => ({ rallyId: i, winner: won(i) ? 'near' : 'far' })) });
  const even = buildPlayerReport(match({}, 20), { shots: shots, points: points((i) => i % 4 < 2) });
  assert.deepEqual([even.rallies[0].served, even.rallies[1].served], ['you', 'them']);
  assert.deepEqual(even.score.serving, { won: 5, of: 10 });
  assert.deepEqual(even.notes, []);
  const r = buildPlayerReport(match({}, 20), { shots: shots, points: points((i) => (i % 2 ? i < 4 : i < 16)) });
  assert.deepEqual([r.score.serving, r.score.receiving], [{ won: 8, of: 10 }, { won: 2, of: 10 }]);
  assert.equal(r.notes[0].key, 'return_loses');
  assert.match(r.notes[0].text, /won 8 of 10 rallies on your own serve, and 2 of 10 when your opponent served/);
});
