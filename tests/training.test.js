// A player over several matches: what got better, what to work on, and the plan that the next match checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { candidates, pick } from '../Helpers/training/nextSteps.js';
import { change, counted, endingsOf, level, profileOf } from '../Helpers/training/progress.js';
import { chosen, renewed, shownPlan, ticked } from '../Helpers/training/plan.js';

const day = (n) => new Date(Date.UTC(2026, 0, n)).toISOString();
const measure = (key, skill, points, off = 6) => ({ key, skill, name: key, unit: 's', digits: 2, better: 'high', value: points / 100, points, off });
const finding = (key, skill, weight) => ({ key, sort: 'body', skill, title: key, say: `${key}!`, weight, proof: [{ rally: 1, n: 2 }] });

// One match the way progress.js keeps it.
function row(id, { racketUp = 40, hop = 50, findings = [finding('react_start', 'reaction', 20), finding('over_ready', 'technique', 15), finding('foot_low', 'footwork', 10)], won = true, seen = true } = {}) {
  return {
    id, title: `Match ${id}`, date: day(id), games: [], won, rallies: { won: 10, lost: 8, all: 18 }, ranM: 200, playSec: 100, strokes: 90,
    skills: { technique: { points: racketUp, off: 6 }, reaction: { points: hop, off: 6 } },
    measures: { over_ready: measure('over_ready', 'technique', racketUp), react_start: measure('react_start', 'reaction', hop) },
    findings, strong: [], endings: { lost: { net: 1, out: 2, winner: 3, unseen: 0 }, won: { mistake: 4, winner: 5, unseen: 1 } }, seen,
  };
}

test('the newest match counts most, a rough one less', () => {
  assert.equal(level([]), null);
  assert.equal(level([null, { points: null }]), null);
  const even = level([{ points: 40, off: 6 }, { points: 60, off: 6 }]);
  assert.ok(even.points > 50 && even.points < 60);
  assert.ok(level([{ points: 40, off: 6 }, { points: 60, off: 30 }]).points < 50);
  assert.ok(even.off < 6);
});

test('a change is only told when it is larger than the error', () => {
  assert.equal(change([{ points: 40, off: 6 }]), null);
  assert.equal(change([{ points: 40, off: 6 }, { points: 46, off: 6 }]).way, 0);
  assert.equal(change([{ points: 40, off: 6 }, { points: 62, off: 6 }]).way, 1);
  assert.equal(change([{ points: 62, off: 6 }, { points: 40, off: 6 }]).way, -1);
});

test('three things to work on, at most two of one skill', () => {
  const rows = ['a', 'b', 'c', 'd'].map((k, i) => finding(k, i < 3 ? 'technique' : 'footwork', 30 - i));
  assert.deepEqual(pick(rows).map((r) => r.key), ['a', 'b', 'd']);
});

test('mistakes weigh as much as the points they cost', () => {
  const point = (id, winner, ending, strokes = [{ n: 0, by: 'near' }, { n: 1, by: 'far' }]) => ({ id, point: true, winner, server: 'near', ending, strokes });
  const book = { points: [
    point(0, 'far', { mistake: 'near', family: 'smash', kind: 'net', stroke: 1 }), point(1, 'far', { mistake: 'near', family: 'smash', kind: 'net', stroke: 1 }),
    point(2, 'far', { mistake: null, kind: 'winner' }), point(3, 'near', { mistake: 'far', family: 'lift', kind: 'long' }),
  ] };
  const [first] = candidates({ player: null, notes: [{ key: 'mistakes_smash_net', tone: 'watch', title: 'Smash into the net', text: 'Two of three.' }, { key: 'nice', tone: 'good' }], book, side: 'near' });
  assert.equal(first.key, 'mistakes_smash_net');
  assert.equal(first.weight, 30);                                           // 45 times two of three
  assert.deepEqual(first.proof, [{ rally: 0, n: 1 }, { rally: 1, n: 1 }]);
  assert.deepEqual(endingsOf(book, 'near'), { lost: { net: 2, out: 0, winner: 1, unseen: 0 }, won: { mistake: 1, winner: 0, unseen: 0 } });
});

