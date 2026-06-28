import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ChatMessage, LLMProvider } from '@goodspeed/ai';
import { ContextManagerService, type HistoryTurn } from './context-manager.service';
import type { RetrievedChunk } from '../rag/retrieval.service';

// A stub provider whose token count is a deterministic ~4 chars/token estimate.
const stubProvider: LLMProvider = {
  id: 'stub',
  listModels: () => [],
  chat: async () => ({ content: '', model: 'stub', usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } }),
  chatStream: async function* () {
    yield { delta: '', done: true };
  },
  countTokens: (messages: ChatMessage[]) =>
    messages.reduce((sum, m) => sum + Math.ceil(m.content.length / 4), 0),
};

const chunk = (id: string, content: string): RetrievedChunk => ({
  id,
  documentId: 'doc',
  content,
  similarity: 0.9,
});

const ctx = new ContextManagerService();

test('buildSystem numbers context and includes the running summary', () => {
  const system = ctx.buildSystem([chunk('a', 'Paris is the capital of France.')], 'Earlier: greeted the user.');
  assert.match(system, /Summary of earlier conversation:/);
  assert.match(system, /Earlier: greeted the user\./);
  assert.match(system, /\[1\] Paris is the capital of France\./);
});

test('buildSystem notes when there is no context', () => {
  const system = ctx.buildSystem([], null);
  assert.match(system, /no relevant documents found/);
  assert.doesNotMatch(system, /Summary of earlier conversation/);
});

test('selectTurns keeps everything when well under budget', () => {
  const turns: HistoryTurn[] = [
    { role: 'user', content: 'hi' },
    { role: 'assistant', content: 'hello' },
    { role: 'user', content: 'how are you' },
  ];
  const { kept, dropped } = ctx.selectTurns(turns, 'system', stubProvider, 'stub', 1_000_000);
  assert.equal(dropped.length, 0);
  assert.equal(kept.length, 3);
});

test('selectTurns slides the window and always keeps the latest turn', () => {
  const big = 'x'.repeat(800); // ~200 tokens each
  const turns: HistoryTurn[] = Array.from({ length: 8 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: `${big} #${i}`,
  }));
  // Tight window forces dropping older turns.
  const { kept, dropped } = ctx.selectTurns(turns, 'system', stubProvider, 'stub', 2_400);

  assert.ok(dropped.length > 0, 'expected some turns dropped');
  assert.ok(kept.length > 0, 'expected at least the latest turn kept');
  assert.equal(kept.length + dropped.length, turns.length);
  assert.equal(kept.at(-1)?.content, turns.at(-1)?.content, 'latest turn always kept');
  // Dropped turns are the oldest prefix.
  assert.equal(dropped[0]?.content, turns[0]?.content);
});

test('selectTurns keeps the latest turn even if it alone exceeds budget', () => {
  const huge = 'y'.repeat(100_000);
  const turns: HistoryTurn[] = [{ role: 'user', content: huge }];
  const { kept } = ctx.selectTurns(turns, 'system', stubProvider, 'stub', 1_000);
  assert.equal(kept.length, 1);
});
