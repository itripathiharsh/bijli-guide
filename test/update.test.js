import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.window = {};
const { newer, readFeed, line } = await import('../js/update.js');
const good = { version: '1.2', size: 346000, sha256: 'a'.repeat(64), notes: { en: ['New'], hi: ['नया'] } }, read = x => readFeed(JSON.stringify({ ...good, ...x }));
test('versions are compared as numbers', () => { assert.ok(newer('1.10', '1.9')); assert.ok(newer('2.0', '1.9.9')); assert.ok(!newer('1.1', '1.1.0')); assert.ok(!newer('1.0', '1.1')); });
test('a broken or strange version file is ignored', () => {
  assert.equal(read({}).version, '1.2'); assert.equal(readFeed('<html>'), null); assert.equal(readFeed('null'), null);
  for (const x of [{ version: '1.2/../..' }, { version: 'x' }, { version: undefined }, { size: 5 }, { size: 9e9 }, { size: '346000' }, { sha256: 'abc' }]) assert.equal(read(x), null, JSON.stringify(x));
  assert.deepEqual(read({ notes: null }).notes, { en: [], hi: [] }); assert.deepEqual(read({ notes: { en: [1, 'ok'] } }).notes.en, ['ok']);
});
test('outside the phone app nothing is shown', () => assert.equal(line(), ''));
test('asked by hand it always answers; by itself it stays quiet without a connection', async () => {
  globalThis.window = { BijliPhone: { version: () => '1.1', check() {}, update() {} } }; globalThis.document = { addEventListener() {} };
  const u = await import('../js/update.js?phone'), said = []; u.start(t => said.push(t));
  window.bijliUpdate('nofeed', 0); window.bijliUpdate('feed', JSON.stringify({ ...good, version: '1.1' })); assert.deepEqual(said, []);
  u.byHand(); window.bijliUpdate('nofeed', 0); u.byHand(); window.bijliUpdate('feed', JSON.stringify({ ...good, version: '1.1' })); u.byHand(); window.bijliUpdate('feed', '<html>');
  assert.deepEqual(said.map(s => s.slice(0, 9)), ['Could not', 'You have ', 'Could not']);
});