test('what comes back in every match counts more than what was seen once', () => {
  const always = finding('over_ready', 'technique', 15);
  const p = profileOf([row(1, { findings: [always] }), row(2, { findings: [always] }), row(3, { findings: [always, finding('foot_low', 'footwork', 18)] })]);
  assert.deepEqual(p.findings.map((f) => [f.key, f.in, f.of]), [['over_ready', 3, 3], ['foot_low', 1, 3]]);
  assert.equal(p.findings[0].match, 3);                                      // the words and the clips of the newest match
  assert.equal(p.totals.rallies, 54);
  assert.deepEqual(p.sure, { matches: 3, of: 5 });
});

test('the line of the chart is the level so far, and a match nobody could read leaves a gap', () => {
  const p = profileOf([row(1, { racketUp: 40 }), row(2, { seen: false }), row(3, { racketUp: 70 })]);
  assert.equal(p.matches[0].level.technique, 40);
  assert.equal(p.matches[1].level, null);
  assert.ok(p.matches[2].level.technique > 50 && p.matches[2].level.technique < 70);
  assert.equal(p.skills.technique.change.way, 1);
  assert.deepEqual(p.better.map((m) => m.key), ['over_ready']);
});

test('a plan has three things, and the next match checks them', () => {
  const one = profileOf([row(1, { racketUp: 35 })]);
  const plan = ticked(renewed(null, one, day(1)), 'over_ready', '2026-01-02', true);
  assert.deepEqual(plan.items.map((i) => i.key), ['react_start', 'over_ready', 'foot_low']);
  assert.equal(shownPlan(plan, one).items[1].state, 'waiting');

  const same = profileOf([row(1, { racketUp: 35 }), row(2, { racketUp: 45 })]);
  const later = shownPlan(renewed(plan, same, day(2)), same);
  const item = later.items.find((i) => i.key === 'over_ready');
  assert.equal(item.state, 'better');
  assert.deepEqual(item.days, ['2026-01-02']);

  const good = { racketUp: 90, findings: [finding('react_start', 'reaction', 20)] };
  const reached = profileOf([row(1, { racketUp: 35, findings: [finding('react_start', 'reaction', 20)] }), row(2, good), row(3, good)]);
  const next = renewed(plan, reached, day(3));
  assert.ok(!next.items.some((i) => i.key === 'over_ready') && next.done.some((d) => d.key === 'over_ready'));
});

test('what the coach chose stays, until NetCord may choose again', () => {
  const p = profileOf([row(1)]);
  const plan = chosen(renewed(null, p, day(1)), p, ['foot_low', 'grip_side', 'no such thing'], day(1));
  assert.deepEqual(plan.items.map((i) => i.key), ['foot_low', 'grip_side']);
  const later = renewed(plan, profileOf([row(1), row(2)]), day(2));
  assert.deepEqual(later.items.map((i) => i.key), ['foot_low', 'grip_side']);
  assert.ok(shownPlan(later, p).fixed && shownPlan(later, p).items.every((i) => i.exercise));
});

test('a day is ticked once, and can be taken back', () => {
  let plan = renewed(null, profileOf([row(1)]), day(1));
  for (const _ of [1, 2]) plan = ticked(plan, 'foot_low', '2026-01-05', true);
  assert.deepEqual(plan.items.find((i) => i.key === 'foot_low').days, ['2026-01-05']);
  assert.deepEqual(ticked(plan, 'foot_low', '2026-01-05', false).items.find((i) => i.key === 'foot_low').days, []);
});

test('matches of other people and of an old reader do not count', () => {
  const done = { status: 'done', stats: {}, court: { report: {} } };
  const { use, older } = counted([{ ...done, id: 2, playedAt: day(2) }, { ...done, id: 1, playedAt: day(1) }, { ...done, id: 3, analysisSubject: 'other' }, { ...done, id: 4, court: {} }, { ...done, id: 5, status: 'analyzing' }]);
  assert.deepEqual(use.map((m) => m.id), [1, 2]);
  assert.equal(older, 1);
});
