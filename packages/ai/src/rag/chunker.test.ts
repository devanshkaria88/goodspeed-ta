import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunkText } from './chunker';

test('empty or whitespace text yields no chunks', () => {
  assert.deepEqual(chunkText(''), []);
  assert.deepEqual(chunkText('   \n  \t '), []);
});

test('short text yields a single chunk', () => {
  const chunks = chunkText('Hello world. This is a short document.', { targetTokens: 512 });
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].index, 0);
  assert.ok(chunks[0].tokenCount > 0);
  assert.match(chunks[0].content, /short document/);
});

test('long text splits into multiple sequential chunks near target', () => {
  const paragraph = 'The quick brown fox jumps over the lazy dog. '.repeat(40);
  const text = Array.from({ length: 5 }, () => paragraph).join('\n\n');
  const chunks = chunkText(text, { targetTokens: 100, overlapTokens: 20 });

  assert.ok(chunks.length > 1, 'expected multiple chunks');
  chunks.forEach((chunk, i) => assert.equal(chunk.index, i, 'indices are sequential'));
  // Allow slack for segment granularity, but chunks should be bounded.
  chunks.forEach((chunk) =>
    assert.ok(chunk.tokenCount <= 100 + 60, `chunk ${chunk.index} too big: ${chunk.tokenCount}`),
  );
});

test('consecutive chunks overlap', () => {
  const sentences = Array.from(
    { length: 60 },
    (_, i) => `Sentence ${i} discusses unique topic alpha${i}.`,
  ).join(' ');
  const chunks = chunkText(sentences, { targetTokens: 60, overlapTokens: 20 });

  assert.ok(chunks.length >= 2, 'expected at least two chunks');
  const lastWordOfFirst = chunks[0].content.trim().split(/\s+/).at(-1) ?? '';
  assert.ok(
    chunks[1].content.includes(lastWordOfFirst),
    'second chunk should start with the tail of the first',
  );
});

test('a single very long word still chunks without throwing', () => {
  const giant = 'x'.repeat(8000);
  const chunks = chunkText(giant, { targetTokens: 100 });
  assert.ok(chunks.length >= 1);
});
