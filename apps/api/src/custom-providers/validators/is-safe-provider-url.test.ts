import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSafeProviderUrl } from './is-safe-provider-url.validator';

test('allows ordinary https endpoints', () => {
  assert.equal(isSafeProviderUrl('https://api.openai.com/v1'), true);
  assert.equal(isSafeProviderUrl('https://generativelanguage.googleapis.com/v1beta/openai'), true);
});

test('allows localhost and private ranges on purpose (Ollama / self-hosted)', () => {
  assert.equal(isSafeProviderUrl('http://localhost:11434/v1'), true);
  assert.equal(isSafeProviderUrl('http://127.0.0.1:8000/v1'), true);
  assert.equal(isSafeProviderUrl('http://192.168.1.50:1234/v1'), true);
  assert.equal(isSafeProviderUrl('http://10.0.0.5/v1'), true);
});

test('rejects non-http(s) schemes', () => {
  assert.equal(isSafeProviderUrl('ftp://example.com'), false);
  assert.equal(isSafeProviderUrl('file:///etc/passwd'), false);
  assert.equal(isSafeProviderUrl('gopher://example.com'), false);
});

test('rejects embedded credentials', () => {
  assert.equal(isSafeProviderUrl('http://user:pass@example.com/v1'), false);
  assert.equal(isSafeProviderUrl('http://user@example.com/v1'), false);
});

test('rejects non-string and unparseable values', () => {
  assert.equal(isSafeProviderUrl(undefined), false);
  assert.equal(isSafeProviderUrl(42), false);
  assert.equal(isSafeProviderUrl('not a url'), false);
  assert.equal(isSafeProviderUrl(''), false);
});

test('blocks cloud-metadata hosts (dotted quad and names)', () => {
  assert.equal(isSafeProviderUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafeProviderUrl('http://169.254.10.20/'), false); // link-local /16
  assert.equal(isSafeProviderUrl('http://100.100.100.200/'), false); // Alibaba
  assert.equal(isSafeProviderUrl('http://metadata.google.internal/'), false);
  assert.equal(isSafeProviderUrl('http://[fd00:ec2::254]/'), false);
});

test('blocks IPv4-mapped / compatible IPv6 encodings of the metadata IP', () => {
  assert.equal(isSafeProviderUrl('http://[::ffff:169.254.169.254]/'), false);
  assert.equal(isSafeProviderUrl('http://[::ffff:a9fe:a9fe]/'), false);
  assert.equal(isSafeProviderUrl('http://[0:0:0:0:0:ffff:a9fe:a9fe]/'), false);
  assert.equal(isSafeProviderUrl('http://[::169.254.169.254]/'), false);
});
