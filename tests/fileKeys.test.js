// The files of a match are private: a key opens one match and nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.FILES_SECRET = 'only for this test';
const { OWN, holderOf, keyFor, matchOf } = await import('../Helpers/fileKeys.js');

test('a key fits one match and one holder', () => {
  const [a, b] = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  assert.equal(holderOf(a, keyFor(a)), OWN);
  assert.equal(holderOf(b, keyFor(a)), null);
  assert.equal(holderOf(a, keyFor(a, 'a-link')), 'a-link');
  assert.equal(holderOf(a, keyFor(a, 'a-link').replace('a-link', OWN)), null);              // a guest does not become the owner
  for (const nothing of [undefined, '', '.', 'own.', 'own.short', 'x'.repeat(200)]) assert.equal(holderOf(a, nothing), null);
});

test('a path stays inside its match', () => {
  assert.equal(matchOf('/abc/shots.json'), 'abc');
  assert.equal(matchOf('/abc/bodies/3.json'), 'abc');
  for (const bad of ['/abc', '/abc/../def/shots.json', '/abc/%2e%2e/def/x', '/abc/..%2fdef/x', '/abc/..\\def/x', '/abc/%zz', '/abc/x%00.json']) assert.equal(matchOf(bad), null, bad);
});
