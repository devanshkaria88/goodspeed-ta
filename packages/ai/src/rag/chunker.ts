import { estimateTokens } from './token-estimator';

export interface Chunk {
  index: number;
  content: string;
  tokenCount: number;
}

export interface ChunkOptions {
  targetTokens?: number;
  overlapTokens?: number;
}

// Tried largest-to-smallest: paragraph, line, sentence, clause, word.
const SEPARATORS = ['\n\n', '\n', '. ', '? ', '! ', '; ', ', ', ' '];

const DEFAULT_TARGET = 512;
const DEFAULT_OVERLAP = 50;
// Strip null bytes (Postgres text columns reject them); collapse whitespace runs.
// eslint-disable-next-line no-control-regex
const NULL_BYTES = new RegExp('\\u0000', 'g');
const CRLF = new RegExp('\\r\\n', 'g');
const COLLAPSE_WS = /\s+/g;

/**
 * Recursive, token-aware chunking.
 *
 * Splits on the largest natural boundary that keeps a piece under target, and
 * falls back to finer boundaries (never a fixed-width cut on raw characters
 * unless a single token-dense run leaves no choice). Then greedily packs
 * segments into chunks of ~targetTokens, carrying ~overlapTokens between
 * consecutive chunks so retrieval keeps context across boundaries.
 */
export function chunkText(text: string, options: ChunkOptions = {}): Chunk[] {
  const target = options.targetTokens ?? DEFAULT_TARGET;
  const overlap = options.overlapTokens ?? DEFAULT_OVERLAP;

  const normalized = text.replace(CRLF, '\n').replace(NULL_BYTES, '').trim();
  if (!normalized) return [];

  const segments = splitToSegments(normalized, target, 0);
  return packSegments(segments, target, overlap);
}

function splitToSegments(text: string, target: number, sepIndex: number): string[] {
  if (estimateTokens(text) <= target) {
    const trimmed = text.trim();
    return trimmed ? [trimmed] : [];
  }
  if (sepIndex >= SEPARATORS.length) {
    return hardSplit(text, target);
  }

  const sep = SEPARATORS[sepIndex];
  const parts = text.split(sep);
  if (parts.length === 1) {
    return splitToSegments(text, target, sepIndex + 1);
  }

  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    // Re-attach the separator (except after the last part) so no text is lost.
    const piece = i < parts.length - 1 ? parts[i] + sep : parts[i];
    if (!piece.trim()) continue;
    if (estimateTokens(piece) <= target) {
      out.push(piece.trim());
    } else {
      out.push(...splitToSegments(piece, target, sepIndex + 1));
    }
  }
  return out;
}

function hardSplit(text: string, target: number): string[] {
  // Last resort for a single run with no usable boundary (~4 chars per token).
  const approxChars = Math.max(1, target * 4);
  const out: string[] = [];
  for (let i = 0; i < text.length; i += approxChars) {
    const piece = text.slice(i, i + approxChars).trim();
    if (piece) out.push(piece);
  }
  return out;
}

function packSegments(segments: string[], target: number, overlap: number): Chunk[] {
  const chunks: Chunk[] = [];
  let current: string[] = [];
  let currentTokens = 0;

  const flush = () => {
    if (!current.length) return;
    const content = current.join(' ').replace(COLLAPSE_WS, ' ').trim();
    if (content) {
      chunks.push({ index: chunks.length, content, tokenCount: estimateTokens(content) });
    }
  };

  for (const segment of segments) {
    const segTokens = estimateTokens(segment);
    if (current.length && currentTokens + segTokens > target) {
      flush();
      const tail = takeTail(current, overlap);
      current = tail.segments;
      currentTokens = tail.tokens;
    }
    current.push(segment);
    currentTokens += segTokens;
  }
  flush();
  return chunks;
}

/** Trailing segments summing to roughly `overlap` tokens, for cross-chunk context. */
function takeTail(segments: string[], overlap: number): { segments: string[]; tokens: number } {
  if (overlap <= 0) return { segments: [], tokens: 0 };
  const tail: string[] = [];
  let tokens = 0;
  for (let i = segments.length - 1; i >= 0 && tokens < overlap; i--) {
    tail.unshift(segments[i]);
    tokens += estimateTokens(segments[i]);
  }
  return { segments: tail, tokens };
}
