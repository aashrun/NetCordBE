import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchCoachNote, kindOfMatch } from '../Helpers/report/coachNote.js';
import { addCoachNote, addMissingNote, buildMatchInsightReport, noteComes } from '../Helpers/report/matchInsights.js';

const NOTE = { coachSummary: 'You covered the court well.' };

// a match nobody has files of, kept the way the database keeps one
function match(playerSide = 'near', id = 'no-such-match') {
  const kept = { playerSide, aiInsights: { summary: 'You won 10 of 23 rallies.', coach: null, source: 'local' } };
  return {
    id, stats: { players: [] }, pointCorrections: {}, ...structuredClone(kept), kept,
    async reload() { Object.assign(this, structuredClone(kept)); },
    async update(change) { Object.assign(kept, structuredClone(change)); Object.assign(this, change); },
  };
}

// a coach who answers what `meanwhile` leaves them time for; no test asks the real one
function coach(t, meanwhile = async () => {}) {
  const { OPENROUTER_API_KEY: key } = process.env;
  const asked = t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    assert.ok(signal, 'nobody waits for the coach without an end');
    await meanwhile();
    return new Response(JSON.stringify({ model: 'test', choices: [{ message: { content: JSON.stringify(NOTE) } }] }));
  });
  process.env.OPENROUTER_API_KEY = 'test';
  t.after(() => { if (key === undefined) delete process.env.OPENROUTER_API_KEY; else process.env.OPENROUTER_API_KEY = key; });
  return asked.mock;
}

test('the coach is told what the rallies were like in words, and gets no bare number to guess about', async (t) => {
  assert.equal(kindOfMatch({ rallies: 74, averageShots: 5.4, mostShots: 30 }), 'Most rallies were short: about 5 strokes on average, and 30 in the longest one.');
  assert.match(kindOfMatch({ rallies: 30, averageShots: 12.2, mostShots: 40 }), /^Most rallies were long/);
  assert.match(kindOfMatch({ rallies: 17, averageShots: 7.1, mostShots: 23 }), /^The rallies were neither short nor long/);
  assert.equal(kindOfMatch({ rallies: 0, averageShots: null, mostShots: null }), null);

  const asked = coach(t);
  await fetchCoachNote({ self: true, name: 'Asha', facts: { rallies: 17, averageShots: 7.1, mostShots: 23, playSec: 95 }, steps: [{ title: 'Racket up', say: 'Racket up early', key: 'ready' }] }, ['Calm before the hit']);
  const [{ content: sent }] = JSON.parse(asked.calls[0].arguments[1].body).messages.filter((m) => m.role === 'user');
  assert.match(sent, /neither short nor long/);
  assert.doesNotMatch(sent, /playSec|95|Asha/);
});

test('the report does not wait for the coach', (t) => {
  const asked = coach(t);
  const report = buildMatchInsightReport(match());
  assert.equal(asked.callCount(), 0);
  assert.equal(report.coach, null);
  assert.equal(report.source, 'local');
});

test('the note comes to the report that is there by then, and until then it is said to come', async (t) => {
  const m = match();
  coach(t, async () => { m.kept.aiInsights.summary = 'You won 11 of 23 rallies.'; });
  const writing = addCoachNote(m);
  assert.equal(noteComes(m), true);
  await writing;
  assert.equal(noteComes(m), false);
  assert.equal(m.kept.aiInsights.coach.coachSummary, NOTE.coachSummary);
  assert.equal(m.kept.aiInsights.source, 'openrouter');
  assert.equal(m.kept.aiInsights.summary, 'You won 11 of 23 rallies.');
});

test('a note about one player never lands with the other', async (t) => {
  const m = match('near');
  coach(t, async () => { m.kept.playerSide = 'far'; });
  await addCoachNote(m);
  assert.equal(m.kept.aiInsights.coach, null);
});

test('of two notes the first one done does not say that nothing comes any more', async (t) => {
  const m = match();
  const waits = [];
  coach(t, () => new Promise((done) => { waits.push(done); }));
  const [first, second] = [addCoachNote(m), addCoachNote(m)];
  waits[0]();
  await first;
  assert.equal(noteComes(m), true);
  waits[1]();
  await second;
  assert.equal(noteComes(m), false);
});

test('without a coach the report stays as it is', async (t) => {
  const m = match();
  t.mock.method(console, 'error', () => {});
  coach(t, async () => { throw new Error('no internet'); });
  await addCoachNote(m);
  assert.equal(noteComes(m), false);
  assert.equal(m.kept.aiInsights.coach, null);
  assert.equal(m.kept.aiInsights.source, 'local');
});

test('a missing note is asked for when the match is opened, once', async (t) => {
  const m = match('near', 'brought-in');
  const asked = coach(t);
  addMissingNote(m);
  addMissingNote(m);
  assert.equal(noteComes(m), true);
  while (noteComes(m)) await new Promise((done) => { setImmediate(done); });
  assert.equal(m.kept.aiInsights.coach.coachSummary, NOTE.coachSummary);
  addMissingNote(m);
  assert.equal(asked.callCount(), 1);
});

test('without a key for the coach nothing is said to come', (t) => {
  const m = match('near', 'nobody-to-ask');
  coach(t);
  delete process.env.OPENROUTER_API_KEY;
  addMissingNote(m);
  assert.equal(noteComes(m), false);
});
