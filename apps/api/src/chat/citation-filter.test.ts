import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterToCitedSources } from './citation-filter';

const ids = ['a', 'b', 'c', 'd'];

test('keeps only cited chunks and drops uncited ones', () => {
  const result = filterToCitedSources('Paris is the capital [1][2].', ids);
  assert.deepEqual(result.chunkIds, ['a', 'b']);
  assert.equal(result.content, 'Paris is the capital [1][2].');
});

test('renumbers non-contiguous citations to stay aligned with the source list', () => {
  const result = filterToCitedSources('See [2] and also [4].', ids);
  assert.deepEqual(result.chunkIds, ['b', 'd']);
  assert.equal(result.content, 'See [1] and also [2].');
});

test('handles comma-separated citation groups', () => {
  const result = filterToCitedSources('Both points [1, 3] apply.', ids);
  assert.deepEqual(result.chunkIds, ['a', 'c']);
  assert.equal(result.content, 'Both points [1, 2] apply.');
});

test('deduplicates a chunk cited more than once', () => {
  const result = filterToCitedSources('First [1], then again [1].', ids);
  assert.deepEqual(result.chunkIds, ['a']);
  assert.equal(result.content, 'First [1], then again [1].');
});

test('ignores citation numbers out of range', () => {
  const result = filterToCitedSources('Bad ref [9] and good [1].', ids);
  assert.deepEqual(result.chunkIds, ['a']);
  // [9] is out of range so it is left as-is; [1] maps to itself.
  assert.equal(result.content, 'Bad ref [9] and good [1].');
});

test('falls back to all retrieved chunks when nothing was cited', () => {
  const result = filterToCitedSources('No citations here at all.', ids);
  assert.deepEqual(result.chunkIds, ids);
  assert.equal(result.content, 'No citations here at all.');
});

test('returns no sources when nothing was retrieved', () => {
  const result = filterToCitedSources('Answer with a stray [1].', []);
  assert.deepEqual(result.chunkIds, []);
});
